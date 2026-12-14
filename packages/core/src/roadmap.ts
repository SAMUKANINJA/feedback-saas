import type { Post, Status } from "./types.js";

/** Columns of the public roadmap. Open and closed posts stay off it. */
export const ROADMAP_COLUMNS: Status[] = ["PLANNED", "IN_PROGRESS", "DONE"];

export function groupRoadmap<T extends Pick<Post, "status" | "voteCount">>(posts: T[]): Record<Status, T[]> {
  const groups = { OPEN: [], PLANNED: [], IN_PROGRESS: [], DONE: [], CLOSED: [] } as Record<Status, T[]>;
  for (const post of posts) groups[post.status].push(post);
  for (const status of ROADMAP_COLUMNS) groups[status].sort((a, b) => b.voteCount - a.voteCount);
  return groups;
}

export interface StatusSummary {
  total: number;
  byStatus: Record<Status, number>;
  votes: number;
  /** Share of posts that reached DONE, 0 to 1. */
  shipped: number;
}

export function summarize(posts: Pick<Post, "status" | "voteCount">[]): StatusSummary {
  const byStatus: Record<Status, number> = { OPEN: 0, PLANNED: 0, IN_PROGRESS: 0, DONE: 0, CLOSED: 0 };
  let votes = 0;
  for (const p of posts) {
    byStatus[p.status]++;
    votes += p.voteCount;
  }
  return { total: posts.length, byStatus, votes, shipped: posts.length ? byStatus.DONE / posts.length : 0 };
}
