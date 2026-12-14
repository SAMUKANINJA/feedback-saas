import { canAdd, slugify, uniqueSlug, validateBoard } from "@signalboard/core";
import type { FastifyInstance } from "fastify";
import { inOrg, usageOf } from "../context.js";
import { AppError, assertValid, notFound } from "../errors.js";
import { toBoard } from "../serialize.js";
import { bearer, body, params } from "./schemas.js";

export async function boardRoutes(app: FastifyInstance) {
  const auth = { onRequest: app.authenticate };

  app.get(
    "/orgs/:org/boards",
    {
      ...auth,
      schema: {
        tags: ["boards"],
        summary: "Lists boards with their post counts",
        params: params("org"),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      return inOrg(app.db, request, slug, async ({ tx }) => {
        // No org_id filter on purpose: row-level security already limits rows to this organization.
        const boards = await tx.board.findMany({
          orderBy: { createdAt: "asc" },
          include: { _count: { select: { posts: true } } },
        });
        return { boards: boards.map(toBoard) };
      });
    },
  );

  app.post(
    "/orgs/:org/boards",
    {
      ...auth,
      schema: {
        tags: ["boards"],
        summary: "Creates a board (admin). The free plan allows one.",
        params: params("org"),
        body: body(
          { name: "string", description: "string", isPublic: "boolean" },
          ["name"],
        ),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug } = request.params as { org: string };
      const input = request.body as {
        name: string;
        description?: string;
        isPublic?: boolean;
      };
      return inOrg(app.db, request, slug, async ({ tx, org, require }) => {
        require("board:manage");
        assertValid(validateBoard(input));
        if (!canAdd(org.plan, await usageOf(tx, org.id), "boards")) {
          throw new AppError(
            402,
            "plan_limit",
            "Your plan has no room for another board",
            { limit: "boards" },
          );
        }
        const taken = new Set(
          (await tx.board.findMany({ select: { slug: true } })).map(
            (b) => b.slug,
          ),
        );
        const board = await tx.board.create({
          data: {
            orgId: org.id,
            name: input.name.trim(),
            slug: uniqueSlug(slugify(input.name), (s) => taken.has(s)),
            description: (input.description ?? "").trim(),
            isPublic: input.isPublic ?? true,
          },
        });
        reply.status(201);
        return { board: toBoard(board) };
      });
    },
  );

  app.patch(
    "/orgs/:org/boards/:boardId",
    {
      ...auth,
      schema: {
        tags: ["boards"],
        summary: "Edits a board (admin)",
        params: params("org", "boardId"),
        body: body(
          { name: "string", description: "string", isPublic: "boolean" },
          [],
        ),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug, boardId } = request.params as {
        org: string;
        boardId: string;
      };
      const input = request.body as {
        name?: string;
        description?: string;
        isPublic?: boolean;
      };
      return inOrg(app.db, request, slug, async ({ tx, require }) => {
        require("board:manage");
        const board = await tx.board.findUnique({ where: { id: boardId } });
        if (!board) throw notFound("Board");
        assertValid(
          validateBoard({
            name: input.name ?? board.name,
            description: input.description ?? board.description,
          }),
        );
        const updated = await tx.board.update({
          where: { id: boardId },
          data: {
            name: input.name?.trim(),
            description: input.description?.trim(),
            isPublic: input.isPublic,
          },
          include: { _count: { select: { posts: true } } },
        });
        return { board: toBoard(updated) };
      });
    },
  );

  app.delete(
    "/orgs/:org/boards/:boardId",
    {
      ...auth,
      schema: {
        tags: ["boards"],
        summary: "Deletes a board and its posts (admin)",
        params: params("org", "boardId"),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, boardId } = request.params as {
        org: string;
        boardId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, require }) => {
        require("board:manage");
        const { count } = await tx.board.deleteMany({ where: { id: boardId } });
        if (!count) throw notFound("Board");
        reply.status(204);
        return null;
      });
    },
  );
}
