import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createDb, withTenant, type Db } from "../src/db.js";

/**
 * End-to-end tests against a real PostgreSQL database with row-level security.
 * Set DATABASE_URL to a database you can wipe, reached as a normal (non-superuser) role.
 */
const url = process.env.DATABASE_URL;
const run = url ? describe : describe.skip;

run("Signalboard API", () => {
  let app: FastifyInstance;
  let db: Db;

  beforeAll(async () => {
    const config = loadConfig({ ...process.env, JWT_SECRET: "test-secret-test-secret-test-secret-123" });
    db = createDb(config.databaseUrl);
    app = await buildApp(config, db, { logger: false });
  });

  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE "votes", "comments", "posts", "boards", "invitations", "memberships", "organizations", "users" CASCADE',
    );
  });

  type Res = { status: number; body: any };
  async function call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Res> {
    const res = await app.inject({
      method: method as never,
      url: path,
      payload: opts.body as never,
      headers: { ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers },
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined };
  }

  async function signup(name: string, email: string, organizationName: string) {
    const res = await call("POST", "/auth/signup", { body: { name, email, password: "secret123", organizationName } });
    expect(res.status).toBe(201);
    return { token: res.body.token as string, slug: res.body.organization.slug as string, userId: res.body.user.id as string };
  }

  async function firstBoard(token: string, slug: string) {
    return (await call("GET", `/orgs/${slug}/boards`, { token })).body.boards[0];
  }

  it("reports health", async () => {
    expect(await call("GET", "/health")).toEqual({ status: 200, body: { status: "ok", database: "up" } });
  });

  it("signs up with an organization and a first board, and rejects bad input", async () => {
    const ana = await signup("Ana Souza", "ana@example.com", "Café & Co");
    expect(ana.slug).toBe("cafe-co");

    const me = await call("GET", "/me", { token: ana.token });
    expect(me.body.organizations).toEqual([expect.objectContaining({ slug: "cafe-co", role: "OWNER", plan: "FREE" })]);
    expect((await firstBoard(ana.token, ana.slug)).name).toBe("Feedback");

    const again = await call("POST", "/auth/signup", { body: { name: "Ana", email: "ANA@example.com", password: "secret123", organizationName: "Other" } });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("email_taken");

    const bad = await call("POST", "/auth/signup", { body: { name: "", email: "nope", password: "short", organizationName: "X" } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toEqual({ name: "required", email: "invalid_email", password: "weak_password", organizationName: "too_short" });

    const second = await signup("Bia", "bia@example.com", "Café & Co");
    expect(second.slug).toBe("cafe-co-2");
  });

  it("signs in and refuses a wrong password or a missing token", async () => {
    await signup("Ana", "ana@example.com", "Acme");
    expect((await call("POST", "/auth/login", { body: { email: "ana@example.com", password: "secret123" } })).status).toBe(200);
    const wrong = await call("POST", "/auth/login", { body: { email: "ana@example.com", password: "nope12345" } });
    expect(wrong).toMatchObject({ status: 401, body: { error: { code: "invalid_credentials" } } });
    expect((await call("GET", "/orgs/acme/boards")).status).toBe(401);
  });

  it("keeps organizations apart, in the API and in the database", async () => {
    const a = await signup("Ana", "ana@example.com", "Acme");
    const b = await signup("Bruno", "bruno@example.com", "Globex");
    const boardB = await firstBoard(b.token, b.slug);
    await call("POST", `/orgs/${b.slug}/posts`, { token: b.token, body: { boardId: boardB.id, title: "Globex secret idea" } });

    // Through the API: another tenant's organization looks like it does not exist.
    expect((await call("GET", `/orgs/${b.slug}/posts`, { token: a.token })).status).toBe(404);
    expect((await call("POST", `/orgs/${b.slug}/posts`, { token: a.token, body: { boardId: boardB.id, title: "Sneaky post" } })).status).toBe(404);

    // In the database: a query with no org filter still sees only the current tenant.
    const orgA = await db.organization.findUniqueOrThrow({ where: { slug: a.slug } });
    const orgB = await db.organization.findUniqueOrThrow({ where: { slug: b.slug } });
    const seenByA = await withTenant(db, { orgId: orgA.id }, (tx) => tx.post.findMany());
    const seenByB = await withTenant(db, { orgId: orgB.id }, (tx) => tx.post.findMany());
    const seenByNobody = await withTenant(db, {}, (tx) => tx.board.findMany());
    expect(seenByA).toHaveLength(0);
    expect(seenByB.map((p) => p.title)).toEqual(["Globex secret idea"]);
    expect(seenByNobody).toHaveLength(0);

    // Writing into another tenant is refused by the policy itself.
    await expect(
      withTenant(db, { orgId: orgA.id }, (tx) => tx.board.create({ data: { orgId: orgB.id, name: "Injected", slug: "injected" } })),
    ).rejects.toThrow();
  });

  it("enforces plan limits and lets the owner upgrade or downgrade", async () => {
    const a = await signup("Ana", "ana@example.com", "Acme");
    const create = () => call("POST", `/orgs/${a.slug}/boards`, { token: a.token, body: { name: "Bugs", isPublic: true } });

    const blocked = await create();
    expect(blocked).toMatchObject({ status: 402, body: { error: { code: "plan_limit", limit: "boards" } } });

    const upgrade = await call("POST", `/orgs/${a.slug}/billing/checkout`, { token: a.token, body: { plan: "PRO" } });
    expect(upgrade.body.organization.plan).toBe("PRO");
    expect((await create()).status).toBe(201);

    const downgrade = await call("POST", `/orgs/${a.slug}/billing/checkout`, { token: a.token, body: { plan: "FREE" } });
    expect(downgrade).toMatchObject({ status: 402, body: { error: { code: "plan_limit", blockers: ["boards"] } } });

    const info = await call("GET", `/orgs/${a.slug}`, { token: a.token });
    expect(info.body).toMatchObject({ role: "OWNER", usage: { boards: 2, members: 1, posts: 0 }, limits: { boards: null, members: 25 } });
  });

  it("creates, searches, sorts, votes and comments on posts", async () => {
    const a = await signup("Ana", "ana@example.com", "Acme");
    const board = await firstBoard(a.token, a.slug);
    const post = (title: string) => call("POST", `/orgs/${a.slug}/posts`, { token: a.token, body: { boardId: board.id, title } });
    const csv = (await post("Exportação em CSV")).body.post;
    await post("Dark mode");

    const vote = await call("POST", `/orgs/${a.slug}/posts/${csv.id}/vote`, { token: a.token });
    expect(vote.body).toEqual({ voted: true, voteCount: 1 });

    const top = await call("GET", `/orgs/${a.slug}/posts?sort=top`, { token: a.token });
    expect(top.body.posts.map((p: any) => [p.title, p.voteCount, p.votedByMe])).toEqual([
      ["Exportação em CSV", 1, true],
      ["Dark mode", 0, false],
    ]);
    const search = await call("GET", `/orgs/${a.slug}/posts?q=exportacao`, { token: a.token });
    expect(search.body.total).toBe(1);

    expect((await call("POST", `/orgs/${a.slug}/posts/${csv.id}/vote`, { token: a.token })).body).toEqual({ voted: false, voteCount: 0 });

    await call("POST", `/orgs/${a.slug}/posts/${csv.id}/comments`, { token: a.token, body: { body: "On it" } });
    await call("POST", `/orgs/${a.slug}/posts/${csv.id}/comments`, { token: a.token, body: { body: "Team note", isInternal: true } });
    const detail = await call("GET", `/orgs/${a.slug}/posts/${csv.id}`, { token: a.token });
    expect(detail.body.comments.map((c: any) => c.body)).toEqual(["On it", "Team note"]);

    const status = await call("PATCH", `/orgs/${a.slug}/posts/${csv.id}`, { token: a.token, body: { status: "PLANNED" } });
    expect(status.body.post.status).toBe("PLANNED");
    expect((await call("PATCH", `/orgs/${a.slug}/posts/${csv.id}`, { token: a.token, body: { status: "LATER" } })).status).toBe(400);
  });

  it("invites a member who can post but not manage", async () => {
    const owner = await signup("Ana", "ana@example.com", "Acme");
    const invite = await call("POST", `/orgs/${owner.slug}/invitations`, { token: owner.token, body: { email: "Caio@Example.com" } });
    expect(invite.status).toBe(201);

    const intruder = await signup("Eve", "eve@example.com", "Evil");
    expect((await call("POST", `/invitations/${invite.body.invitation.token}/accept`, { token: intruder.token })).status).toBe(403);

    const caio = await signup("Caio", "caio@example.com", "Caio Co");
    const accepted = await call("POST", `/invitations/${invite.body.invitation.token}/accept`, { token: caio.token });
    expect(accepted.body.organization).toMatchObject({ slug: owner.slug, role: "MEMBER" });
    expect((await call("POST", `/invitations/${invite.body.invitation.token}/accept`, { token: caio.token })).status).toBe(404);

    const board = await firstBoard(caio.token, owner.slug);
    const created = await call("POST", `/orgs/${owner.slug}/posts`, { token: caio.token, body: { boardId: board.id, title: "Caio's idea" } });
    expect(created.status).toBe(201);
    const postId = created.body.post.id;

    expect((await call("PATCH", `/orgs/${owner.slug}/posts/${postId}`, { token: caio.token, body: { title: "Caio's better idea" } })).status).toBe(200);
    expect((await call("PATCH", `/orgs/${owner.slug}/posts/${postId}`, { token: caio.token, body: { status: "DONE" } })).status).toBe(403);
    expect((await call("POST", `/orgs/${owner.slug}/posts/${postId}/comments`, { token: caio.token, body: { body: "x", isInternal: true } })).status).toBe(403);
    expect((await call("POST", `/orgs/${owner.slug}/boards`, { token: caio.token, body: { name: "Mine" } })).status).toBe(403);
    expect((await call("POST", `/orgs/${owner.slug}/billing/checkout`, { token: caio.token, body: { plan: "PRO" } })).status).toBe(403);

    const members = await call("GET", `/orgs/${owner.slug}/members`, { token: owner.token });
    expect(members.body.members.map((m: any) => [m.name, m.role])).toEqual([
      ["Ana", "OWNER"],
      ["Caio", "MEMBER"],
    ]);
    expect((await call("PATCH", `/orgs/${owner.slug}/members/${caio.userId}`, { token: owner.token, body: { role: "ADMIN" } })).body.member.role).toBe("ADMIN");
    expect((await call("DELETE", `/orgs/${owner.slug}/members/${owner.userId}`, { token: owner.token })).status).toBe(403);
  });

  it("serves a public portal without private boards or internal comments", async () => {
    const a = await signup("Ana", "ana@example.com", "Acme");
    await call("POST", `/orgs/${a.slug}/billing/checkout`, { token: a.token, body: { plan: "PRO" } });
    const open = await firstBoard(a.token, a.slug);
    const hidden = (await call("POST", `/orgs/${a.slug}/boards`, { token: a.token, body: { name: "Team only", isPublic: false } })).body.board;

    const pub = (await call("POST", `/orgs/${a.slug}/posts`, { token: a.token, body: { boardId: open.id, title: "Public idea" } })).body.post;
    const priv = (await call("POST", `/orgs/${a.slug}/posts`, { token: a.token, body: { boardId: hidden.id, title: "Private idea" } })).body.post;
    await call("POST", `/orgs/${a.slug}/posts/${pub.id}/comments`, { token: a.token, body: { body: "Thanks!" } });
    await call("POST", `/orgs/${a.slug}/posts/${pub.id}/comments`, { token: a.token, body: { body: "Do not share", isInternal: true } });
    await call("PATCH", `/orgs/${a.slug}/posts/${pub.id}`, { token: a.token, body: { status: "PLANNED" } });
    await call("PATCH", `/orgs/${a.slug}/posts/${priv.id}`, { token: a.token, body: { status: "PLANNED" } });

    const portal = await call("GET", `/public/${a.slug}`);
    expect(portal.body.boards.map((b: any) => b.name)).toEqual(["Feedback"]);

    const posts = await call("GET", `/public/${a.slug}/posts`);
    expect(posts.body.posts.map((p: any) => p.title)).toEqual(["Public idea"]);
    expect(posts.body.posts[0].commentCount).toBe(1);
    expect((await call("GET", `/public/${a.slug}/posts/${priv.id}`)).status).toBe(404);

    const detail = await call("GET", `/public/${a.slug}/posts/${pub.id}`);
    expect(detail.body.comments.map((c: any) => c.body)).toEqual(["Thanks!"]);

    const roadmap = await call("GET", `/public/${a.slug}/roadmap`);
    expect(roadmap.body.columns[0]).toMatchObject({ status: "PLANNED", posts: [expect.objectContaining({ title: "Public idea" })] });

    const visitor = { "x-visitor-token": "visitor-token-0123456789" };
    expect((await call("POST", `/public/${a.slug}/posts/${pub.id}/vote`)).status).toBe(400);
    expect((await call("POST", `/public/${a.slug}/posts/${pub.id}/vote`, { headers: visitor })).body).toEqual({ voted: true, voteCount: 1 });
    expect((await call("GET", `/public/${a.slug}/posts`, { headers: visitor })).body.posts[0].votedByMe).toBe(true);
    expect((await call("POST", `/public/${a.slug}/posts/${priv.id}/vote`, { headers: visitor })).status).toBe(404);

    const idea = await call("POST", `/public/${a.slug}/posts`, { body: { boardId: open.id, title: "Idea from a visitor", authorName: "Lia" } });
    expect(idea).toMatchObject({ status: 201, body: { post: { authorName: "Lia" } } });
    expect((await call("POST", `/public/${a.slug}/posts`, { body: { boardId: hidden.id, title: "Into the private board" } })).status).toBe(404);
  });
});
