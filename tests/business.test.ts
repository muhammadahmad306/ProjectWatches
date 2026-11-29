import { describe, it, expect } from "vitest";
import {
  totals,
  canTransition,
  checkoutSchema,
  couponSchema,
  registerSchema,
} from "@chronolux/shared";
describe("Minor-unit totals", () => {
  it("caps discount at subtotal", () =>
    expect(totals(1000, 1500, 350, 0)).toEqual({
      subtotal: 1000,
      discount: 1000,
      shipping: 350,
      tax: 0,
      total: 350,
    }));
  it("rounds tax on discounted merchandise, excluding shipping", () =>
    expect(totals(999, 100, 350, 1750)).toEqual({
      subtotal: 999,
      discount: 100,
      shipping: 350,
      tax: 157,
      total: 1406,
    }));
  it("uses a zero development fixture tax", () =>
    expect(totals(250000, 0, 35000, 0).total).toBe(285000));
});
describe("Fulfillment state machine", () => {
  it.each([
    ["CONFIRMED", "PACKING"],
    ["PACKING", "SHIPPED"],
    ["SHIPPED", "DELIVERED"],
    ["SHIPPED", "RETURN_TO_SENDER"],
    ["PACKING", "CANCELLED"],
  ])("%s can move to %s", (from, to) =>
    expect(canTransition(from, to)).toBe(true),
  );
  it.each([
    ["DELIVERED", "CANCELLED"],
    ["CONFIRMED", "DELIVERED"],
    ["CANCELLED", "CONFIRMED"],
    ["SHIPPED", "CANCELLED"],
    ["OTHER", "CONFIRMED"],
  ])("%s cannot move to %s", (from, to) =>
    expect(canTransition(from, to)).toBe(false),
  );
});
describe("Request boundaries", () => {
  it("prevents public role escalation through registration", () =>
    expect(
      registerSchema.parse({
        name: "Demo Buyer",
        email: "Demo@example.test",
        password: "test-only-password",
        role: "ADMIN",
      }),
    ).not.toHaveProperty("role"));
  it("rejects percentage coupons above 100%", () =>
    expect(
      couponSchema.safeParse({
        code: "DEMO",
        type: "PERCENT",
        value: 101,
        start: new Date().toISOString(),
        end: new Date(Date.now() + 86400000).toISOString(),
        maxUses: 1,
      }).success,
    ).toBe(false));
  it("rejects online payment in COD checkout", () =>
    expect(checkoutSchema.safeParse({ paymentMethod: "CARD" }).success).toBe(
      false,
    ));
  it("rejects multibyte passwords beyond the bcrypt byte boundary", () =>
    expect(
      registerSchema.safeParse({
        name: "Demo Buyer",
        email: "demo@example.test",
        password: "é".repeat(40),
      }).success,
    ).toBe(false));
});
