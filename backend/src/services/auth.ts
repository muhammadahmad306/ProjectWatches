import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import type { Request, Response } from "express";
import { User, Session, Reset, Outbox, Cart } from "../models/index.js";
import { env } from "../config/env.js";
import {
  randomToken,
  secretHash,
  csrfHash,
  hash,
  publicUser,
} from "./common.js";
import { ensure } from "../utils/errors.js";
import { cookieSession } from "../middleware/auth.js";
export const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/api/v1/auth",
  maxAge: 30 * 24 * 3600 * 1000,
};
export async function issueSession(
  user: any,
  res: Response,
  family = randomToken(),
  transaction?: mongoose.ClientSession,
) {
  const token = randomToken(),
    csrf = randomToken();
  const [session] = await Session.create(
    [
      {
        userId: user._id,
        refreshTokenHash: secretHash(token),
        csrfHash: csrfHash(csrf),
        tokenFamily: family,
        expiresAt: new Date(Date.now() + 30 * 86400000),
      },
    ],
    { session: transaction },
  );
  res.cookie("refresh", token, cookieOptions);
  res.cookie("chronolux_csrf", csrf, {
    ...cookieOptions,
    httpOnly: false,
    path: "/",
  });
  return {
    user: publicUser(user),
    accessToken: jwt.sign({ sid: String(session._id) }, env.JWT_ACCESS_SECRET, {
      subject: String(user._id),
      expiresIn: "10m",
    }),
    csrfToken: csrf,
  };
}
export async function register(input: any, res: Response, guestOwner: string) {
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_COST);
  const user = await User.create({
    email: input.email,
    name: input.name,
    phone: input.phone,
    passwordHash,
    role: "CUSTOMER",
  });
  await mergeCart(guestOwner, String(user._id));
  return issueSession(user, res);
}
export async function login(input: any, res: Response, guestOwner: string) {
  const user = await User.findOne({ email: input.email }).select(
    "+passwordHash",
  );
  ensure(
    user &&
      user.status === "ACTIVE" &&
      (await bcrypt.compare(input.password, user.passwordHash!)),
    401,
    "INVALID_LOGIN",
    "Email or password is incorrect",
  );
  await mergeCart(guestOwner, String(user._id));
  return issueSession(user, res);
}
async function mergeCart(owner: string, userId: string) {
  if (!owner.startsWith("guest:")) return;
  await mongoose.connection.transaction(async (session) => {
    const guest = await Cart.findOne({ owner }).session(session);
    if (!guest) return;
    const target = await Cart.findOne({ owner: `user:${userId}` }).session(
      session,
    );
    const items = (target?.items ?? []).map((v: any) => ({
      variantId: v.variantId,
      quantity: v.quantity,
    }));
    for (const item of guest.items ?? []) {
      const existing = items.find(
        (v: any) => String(v.variantId) === String(item.variantId),
      );
      if (existing)
        existing.quantity = Math.min(20, existing.quantity + item.quantity);
      else items.push({ variantId: item.variantId, quantity: item.quantity });
    }
    await Cart.updateOne(
      { owner: `user:${userId}` },
      { $set: { items, userId } },
      { upsert: true, session },
    );
    await Cart.deleteOne({ _id: guest._id }, { session });
  });
}
export async function refresh(req: Request, res: Response) {
  const previous = await cookieSession(req);
  if (previous.revokedAt) {
    await Session.updateMany(
      { tokenFamily: previous.tokenFamily },
      { $set: { revokedAt: new Date() } },
    );
    ensure(false, 401, "TOKEN_REUSE", "Session expired; sign in again");
  }
  const user = await User.findOne({ _id: previous.userId, status: "ACTIVE" });
  ensure(user, 401, "UNAUTHENTICATED", "Session expired");
  return mongoose.connection.transaction(async (session) => {
    const consumed = await Session.updateOne(
      { _id: previous._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session },
    );
    ensure(consumed.modifiedCount === 1, 401, "TOKEN_REUSE", "Session expired");
    return issueSession(user, res, previous.tokenFamily, session);
  });
}
export async function forgot(email: string) {
  const user = await User.findOne({ email });
  if (user) {
    const token = randomToken();
    await mongoose.connection.transaction(async (session) => {
      await Reset.create(
        [
          {
            userId: user._id,
            hash: hash(token),
            expiresAt: new Date(Date.now() + 3600000),
          },
        ],
        { session },
      );
      await Outbox.create(
        [
          {
            eventKey: `reset:${hash(token)}`,
            type: "RESET",
            payload: {
              to: email,
              url: `${env.WEB_ORIGIN}/reset-password#token=${token}`,
            },
          },
        ],
        { session },
      );
    });
  }
  return { message: "If the account exists, a reset email will be sent." };
}
export async function resetPassword(token: string, password: string) {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST);
  await mongoose.connection.transaction(async (session) => {
    const reset = await Reset.findOneAndUpdate(
      { hash: hash(token), usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { session },
    );
    ensure(reset, 422, "INVALID_RESET", "Reset link is invalid or expired");
    await User.updateOne(
      { _id: reset.userId },
      { $set: { passwordHash } },
      { session },
    );
    await Session.updateMany(
      { userId: reset.userId },
      { $set: { revokedAt: new Date() } },
      { session },
    );
  });
  return { message: "Password updated. Please sign in." };
}
