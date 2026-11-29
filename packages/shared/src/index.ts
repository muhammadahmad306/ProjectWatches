import { z } from "zod";
export const id = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");
export const addressSchema = z.object({
  recipient: z.string().trim().min(2).max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{10,20}$/, "Enter a valid phone number"),
  line1: z.string().trim().min(5).max(200),
  line2: z.string().trim().max(200).default(""),
  city: z.string().trim().min(2).max(80),
  region: z.string().trim().max(80).default(""),
  postalCode: z.string().trim().max(20).default(""),
  country: z.literal("PK").default("PK"),
  isDefault: z.boolean().default(false),
});
export const itemSchema = z.object({
  variantId: id,
  quantity: z.number().int().min(1).max(20),
});
export const checkoutSchema = z.object({
  items: z
    .array(itemSchema)
    .min(1)
    .max(50)
    .refine(
      (v) => new Set(v.map((x) => x.variantId)).size === v.length,
      "Duplicate variant",
    ),
  address: addressSchema,
  email: z.string().trim().email().toLowerCase(),
  shippingOptionId: z.enum(["standard"]).default("standard"),
  couponCode: z.string().trim().toUpperCase().max(40).default(""),
  paymentMethod: z.literal("COD").default("COD"),
  quoteId: z.string().optional(),
});
export const credentialsSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z
    .string()
    .min(12)
    .max(72)
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      "Password must fit within 72 UTF-8 bytes",
    ),
});
export const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(2).max(100),
  phone: z.string().max(20).default(""),
});
export const productSchema = z.object({
  title: z.string().trim().min(2).max(150),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  brandId: id,
  categoryIds: z.array(id).max(20),
  description: z.string().min(10).max(10000),
  specs: z.object({
    movement: z.string().max(80),
    caseSize: z.string().max(80),
    material: z.string().max(80),
    dial: z.string().max(80),
    strap: z.string().max(80),
    waterResistance: z.string().max(80),
    gender: z.enum(["Unisex", "Men", "Women"]),
  }),
  warranty: z.string().max(2000),
  images: z
    .array(
      z.object({
        url: z
          .string()
          .refine(
            (v) => v.startsWith("/watch-") || /^https:\/\//.test(v),
            "Use HTTPS image URLs",
          ),
        alt: z.string().min(3).max(200),
      }),
    )
    .min(1)
    .max(10),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("DRAFT"),
  seo: z
    .object({
      title: z.string().max(160).default(""),
      description: z.string().max(300).default(""),
    })
    .default({ title: "", description: "" }),
  featured: z.boolean().default(false),
  popularity: z.number().int().nonnegative().default(0),
});
export const variantSchema = z.object({
  sku: z.string().trim().min(2).max(80),
  attributes: z.record(z.string(), z.string().max(100)),
  price: z.number().int().min(1).max(100000000),
  currency: z.literal("PKR").default("PKR"),
  lowStockThreshold: z.number().int().nonnegative().default(3),
  active: z.boolean().default(true),
});
export const couponSchema = z
  .object({
    code: z.string().trim().min(2).max(40).toUpperCase(),
    type: z.enum(["FIXED", "PERCENT"]),
    value: z.number().int().positive(),
    minSubtotal: z.number().int().nonnegative().default(0),
    maxDiscount: z.number().int().nonnegative().default(100000000),
    start: z.string().datetime(),
    end: z.string().datetime(),
    maxUses: z.number().int().positive(),
    perCustomerLimit: z.number().int().positive().default(1),
    eligibility: z.array(id).default([]),
    active: z.boolean().default(true),
  })
  .refine(
    (v) => v.type !== "PERCENT" || v.value <= 100,
    "Percentage must be <=100",
  )
  .refine((v) => new Date(v.end) > new Date(v.start), "End must follow start");
export const statuses = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PACKING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURN_TO_SENDER",
] as const;
export const transitions: Record<string, string[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKING", "CANCELLED"],
  PACKING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURN_TO_SENDER"],
  DELIVERED: [],
  CANCELLED: [],
  RETURN_TO_SENDER: [],
};
export function canTransition(from: string, to: string) {
  return transitions[from]?.includes(to) ?? false;
}
export function totals(
  subtotal: number,
  discount: number,
  shipping: number,
  taxBps: number,
) {
  const capped = Math.min(discount, subtotal);
  const tax = Math.round(((subtotal - capped) * taxBps) / 10000);
  return {
    subtotal,
    discount: capped,
    shipping,
    tax,
    total: subtotal - capped + shipping + tax,
  };
}
export type Checkout = z.infer<typeof checkoutSchema>;
export type Address = z.infer<typeof addressSchema>;
export type ProductInput = z.infer<typeof productSchema>;
