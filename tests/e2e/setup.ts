import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
export default async function setup() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const password = randomBytes(20).toString("hex");
  process.env.E2E_ADMIN_PASSWORD = password;
  await mongoose.connection.db!.collection("users").insertOne({
    name: "Isolated E2E Admin",
    email: "e2e-admin@example.test",
    passwordHash: await bcrypt.hash(password, 10),
    role: "ADMIN",
    permissions: [],
    status: "ACTIVE",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await mongoose.disconnect();
}
