import { randomBytes } from "node:crypto";
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/chronolux_test_${randomBytes(6).toString("hex")}?replicaSet=rs0`;
process.env.WEB_ORIGIN = "http://localhost:5173";
for (const key of ["JWT_ACCESS_SECRET", "REFRESH_TOKEN_SECRET", "CSRF_SECRET"])
  process.env[key] = randomBytes(32).toString("hex");
process.env.BCRYPT_COST = "10";
