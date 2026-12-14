import { describe, expect, it } from "vitest";
import {
  blockersForPlan,
  can,
  canAdd,
  canManageMember,
  groupRoadmap,
  matchesQuery,
  slugify,
  sortPosts,
  summarize,
  trendingScore,
  uniqueSlug,
  validatePost,
  validateSignup,
} from "./index.js";

describe("plans", () => {
  it("stops the free plan at one board", () => {
    expect(canAdd("FREE", { boards: 0, members: 1, posts: 0 }, "boards")).toBe(true);
    expect(canAdd("FREE", { boards: 1, members: 1, posts: 0 }, "boards")).toBe(false);
    expect(canAdd("PRO", { boards: 40, members: 1, posts: 0 }, "boards")).toBe(true);
  });

  it("blocks a downgrade that current usage does not fit", () => {
    expect(blockersForPlan("FREE", { boards: 3, members: 2, posts: 80 })).toEqual(["boards", "posts"]);
    expect(blockersForPlan("FREE", { boards: 1, members: 3, posts: 50 })).toEqual([]);
  });
});

describe("permissions", () => {
  it("gives members the basics and keeps admin actions away", () => {
    expect(can("MEMBER", "post:create")).toBe(true);
    expect(can("MEMBER", "post:set-status")).toBe(false);
    expect(can("ADMIN", "post:set-status")).toBe(true);
    expect(can("ADMIN", "billing:manage")).toBe(false);
    expect(can("OWNER", "billing:manage")).toBe(true);
  });

  it("lets admins manage members but not other admins or owners", () => {
    const admin = { userId: "a", role: "ADMIN" as const };
    expect(canManageMember(admin, { userId: "m", role: "MEMBER" })).toBe(true);
    expect(canManageMember(admin, { userId: "b", role: "ADMIN" })).toBe(false);
    expect(canManageMember(admin, { userId: "o", role: "OWNER" })).toBe(false);
    expect(canManageMember({ userId: "o", role: "OWNER" }, { userId: "b", role: "ADMIN" })).toBe(true);
    expect(canManageMember({ userId: "o", role: "OWNER" }, { userId: "o", role: "OWNER" })).toBe(false);
  });
});

describe("ranking", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const posts = [
    { id: "old-popular", voteCount: 40, createdAt: "2026-11-01T12:00:00Z" },
    { id: "fresh", voteCount: 6, createdAt: "2026-12-14T09:00:00Z" },
    { id: "middle", voteCount: 12, createdAt: "2026-12-10T12:00:00Z" },
  ];

  it("sorts by votes, by date and by trend", () => {
    expect(sortPosts(posts, "top", now).map((p) => p.id)).toEqual(["old-popular", "middle", "fresh"]);
    expect(sortPosts(posts, "new", now).map((p) => p.id)).toEqual(["fresh", "middle", "old-popular"]);
    expect(sortPosts(posts, "trending", now)[0].id).toBe("fresh");
  });

  it("gives older posts a lower trending score for the same votes", () => {
    expect(trendingScore(10, "2026-12-14T10:00:00Z", now)).toBeGreaterThan(trendingScore(10, "2026-12-01T10:00:00Z", now));
  });

  it("searches without caring about case or accents", () => {
    expect(matchesQuery({ title: "Exportação em CSV", body: "" }, "exportacao")).toBe(true);
    expect(matchesQuery({ title: "Dark mode", body: "please" }, "PLEASE")).toBe(true);
    expect(matchesQuery({ title: "Dark mode", body: "" }, "csv")).toBe(false);
  });
});

describe("validation", () => {
  it("checks the sign-up form", () => {
    expect(validateSignup({ name: "Ana", email: "ana@example.com", password: "secret123", organizationName: "Acme" })).toEqual({});
    expect(validateSignup({ name: "", email: "nope", password: "short", organizationName: "A" })).toEqual({
      name: "required",
      email: "invalid_email",
      password: "weak_password",
      organizationName: "too_short",
    });
    expect(validateSignup({ name: "Ana", email: "a@b.co", password: "onlyletters", organizationName: "Acme" }).password).toBe(
      "weak_password",
    );
  });

  it("checks a post", () => {
    expect(validatePost({ title: "Add SSO", body: "" })).toEqual({});
    expect(validatePost({ title: "SSO" })).toEqual({ title: "too_short" });
    expect(validatePost({ title: "x".repeat(121) })).toEqual({ title: "too_long" });
  });

  it("builds readable, unique slugs", () => {
    expect(slugify("Café & Co. Ltda")).toBe("cafe-co-ltda");
    expect(slugify("!!!")).toBe("workspace");
    const taken = new Set(["acme", "acme-2"]);
    expect(uniqueSlug("acme", (s) => taken.has(s))).toBe("acme-3");
  });
});

describe("roadmap", () => {
  it("groups posts by status with the most voted first", () => {
    const groups = groupRoadmap([
      { status: "PLANNED", voteCount: 2 },
      { status: "PLANNED", voteCount: 9 },
      { status: "DONE", voteCount: 1 },
      { status: "OPEN", voteCount: 30 },
    ]);
    expect(groups.PLANNED.map((p) => p.voteCount)).toEqual([9, 2]);
    expect(groups.DONE).toHaveLength(1);
    expect(groups.OPEN).toHaveLength(1);
  });

  it("summarizes statuses and votes", () => {
    const s = summarize([
      { status: "DONE", voteCount: 4 },
      { status: "OPEN", voteCount: 1 },
    ]);
    expect(s).toMatchObject({ total: 2, votes: 5, shipped: 0.5 });
  });
});
