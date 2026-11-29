import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  User,
  Order,
  Outbox,
  Address,
  Cart,
  Session,
  Reset,
  Return,
  Setting,
} from "../models/index.js";
import { ensure } from "../utils/errors.js";
import { audit, randomToken } from "./common.js";
export async function anonymizeCustomer(userId: string, actor: string) {
  const passwordHash = await bcrypt.hash(randomToken(), 12);
  return mongoose.connection.transaction(async (session) => {
    const policy = await Setting.findOne({ key: "privacy" }).session(session);
    ensure(
      policy?.value?.approved && Number.isInteger(policy.value.retentionDays),
      422,
      "RETENTION_NOT_APPROVED",
      "The owner must approve a retention policy before anonymization",
    );
    const user = await User.findOne({
      _id: userId,
      role: "CUSTOMER",
      status: { $ne: "ANONYMIZED" },
    }).session(session);
    ensure(user, 404, "NOT_FOUND", "Customer not found");
    const request = await Outbox.findOne({
      eventKey: `deletion:${userId}`,
      state: "REVIEW_REQUIRED",
    }).session(session);
    ensure(
      request,
      422,
      "REQUEST_REQUIRED",
      "A customer deletion request is required",
    );
    const cutoff = new Date(Date.now() - policy.value.retentionDays * 86400000);
    const orders = await Order.find({ userId }).session(session);
    ensure(
      user.createdAt <= cutoff &&
        !orders.some(
          (o) =>
            o.createdAt > cutoff ||
            !["DELIVERED", "CANCELLED", "RETURN_TO_SENDER"].includes(
              o.fulfillmentStatus,
            ) ||
            (o.paymentStatus === "UNPAID" &&
              o.fulfillmentStatus !== "CANCELLED"),
        ),
      422,
      "RETENTION_HOLD",
      "Account age, active fulfillment, unpaid collection or order retention prevents anonymization",
    );
    const ids = orders.map((o) => o._id);
    ensure(
      !(await Return.exists({
        orderId: { $in: ids },
        status: { $nin: ["REJECTED", "RESOLVED"] },
      }).session(session)),
      422,
      "RETENTION_HOLD",
      "Resolve open returns before anonymization",
    );
    const email = user.email,
      redactedEmail = `${userId}@anonymized.invalid`;
    await User.updateOne(
      { _id: userId },
      {
        $set: {
          name: "Anonymized customer",
          email: redactedEmail,
          phone: "",
          passwordHash,
          status: "ANONYMIZED",
        },
        $unset: { emailVerifiedAt: 1 },
      },
      { session },
    );
    await Address.deleteMany({ userId }, { session });
    await Cart.deleteMany({ userId }, { session });
    await Session.deleteMany({ userId }, { session });
    await Reset.deleteMany({ userId }, { session });
    await Order.updateMany(
      { userId },
      {
        $set: {
          guestContact: redactedEmail,
          address: {
            recipient: "Anonymized",
            phone: "",
            line1: "Redacted under approved retention policy",
            city: "Redacted",
            country: "PK",
          },
        },
        $unset: { guestTokenHash: 1, guestTokenExpiresAt: 1 },
      },
      { session },
    );
    await Return.updateMany(
      { orderId: { $in: ids } },
      {
        $set: {
          reason: "Redacted under approved retention policy",
          resolution: "Redacted under approved retention policy",
        },
      },
      { session },
    );
    await Outbox.updateMany(
      {
        $or: [
          { "payload.to": email },
          { "payload.email": email },
          { "payload.userId": userId },
        ],
      },
      { $set: { payload: { redacted: true }, state: "REDACTED" } },
      { session },
    );
    await audit(actor, "CUSTOMER_ANONYMIZED", userId, session, {
      policyVersion: policy.version,
      retentionDays: policy.value.retentionDays,
    });
    return {
      message:
        "Personal data anonymized. Financial and stock records retained without contact details.",
    };
  });
}
