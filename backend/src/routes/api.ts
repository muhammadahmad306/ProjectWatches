import { Router } from "express";
import { z } from "zod";
import mongoose from "mongoose";
import {
  addressSchema,
  checkoutSchema,
  credentialsSchema,
  id,
  itemSchema,
  registerSchema,
} from "@chronolux/shared";
import {
  Address,
  Brand,
  Cart,
  Category,
  Content,
  Order,
  Outbox,
  Session,
  User,
  Variant,
  Product,
} from "../models/index.js";
import {
  authenticate,
  requireUser,
  cookieSession,
} from "../middleware/auth.js";
import {
  register,
  login,
  refresh,
  forgot,
  resetPassword,
  cookieOptions,
} from "../services/auth.js";
import { catalog, product, pagination } from "../services/catalog.js";
import {
  accessibleOrder,
  changeStatus,
  createOrder,
  getQuote,
  requestReturn,
} from "../services/commerce.js";
import {
  audit,
  dto,
  hash,
  publicUser,
  randomToken,
  settings,
} from "../services/common.js";
import { ensure } from "../utils/errors.js";
import { adminRouter } from "./admin.js";
export const router = Router();
router.use(authenticate);
router.use((req, res, next) => {
  let guest = req.cookies.guest;
  if (typeof guest !== "string" || !guest.match(/^[a-f0-9]{64}$/)) {
    guest = randomToken();
    res.cookie("guest", guest, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 30 * 86400000,
      path: "/api",
    });
  }
  req.owner = req.user ? `user:${req.user._id}` : `guest:${hash(guest)}`;
  next();
});
const ok = (res: any, data: any, status = 200) =>
  res.status(status).json({ data });
