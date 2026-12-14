import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify, { type FastifyInstance } from "fastify";
import type { Config } from "./config.js";
import type { Db } from "./db.js";
import { AppError } from "./errors.js";
import { authRoutes } from "./routes/auth.js";
import { boardRoutes } from "./routes/boards.js";
import { healthRoutes } from "./routes/health.js";
import { memberRoutes } from "./routes/members.js";
import { orgRoutes } from "./routes/orgs.js";
import { postRoutes } from "./routes/posts.js";
import { publicRoutes } from "./routes/public.js";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

export async function buildApp(config: Config, db: Db, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.logLevel },
    trustProxy: true,
  });

  app.decorate("db", db);

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, { origin: config.corsOrigins, credentials: false });
  await app.register(rateLimit, { global: false });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: "7d" } });

  app.decorate("authenticate", async (request) => {
    try {
      await request.jwtVerify();
    } catch {
      throw new AppError(401, "unauthorized", "Sign in first");
    }
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "Signalboard API",
        version: "1.0.0",
        description: "Multi-tenant customer feedback: boards, posts, votes, comments, members and plans.",
      },
      components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
      tags: [
        { name: "auth" },
        { name: "organizations" },
        { name: "boards" },
        { name: "posts" },
        { name: "members" },
        { name: "public portal" },
        { name: "health" },
      ],
    },
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.status).send({ error: { code: error.code, message: error.message, ...error.details } });
    }
    const e = error as { statusCode?: number; message?: string; validation?: unknown };
    if (e.statusCode === 429) {
      return reply.status(429).send({ error: { code: "rate_limited", message: "Too many requests, try again soon" } });
    }
    if (e.validation) {
      return reply.status(400).send({ error: { code: "validation_failed", message: e.message } });
    }
    if (e.statusCode && e.statusCode < 500) {
      return reply.status(e.statusCode).send({ error: { code: "bad_request", message: e.message } });
    }
    request.log.error(error);
    return reply.status(500).send({ error: { code: "internal", message: "Something went wrong" } });
  });

  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: { code: "not_found", message: "Route not found" } }));

  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(orgRoutes);
  await app.register(boardRoutes);
  await app.register(postRoutes);
  await app.register(memberRoutes);
  await app.register(publicRoutes);

  return app;
}
