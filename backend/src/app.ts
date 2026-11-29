import express from "express";
import spec from "../../docs/openapi.json" with { type: "json" };
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { router } from "./routes/api.js";
import { AppError } from "./utils/errors.js";
export const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(helmet());
app.use(
  cors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    exposedHeaders: ["X-Request-ID"],
  }),
);
app.use((req, _res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.headers.origin &&
    req.headers.origin !== env.WEB_ORIGIN
  )
    throw new AppError(403, "ORIGIN_FORBIDDEN", "Origin is not allowed");
  next();
});
app.use(express.json({ limit: "64kb" }));
app.use(cookieParser());
const limiter = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMIT",
        message: "Too many requests. Please try again later.",
      },
    },
  });
if (env.NODE_ENV !== "test") {
  app.use("/api/v1/auth", limiter(40));
  app.use("/api/v1/contact", limiter(10));
  app.use("/api/v1/checkout", limiter(60));
  app.use("/api/v1/orders", limiter(100));
}
app.get("/api/v1/openapi.json", (_req, res) => res.json(spec));
app.use("/api/v1", router);
app.use((_req, _res) => {
  throw new AppError(404, "NOT_FOUND", "Endpoint not found");
});
app.use(
  (
    error: any,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    let status = error.status ?? 500,
      code = error.code ?? "INTERNAL_ERROR",
      message = error.message;
    let fieldErrors;
    if (error instanceof ZodError) {
      status = 400;
      code = "VALIDATION_ERROR";
      message = "Please check the submitted fields";
      fieldErrors = error.flatten();
    }
    if (error.type === "entity.parse.failed") {
      status = 400;
      code = "MALFORMED_JSON";
      message = "Invalid JSON request body";
    }
    if (error.code === 11000) {
      status = 409;
      code = "DUPLICATE";
      message = "A unique value is already in use";
    }
    if (error.name === "CastError") {
      status = 400;
      code = "INVALID_ID";
      message = "Invalid identifier";
    }
    if (status >= 500) {
      message = "An unexpected error occurred";
      console.error(
        JSON.stringify({
          requestId: req.requestId,
          error: error.name,
          code: error.code ?? "INTERNAL_ERROR",
        }),
      );
    }
    res.status(status).json({
      error: {
        code,
        message,
        fieldErrors,
        requestId: req.requestId,
        ...(error instanceof AppError && error.details
          ? { details: error.details }
          : {}),
      },
    });
  },
);
