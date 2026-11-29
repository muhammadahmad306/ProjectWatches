import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";
process.loadEnvFile(".env");
const suffix = randomBytes(5).toString("hex");
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/chronolux_e2e_${suffix}?replicaSet=rs0`;
process.env.NODE_ENV = "test";
process.env.PORT = "4000";
process.env.WEB_ORIGIN = "http://localhost:5173";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:5173", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run seed && npm run dev",
    url: "http://localhost:5173",
    reuseExistingServer: false,
    timeout: 60000,
  },
  globalSetup: "./tests/e2e/setup.ts",
});