router.get("/health/live", (_req, res) => ok(res, { status: "alive" }));
router.get("/health/ready", async (_req, res) => {
  await mongoose.connection.db!.admin().ping();
  ok(res, { status: "ready" });
});
router.post("/auth/register", async (req, res) =>
  ok(res, await register(registerSchema.parse(req.body), res, req.owner), 201),
);
router.post("/auth/login", async (req, res) =>
  ok(res, await login(credentialsSchema.parse(req.body), res, req.owner)),
);
router.post("/auth/refresh", async (req, res) =>
  ok(res, await refresh(req, res)),
);
router.post("/auth/logout", async (req, res) => {
  const session = await cookieSession(req);
  await Session.updateMany(
    { tokenFamily: session.tokenFamily },
    { $set: { revokedAt: new Date() } },
  );
  res.clearCookie("refresh", cookieOptions);
  res.clearCookie("chronolux_csrf", {
    ...cookieOptions,
    httpOnly: false,
    path: "/",
  });
  ok(res, { message: "Signed out" });
});
router.post("/auth/forgot-password", async (req, res) =>
  ok(
    res,
    await forgot(
      z.object({ email: z.string().email().toLowerCase() }).parse(req.body)
        .email,
    ),
  ),
);
router.post("/auth/reset-password", async (req, res) => {
  const data = z
    .object({
      token: z.string().regex(/^[a-f0-9]{64}$/),
      password: credentialsSchema.shape.password,
    })
    .parse(req.body);
  ok(res, await resetPassword(data.token, data.password));
});
router.get("/me", requireUser, (req, res) => ok(res, publicUser(req.user)));
router.patch("/me", requireUser, async (req, res) => {
  const data = z
    .object({
      name: z.string().trim().min(2).max(100),
      phone: z.string().max(20),
    })
    .parse(req.body);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: data },
    { new: true, runValidators: true },
  );
  ok(res, publicUser(user));
});
router.get("/me/addresses", requireUser, async (req, res) =>
  ok(res, dto(await Address.find({ userId: req.user._id }))),
);
router.post("/me/addresses", requireUser, async (req, res) => {
  const data = addressSchema.parse(req.body);
  await mongoose.connection.transaction(async (session) => {
    if (data.isDefault)
      await Address.updateMany(
        { userId: req.user._id },
        { $set: { isDefault: false } },
        { session },
      );
    const [address] = await Address.create(
      [{ ...data, userId: req.user._id }],
      { session },
    );
    ok(res, dto(address), 201);
  });
});
router.patch("/me/addresses/:id", requireUser, async (req, res) => {
  const data = addressSchema.parse(req.body);
  let result;
  await mongoose.connection.transaction(async (session) => {
    if (data.isDefault)
      await Address.updateMany(
        { userId: req.user._id },
        { $set: { isDefault: false } },
        { session },
      );
    result = await Address.findOneAndUpdate(
      { _id: id.parse(req.params.id), userId: req.user._id },
      { $set: data },
      { new: true, session },
    );
    ensure(result, 404, "NOT_FOUND", "Address not found");
  });
  ok(res, dto(result));
});
router.delete("/me/addresses/:id", requireUser, async (req, res) => {
  const deleted = await Address.deleteOne({
    _id: id.parse(req.params.id),
    userId: req.user._id,
  });
  ensure(deleted.deletedCount, 404, "NOT_FOUND", "Address not found");
  ok(res, { deleted: true });
});
router.post("/me/deletion-request", requireUser, async (req, res) => {
  await Outbox.updateOne(
    { eventKey: `deletion:${req.user._id}` },
    {
      $setOnInsert: {
        eventKey: `deletion:${req.user._id}`,
        type: "PRIVACY",
        payload: { userId: String(req.user._id) },
        state: "REVIEW_REQUIRED",
      },
    },
    { upsert: true },
  );
  await audit(
    String(req.user._id),
    "ACCOUNT_DELETION_REQUESTED",
    String(req.user._id),
  );
  ok(res, {
    message:
      "Deletion request recorded for retention review by the store owner.",
  });
});
const catalogQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  q: z.string().max(100).optional(),
  brand: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  gender: z.string().max(50).optional(),
  movement: z.string().max(80).optional(),
  strap: z.string().max(80).optional(),
  inStock: z.enum(["true", "false"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
  sort: z.enum(["price_asc", "price_desc", "newest", "popularity"]).optional(),
});
router.get("/products", async (req, res) =>
  res.json(await catalog(catalogQuery.parse(req.query))),
);
router.get("/products/:slug", async (req, res) =>
  ok(res, await product(String(req.params.slug))),
);
router.get("/brands", async (_req, res) =>
  ok(res, dto(await Brand.find({ active: true }).sort({ name: 1 }))),
);
router.get("/categories", async (_req, res) =>
  ok(res, dto(await Category.find({ active: true }).sort({ name: 1 }))),
);
router.get("/store", async (_req, res) => ok(res, await settings()));
router.get("/content/:slug", async (req, res) => {
  const content = await Content.findOne({ slug: String(req.params.slug) });
  ensure(content, 404, "NOT_FOUND", "Page not found");
  ok(res, dto(content));
});
router.post("/contact", async (req, res) => {
  const data = z
    .object({
      email: z.string().email(),
      name: z.string().min(2).max(100),
      message: z.string().min(10).max(5000),
      purpose: z.enum(["contact", "newsletter"]).default("contact"),
    })
    .parse(req.body);
  await Outbox.create({
    eventKey: `contact:${randomToken()}`,
    type: "CONTACT",
    payload: data,
    state: "REVIEW_REQUIRED",
  });
  ok(
    res,
    {
      message:
        data.purpose === "newsletter"
          ? "Interest recorded. Demo store newsletters are not yet being sent."
          : "Message recorded for staff review.",
    },
    201,
  );
});
router.get("/cart", async (req, res) => {
  const cart = await Cart.findOne({ owner: req.owner });
  const items = [];
  for (const item of cart?.items ?? []) {
    const v = await Variant.findById(item.variantId);
    const p = v ? await Product.findById(v.productId) : null;
    items.push({
      variantId: String(item.variantId),
      quantity: item.quantity,
      title: p?.title ?? "Unavailable watch",
      slug: p?.slug,
      image: p?.images?.[0],
      attributes: dto(v?.attributes),
      price: v?.price ?? 0,
      available:
        v?.active && p?.status === "ACTIVE" ? v.onHand - v.reserved : 0,
    });
  }
  ok(res, { items });
});
router.post("/cart/items", async (req, res) => {
  const item = itemSchema.parse(req.body);
  const variant = await Variant.findOne({ _id: item.variantId, active: true });
  ensure(
    variant &&
      (await Product.exists({ _id: variant.productId, status: "ACTIVE" })) &&
      variant.onHand - variant.reserved >= item.quantity,
    422,
    "UNAVAILABLE",
    "The selected quantity is unavailable",
  );
  await mongoose.connection.transaction(async (session) => {
    const cart = await Cart.findOne({ owner: req.owner }).session(session);
    const items = (cart?.items ?? []).map((i: any) => ({
      variantId: String(i.variantId),
      quantity: i.quantity,
    }));
    const line = items.find((i: any) => i.variantId === item.variantId);
    if (line) {
      ensure(
        line.quantity + item.quantity <=
          Math.min(20, variant.onHand - variant.reserved),
        422,
        "UNAVAILABLE",
        "The selected quantity is unavailable",
      );
      line.quantity += item.quantity;
    } else items.push(item);
    await Cart.updateOne(
      { owner: req.owner },
      {
        $set: {
          items,
          userId: req.user?._id,
          ...(!req.user
            ? { expiresAt: new Date(Date.now() + 30 * 86400000) }
            : {}),
        },
      },
      { upsert: true, session },
    );
  });
  ok(res, dto(await Cart.findOne({ owner: req.owner })));
});
router.patch("/cart/items/:variantId", async (req, res) => {
  const variantId = id.parse(req.params.variantId);
  const quantity = z.number().int().min(1).max(20).parse(req.body.quantity);
  await Cart.updateOne(
    { owner: req.owner, "items.variantId": variantId },
    { $set: { "items.$.quantity": quantity } },
  );
  ok(res, dto(await Cart.findOne({ owner: req.owner })));
});
router.delete("/cart/items/:variantId", async (req, res) => {
  await Cart.updateOne(
    { owner: req.owner },
    { $pull: { items: { variantId: id.parse(req.params.variantId) } } },
  );
  ok(res, dto(await Cart.findOne({ owner: req.owner })));
});
router.post("/cart/clear", async (req, res) => {
  await Cart.updateOne({ owner: req.owner }, { $set: { items: [] } });
  ok(res, { cleared: true });
});
router.post("/checkout/quote", async (req, res) =>
  ok(res, await getQuote(checkoutSchema.parse(req.body))),
);
router.post("/orders", async (req, res) => {
  const key = z.string().min(16).max(128).parse(req.headers["idempotency-key"]);
  const result = await createOrder(
    checkoutSchema.parse(req.body),
    req.owner,
    req.user ? String(req.user._id) : undefined,
    key,
  );
  ok(res, result.order, result.replayed ? 200 : 201);
});
router.get("/orders", requireUser, async (req, res) => {
  const { page, limit } = pagination(req.query);
  const filter = { userId: req.user._id };
  res.json({
    data: dto(
      await Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    meta: { page, limit, total: await Order.countDocuments(filter) },
  });
});
router.get("/track", async (req, res) => {
  const token = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(req.headers["x-order-token"]);
  const order = await Order.findOne({
    guestTokenHash: hash(token),
    guestTokenExpiresAt: { $gt: new Date() },
  });
  ensure(order, 404, "NOT_FOUND", "Link is invalid or expired");
  ok(res, dto(order));
});
router.get("/orders/:id", async (req, res) =>
  ok(
    res,
    dto(
      await accessibleOrder(
        id.parse(req.params.id),
        req.user ? String(req.user._id) : undefined,
        req.headers["x-order-token"] as string,
      ),
    ),
  ),
);
router.post("/orders/:id/cancel", async (req, res) => {
  const order = await accessibleOrder(
    id.parse(req.params.id),
    req.user ? String(req.user._id) : undefined,
    req.headers["x-order-token"] as string,
  );
  ok(
    res,
    await changeStatus(
      String(order._id),
      "CANCELLED",
      req.user ? String(req.user._id) : "guest",
      undefined,
      true,
    ),
  );
});
router.post("/orders/:id/returns", async (req, res) => {
  const order = await accessibleOrder(
    id.parse(req.params.id),
    req.user ? String(req.user._id) : undefined,
    req.headers["x-order-token"] as string,
  );
  const data = z
    .object({
      items: z
        .array(itemSchema)
        .min(1)
        .refine((v) => new Set(v.map((i) => i.variantId)).size === v.length),
      reason: z.string().trim().min(10).max(2000),
    })
    .parse(req.body);
  ok(
    res,
    await requestReturn(
      String(order._id),
      data.items,
      data.reason,
      req.user ? String(req.user._id) : "guest",
    ),
    201,
  );
});
router.post("/payments/:orderId/session", (_req, _res) => {
  ensure(
    false,
    422,
    "PAYMENT_DISABLED",
    "Online payment is disabled pending provider approval",
  );
});
router.post("/webhooks/:provider", (_req, _res) => {
  ensure(false, 422, "PAYMENT_DISABLED", "Online payment is disabled");
});
router.use("/admin", requireUser, adminRouter);
