import { createInterface } from "node:readline/promises";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { registerSchema } from "@chronolux/shared";
import { env } from "./config/env.js";
import { connect, User } from "./models/index.js";
import { audit } from "./services/common.js";
const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
const name = await prompt.question("Admin name: "),
  email = await prompt.question("Admin email: ");
console.log(
  "Supply password through ADMIN_PASSWORD environment variable (12–72 characters); no default credentials.",
);
prompt.close();
const input = registerSchema.parse({
  name,
  email,
  password: process.env.ADMIN_PASSWORD,
});
await connect(env.MONGODB_URI);
if (await User.exists({ email: input.email }))
  throw new Error(
    "Email exists. Bootstrap never promotes or overwrites an existing account.",
  );
const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_COST);
await mongoose.connection.transaction(async (session) => {
  const [user] = await User.create(
    [
      {
        name: input.name,
        email: input.email,
        passwordHash,
        role: "ADMIN",
        permissions: [],
      },
    ],
    { session },
  );
  await audit("bootstrap", "ADMIN_BOOTSTRAPPED", String(user._id), session);
});
console.log("Admin created.");
await mongoose.disconnect();
