import type { Post, Sort } from "./types.js";

/** Hacker News style score: votes lose weight as the post gets older. */
export function trendingScore(voteCount: number, createdAt: string | Date, now: Date = new Date()): number {
  const ageHours = Math.max(0, (now.getTime() - new Date(createdAt).getTime()) / 3_600_000);
  return (voteCount + 1) / Math.pow(ageHours + 2, 1.5);
}

export function sortPosts<T extends Pick<Post, "voteCount" | "createdAt" | "id">>(posts: T[], sort: Sort, now: Date = new Date()): T[] {
  const byNew = (a: T, b: T) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  const copy = [...posts];
  if (sort === "new") return copy.sort(byNew);
  if (sort === "top") return copy.sort((a, b) => b.voteCount - a.voteCount || byNew(a, b));
  return copy.sort(
    (a, b) => trendingScore(b.voteCount, b.createdAt, now) - trendingScore(a.voteCount, a.createdAt, now) || byNew(a, b),
  );
}

/** Case and accent insensitive search in title and body. */
export function matchesQuery(post: Pick<Post, "title" | "body">, q: string | undefined): boolean {
  const needle = normalize(q ?? "").trim();
  if (!needle) return true;
  return normalize(`${post.title}\n${post.body}`).includes(needle);
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
