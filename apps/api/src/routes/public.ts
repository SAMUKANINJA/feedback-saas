import { groupRoadmap, ROADMAP_COLUMNS, validatePost } from "@signalboard/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { withTenant, type Tx } from "../db.js";
import { AppError, assertValid, notFound } from "../errors.js";
import { createPost, listPosts, parseListQuery, toggleVote } from "../posts.js";
import { toBoard, toComment, toPost } from "../serialize.js";
import { body, params } from "./schemas.js";

const VISITOR = /^[A-Za-z0-9_-]{16,64}$/;

/** Anonymous visitors identify themselves with a random token kept in their browser. */
function visitorKey(
  request: FastifyRequest,
  required: boolean,
): string | undefined {
  const token = request.headers["x-visitor-token"];
  if (typeof token === "string" && VISITOR.test(token))
    return `visitor:${token}`;
  if (required)
    throw new AppError(
      400,
      "validation_failed",
      "Send an X-Visitor-Token header (16 to 64 letters, digits, _ or -)",
    );
  return undefined;
}

const visitorHeader = {
  type: "object",
  properties: {
    "x-visitor-token": {
      type: "string",
      description: "Random id kept in the visitor's browser",
    },
  },
} as const;

interface PublicContext {
  tx: Tx;
  org: { id: string; name: string; slug: string; plan: "FREE" | "PRO" };
  boardIds: string[];
}

export async function publicRoutes(app: FastifyInstance) {
  const limited = {
    config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
  };

  /** Runs `fn` inside the organization's tenant, with only its public boards. */
  async function inPublicOrg<T>(
    slug: string,
    fn: (ctx: PublicContext) => Promise<T>,
  ) {
    const org = await app.db.organization.findUnique({ where: { slug } });
    if (!org) throw notFound("Organization");
    return withTenant(app.db, { orgId: org.id }, async (tx) => {
      const boards = await tx.board.findMany({
        where: { isPublic: true },
        select: { id: true },
      });
      return fn({ tx, org, boardIds: boards.map((b) => b.id) });
    });
  }

  app.get(
    "/public/:org",
    {
      schema: {
        tags: ["public portal"],
        summary: "Organization name and public boards",
        params: params("org"),
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      return inPublicOrg(slug, async ({ tx, org }) => {
        const boards = await tx.board.findMany({
          where: { isPublic: true },
          orderBy: { createdAt: "asc" },
          include: { _count: { select: { posts: true } } },
        });
        return {
          organization: { name: org.name, slug: org.slug },
          boards: boards.map(toBoard),
        };
      });
    },
  );

  app.get(
    "/public/:org/posts",
    {
      schema: {
        tags: ["public portal"],
        summary: "Posts of public boards",
        params: params("org"),
        headers: visitorHeader,
        querystring: {
          type: "object",
          properties: {
            board: { type: "string" },
            sort: { type: "string" },
            q: { type: "string" },
            page: { type: "integer" },
          },
        },
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      const q = parseListQuery(request.query as Record<string, string>);
      return inPublicOrg(slug, ({ tx, boardIds }) => {
        const ids = q.board
          ? boardIds.filter((id) => id === q.board)
          : boardIds;
        return listPosts(tx, {
          ...q,
          boardIds: ids,
          voterKey: visitorKey(request, false),
          publicView: true,
        });
      });
    },
  );

  app.get(
    "/public/:org/posts/:postId",
    {
      schema: {
        tags: ["public portal"],
        summary: "A public post and its public comments",
        params: params("org", "postId"),
        headers: visitorHeader,
      },
    },
    async (request) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      const voter = visitorKey(request, false);
      return inPublicOrg(slug, async ({ tx, boardIds }) => {
        const post = await tx.post.findFirst({
          where: { id: postId, boardId: { in: boardIds } },
          include: {
            comments: {
              where: { isInternal: false },
              orderBy: { createdAt: "asc" },
            },
            _count: { select: { comments: { where: { isInternal: false } } } },
          },
        });
        if (!post) throw notFound("Post");
        const voted = voter
          ? await tx.vote.count({ where: { postId, voterKey: voter } })
          : 0;
        return {
          post: toPost(post, voted > 0),
          comments: post.comments.map(toComment),
        };
      });
    },
  );

  app.get(
    "/public/:org/roadmap",
    {
      schema: {
        tags: ["public portal"],
        summary: "Planned, in progress and done posts of public boards",
        params: params("org"),
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      return inPublicOrg(slug, async ({ tx, boardIds }) => {
        const rows = await tx.post.findMany({
          where: { boardId: { in: boardIds }, status: { in: ROADMAP_COLUMNS } },
        });
        const groups = groupRoadmap(rows.map((p) => toPost(p)));
        return {
          columns: ROADMAP_COLUMNS.map((status) => ({
            status,
            posts: groups[status],
          })),
        };
      });
    },
  );

  app.post(
    "/public/:org/posts",
    {
      ...limited,
      schema: {
        tags: ["public portal"],
        summary: "Submits an idea to a public board",
        params: params("org"),
        body: body(
          {
            boardId: "string",
            title: "string",
            body: "string",
            authorName: "string",
          },
          ["boardId", "title"],
        ),
      },
    },
    async (request, reply) => {
      const { org: slug } = request.params as { org: string };
      const input = request.body as {
        boardId: string;
        title: string;
        body?: string;
        authorName?: string;
      };
      assertValid(validatePost(input));
      const authorName =
        (input.authorName ?? "").trim().slice(0, 60) || "Anonymous";
      return inPublicOrg(slug, async ({ tx, org }) => {
        const post = await createPost(
          tx,
          org,
          { ...input, authorName },
          { isPublic: true },
        );
        reply.status(201);
        return { post };
      });
    },
  );

  app.post(
    "/public/:org/posts/:postId/vote",
    {
      ...limited,
      schema: {
        tags: ["public portal"],
        summary: "Votes for a public post, or removes the vote",
        params: params("org", "postId"),
        headers: visitorHeader,
      },
    },
    async (request) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      const voter = visitorKey(request, true)!;
      return inPublicOrg(slug, async ({ tx, org, boardIds }) => {
        const post = await tx.post.findFirst({
          where: { id: postId, boardId: { in: boardIds } },
          select: { id: true },
        });
        if (!post) throw notFound("Post");
        return toggleVote(tx, org.id, postId, voter);
      });
    },
  );
}
