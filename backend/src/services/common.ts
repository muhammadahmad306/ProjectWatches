import { createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "../config/env.js";
import { Audit, Setting } from "../models/index.js";
import type { ClientSession } from "mongoose";
export const randomToken = () => randomBytes(32).toString("hex");
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const secretHash = (value: string) =>
  createHmac("sha256", env.REFRESH_TOKEN_SECRET).update(value).digest("hex");
export const csrfHash = (value: string) =>
  createHmac("sha256", env.CSRF_SECRET).update(value).digest("hex");
export async function audit(
  actor: string,
  action: string,
  entity: string,
  session?: ClientSession,
  metadata: unknown = {},
) {
  await Audit.create([{ actor, action, entity, metadata }], { session });
}
export const demoSettings = {
  brand: "ChronoLux",
  shipping: 35000,
  taxBps: 0,
  policyApproved: false,
  deliveryDescription:
    "Demo: standard delivery within Pakistan. Owner must approve regions, rates and delivery estimates.",
  trustText:
    "Demonstration store · product specifications and service terms require owner approval.",
  heroTitle: "Time, considered.",
  heroText:
    "Quiet confidence. Lasting character. Discover watches for the moments that matter.",
  featuredCategory: "all",
  newArrivalsTitle: "A new perspective on time",
};
export async function settings(session?: ClientSession) {
  const doc = await Setting.findOne({ key: "store" }).session(session ?? null);
  return { ...demoSettings, ...doc?.value };
}
export const publicUser = (u: any) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  permissions: u.permissions,
  status: u.status,
});
export function dto(doc: any): any {
  if (doc == null) return doc;
  if (Array.isArray(doc)) return doc.map(dto);
  if (doc instanceof Map)
    return Object.fromEntries([...doc.entries()].map(([k, v]) => [k, dto(v)]));
  const v = doc.toObject ? doc.toObject({ flattenMaps: true }) : doc;
  if (v instanceof Date) return v.toISOString();
  if (typeof v !== "object") return v;
  if (v._bsontype === "ObjectId") return String(v);
  return Object.fromEntries(
    Object.entries(v)
      .filter(
        ([k]) =>
          ![
            "__v",
            "passwordHash",
            "guestTokenHash",
            "guestTokenExpiresAt",
            "payloadHash",
            "owner",
            "idempotencyKey",
            "refreshTokenHash",
            "csrfHash",
            "tokenFamily",
          ].includes(k),
      )
      .map(([k, value]) => [k === "_id" ? "id" : k, dto(value)]),
  );
}
