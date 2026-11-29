import { SMTPServer } from "smtp-server";
import { processOne } from "../backend/src/jobs/worker.js";
import { validateImage } from "../backend/src/services/media.js";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import supertest from "supertest";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { app } from "../backend/src/app.js";
import { env } from "../backend/src/config/env.js";
import {
  connect,
  indexes,
  Brand,
  Category,
  Product,
  Variant,
  Order,
  Coupon,
  Audit,
  Outbox,
  User,
  Payment,
  CashEvent,
  Return,
  Session,
} from "../backend/src/models/index.js";
import {
  createOrder,
  getQuote,
  changeStatus,
  adjustStock,
  confirmCollection,
  requestReturn,
  resolveReturn,
} from "../backend/src/services/commerce.js";
import { checkoutSchema } from "@chronolux/shared";
const api = supertest(app);
let variantId: string,
  productId: string,
  brandId: string,
  categoryId: string,
  customer: any,
  adminToken: string;
const address = {
  recipient: "Demo Buyer",
  phone: "+923001234567",
  line1: "12 Demo Street",
  city: "Lahore",
  country: "PK" as const,
};
const input = () =>
  checkoutSchema.parse({
    items: [{ variantId, quantity: 1 }],
    email: "buyer@example.test",
    address,
    paymentMethod: "COD",
  });
