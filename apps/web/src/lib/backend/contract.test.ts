import { DEMO_PASSWORD } from "@signalboard/core";
import { beforeAll, describe, expect, it } from "vitest";
import { memoryStore } from "../storage";
import { HttpBackend } from "./http";
import { LocalBackend } from "./local";
import { BackendError, type Backend } from "./types";

/**
 * The same scenario against both backends, so the browser demo and the real API
 * cannot drift apart. The HTTP run needs a seeded API: set SIGNALBOARD_API_URL.
 */
const API = process.env.SIGNALBOARD_API_URL;
const targets: [string, () => Backend][] = [["local", () => new LocalBackend(memoryStore(), () => "en")]];
if (API) targets.push(["http", () => new HttpBackend(API, memoryStore())]);

describe.each(targets)("backend contract (%s)", (_name, make) => {
  let api: Backend;
  const code = (p: Promise<unknown>) =>
    p.then(
      () => "ok",
      (e: BackendError) => `${e.status} ${e.code}`,
    );

  beforeAll(async () => {
    api = make();
    await api.signIn("diego@orbitly.dev", DEMO_PASSWORD);
  });

  it("signs in and lists the member's organizations", async () => {
    const session = await api.session();
    expect(session?.user.email).toBe("diego@orbitly.dev");
    expect(session?.organizations.map((o) => [o.slug, o.role])).toEqual([["orbitly", "MEMBER"]]);
    expect(await code(make().signIn("diego@orbitly.dev", "wrong-password1"))).toBe("401 invalid_credentials");
  });

  it("reads plan, usage and boards", async () => {
    const org = await api.org("orbitly");
    expect(org.organization.plan).toBe("PRO");
    expect(org.limits.boards).toBeNull();
    expect(org.usage.boards).toBe(3);
    const boards = await api.boards("orbitly");
    expect(boards.map((b) => b.slug).sort()).toEqual(["bugs", "features", "internal"]);
  });

  it("filters, sorts and votes like the API", async () => {
    const top = await api.posts("orbitly", { sort: "top" });
    expect(top.total).toBe(11);
    const first = top.posts[0];
    expect(first.voteCount).toBe(48);
    const search = await api.posts("orbitly", { q: "csv" });
    expect(search.posts.map((p) => p.id)).toContain(first.id);
    const voted = await api.vote("orbitly", first.id);
    expect(voted).toEqual({ voted: true, voteCount: 49 });
    expect(await api.vote("orbitly", first.id)).toEqual({ voted: false, voteCount: 48 });
  });

  it("applies the member role", async () => {
    const [post] = (await api.posts("orbitly", { sort: "top" })).posts;
    expect(await code(api.updatePost("orbitly", post.id, { status: "DONE" }))).toBe("403 forbidden");
    expect(await code(api.comment("orbitly", post.id, { body: "secret", isInternal: true }))).toBe("403 forbidden");
    expect(await code(api.invite("orbitly", "new@example.com", "MEMBER"))).toBe("403 forbidden");
    expect(await code(api.org("lumen-labs"))).toBe("404 not_found");
    const detail = await api.post("orbitly", post.id);
    expect(detail.comments.some((c) => c.isInternal)).toBe(true);
  });

  it("hides internal notes on the public portal", async () => {
    const visitor = make();
    const info = await visitor.publicOrg("orbitly");
    expect(info.boards.map((b) => b.slug).sort()).toEqual(["bugs", "features"]);
    const [post] = (await visitor.publicPosts("orbitly", { sort: "top" })).posts;
    const detail = await visitor.publicPost("orbitly", post.id);
    expect(detail.comments.every((c) => !c.isInternal)).toBe(true);
    const map = await visitor.publicRoadmap("orbitly");
    expect(map.columns.map((c) => c.status)).toEqual(["PLANNED", "IN_PROGRESS", "DONE"]);
  });
});
