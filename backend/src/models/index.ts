import mongoose, { Schema } from "mongoose";
const ref = (name: string, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: name,
  required,
});
const money = {
  type: Number,
  min: 0,
  validate: Number.isInteger,
  required: true,
};
const text = (required = false) => ({ type: String, required });
function model(
  name: string,
  definition: Record<string, any>,
  indexes: [Record<string, any>, Record<string, any>?][] = [],
) {
  const schema = new Schema<any>(definition, {
    timestamps: true,
    strict: "throw",
  });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model<any>(name, schema);
}
export const User = model("User", {
  email: { type: String, unique: true, required: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  name: text(true),
  phone: String,
  role: {
    type: String,
    enum: ["CUSTOMER", "STAFF", "ADMIN"],
    default: "CUSTOMER",
  },
  permissions: [String],
  status: {
    type: String,
    enum: ["ACTIVE", "DISABLED", "ANONYMIZED"],
    default: "ACTIVE",
  },
  emailVerifiedAt: Date,
});
export const Session = model(
  "Session",
  {
    userId: ref("User"),
    refreshTokenHash: { type: String, unique: true },
    csrfHash: String,
    tokenFamily: String,
    expiresAt: Date,
    revokedAt: Date,
  },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
);
export const Reset = model(
  "Reset",
  {
    userId: ref("User"),
    hash: { type: String, unique: true },
    expiresAt: Date,
    usedAt: Date,
  },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
);
export const Address = model(
  "Address",
  {
    userId: ref("User"),
    recipient: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    region: String,
    postalCode: String,
    country: String,
    isDefault: Boolean,
  },
  [[{ userId: 1 }]],
);
const taxonomy = {
  name: text(true),
  slug: { type: String, unique: true, required: true },
  description: String,
  active: { type: Boolean, default: true },
  parentId: Schema.Types.ObjectId,
};
export const Brand = model("Brand", taxonomy);
export const Category = model("Category", taxonomy);
export const Product = model(
  "Product",
  {
    title: text(true),
    slug: { type: String, unique: true, required: true },
    brandId: ref("Brand"),
    categoryIds: [ref("Category")],
    description: String,
    specs: {
      movement: String,
      caseSize: String,
      material: String,
      dial: String,
      strap: String,
      waterResistance: String,
      gender: String,
    },
    warranty: String,
    images: [{ url: String, alt: String }],
    status: {
      type: String,
      enum: ["DRAFT", "ACTIVE", "ARCHIVED"],
      default: "DRAFT",
    },
    seo: { title: String, description: String },
    featured: Boolean,
    popularity: { type: Number, default: 0 },
  },
  [
    [{ title: "text", description: "text", "specs.movement": "text" }],
    [{ status: 1, categoryIds: 1, brandId: 1 }],
  ],
);
export const Variant = model(
  "Variant",
  {
    productId: ref("Product"),
    sku: { type: String, unique: true, required: true },
    attributes: { type: Map, of: String },
    price: money,
    currency: { type: String, default: "PKR" },
    onHand: { ...money, default: 0 },
    reserved: { ...money, default: 0 },
    lowStockThreshold: { ...money, default: 3 },
    active: { type: Boolean, default: true },
  },
  [[{ productId: 1 }]],
);
export const Cart = model(
  "Cart",
  {
    owner: { type: String, unique: true },
    userId: ref("User", false),
    items: [{ variantId: ref("Variant"), quantity: money }],
    expiresAt: Date,
  },
  [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
);
export const Order = model(
  "Order",
  {
    orderNumber: { type: String, unique: true },
    owner: String,
    userId: ref("User", false),
    guestContact: String,
    address: Schema.Types.Mixed,
    items: [
      {
        variantId: ref("Variant"),
        productId: ref("Product"),
        sku: String,
        title: String,
        attributes: Schema.Types.Mixed,
        quantity: money,
        unitPrice: money,
      },
    ],
    subtotal: money,
    discount: money,
    shipping: money,
    tax: money,
    total: money,
    currency: String,
    fulfillmentStatus: String,
    paymentStatus: String,
    couponId: ref("Coupon", false),
    tracking: String,
    statusHistory: [{ status: String, at: Date, actor: String }],
    idempotencyKey: String,
    payloadHash: String,
    returnRevision: { type: Number, default: 0 },
    guestTokenHash: String,
    guestTokenExpiresAt: Date,
  },
  [
    [{ owner: 1, idempotencyKey: 1 }, { unique: true }],
    [{ userId: 1, createdAt: -1 }],
    [{ fulfillmentStatus: 1, createdAt: -1 }],
  ],
);
export const Payment = model("Payment", {
  orderId: { ...ref("Order"), unique: true },
  method: String,
  amount: money,
  currency: String,
  status: String,
  refundAmount: { ...money, default: 0 },
});
export const CashEvent = model(
  "CashEvent",
  {
    orderId: ref("Order"),
    amount: Number,
    kind: { type: String, enum: ["COLLECTION", "REFUND"] },
    reference: String,
  },
  [[{ createdAt: 1 }]],
);
export const Coupon = model("Coupon", {
  code: { type: String, unique: true },
  type: { type: String, enum: ["FIXED", "PERCENT"] },
  value: money,
  minSubtotal: money,
  maxDiscount: money,
  start: Date,
  end: Date,
  maxUses: money,
  perCustomerLimit: money,
  eligibility: [Schema.Types.ObjectId],
  active: Boolean,
  used: { ...money, default: 0 },
});
export const Redemption = model(
  "Redemption",
  {
    couponId: ref("Coupon"),
    orderId: { ...ref("Order"), unique: true },
    identity: String,
    state: { type: String, enum: ["RESERVED", "CONSUMED", "RELEASED"] },
  },
  [[{ couponId: 1, identity: 1 }]],
);
export const Movement = model(
  "Movement",
  {
    variantId: ref("Variant"),
    orderId: ref("Order", false),
    deltaOnHand: Number,
    deltaReserved: Number,
    reason: text(true),
    actorId: String,
    timestamp: { type: Date, default: Date.now },
  },
  [[{ variantId: 1, timestamp: -1 }]],
);
export const Return = model("Return", {
  orderId: ref("Order"),
  items: [{ variantId: ref("Variant"), quantity: money }],
  reason: String,
  status: String,
  resolution: String,
  refundReference: String,
  refundAmount: money,
});
export const Content = model("Content", {
  slug: { type: String, unique: true },
  title: String,
  body: String,
  approved: { type: Boolean, default: false },
  version: { type: Number, default: 1 },
});
export const Setting = model("Setting", {
  key: { type: String, unique: true },
  value: Schema.Types.Mixed,
  version: { type: Number, default: 1 },
});
export const Audit = model(
  "Audit",
  {
    actor: String,
    action: String,
    entity: String,
    metadata: Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now },
  },
  [[{ timestamp: -1 }]],
);
export const Outbox = model(
  "Outbox",
  {
    eventKey: { type: String, unique: true },
    type: String,
    payload: Schema.Types.Mixed,
    state: { type: String, default: "PENDING" },
    retryCount: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: Date,
    lastError: String,
  },
  [[{ state: 1, nextAttemptAt: 1 }]],
);
export const allModels = [
  User,
  Session,
  Reset,
  Address,
  Brand,
  Category,
  Product,
  Variant,
  Cart,
  Order,
  Payment,
  CashEvent,
  Coupon,
  Redemption,
  Movement,
  Return,
  Content,
  Setting,
  Audit,
  Outbox,
];
export async function connect(uri: string) {
  await mongoose.connect(uri, { autoIndex: false });
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName) throw new Error("MongoDB replica set required");
}
export async function indexes() {
  for (const m of allModels) await m.createIndexes();
}
