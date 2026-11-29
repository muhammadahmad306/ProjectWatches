import { anonymizeCustomer } from "../services/privacy.js";
import { Router, raw } from "express";
import { validateImage, uploadImage } from "../services/media.js";
import { z } from "zod";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import {
  id,
  productSchema,
  variantSchema,
  couponSchema,
  statuses,
} from "@chronolux/shared";
import {
  Audit,
  Brand,
  Category,
  Content,
  Coupon,
  Movement,
  Order,
  Outbox,
  CashEvent,
  Product,
  Return,
  Session,
  Setting,
  User,
  Variant,
} from "../models/index.js";
import { permission } from "../middleware/auth.js";
import { audit, dto, publicUser, settings } from "../services/common.js";
import { pagination } from "../services/catalog.js";
import {
  adjustStock,
  changeStatus,
  confirmCollection,
  resolveReturn,
} from "../services/commerce.js";
import { ensure } from "../utils/errors.js";
export const adminRouter = Router();
const ok = (res: any, data: any, status = 200) =>
  res.status(status).json({ data });
const actor = (req: any) => String(req.user._id);
async function mutation(
  req: any,
  action: string,
  entity: string,
  fn: (s: mongoose.ClientSession) => Promise<any>,
) {
  return mongoose.connection.transaction(async (session) => {
    const data = await fn(session);
    await audit(actor(req), action, entity, session);
    return dto(data);
  });
}
async function list(req: any, res: any, model: any, filter: any = {}) {
  const { page, limit } = pagination(req.query);
  res.json({
    data: dto(
      await model
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    meta: { page, limit, total: await model.countDocuments(filter) },
  });
}
adminRouter.get("/products", permission("catalog"), async (req, res) =>
  list(req, res, Product),
);
adminRouter.post("/products", permission("catalog"), async (req, res) => {
  const data = productSchema.parse(req.body);
  ok(
    res,
    await mutation(
      req,
      "PRODUCT_CREATED",
      "product",
      async (session) => (await Product.create([data], { session }))[0],
    ),
    201,
  );
});
adminRouter.patch("/products/:id", permission("catalog"), async (req, res) => {
  const data = productSchema.parse(req.body);
  const key = id.parse(req.params.id);
  ok(
    res,
    await mutation(req, "PRODUCT_UPDATED", key, async (session) => {
      const result = await Product.findByIdAndUpdate(
        key,
        { $set: data },
        { new: true, runValidators: true, session },
      );
      ensure(result, 404, "NOT_FOUND", "Product not found");
      return result;
    }),
  );
});
adminRouter.delete("/products/:id", permission("catalog"), async (req, res) => {
  const key = id.parse(req.params.id);
  ok(
    res,
    await mutation(req, "PRODUCT_ARCHIVED", key, (session) =>
      Product.findByIdAndUpdate(
        key,
        { $set: { status: "ARCHIVED" } },
        { new: true, session },
      ),
    ),
  );
});
adminRouter.post(
  "/products/:id/variants",
  permission("catalog"),
  async (req, res) => {
    const productId = id.parse(req.params.id),
      data = variantSchema.parse(req.body);
    ensure(
      await Product.exists({ _id: productId }),
      404,
      "NOT_FOUND",
      "Product not found",
    );
    ok(
      res,
      await mutation(
        req,
        "VARIANT_CREATED",
        productId,
        async (session) =>
          (
            await Variant.create(
              [{ ...data, productId, onHand: 0, reserved: 0 }],
              { session },
            )
          )[0],
      ),
      201,
    );
  },
);
adminRouter.patch("/variants/:id", permission("catalog"), async (req, res) => {
  const key = id.parse(req.params.id),
    data = variantSchema.parse(req.body);
  ok(
    res,
    await mutation(req, "VARIANT_UPDATED", key, (session) =>
      Variant.findByIdAndUpdate(
        key,
        { $set: data },
        { new: true, runValidators: true, session },
      ),
    ),
  );
});
const taxonomySchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(2000).default(""),
  active: z.boolean().default(true),
  parentId: id.optional(),
});
for (const [path, model] of [
  ["brands", Brand],
  ["categories", Category],
] as const) {
  adminRouter.get(`/${path}`, permission("catalog"), async (req, res) =>
    list(req, res, model),
  );
  adminRouter.post(`/${path}`, permission("catalog"), async (req, res) => {
    const data = taxonomySchema.parse(req.body);
    ok(
      res,
      await mutation(
        req,
        `${path.toUpperCase()}_CREATED`,
        path,
        async (session) => (await model.create([data], { session }))[0],
      ),
      201,
    );
  });
  adminRouter.patch(`/${path}/:id`, permission("catalog"), async (req, res) => {
    const key = id.parse(req.params.id),
      data = taxonomySchema.parse(req.body);
    ok(
      res,
      await mutation(req, `${path.toUpperCase()}_UPDATED`, key, (session) =>
        model.findByIdAndUpdate(key, { $set: data }, { new: true, session }),
      ),
    );
  });
}
adminRouter.get("/inventory", permission("inventory"), async (req, res) =>
  list(req, res, Variant),
);
adminRouter.get(
  "/inventory/:id/movements",
  permission("inventory"),
  async (req, res) =>
    list(req, res, Movement, { variantId: id.parse(req.params.id) }),
);
adminRouter.post(
  "/inventory/:variantId/adjustments",
  permission("inventory"),
  async (req, res) => {
    const data = z
      .object({
        delta: z
          .number()
          .int()
          .min(-100000)
          .max(100000)
          .refine((v) => v !== 0),
        reason: z.string().trim().min(5).max(500),
      })
      .parse(req.body);
    ok(
      res,
      await adjustStock(
        id.parse(req.params.variantId),
        data.delta,
        data.reason,
        actor(req),
      ),
    );
  },
);
adminRouter.get("/orders", permission("fulfillment"), async (req, res) => {
  const filter: any = {};
  if (req.query.status)
    filter.fulfillmentStatus = z.enum(statuses).parse(req.query.status);
  if (req.query.q)
    filter.orderNumber = {
      $regex: z
        .string()
        .max(100)
        .parse(req.query.q)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  await list(req, res, Order, filter);
});
adminRouter.get("/orders/:id", permission("fulfillment"), async (req, res) => {
  const order = await Order.findById(id.parse(req.params.id));
  ensure(order, 404, "NOT_FOUND", "Order not found");
  ok(res, dto(order));
});
adminRouter.patch(
  "/orders/:id/status",
  permission("fulfillment"),
  async (req, res) => {
    const data = z
      .object({
        status: z.enum(statuses),
        tracking: z.string().trim().max(150).optional(),
      })
      .parse(req.body);
    ok(
      res,
      await changeStatus(
        id.parse(req.params.id),
        data.status,
        actor(req),
        data.tracking,
      ),
    );
  },
);
adminRouter.post(
  "/orders/:id/collection",
  permission("fulfillment"),
  async (req, res) =>
    ok(res, await confirmCollection(id.parse(req.params.id), actor(req))),
);
adminRouter.get("/returns", permission("fulfillment"), async (req, res) =>
  list(req, res, Return),
);
adminRouter.patch(
  "/returns/:id",
  permission("fulfillment"),
  async (req, res) => {
    const data = z
      .object({
        status: z.enum(["APPROVED", "REJECTED", "RECEIVED", "RESOLVED"]),
        inspected: z.boolean().optional(),
        resolution: z.string().min(5).max(2000),
        refundAmount: z.number().int().nonnegative().default(0),
        refundReference: z.string().max(200).optional(),
      })
      .parse(req.body);
    ok(res, await resolveReturn(id.parse(req.params.id), data, actor(req)));
  },
);
adminRouter.get("/coupons", permission("promotions"), async (req, res) =>
  list(req, res, Coupon),
);
adminRouter.post("/coupons", permission("promotions"), async (req, res) => {
  const data = couponSchema.parse(req.body);
  ok(
    res,
    await mutation(
      req,
      "COUPON_CREATED",
      data.code,
      async (session) =>
        (await Coupon.create([{ ...data, used: 0 }], { session }))[0],
    ),
    201,
  );
});
adminRouter.patch(
  "/coupons/:id",
  permission("promotions"),
  async (req, res) => {
    const key = id.parse(req.params.id),
      data = couponSchema.parse(req.body);
    ok(
      res,
      await mutation(req, "COUPON_UPDATED", key, (session) =>
        Coupon.findByIdAndUpdate(key, { $set: data }, { new: true, session }),
      ),
    );
  },
);
adminRouter.get("/customers", permission("customers"), async (req, res) => {
  const { page, limit } = pagination(req.query);
  const users = await User.find({ role: "CUSTOMER" })
    .skip((page - 1) * limit)
    .limit(limit);
  res.json({
    data: users.map(publicUser),
    meta: {
      page,
      limit,
      total: await User.countDocuments({ role: "CUSTOMER" }),
    },
  });
});
adminRouter.patch(
  "/customers/:id/status",
  permission("customers"),
  async (req, res) => {
    const key = id.parse(req.params.id),
      status = z.enum(["ACTIVE", "DISABLED"]).parse(req.body.status);
    ok(
      res,
      await mutation(req, "CUSTOMER_STATUS_UPDATED", key, async (session) => {
        const user = await User.findOneAndUpdate(
          { _id: key, role: "CUSTOMER" },
          { $set: { status } },
          { new: true, session },
        );
        ensure(user, 404, "NOT_FOUND", "Customer not found");
        await Session.updateMany(
          { userId: key },
          { $set: { revokedAt: new Date() } },
          { session },
        );
        return publicUser(user);
      }),
    );
  },
);
adminRouter.get("/settings", permission("settings"), async (_req, res) =>
  ok(res, await settings()),
);
const settingsSchema = z.object({
  brand: z.string().min(2).max(100),
  shipping: z.number().int().nonnegative().max(10000000),
  taxBps: z.number().int().min(0).max(10000),
  policyApproved: z.boolean(),
  deliveryDescription: z.string().min(10).max(2000),
  trustText: z.string().min(10).max(2000),
  heroTitle: z.string().min(3).max(120),
  heroText: z.string().min(10).max(1000),
  featuredCategory: z.string().max(100),
  newArrivalsTitle: z.string().min(3).max(120),
});
adminRouter.patch("/settings", permission("settings"), async (req, res) => {
  const data = settingsSchema.parse(req.body);
  ok(
    res,
    await mutation(req, "SETTINGS_UPDATED", "store", (session) =>
      Setting.findOneAndUpdate(
        { key: "store" },
        { $set: { value: data }, $inc: { version: 1 } },
        { upsert: true, new: true, session },
      ),
    ),
  );
});
adminRouter.get("/content", permission("content"), async (req, res) =>
  list(req, res, Content),
);
adminRouter.patch("/content/:slug", permission("content"), async (req, res) => {
  const slug = z
    .enum([
      "about",
      "contact",
      "faq",
      "privacy",
      "terms",
      "shipping",
      "warranty",
      "returns",
    ])
    .parse(req.params.slug);
  const data = z
    .object({
      title: z.string().min(2).max(150),
      body: z.string().min(20).max(30000),
      approved: z.boolean(),
    })
    .parse(req.body);
  ok(
    res,
    await mutation(req, "CONTENT_UPDATED", slug, (session) =>
      Content.findOneAndUpdate(
        { slug },
        { $set: data, $inc: { version: 1 } },
        { new: true, upsert: true, session },
      ),
    ),
  );
});
adminRouter.get("/audit", permission("audit"), async (req, res) =>
  list(req, res, Audit),
);
adminRouter.get("/notifications", permission("content"), async (req, res) => {
  const { page, limit } = pagination(req.query);
  const data = await Outbox.find()
    .select("eventKey type state retryCount nextAttemptAt lastError createdAt")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  res.json({
    data: dto(data),
    meta: { page, limit, total: await Outbox.countDocuments() },
  });
});
adminRouter.get("/messages", permission("content"), async (req, res) =>
  list(req, res, Outbox, { state: "REVIEW_REQUIRED" }),
);
adminRouter.get("/staff", permission("staff"), async (_req, res) =>
  ok(
    res,
    (await User.find({ role: { $in: ["STAFF", "ADMIN"] } })).map(publicUser),
  ),
);
adminRouter.patch("/staff/:id", permission("staff"), async (req, res) => {
  ensure(req.user.role === "ADMIN", 403, "FORBIDDEN", "Administrator required");
  const key = id.parse(req.params.id);
  ensure(
    key !== actor(req),
    422,
    "SELF_ROLE",
    "You cannot change your own role",
  );
  const data = z
    .object({
      role: z.enum(["CUSTOMER", "STAFF", "ADMIN"]),
      permissions: z
        .array(
          z.enum([
            "catalog",
            "inventory",
            "fulfillment",
            "promotions",
            "reporting",
            "customers",
            "content",
            "settings",
            "audit",
          ]),
        )
        .max(9),
      status: z.enum(["ACTIVE", "DISABLED"]),
    })
    .parse(req.body);
  ok(
    res,
    await mutation(req, "STAFF_UPDATED", key, async (session) => {
      const user = await User.findByIdAndUpdate(
        key,
        { $set: data },
        { new: true, session },
      );
      ensure(user, 404, "NOT_FOUND", "User not found");
      await Session.updateMany(
        { userId: key },
        { $set: { revokedAt: new Date() } },
        { session },
      );
      return publicUser(user);
    }),
  );
});
function range(query: any) {
  const dates = z
    .object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .parse(query);
  const from = new Date(`${dates.from}T00:00:00+05:00`),
    to = new Date(`${dates.to}T00:00:00+05:00`);
  to.setUTCDate(to.getUTCDate() + 1);
  ensure(
    !isNaN(+from) &&
      !isNaN(+to) &&
      +to > +from &&
      +to - +from <= 367 * 86400000,
    422,
    "INVALID_RANGE",
    "Select a valid range of up to 366 days",
  );
  return { $gte: from, $lt: to };
}
async function report(query: any) {
  const createdAt = range(query);
  const [orders, paid, top, low] = await Promise.all([
    Order.aggregate([
      { $match: { createdAt } },
      {
        $group: {
          _id: null,
          orderCount: { $sum: 1 },
          grossOrderValue: { $sum: "$total" },
          pendingCOD: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$paymentStatus", "UNPAID"] },
                    { $ne: ["$fulfillmentStatus", "CANCELLED"] },
                  ],
                },
                "$total",
                0,
              ],
            },
          },
        },
      },
    ]),
    CashEvent.aggregate([
      { $match: { createdAt } },
      { $group: { _id: null, collectedRevenue: { $sum: "$amount" } } },
    ]),
    Order.aggregate([
      { $match: { createdAt, fulfillmentStatus: { $ne: "CANCELLED" } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          title: { $first: "$items.title" },
          quantity: { $sum: "$items.quantity" },
          value: {
            $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] },
          },
        },
      },
      { $sort: { quantity: -1 } },
      { $limit: 10 },
    ]),
    Variant.find({
      active: true,
      $expr: {
        $lte: [{ $subtract: ["$onHand", "$reserved"] }, "$lowStockThreshold"],
      },
    }),
  ]);
  const summary = orders[0] ?? {
    orderCount: 0,
    grossOrderValue: 0,
    pendingCOD: 0,
  };
  return {
    orderCount: summary.orderCount,
    grossOrderValue: summary.grossOrderValue,
    pendingCOD: summary.pendingCOD,
    averageOrderValue: summary.orderCount
      ? Math.round(summary.grossOrderValue / summary.orderCount)
      : 0,
    collectedRevenue: paid[0]?.collectedRevenue ?? 0,
    topProducts: dto(top),
    lowStock: dto(low),
    currency: "PKR",
    timezone: "Asia/Karachi",
    revenueBasis: "Immutable collection/refund events dated in Asia/Karachi.",
  };
}
adminRouter.get("/reports/sales", permission("reporting"), async (req, res) =>
  ok(res, await report(req.query)),
);
adminRouter.get(
  "/reports/inventory",
  permission("reporting"),
  async (req, res) => list(req, res, Variant),
);
adminRouter.get(
  "/reports/export",
  permission("reporting"),
  async (req, res) => {
    const data = await report(req.query);
    res
      .type("text/csv")
      .attachment("chronolux-sales.csv")
      .send(
        "metric,minor_units_or_count\n" +
          [
            "orderCount",
            "grossOrderValue",
            "pendingCOD",
            "averageOrderValue",
            "collectedRevenue",
          ]
            .map((k) => `${k},${(data as any)[k]}`)
            .join("\n"),
      );
  },
);
adminRouter.post("/media/sign", permission("catalog"), (_req, _res) => {
  ensure(
    false,
    422,
    "DIRECT_UPLOAD_DISABLED",
    "Use the server-validated POST /admin/media upload endpoint",
  );
});
adminRouter.post(
  "/media",
  permission("catalog"),
  raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }),
  async (req, res) => {
    ensure(
      Buffer.isBuffer(req.body),
      400,
      "INVALID_IMAGE",
      "Send raw image bytes with image/jpeg, image/png or image/webp content type",
    );
    validateImage(req.body, req.headers["content-type"] ?? "");
    const publicId = `chronolux/${actor(req)}/${new mongoose.Types.ObjectId()}`;
    const result = await uploadImage(req.body, publicId);
    await audit(actor(req), "MEDIA_UPLOADED", publicId);
    ok(res, result, 201);
  },
);
adminRouter.delete("/media/:id", permission("catalog"), async (req, res) => {
  ensure(
    process.env.CLOUDINARY_API_SECRET,
    422,
    "MEDIA_DISABLED",
    "Media integration is disabled",
  );
  const publicId = String(req.params.id);
  ensure(
    publicId.startsWith(`chronolux/${actor(req)}/`),
    403,
    "FORBIDDEN",
    "Media ownership required",
  );
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  const result = await cloudinary.uploader.destroy(publicId);
  await audit(actor(req), "MEDIA_DELETED", publicId);
  ok(res, result);
});

adminRouter.get("/privacy", permission("settings"), async (_req, res) =>
  ok(
    res,
    (await Setting.findOne({ key: "privacy" }))?.value ?? {
      approved: false,
      retentionDays: null,
    },
  ),
);
adminRouter.patch("/privacy", permission("settings"), async (req, res) => {
  ensure(req.user.role === "ADMIN", 403, "FORBIDDEN", "Administrator required");
  const data = z
    .object({
      approved: z.boolean(),
      retentionDays: z.number().int().min(0).max(36500),
    })
    .parse(req.body);
  ok(
    res,
    await mutation(req, "RETENTION_POLICY_UPDATED", "privacy", (session) =>
      Setting.findOneAndUpdate(
        { key: "privacy" },
        { $set: { value: data }, $inc: { version: 1 } },
        { upsert: true, new: true, session },
      ),
    ),
  );
});
adminRouter.post(
  "/customers/:id/anonymize",
  permission("customers"),
  async (req, res) => {
    ensure(
      req.user.role === "ADMIN",
      403,
      "FORBIDDEN",
      "Administrator required",
    );
    z.object({ confirm: z.literal(true) }).parse(req.body);
    ok(res, await anonymizeCustomer(id.parse(req.params.id), actor(req)));
  },
);
