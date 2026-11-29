import { z } from "zod";
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().default(4000),
  MONGODB_URI: z.string().min(1),
  WEB_ORIGIN: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(64),
  REFRESH_TOKEN_SECRET: z.string().min(64),
  CSRF_SECRET: z.string().min(64),
  BCRYPT_COST: z.coerce.number().int().min(10).max(16).default(12),
  STORE_CURRENCY: z.literal("PKR").default("PKR"),
  STORE_TIMEZONE: z.literal("Asia/Karachi").default("Asia/Karachi"),
  PAYMENT_PROVIDER: z.literal("disabled").default("disabled"),
});
export const env = schema.parse(process.env);
