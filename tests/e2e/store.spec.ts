import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
test("mobile catalog filters persist in URL and fit at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/shop");
  await expect(
    page.getByRole("heading", { name: "The collection", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Movement", exact: true })
    .selectOption("Automatic");
  await expect(page).toHaveURL(/movement=Automatic/);
  await page.reload();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Movement", exact: true }),
  ).toHaveValue("Automatic");
  await expect(page.locator(".product-card")).toHaveCount(4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("guest COD purchase creates confirmation and clears cart", async ({
  page,
}) => {
  await page.goto("/products/meridian");
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await page.getByRole("link", { name: "View your bag", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "The Meridian", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await page
    .getByLabel("Email address", { exact: true })
    .fill("demo-guest@example.test");
  await page.getByLabel("Recipient name").fill("Demo Guest");
  await page.getByLabel("Phone", { exact: true }).fill("+923001234567");
  await page
    .getByLabel("Address line 1", { exact: true })
    .fill("12 Demo Street");
  await page.getByLabel("City", { exact: true }).fill("Lahore");
  await page.getByRole("button", { name: "Review order", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Review your order", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Place demo COD order" }).click();
  await expect(
    page.getByRole("heading", { name: "Your order is confirmed." }),
  ).toBeVisible();
  await page.goto("/cart");
  await expect(
    page.getByRole("heading", { name: "Nothing here just yet." }),
  ).toBeVisible();
});
test("registered customer sees own order history and restores session", async ({
  page,
}) => {
  const email = `buyer-${randomUUID()}@example.test`;
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Demo Customer");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByLabel("Password (12–72 characters)")
    .fill("E2E-demo-only-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/account$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "My account", exact: true }),
  ).toBeVisible();
  const secondTab = await page.context().newPage();
  await secondTab.goto("/account");
  await expect(
    secondTab.getByRole("heading", { name: "My account", exact: true }),
  ).toBeVisible();
  await secondTab.close();
  await page.goto("/products/nocturne");
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await page.getByRole("link", { name: "View your bag", exact: true }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await page.getByLabel("Recipient name").fill("Demo Customer");
  await page.getByLabel("Phone", { exact: true }).fill("+923001234567");
  await page
    .getByLabel("Address line 1", { exact: true })
    .fill("14 Demo Street");
  await page.getByLabel("City", { exact: true }).fill("Karachi");
  await page.getByRole("button", { name: "Review order", exact: true }).click();
  await page.getByRole("button", { name: "Place demo COD order" }).click();
  await expect(
    page.getByRole("heading", { name: "Your order is confirmed." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Your account orders" }).click();
  await expect(page.locator(".order-list .panel")).toHaveCount(1);
  await page.locator(".order-list .panel").click();
  await expect(
    page.getByRole("heading", { name: "Status history" }),
  ).toBeVisible();
});
test("admin creates product, variant, stock and fulfills order", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("e2e-admin@example.test");
  await page
    .getByLabel("Password (12–72 characters)")
    .fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/admin/products");
  await page
    .getByRole("button", { name: "Create product", exact: true })
    .click();
  const editor = page.getByRole("region", { name: "Edit products" });
  await editor.getByLabel("Product title").fill("E2E Demo Watch");
  await editor.getByLabel("URL slug").fill(`e2e-demo-${randomUUID()}`);
  await editor
    .getByLabel("Categories (Ctrl/Cmd to select multiple)")
    .selectOption({ label: "Dress" });
  await editor
    .getByLabel("Product description")
    .fill("Clearly labeled test product, not for sale.");
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "E2E Demo Watch", exact: true }),
  ).toBeVisible();
  const product = page.locator(".admin-record").filter({
    has: page.getByRole("heading", { name: "E2E Demo Watch", exact: true }),
  });
  await product.getByRole("button", { name: "Add variant" }).click();
  const variant = page.getByRole("region", { name: "Edit variant" });
  const sku = `E2E-${randomUUID()}`;
  await variant.getByLabel("Unique SKU").fill(sku);
  await variant.getByRole("button", { name: "Save changes" }).click();
  await expect(variant).toHaveCount(0);
  await page.goto("/admin/inventory");
  const stock = page
    .locator(".admin-record")
    .filter({ has: page.getByRole("heading", { name: sku, exact: true }) });
  await stock.getByText("Adjust stock", { exact: true }).click();
  await stock.getByLabel("Change in units (+ / −)").fill("5");
  await stock
    .getByLabel("Adjustment reason")
    .fill("Isolated E2E stock fixture");
  await stock.getByRole("button", { name: "Apply adjustment" }).click();
  await expect(stock).toContainText("5 available");
  await page.goto("/admin/orders");
  const number = await page
    .locator(".admin-record")
    .first()
    .getByRole("heading")
    .textContent();
  const order = page
    .locator(".admin-record")
    .filter({ has: page.getByRole("heading", { name: number!, exact: true }) });
  await order
    .getByRole("combobox", { name: "Next fulfillment status" })
    .selectOption("PACKING");
  await order.getByRole("button", { name: "Update fulfillment" }).click();
  await expect(order.locator(".order-status")).toContainText("PACKING");
  await order
    .getByLabel("Tracking reference (required to ship)")
    .fill("DEMO-E2E-TRACK");
  await order
    .getByRole("combobox", { name: "Next fulfillment status" })
    .selectOption("SHIPPED");
  await order.getByRole("button", { name: "Update fulfillment" }).click();
  await expect(order.locator(".order-status")).toContainText("SHIPPED");
  await order
    .getByRole("combobox", { name: "Next fulfillment status" })
    .selectOption("DELIVERED");
  await order.getByRole("button", { name: "Update fulfillment" }).click();
  await expect(order.locator(".order-status")).toContainText("DELIVERED");
  await order.getByRole("button", { name: "Confirm COD collected" }).click();
  await expect(order).not.toContainText("UNPAID");
});
test("anonymous admin access redirects and storefront passes automated accessibility", async ({
  page,
}) => {
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Time, considered.", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "docs/preview-desktop.png", fullPage: true });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});