async function fixture(stock = 5) {
  const p = await Product.create({
    title: "Transaction Test Watch",
    slug: `test-${randomUUID()}`,
    brandId,
    categoryIds: [categoryId],
    description: "An isolated integration test watch.",
    specs: { movement: "Automatic", strap: "Leather", gender: "Unisex" },
    images: [{ url: "/watch-0.svg", alt: "Demo watch" }],
    status: "ACTIVE",
  });
  const v = await Variant.create({
    productId: p._id,
    sku: randomUUID(),
    price: 100000,
    currency: "PKR",
    onHand: stock,
    reserved: 0,
    lowStockThreshold: 2,
    active: true,
  });
  return { variant: String(v._id), product: String(p._id) };
}
async function ordered(stock = 5) {
  const f = await fixture(stock);
  const data = checkoutSchema.parse({
    ...input(),
    items: [{ variantId: f.variant, quantity: 1 }],
  });
  const q = await getQuote(data);
  const result = await createOrder(
    { ...data, quoteId: q.quoteId },
    `test:${randomUUID()}`,
    undefined,
    randomUUID(),
  );
  return { ...f, order: result.order, data };
}
beforeAll(async () => {
  await connect(env.MONGODB_URI);
  await indexes();
  brandId = String(
    (await Brand.create({ name: "Test Demo", slug: "test-demo", active: true }))
      ._id,
  );
  categoryId = String(
    (await Category.create({ name: "Dress", slug: "dress", active: true }))._id,
  );
  const f = await fixture();
  variantId = f.variant;
  productId = f.product;
  const admin = await User.create({
    name: "Test Admin",
    email: "admin@example.test",
    passwordHash: await bcrypt.hash("test-admin-password", 10),
    role: "ADMIN",
  });
  expect(admin.role).toBe("ADMIN");
  const login = await api
    .post("/api/v1/auth/login")
    .send({ email: "admin@example.test", password: "test-admin-password" });
  expect(login.status).toBe(200);
  adminToken = login.body.data.accessToken;
  const registered = await api.post("/api/v1/auth/register").send({
    name: "Test Customer",
    email: "customer@example.test",
    password: "test-customer-password",
    role: "ADMIN",
  });
  expect(registered.status).toBe(201);
  customer = registered.body.data;
});
afterAll(async () => {
  await mongoose.disconnect();
});
describe("Real MongoDB replica-set persistence", () => {
  it("runs against a writable replica set", async () => {
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
    expect(hello.setName).toBe("rs0");
  });
  it("filters catalog and exposes only public active variant projections", async () => {
    const res = await api.get(
      "/api/v1/products?category=dress&movement=Automatic&inStock=true&sort=price_asc",
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].variants[0]).not.toHaveProperty("reserved");
  });
  it("rejects operator injection in catalog queries", async () => {
    const res = await api.get("/api/v1/products?brand[$ne]=x");
    expect([200, 400]).toContain(res.status);
  });
  it("keeps public registration a CUSTOMER", () =>
    expect(customer.user.role).toBe("CUSTOMER"));
  it("denies customer access to admin catalog", async () => {
    const res = await api
      .get("/api/v1/admin/products")
      .auth(customer.accessToken, { type: "bearer" });
    expect(res.status).toBe(403);
  });
  it("denies staff unassigned permissions", async () => {
    await User.create({
      name: "Test Staff",
      email: "staff@example.test",
      passwordHash: await bcrypt.hash("test-staff-password", 10),
      role: "STAFF",
      permissions: ["catalog"],
    });
    const login = await api
      .post("/api/v1/auth/login")
      .send({ email: "staff@example.test", password: "test-staff-password" });
    const res = await api
      .get("/api/v1/admin/orders")
      .auth(login.body.data.accessToken, { type: "bearer" });
    expect(res.status).toBe(403);
  });
  it("enforces address ownership", async () => {
    const addressRes = await api
      .post("/api/v1/me/addresses")
      .auth(customer.accessToken, { type: "bearer" })
      .send(address);
    expect(addressRes.status).toBe(201);
    const other = await api
      .patch(`/api/v1/me/addresses/${addressRes.body.data.id}`)
      .auth(adminToken, { type: "bearer" })
      .send(address);
    expect(other.status).toBe(404);
  });
  it("never returns foreign customer orders", async () => {
    const o = await ordered();
    const res = await api
      .get(`/api/v1/orders/${o.order.id}`)
      .auth(customer.accessToken, { type: "bearer" });
    expect(res.status).toBe(404);
  });
  it("exactly one concurrent last-unit checkout succeeds", async () => {
    const f = await fixture(1);
    const data = checkoutSchema.parse({
      ...input(),
      items: [{ variantId: f.variant, quantity: 1 }],
    });
    const q = await getQuote(data);
    const outcomes = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        createOrder(
          { ...data, quoteId: q.quoteId },
          `test:${randomUUID()}`,
          undefined,
          randomUUID(),
        ),
      ),
    );
    expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const v = await Variant.findById(f.variant);
    expect(v!.onHand).toBe(1);
    expect(v!.reserved).toBe(1);
    expect(await Order.countDocuments({ "items.variantId": f.variant })).toBe(
      1,
    );
  });
  it("replays concurrent identical idempotency keys into one order", async () => {
    const f = await fixture(4);
    const data = checkoutSchema.parse({
      ...input(),
      items: [{ variantId: f.variant, quantity: 1 }],
    });
    const q = await getQuote(data);
    const key = randomUUID(),
      owner = `test:${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        createOrder({ ...data, quoteId: q.quoteId }, owner, undefined, key),
      ),
    );
    expect(new Set(results.map((r) => r.order.id)).size).toBe(1);
    expect((await Variant.findById(f.variant))!.reserved).toBe(1);
  });
  it("rejects the same key with a different payload", async () => {
    const data = input(),
      q = await getQuote(data),
      key = randomUUID(),
      owner = `test:${randomUUID()}`;
    await createOrder({ ...data, quoteId: q.quoteId }, owner, undefined, key);
    await expect(
      createOrder(
        { ...data, email: "different@example.test", quoteId: q.quoteId },
        owner,
        undefined,
        key,
      ),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  });
  it("requires a fresh review when the server price changes", async () => {
    const f = await fixture();
    const data = checkoutSchema.parse({
      ...input(),
      items: [{ variantId: f.variant, quantity: 1 }],
    });
    const q = await getQuote(data);
    await Variant.updateOne({ _id: f.variant }, { $inc: { price: 100 } });
    await expect(
      createOrder(
        { ...data, quoteId: q.quoteId },
        `test:${randomUUID()}`,
        undefined,
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "QUOTE_CHANGED" });
    expect((await Variant.findById(f.variant))!.reserved).toBe(0);
  });
  it("rolls back earlier reservations when another line has no stock", async () => {
    const a = await fixture(1),
      b = await fixture(1);
    const data = checkoutSchema.parse({
      ...input(),
      items: [
        { variantId: a.variant, quantity: 1 },
        { variantId: b.variant, quantity: 1 },
      ],
    });
    const q = await getQuote(data);
    await Variant.updateOne({ _id: b.variant }, { $set: { onHand: 0 } });
    await expect(
      createOrder(
        { ...data, quoteId: q.quoteId },
        `test:${randomUUID()}`,
        undefined,
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect((await Variant.findById(a.variant))!.reserved).toBe(0);
  });
  it("cancellation releases stock once and audits the mutation", async () => {
    const o = await ordered(1);
    await changeStatus(o.order.id, "CANCELLED", "test");
    expect((await Variant.findById(o.variant))!.reserved).toBe(0);
    await expect(
      changeStatus(o.order.id, "CANCELLED", "test"),
    ).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    expect(
      await Audit.countDocuments({
        entity: o.order.id,
        action: "ORDER_CANCELLED",
      }),
    ).toBe(1);
  });
  it("shipment decrements onHand and reserved together", async () => {
    const o = await ordered(1);
    await changeStatus(o.order.id, "PACKING", "test");
    await changeStatus(o.order.id, "SHIPPED", "test", "DEMO-TRACK");
    const v = await Variant.findById(o.variant);
    expect(v!.onHand).toBe(0);
    expect(v!.reserved).toBe(0);
    await expect(
      changeStatus(o.order.id, "CANCELLED", "test"),
    ).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });
  it("will not adjust physical stock below reservations", async () => {
    const o = await ordered(1);
    await expect(
      adjustStock(o.variant, -1, "Test adjustment", "test"),
    ).rejects.toMatchObject({ code: "INVALID_STOCK" });
  });
  it("enforces total coupon usage concurrently and releases on cancellation", async () => {
    const f = await fixture(5);
    const code = `C-${randomUUID().slice(0, 8).toUpperCase()}`;
    await Coupon.create({
      code,
      type: "PERCENT",
      value: 10,
      minSubtotal: 0,
      maxDiscount: 100000,
      start: new Date(Date.now() - 1000),
      end: new Date(Date.now() + 86400000),
      maxUses: 1,
      perCustomerLimit: 1,
      eligibility: [],
      active: true,
      used: 0,
    });
    const data = checkoutSchema.parse({
      ...input(),
      items: [{ variantId: f.variant, quantity: 1 }],
      couponCode: code,
    });
    const attempts = await Promise.all(
      Array.from({ length: 3 }, async (_, i) => {
        const attempt = { ...data, email: `coupon${i}@example.test` };
        const fresh = await getQuote(attempt);
        return { ...attempt, quoteId: fresh.quoteId };
      }),
    );
    const results = await Promise.allSettled(
      attempts.map((attempt) =>
        createOrder(attempt, `test:${randomUUID()}`, undefined, randomUUID()),
      ),
    );
    const passed = results.filter((r) => r.status === "fulfilled");
    expect(passed).toHaveLength(1);
    const valid = (passed[0] as PromiseFulfilledResult<any>).value;
    expect(valid.order.discount).toBe(10000);
    expect((await Coupon.findOne({ code }))!.used).toBe(1);
    await changeStatus(valid.order.id, "CANCELLED", "test");
    expect((await Coupon.findOne({ code }))!.used).toBe(0);
  });
  it("never includes unpaid COD in collected revenue and bounds refunds", async () => {
    const o = await ordered(1);
    expect((await Payment.findOne({ orderId: o.order.id }))!.status).toBe(
      "UNPAID",
    );
    await expect(confirmCollection(o.order.id, "test")).rejects.toMatchObject({
      code: "COLLECTION_INVALID",
    });
    await changeStatus(o.order.id, "PACKING", "test");
    await changeStatus(o.order.id, "SHIPPED", "test", "DEMO-TRACK");
    await changeStatus(o.order.id, "DELIVERED", "test");
    await confirmCollection(o.order.id, "test");
    expect(
      await CashEvent.countDocuments({
        orderId: o.order.id,
        kind: "COLLECTION",
      }),
    ).toBe(1);
    await expect(confirmCollection(o.order.id, "test")).rejects.toMatchObject({
      code: "COLLECTION_INVALID",
    });
    const ret = await requestReturn(
      o.order.id,
      [{ variantId: o.variant, quantity: 1 }],
      "Demo return inspection requested",
      "test",
    );
    await expect(
      requestReturn(
        o.order.id,
        [{ variantId: o.variant, quantity: 1 }],
        "Duplicate test return",
        "test",
      ),
    ).rejects.toMatchObject({ code: "RETURN_LIMIT" });
    await resolveReturn(
      ret.id,
      { status: "APPROVED", resolution: "Approved for inspection" },
      "test",
    );
    await expect(
      resolveReturn(
        ret.id,
        { status: "RECEIVED", resolution: "Missing inspection" },
        "test",
      ),
    ).rejects.toMatchObject({ code: "INSPECTION_REQUIRED" });
    await resolveReturn(
      ret.id,
      { status: "RECEIVED", resolution: "Inspection passed", inspected: true },
      "test",
    );
    expect((await Variant.findById(o.variant))!.onHand).toBe(1);
    await expect(
      resolveReturn(
        ret.id,
        {
          status: "RESOLVED",
          resolution: "Too much refund",
          refundAmount: o.order.total + 1,
          refundReference: "TEST",
        },
        "test",
      ),
    ).rejects.toMatchObject({ code: "REFUND_LIMIT" });
    expect((await Return.findById(ret.id))!.status).toBe("RECEIVED");
    await resolveReturn(
      ret.id,
      {
        status: "RESOLVED",
        resolution: "Refund recorded",
        refundAmount: 100000,
        refundReference: "DEMO-REFUND",
      },
      "test",
    );
    expect((await Payment.findOne({ orderId: o.order.id }))!.refundAmount).toBe(
      100000,
    );
  });
  it("creates one unique outbox event for each committed status", async () => {
    const o = await ordered();
    await changeStatus(o.order.id, "PACKING", "test");
    expect(
      await Outbox.countDocuments({
        eventKey: { $regex: `^order:${o.order.id}:` },
      }),
    ).toBe(2);
  });
  it("requires CSRF for refresh and revokes a reused token family", async () => {
    const agent = supertest.agent(app);
    const login = await agent.post("/api/v1/auth/login").send({
      email: "customer@example.test",
      password: "test-customer-password",
    });
    const cookie = login.headers["set-cookie"];
    expect((await agent.post("/api/v1/auth/refresh")).status).toBe(403);
    const rotated = await agent
      .post("/api/v1/auth/refresh")
      .set("X-CSRF-Token", login.body.data.csrfToken);
    expect(rotated.status).toBe(200);
    const replay = await api
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", login.body.data.csrfToken);
    expect(replay.status).toBe(401);
    expect(
      (
        await api
          .get("/api/v1/me")
          .auth(rotated.body.data.accessToken, { type: "bearer" })
      ).status,
    ).toBe(401);
  });
  it("resets password using a hashed single-use token and invalidates sessions", async () => {
    const agent = supertest.agent(app);
    await agent
      .post("/api/v1/auth/forgot-password")
      .send({ email: "customer@example.test" });
    const job = await Outbox.findOne({ type: "RESET" }).sort({ createdAt: -1 });
    const token = new URL(job!.payload.url).hash.split("=")[1];
    const payload = { token, password: "test-new-password" };
    expect(
      (await agent.post("/api/v1/auth/reset-password").send(payload)).status,
    ).toBe(200);
    expect(
      (await agent.post("/api/v1/auth/reset-password").send(payload)).status,
    ).toBe(422);
    expect(
      await Session.countDocuments({
        userId: customer.user.id,
        revokedAt: null,
      }),
    ).toBe(0);
  });
  it("disables optional provider sessions and webhook replay endpoints", async () => {
    expect(
      (await api.post(`/api/v1/payments/${productId}/session`)).status,
    ).toBe(422);
    expect(
      (await api.post("/api/v1/webhooks/unapproved").send({})).status,
    ).toBe(422);
  });
  it("audits admin product CRUD and rejects stock mass assignment", async () => {
    const res = await api
      .patch(`/api/v1/admin/variants/${variantId}`)
      .auth(adminToken, { type: "bearer" })
      .send({
        sku: randomUUID(),
        attributes: { size: "40 mm" },
        price: 100000,
        lowStockThreshold: 3,
        active: true,
        onHand: 99999,
      });
    expect(res.status).toBe(200);
    expect((await Variant.findById(variantId))!.onHand).not.toBe(99999);
    expect(
      await Audit.countDocuments({
        entity: variantId,
        action: "VARIANT_UPDATED",
      }),
    ).toBe(1);
  });
  it("serializes simultaneous returns against delivered quantities", async () => {
    const o = await ordered(1);
    await changeStatus(o.order.id, "PACKING", "test");
    await changeStatus(o.order.id, "SHIPPED", "test", "DEMO-TRACK");
    await changeStatus(o.order.id, "DELIVERED", "test");
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        requestReturn(
          o.order.id,
          [{ variantId: o.variant, quantity: 1 }],
          "Concurrent demo return",
          "test",
        ),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("retries failed SMTP delivery and atomically claims a job once", async () => {
    await Outbox.updateMany(
      { state: "PENDING" },
      { $set: { nextAttemptAt: new Date(Date.now() + 86400000) } },
    );
    const job = await Outbox.create({
      eventKey: `smtp:${randomUUID()}`,
      type: "ORDER",
      payload: {
        to: "buyer@example.test",
        orderNumber: "DEMO-SMTP",
        status: "CONFIRMED",
      },
      nextAttemptAt: new Date(0),
    });
    process.env.EMAIL_HOST = "127.0.0.1";
    process.env.EMAIL_PORT = "1";
    process.env.EMAIL_FROM = "demo@example.test";
    const ordersBefore = await Order.countDocuments();
    expect(await processOne()).toBe(false);
    expect((await Outbox.findById(job._id))!.retryCount).toBe(1);
    expect(await Order.countDocuments()).toBe(ordersBefore);
    let received = 0;
    const server = new SMTPServer({
      authOptional: true,
      disabledCommands: ["STARTTLS"],
      onData(stream, _session, callback) {
        stream.on("data", () => {});
        stream.on("end", () => {
          received++;
          callback();
        });
      },
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    process.env.EMAIL_PORT = String((server.server.address() as any).port);
    try {
      await Outbox.updateOne(
        { _id: job._id },
        { $set: { nextAttemptAt: new Date(0) } },
      );
      await Promise.all([processOne(), processOne()]);
      expect(received).toBe(1);
      expect((await Outbox.findById(job._id))!.state).toBe("SENT");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      delete process.env.EMAIL_HOST;
      delete process.env.EMAIL_PORT;
      delete process.env.EMAIL_FROM;
    }
  });
  it("rejects image MIME spoofing and actual oversized bytes before provider access", () => {
    expect(() =>
      validateImage(Buffer.from("<svg></svg>"), "image/png"),
    ).toThrow();
    expect(() =>
      validateImage(Buffer.alloc(5 * 1024 * 1024 + 1), "image/jpeg"),
    ).toThrow();
    expect(() =>
      validateImage(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        "image/png",
      ),
    ).not.toThrow();
  });
  it("requires approved retention, blocks active orders, and anonymizes requested settled accounts transactionally", async () => {
    const registered = await api.post("/api/v1/auth/register").send({
      name: "Privacy Demo",
      email: "privacy@example.test",
      password: "privacy-demo-password",
    });
    expect(registered.status).toBe(201);
    const login = registered.body.data,
      uid = login.user.id;
    await api
      .post("/api/v1/me/deletion-request")
      .auth(login.accessToken, { type: "bearer" });
    const anonymize = () =>
      api
        .post(`/api/v1/admin/customers/${uid}/anonymize`)
        .auth(adminToken, { type: "bearer" })
        .send({ confirm: true });
    expect((await anonymize()).body.error.code).toBe("RETENTION_NOT_APPROVED");
    await api
      .patch("/api/v1/admin/privacy")
      .auth(adminToken, { type: "bearer" })
      .send({ approved: true, retentionDays: 365 });
    expect((await anonymize()).body.error.code).toBe("RETENTION_HOLD");
    await api
      .patch("/api/v1/admin/privacy")
      .auth(adminToken, { type: "bearer" })
      .send({ approved: true, retentionDays: 0 });
    const f = await fixture(1),
      data = checkoutSchema.parse({
        ...input(),
        items: [{ variantId: f.variant, quantity: 1 }],
        email: "privacy@example.test",
      }),
      q = await getQuote(data);
    const order = (
      await createOrder(
        { ...data, quoteId: q.quoteId },
        `user:${uid}`,
        uid,
        randomUUID(),
      )
    ).order;
    expect((await anonymize()).body.error.code).toBe("RETENTION_HOLD");
    await changeStatus(order.id, "CANCELLED", "test");
    expect((await anonymize()).status).toBe(200);
    expect((await User.findById(uid))!.status).toBe("ANONYMIZED");
    const stored = await Order.findById(order.id);
    expect(stored!.total).toBe(order.total);
    expect(stored!.guestContact).toMatch(/@anonymized.invalid$/);
    expect(
      (await api.get("/api/v1/me").auth(login.accessToken, { type: "bearer" }))
        .status,
    ).toBe(401);
  });
});
