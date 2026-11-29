import mongoose from "mongoose";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { connect, Outbox } from "../models/index.js";
export async function processOne() {
  if (!process.env.EMAIL_HOST || !process.env.EMAIL_FROM) return false;
  const now = new Date();
  const job = await Outbox.findOneAndUpdate(
    {
      type: { $in: ["ORDER", "RESET"] },
      nextAttemptAt: { $lte: now },
      $or: [
        { state: "PENDING" },
        { state: "PROCESSING", lockedUntil: { $lt: now } },
      ],
    },
    {
      $set: { state: "PROCESSING", lockedUntil: new Date(Date.now() + 120000) },
    },
    { new: true, sort: { nextAttemptAt: 1 } },
  );
  if (!job) return false;
  try {
    const transport = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT ?? 587),
      secure: process.env.EMAIL_PORT === "465",
      auth: process.env.EMAIL_USER
        ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD }
        : undefined,
      connectionTimeout: 15000,
      socketTimeout: 30000,
    });
    const p = job.payload;
    await transport.sendMail({
      from: process.env.EMAIL_FROM,
      to: p.to,
      messageId: `<${job._id}@chronolux-outbox>`,
      subject:
        job.type === "RESET"
          ? "Reset your password"
          : `${p.orderNumber}: ${p.status}`,
      text:
        job.type === "RESET"
          ? `Reset your password using this single-use link (expires in one hour):\n${p.url}`
          : `Order ${p.orderNumber} is now ${p.status}.\n${p.url ?? "Sign in to view your order."}`,
    });
    await Outbox.updateOne(
      { _id: job._id, state: "PROCESSING", lockedUntil: job.lockedUntil },
      { $set: { state: "SENT" }, $unset: { lockedUntil: 1, lastError: 1 } },
    );
    return true;
  } catch {
    const attempts = job.retryCount + 1;
    await Outbox.updateOne(
      { _id: job._id, lockedUntil: job.lockedUntil },
      {
        $set: {
          state: attempts >= 10 ? "FAILED" : "PENDING",
          retryCount: attempts,
          lastError: "Email delivery failed; inspect provider logs securely",
          nextAttemptAt: new Date(
            Date.now() + Math.min(3600000, 2 ** attempts * 1000),
          ),
        },
        $unset: { lockedUntil: 1 },
      },
    );
    console.error(
      JSON.stringify({
        event: "outbox_delivery_failed",
        jobId: String(job._id),
        attempts,
      }),
    );
    return false;
  }
}
if (
  process.argv[1]?.endsWith("worker.ts") ||
  process.argv[1]?.endsWith("worker.js")
) {
  await connect(env.MONGODB_URI);
  console.log(
    JSON.stringify({
      event: "worker_started",
      emailConfigured: !!process.env.EMAIL_HOST,
    }),
  );
  const interval = setInterval(() => {
    void processOne().catch(() =>
      console.error(JSON.stringify({ event: "worker_error" })),
    );
  }, 5000);
  process.on("SIGTERM", () => {
    clearInterval(interval);
    void mongoose.disconnect();
  });
}
