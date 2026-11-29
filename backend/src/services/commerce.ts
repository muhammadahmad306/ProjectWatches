import mongoose from "mongoose";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Checkout } from "@chronolux/shared";
import { totals, canTransition } from "@chronolux/shared";
import {
  Product,
  Variant,
  Order,
  Payment,
  CashEvent,
  Coupon,
  Redemption,
  Movement,
  Outbox,
  Return,
  Content,
} from "../models/index.js";
import { env } from "../config/env.js";
import { settings, hash, randomToken, audit, dto } from "./common.js";
import { AppError, ensure } from "../utils/errors.js";
const sign = (data: string) =>
  createHmac("sha256", env.JWT_ACCESS_SECRET).update(data).digest("hex");
export async function quote(input: Checkout, session?: mongoose.ClientSession) {
  const config = await settings(session);
  if (env.NODE_ENV === "production")
    ensure(
      config.policyApproved &&
        (await Content.countDocuments({
          slug: {
            $in: [
              "about",
              "contact",
              "faq",
              "privacy",
              "terms",
              "shipping",
              "warranty",
              "returns",
            ],
          },
          approved: true,
        }).session(session ?? null)) === 8,
      422,
      "STORE_NOT_APPROVED",
      "Store policies must be approved before taking orders",
    );
  const items = [];
  let subtotal = 0;
  for (const item of input.items) {
    const v = await Variant.findOne({
      _id: item.variantId,
      active: true,
    }).session(session ?? null);
    ensure(v, 422, "UNAVAILABLE", "A selected variant is unavailable");
    const p = await Product.findOne({
      _id: v.productId,
      status: "ACTIVE",
    }).session(session ?? null);
    ensure(
      p && v.onHand - v.reserved >= item.quantity,
      409,
      "OUT_OF_STOCK",
      "A selected watch no longer has sufficient stock",
    );
    const snapshot = {
      variantId: v._id,
      productId: p._id,
      sku: v.sku,
      title: p.title,
      attributes: dto(v.attributes),
      quantity: item.quantity,
      unitPrice: v.price,
    };
    items.push(snapshot);
    subtotal += v.price * item.quantity;
  }
  let coupon: any = null,
    discount = 0;
  if (input.couponCode) {
    coupon = await Coupon.findOne({
      code: input.couponCode,
      active: true,
      start: { $lte: new Date() },
      end: { $gt: new Date() },
    }).session(session ?? null);
    ensure(
      coupon && coupon.used < coupon.maxUses && subtotal >= coupon.minSubtotal,
      422,
      "INVALID_COUPON",
      "Coupon is unavailable or minimum subtotal was not met",
    );
    const count = await Redemption.countDocuments({
      couponId: coupon._id,
      identity: hash(input.email),
      state: { $in: ["RESERVED", "CONSUMED"] },
    }).session(session ?? null);
    ensure(
      count < coupon.perCustomerLimit,
      422,
      "COUPON_LIMIT",
      "Coupon usage limit reached",
    );
    const eligible = items
      .filter(
        (i) =>
          !coupon.eligibility.length ||
          coupon.eligibility.some(
            (id: any) => String(id) === String(i.productId),
          ),
      )
      .reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    ensure(
      eligible > 0,
      422,
      "INVALID_COUPON",
      "Coupon does not apply to these watches",
    );
    discount = Math.min(
      eligible,
      coupon.maxDiscount,
      coupon.type === "PERCENT"
        ? Math.floor((eligible * coupon.value) / 100)
        : coupon.value,
    );
  }
  const amounts = totals(subtotal, discount, config.shipping, config.taxBps);
  return {
    items,
    couponId: coupon?._id ?? null,
    ...amounts,
    currency: env.STORE_CURRENCY,
    shippingOptionId: "standard",
    notice: config.policyApproved
      ? ""
      : "Demo shipping and tax settings. Owner approval required before launch.",
  };
}
function fingerprint(input: Checkout, q: any) {
  return hash(
    JSON.stringify({
      items: q.items.map((i: any) => ({
        variantId: String(i.variantId),
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
      address: input.address,
      email: input.email,
      coupon: input.couponCode,
      shipping: q.shipping,
      tax: q.tax,
      discount: q.discount,
      total: q.total,
    }),
  );
}
export async function getQuote(input: Checkout) {
  const q = await quote(input);
  const payload = Buffer.from(
    JSON.stringify({
      hash: fingerprint(input, q),
      expires: Date.now() + 10 * 60000,
    }),
  ).toString("base64url");
  return { ...q, quoteId: `${payload}.${sign(payload)}` };
}
function verifyQuote(input: Checkout, q: any) {
  try {
    const [payload, sig] = input.quoteId?.split(".") ?? [];
    if (
      !payload ||
      !sig ||
      sig.length !== 64 ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(sign(payload)))
    )
      return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.expires > Date.now() && data.hash === fingerprint(input, q);
  } catch {
    return false;
  }
}
export async function createOrder(
  input: Checkout,
  owner: string,
  userId: string | undefined,
  key: string,
) {
  const payloadHash = hash(JSON.stringify(input));
  const existing = await Order.findOne({ owner, idempotencyKey: key });
  if (existing) {
    ensure(
      existing.payloadHash === payloadHash,
      409,
      "IDEMPOTENCY_CONFLICT",
      "This key was already used for a different request",
    );
    return { order: dto(existing), replayed: true };
  }
  let result: any;
  try {
    await mongoose.connection.transaction(async (session) => {
      const previous = await Order.findOne({
        owner,
        idempotencyKey: key,
      }).session(session);
      if (previous) {
        ensure(
          previous.payloadHash === payloadHash,
          409,
          "IDEMPOTENCY_CONFLICT",
          "This key was already used for a different request",
        );
        result = { order: dto(previous), replayed: true };
        return;
      }
      const q = await quote(input, session);
      if (!verifyQuote(input, q))
        throw new AppError(
          409,
          "QUOTE_CHANGED",
          "Please review a fresh quote before placing the order",
          await getQuote(input),
        );
      for (const item of input.items) {
        const reserved = await Variant.updateOne(
          {
            _id: item.variantId,
            active: true,
            $expr: {
              $gte: [{ $subtract: ["$onHand", "$reserved"] }, item.quantity],
            },
          },
          { $inc: { reserved: item.quantity } },
          { session },
        );
        ensure(
          reserved.modifiedCount === 1,
          409,
          "OUT_OF_STOCK",
          "This watch just sold out",
        );
      }
      const token = randomToken();
      const [order] = await Order.create(
        [
          {
            orderNumber: `CL-${Date.now().toString(36).toUpperCase()}-${randomToken().slice(0, 6).toUpperCase()}`,
            owner,
            userId,
            guestContact: input.email,
            address: input.address,
            items: q.items,
            subtotal: q.subtotal,
            discount: q.discount,
            shipping: q.shipping,
            tax: q.tax,
            total: q.total,
            currency: q.currency,
            fulfillmentStatus: "CONFIRMED",
            paymentStatus: "UNPAID",
            couponId: q.couponId,
            statusHistory: [
              { status: "CONFIRMED", at: new Date(), actor: userId ?? "guest" },
            ],
            idempotencyKey: key,
            payloadHash,
            guestTokenHash: hash(token),
            guestTokenExpiresAt: new Date(Date.now() + 30 * 86400000),
          },
        ],
        { session },
      );
      if (q.couponId) {
        const coupon = await Coupon.findOneAndUpdate(
          { _id: q.couponId, $expr: { $lt: ["$used", "$maxUses"] } },
          { $inc: { used: 1 } },
          { session },
        );
        ensure(coupon, 422, "COUPON_LIMIT", "Coupon usage limit reached");
        await Redemption.create(
          [
            {
              couponId: q.couponId,
              orderId: order._id,
              identity: hash(input.email),
              state: "CONSUMED",
            },
          ],
          { session },
        );
      }
      for (const item of input.items)
        await Movement.create(
          [
            {
              variantId: item.variantId,
              orderId: order._id,
              deltaOnHand: 0,
              deltaReserved: item.quantity,
              reason: "Order reservation",
              actorId: userId ?? "guest",
            },
          ],
          { session },
        );
      await Payment.create(
        [
          {
            orderId: order._id,
            method: "COD",
            amount: q.total,
            currency: q.currency,
            status: "UNPAID",
            refundAmount: 0,
          },
        ],
        { session },
      );
      await audit(
        userId ?? "guest",
        "ORDER_CREATED",
        String(order._id),
        session,
      );
      await Outbox.create(
        [
          {
            eventKey: `order:${order._id}:CONFIRMED`,
            type: "ORDER",
            payload: {
              to: input.email,
              orderNumber: order.orderNumber,
              status: "CONFIRMED",
              url: `${env.WEB_ORIGIN}/track#token=${token}`,
            },
          },
        ],
        { session },
      );
      result = { order: dto(order), replayed: false };
    });
  } catch (error: any) {
    if (error.code === 11000) {
      const order = await Order.findOne({ owner, idempotencyKey: key });
      if (order) {
        ensure(
          order.payloadHash === payloadHash,
          409,
          "IDEMPOTENCY_CONFLICT",
          "This key was already used",
        );
        return { order: dto(order), replayed: true };
      }
    }
    throw error;
  }
  return result;
}
export async function accessibleOrder(
  id: string,
  userId?: string,
  token?: string,
) {
  const filter: any = { _id: id };
  if (userId) filter.userId = userId;
  else {
    ensure(
      token && /^[a-f0-9]{64}$/.test(token),
      401,
      "UNAUTHENTICATED",
      "Use your secure order email link",
    );
    filter.guestTokenHash = hash(token);
    filter.guestTokenExpiresAt = { $gt: new Date() };
  }
  const order = await Order.findOne(filter);
  ensure(order, 404, "NOT_FOUND", "Order not found");
  return order;
}
export async function changeStatus(
  id: string,
  to: string,
  actor: string,
  tracking?: string,
  customer = false,
) {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findById(id).session(session);
    ensure(order, 404, "NOT_FOUND", "Order not found");
    ensure(
      canTransition(order.fulfillmentStatus, to),
      422,
      "INVALID_TRANSITION",
      "This order cannot move to the requested status",
    );
    if (customer)
      ensure(
        to === "CANCELLED" &&
          ["CONFIRMED", "PACKING"].includes(order.fulfillmentStatus),
        422,
        "CANNOT_CANCEL",
        "Contact the store about this shipment",
      );
    if (to === "SHIPPED")
      ensure(
        tracking?.trim(),
        422,
        "TRACKING_REQUIRED",
        "Tracking reference is required",
      );
    if (to === "SHIPPED" || to === "CANCELLED") {
      for (const item of order.items) {
        const reserve = item.quantity;
        const update =
          to === "SHIPPED"
            ? { onHand: -reserve, reserved: -reserve }
            : { reserved: -reserve };
        const updated = await Variant.updateOne(
          { _id: item.variantId, reserved: { $gte: reserve } },
          { $inc: update },
          { session },
        );
        ensure(
          updated.modifiedCount === 1,
          409,
          "STOCK_CONFLICT",
          "Inventory requires reconciliation",
        );
        await Movement.create(
          [
            {
              variantId: item.variantId,
              orderId: order._id,
              deltaOnHand: to === "SHIPPED" ? -reserve : 0,
              deltaReserved: -reserve,
              reason: to,
              actorId: actor,
            },
          ],
          { session },
        );
      }
    }
    if (to === "CANCELLED" && order.couponId) {
      const red = await Redemption.updateOne(
        { orderId: order._id, state: "CONSUMED" },
        { $set: { state: "RELEASED" } },
        { session },
      );
      if (red.modifiedCount)
        await Coupon.updateOne(
          { _id: order.couponId },
          { $inc: { used: -1 } },
          { session },
        );
    }
    order.fulfillmentStatus = to;
    if (tracking) order.tracking = tracking;
    order.statusHistory.push({ status: to, at: new Date(), actor });
    await order.save({ session });
    await audit(actor, `ORDER_${to}`, id, session);
    await Outbox.create(
      [
        {
          eventKey: `order:${id}:${to}`,
          type: "ORDER",
          payload: {
            to: order.guestContact,
            orderNumber: order.orderNumber,
            status: to,
          },
        },
      ],
      { session },
    );
    return dto(order);
  });
}
export async function adjustStock(
  id: string,
  delta: number,
  reason: string,
  actor: string,
) {
  return mongoose.connection.transaction(async (session) => {
    const v = await Variant.findOneAndUpdate(
      { _id: id, $expr: { $gte: [{ $add: ["$onHand", delta] }, "$reserved"] } },
      { $inc: { onHand: delta } },
      { new: true, session },
    );
    ensure(
      v,
      422,
      "INVALID_STOCK",
      "Adjustment would reduce stock below reservations",
    );
    await Movement.create(
      [
        {
          variantId: id,
          deltaOnHand: delta,
          deltaReserved: 0,
          reason,
          actorId: actor,
        },
      ],
      { session },
    );
    await audit(actor, "STOCK_ADJUSTED", id, session, { delta, reason });
    return dto(v);
  });
}
export async function requestReturn(
  orderId: string,
  items: { variantId: string; quantity: number }[],
  reason: string,
  actor: string,
) {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findById(orderId).session(session);
    ensure(
      order?.fulfillmentStatus === "DELIVERED",
      422,
      "NOT_DELIVERED",
      "Only delivered orders can be returned",
    );
    await Order.updateOne(
      { _id: orderId },
      { $inc: { returnRevision: 1 } },
      { session },
    );
    const existing = await Return.find({
      orderId,
      status: { $ne: "REJECTED" },
    }).session(session);
    for (const item of items) {
      const line = order.items.find(
        (x: any) => String(x.variantId) === item.variantId,
      );
      const used = existing
        .flatMap((x) => x.items)
        .filter((x: any) => String(x.variantId) === item.variantId)
        .reduce((s: number, x: any) => s + x.quantity, 0);
      ensure(
        line && item.quantity + used <= line.quantity,
        422,
        "RETURN_LIMIT",
        "Return quantity exceeds available delivered quantity",
      );
    }
    const [ret] = await Return.create(
      [{ orderId, items, reason, status: "REQUESTED", refundAmount: 0 }],
      { session },
    );
    await audit(actor, "RETURN_REQUESTED", String(ret._id), session);
    return dto(ret);
  });
}
export async function resolveReturn(id: string, input: any, actor: string) {
  return mongoose.connection.transaction(async (session) => {
    const ret = await Return.findById(id).session(session);
    ensure(ret, 404, "NOT_FOUND", "Return not found");
    const next: Record<string, string[]> = {
      REQUESTED: ["APPROVED", "REJECTED"],
      APPROVED: ["RECEIVED"],
      RECEIVED: ["RESOLVED"],
    };
    ensure(
      next[ret.status]?.includes(input.status),
      422,
      "INVALID_TRANSITION",
      "Invalid return transition",
    );
    if (input.status === "RECEIVED") {
      ensure(
        input.inspected === true,
        422,
        "INSPECTION_REQUIRED",
        "Confirm inspection before restocking",
      );
      for (const item of ret.items) {
        await Variant.updateOne(
          { _id: item.variantId },
          { $inc: { onHand: item.quantity } },
          { session },
        );
        await Movement.create(
          [
            {
              variantId: item.variantId,
              orderId: ret.orderId,
              deltaOnHand: item.quantity,
              deltaReserved: 0,
              reason: "Inspected return",
              actorId: actor,
            },
          ],
          { session },
        );
      }
    }
    if (input.status === "RESOLVED" && input.refundAmount > 0) {
      ensure(
        input.refundReference,
        422,
        "REFERENCE_REQUIRED",
        "Manual refund reference is required",
      );
      const payment = await Payment.findOneAndUpdate(
        {
          orderId: ret.orderId,
          status: { $in: ["PAID", "PARTIALLY_REFUNDED"] },
          $expr: {
            $lte: [{ $add: ["$refundAmount", input.refundAmount] }, "$amount"],
          },
        },
        { $inc: { refundAmount: input.refundAmount } },
        { new: true, session },
      );
      ensure(payment, 422, "REFUND_LIMIT", "Refund exceeds collected amount");
      payment.status =
        payment.refundAmount === payment.amount
          ? "REFUNDED"
          : "PARTIALLY_REFUNDED";
      await payment.save({ session });
      await Order.updateOne(
        { _id: ret.orderId },
        { $set: { paymentStatus: payment.status } },
        { session },
      );
      await CashEvent.create(
        [
          {
            orderId: ret.orderId,
            amount: -input.refundAmount,
            kind: "REFUND",
            reference: input.refundReference,
          },
        ],
        { session },
      );
      ret.refundAmount = input.refundAmount;
      ret.refundReference = input.refundReference;
    }
    ret.status = input.status;
    ret.resolution = input.resolution;
    await ret.save({ session });
    await audit(actor, `RETURN_${input.status}`, id, session);
    return dto(ret);
  });
}
export async function confirmCollection(id: string, actor: string) {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findOne({
      _id: id,
      fulfillmentStatus: "DELIVERED",
      paymentStatus: "UNPAID",
    }).session(session);
    ensure(
      order,
      422,
      "COLLECTION_INVALID",
      "Only delivered unpaid COD orders can be collected",
    );
    await Payment.updateOne(
      { orderId: id, status: "UNPAID" },
      { $set: { status: "PAID" } },
      { session },
    );
    await CashEvent.create(
      [{ orderId: id, amount: order.total, kind: "COLLECTION" }],
      { session },
    );
    order.paymentStatus = "PAID";
    await order.save({ session });
    await audit(actor, "COD_COLLECTION_CONFIRMED", id, session);
    return dto(order);
  });
}
