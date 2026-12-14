import { isStatus, validateComment, validatePost } from "@signalboard/core";
import type { FastifyInstance } from "fastify";
import { inOrg } from "../context.js";
import { assertValid, notFound } from "../errors.js";
import { createPost, listPosts, parseListQuery, toggleVote } from "../posts.js";
import { toComment, toPost } from "../serialize.js";
import { bearer, body, params } from "./schemas.js";

const listQuery = {
  type: "object",
  properties: {
    board: { type: "string", description: "Board id" },
    status: {
      type: "string",
      enum: ["OPEN", "PLANNED", "IN_PROGRESS", "DONE", "CLOSED"],
    },
    sort: {
      type: "string",
      enum: ["trending", "top", "new"],
      default: "trending",
    },
    q: { type: "string", description: "Search in title and body" },
    page: { type: "integer", minimum: 1, default: 1 },
  },
} as const;

export async function postRoutes(app: FastifyInstance) {
  const auth = { onRequest: app.authenticate };

  app.get(
    "/orgs/:org/posts",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "Lists posts with filters, search and sorting",
        params: params("org"),
        querystring: listQuery,
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      const q = parseListQuery(request.query as Record<string, string>);
      return inOrg(app.db, request, slug, ({ tx, actor }) =>
        listPosts(tx, {
          ...q,
          boardIds: q.board ? [q.board] : undefined,
          voterKey: `user:${actor.userId}`,
        }),
      );
    },
  );

  app.post(
    "/orgs/:org/posts",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "Creates a post",
        params: params("org"),
        body: body({ boardId: "string", title: "string", body: "string" }, [
          "boardId",
          "title",
        ]),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug } = request.params as { org: string };
      const input = request.body as {
        boardId: string;
        title: string;
        body?: string;
      };
      return inOrg(
        app.db,
        request,
        slug,
        async ({ tx, org, actor, require }) => {
          require("post:create");
          const post = await createPost(tx, org, {
            ...input,
            authorId: actor.userId,
            authorName: actor.name,
          });
          reply.status(201);
          return { post };
        },
      );
    },
  );

  app.get(
    "/orgs/:org/posts/:postId",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "A post with its comments",
        params: params("org", "postId"),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, actor }) => {
        const post = await tx.post.findUnique({
          where: { id: postId },
          include: {
            comments: { orderBy: { createdAt: "asc" } },
            _count: { select: { comments: true } },
          },
        });
        if (!post) throw notFound("Post");
        const voted = await tx.vote.count({
          where: { postId, voterKey: `user:${actor.userId}` },
        });
        return {
          post: toPost(post, voted > 0),
          comments: post.comments.map(toComment),
        };
      });
    },
  );

  app.patch(
    "/orgs/:org/posts/:postId",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary:
          "Edits a post. Authors edit their own text; admins edit anything and set the status.",
        params: params("org", "postId"),
        body: body(
          {
            title: "string",
            body: "string",
            status: "string",
            boardId: "string",
          },
          [],
        ),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      const input = request.body as {
        title?: string;
        body?: string;
        status?: string;
        boardId?: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, actor, require }) => {
        const post = await tx.post.findUnique({ where: { id: postId } });
        if (!post) throw notFound("Post");
        const editsText = input.title !== undefined || input.body !== undefined;
        if (editsText && post.authorId !== actor.userId)
          require("post:edit-any");
        if (input.status !== undefined || input.boardId !== undefined)
          require("post:set-status");
        if (input.status !== undefined && !isStatus(input.status))
          assertValid({ status: "invalid_value" });
        assertValid(
          validatePost({
            title: input.title ?? post.title,
            body: input.body ?? post.body,
          }),
        );
        if (
          input.boardId &&
          !(await tx.board.findUnique({ where: { id: input.boardId } }))
        )
          throw notFound("Board");
        const updated = await tx.post.update({
          where: { id: postId },
          data: {
            title: input.title?.trim(),
            body: input.body?.trim(),
            status: input.status as never,
            boardId: input.boardId,
          },
          include: { _count: { select: { comments: true } } },
        });
        const voted = await tx.vote.count({
          where: { postId, voterKey: `user:${actor.userId}` },
        });
        return { post: toPost(updated, voted > 0) };
      });
    },
  );

  app.delete(
    "/orgs/:org/posts/:postId",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "Deletes a post (admin, or the author)",
        params: params("org", "postId"),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, actor, require }) => {
        const post = await tx.post.findUnique({ where: { id: postId } });
        if (!post) throw notFound("Post");
        if (post.authorId !== actor.userId) require("post:delete");
        await tx.post.delete({ where: { id: postId } });
        reply.status(204);
        return null;
      });
    },
  );

  app.post(
    "/orgs/:org/posts/:postId/vote",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "Votes for a post, or removes your vote",
        params: params("org", "postId"),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      return inOrg(
        app.db,
        request,
        slug,
        async ({ tx, org, actor, require }) => {
          require("post:vote");
          return toggleVote(tx, org.id, postId, `user:${actor.userId}`);
        },
      );
    },
  );

  app.post(
    "/orgs/:org/posts/:postId/comments",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary:
          "Comments on a post. Internal comments (admin) never reach the public portal.",
        params: params("org", "postId"),
        body: body({ body: "string", isInternal: "boolean" }, ["body"]),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, postId } = request.params as {
        org: string;
        postId: string;
      };
      const input = request.body as { body: string; isInternal?: boolean };
      return inOrg(
        app.db,
        request,
        slug,
        async ({ tx, org, actor, require }) => {
          require("comment:create");
          if (input.isInternal) require("comment:internal");
          assertValid(validateComment(input));
          const post = await tx.post.findUnique({
            where: { id: postId },
            select: { id: true },
          });
          if (!post) throw notFound("Post");
          const comment = await tx.comment.create({
            data: {
              orgId: org.id,
              postId,
              authorId: actor.userId,
              authorName: actor.name,
              body: input.body.trim(),
              isInternal: Boolean(input.isInternal),
            },
          });
          reply.status(201);
          return { comment: toComment(comment) };
        },
      );
    },
  );

  app.delete(
    "/orgs/:org/comments/:commentId",
    {
      ...auth,
      schema: {
        tags: ["posts"],
        summary: "Deletes a comment (admin, or its author)",
        params: params("org", "commentId"),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, commentId } = request.params as {
        org: string;
        commentId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, actor, require }) => {
        const comment = await tx.comment.findUnique({
          where: { id: commentId },
        });
        if (!comment) throw notFound("Comment");
        if (comment.authorId !== actor.userId) require("post:delete");
        await tx.comment.delete({ where: { id: commentId } });
        reply.status(204);
        return null;
      });
    },
  );
}
