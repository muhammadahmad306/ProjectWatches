import mongoose from "mongoose";
import { env } from "./config/env.js";
import { connect, indexes } from "./models/index.js";
await connect(env.MONGODB_URI);
await indexes();
console.log("Required indexes created; no indexes dropped.");
await mongoose.disconnect();
