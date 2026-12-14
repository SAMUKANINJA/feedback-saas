import { canAdd, matchesQuery, sortPosts, validatePost, type Plan, type Sort, type Status } from "@signalboard/core";
import { usageOf } from "./context.js";
import { isUniqueViolation, type Tx } from "./db.js";
import { AppError, assertValid, notFound } from "./errors.js";
import { toPost } from "./serialize.js";

export const PAGE_SIZE = 50;
/** Most posts read per query before sorting. Plenty for a feedback board; a bigger product would rank in SQL. */
const SCAN_LIMIT = 2000;

export interface ListOptions {
  boardIds?: string[];
  status?: Status;
  sort: Sort;
  q?: string;
  page: number;
  voterKey?: string;
  /** True on the public portal: internal comments are not counted. */
  publicView?: boolean;
}

export async function listPosts(tx: Tx, opts: ListOptions) {
  const rows = await tx.post.findMany({
    where: {
      boardId: opts.boardIds ? { in: opts.boardIds } : undefined,
      status: opts.status,
    },
    include: { _count: { select: { comments: { where: opts.publicView ? { isInternal: false } : {} } } } },
    take: SCAN_LIMIT,
    orderBy: { createdAt: "desc" },
  });
  const posts = rows.map((p) => toPost(p)).filter((p) => matchesQuery(p, opts.q));
  const sorted = sortPosts(posts, opts.sort);
  const start = (opts.page - 1) * PAGE_SIZE;
  const pageItems = sorted.slice(start, start + PAGE_SIZE);
  if (opts.voterKey && pageItems.length) {
    const voted = await tx.vote.findMany({
      where: { voterKey: opts.voterKey, postId: { in: pageItems.map((p) => p.id) } },
      select: { postId: true },
    });
    const set = new Set(voted.map((v) => v.postId));
    for (const p of pageItems) p.votedByMe = set.has(p.id);
  }
  return { posts: pageItems, total: sorted.length, page: opts.page, pageSize: PAGE_SIZE };
}

export async function createPost(
  tx: Tx,
  org: { id: string; plan: Plan },
  input: { boardId: string; title: string; body?: string; authorId?: string; authorName: string },
  boardFilter: { isPublic?: boolean } = {},
) {
  assertValid(validatePost(input));
  const board = await tx.board.findFirst({ where: { id: input.boardId, ...boardFilter } });
  if (!board) throw notFound("Board");
  if (!canAdd(org.plan, await usageOf(tx, org.id), "posts")) {
    throw new AppError(402, "plan_limit", "This organization reached the post limit of its plan", { limit: "posts" });
  }
  const post = await tx.post.create({
    data: {
      orgId: org.id,
      boardId: board.id,
      title: input.title.trim(),
      body: (input.body ?? "").trim(),
      authorId: input.authorId,
      authorName: input.authorName,
    },
  });
  return toPost(post);
}

/** Adds the vote, or removes it if this voter already voted. Keeps posts.vote_count in step. */
export async function toggleVote(tx: Tx, orgId: string, postId: string, voterKey: string) {
  const post = await tx.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post");
  const removed = await tx.vote.deleteMany({ where: { postId, voterKey } });
  if (removed.count) {
    const updated = await tx.post.update({ where: { id: postId }, data: { voteCount: { decrement: 1 } } });
    return { voted: false, voteCount: updated.voteCount };
  }
  try {
    await tx.vote.create({ data: { orgId, postId, voterKey } });
  } catch (error) {
    // Two clicks at once: the other request already counted this vote.
    if (isUniqueViolation(error)) throw new AppError(409, "validation_failed", "Vote already counted");
    throw error;
  }
  const updated = await tx.post.update({ where: { id: postId }, data: { voteCount: { increment: 1 } } });
  return { voted: true, voteCount: updated.voteCount };
}

export function parseListQuery(query: Record<string, string | undefined>) {
  const sort = (["trending", "top", "new"] as const).find((s) => s === query.sort) ?? "trending";
  const status = (["OPEN", "PLANNED", "IN_PROGRESS", "DONE", "CLOSED"] as const).find((s) => s === query.status);
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.page ?? "1", 10) || 1));
  const q = (query.q ?? "").slice(0, 100);
  return { sort, status, page, q, board: query.board };
}
