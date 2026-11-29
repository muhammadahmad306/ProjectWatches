import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Session, User } from "../models/index.js";
import { AppError, ensure } from "../utils/errors.js";
import { csrfHash, secretHash } from "../services/common.js";
declare global {
  namespace Express {
    interface Request {
      user?: any;
      owner: string;
      requestId: string;
    }
  }
}
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (req.path.startsWith("/auth/")) {
    next();
    return;
  }
  const auth = req.headers.authorization;
  if (auth) {
    try {
      const payload = jwt.verify(
        auth.replace(/^Bearer /, ""),
        env.JWT_ACCESS_SECRET,
      ) as { sub: string; sid: string };
      const session = await Session.findOne({
        _id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      });
      ensure(session, 401, "UNAUTHENTICATED", "Session expired");
      const user = await User.findOne({ _id: payload.sub, status: "ACTIVE" });
      ensure(user, 401, "UNAUTHENTICATED", "Session expired");
      req.user = user;
    } catch {
      throw new AppError(401, "UNAUTHENTICATED", "Session expired");
    }
  }
  next();
}
export function requireUser(req: Request, _res: Response, next: NextFunction) {
  ensure(req.user, 401, "UNAUTHENTICATED", "Please sign in");
  next();
}
export function permission(scope: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    ensure(req.user, 401, "UNAUTHENTICATED", "Please sign in");
    ensure(
      req.user.role === "ADMIN" ||
        (req.user.role === "STAFF" && req.user.permissions.includes(scope)),
      403,
      "FORBIDDEN",
      "Permission required",
    );
    next();
  };
}
export async function cookieSession(req: Request) {
  const raw = req.cookies.refresh;
  ensure(typeof raw === "string", 401, "UNAUTHENTICATED", "Session expired");
  const session = await Session.findOne({ refreshTokenHash: secretHash(raw) });
  ensure(
    session && session.expiresAt! > new Date(),
    401,
    "UNAUTHENTICATED",
    "Session expired",
  );
  ensure(
    typeof req.headers["x-csrf-token"] === "string" &&
      session.csrfHash === csrfHash(req.headers["x-csrf-token"]),
    403,
    "CSRF",
    "Refresh the page and try again",
  );
  return session;
}
