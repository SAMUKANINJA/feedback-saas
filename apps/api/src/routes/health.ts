import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", { schema: { tags: ["health"], summary: "Checks the API and the database" } }, async (_request, reply) => {
    try {
      await app.db.$queryRaw`SELECT 1`;
      return { status: "ok", database: "up" };
    } catch {
      return reply.status(503).send({ status: "error", database: "down" });
    }
  });
}
