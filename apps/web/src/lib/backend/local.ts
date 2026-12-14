import {
  blockersForPlan,
  can,
  canAdd,
  canManageMember,
  DEMO_PASSWORD,
  groupRoadmap,
  isEmail,
  isRole,
  isStatus,
  LIMITS,
  matchesQuery,
  PLAN_LIMITS,
  ROADMAP_COLUMNS,
  SEED_ORGS,
  SEED_USERS,
  slugify,
  sortPosts,
  uniqueSlug,
  validateBoard,
  validateComment,
  validatePost,
  validateSignup,
  type Action,
  type Board,
  type Comment,
  type FieldError,
  type Invitation,
  type LimitKey,
  type Organization,
  type Plan,
  type Post,
  type PostFilter,
  type Role,
  type SeedLang,
  type Status,
  type Usage,
} from "@signalboard/core";
import { randomId, type KeyValueStore } from "../storage";
import {
  BackendError,
  type Backend,
  type Limits,
  type OrgWithRole,
  type PostDetail,
  type PostPage,
} from "./types";

/** Everything the browser demo keeps, saved as one JSON value in localStorage. */
interface LocalDb {
  version: 1;
  /** Language of the demo data, and whether the visitor has changed anything since it was loaded. */
  lang?: SeedLang;
  edited?: boolean;
  users: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    createdAt: string;
  }[];
  orgs: Organization[];
  memberships: {
    orgId: string;
    userId: string;
    role: Role;
    createdAt: string;
  }[];
  boards: (Omit<Board, "postCount"> & { orgId: string })[];
  posts: (Omit<Post, "votedByMe" | "commentCount"> & {
    orgId: string;
    authorId?: string;
  })[];
  votes: { orgId: string; postId: string; voterKey: string }[];
  comments: (Comment & { orgId: string; authorId?: string })[];
  invitations: (Invitation & { orgId: string; acceptedAt?: string })[];
}

export const DB_KEY = "signalboard.db.v1";
export const SESSION_KEY = "signalboard.session";
export const VISITOR_KEY = "signalboard.visitor";

async function hash(password: string): Promise<string> {
  const data = new TextEncoder().encode(`signalboard-demo:${password}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

const now = () => new Date().toISOString();
const hoursAgo = (h: number) =>
  new Date(Date.now() - h * 3_600_000).toISOString();
const limitsJson = (plan: Plan): Limits =>
  Object.fromEntries(
    Object.entries(PLAN_LIMITS[plan]).map(([k, v]) => [
      k,
      Number.isFinite(v) ? v : null,
    ]),
  ) as Limits;

function fail(
  status: number,
  code: BackendError["code"],
  message: string,
  extra: {
    fields?: Partial<Record<string, FieldError | undefined>>;
    limit?: LimitKey;
    blockers?: LimitKey[];
  } = {},
): never {
  const fields = Object.fromEntries(
    Object.entries(extra.fields ?? {}).filter(([, v]) => v),
  ) as Partial<Record<string, FieldError>>;
  throw new BackendError(
    status,
    code,
    message,
    fields,
    extra.limit,
    extra.blockers,
  );
}

function check(fields: Partial<Record<string, FieldError | undefined>>) {
  if (Object.values(fields).some(Boolean))
    fail(400, "validation_failed", "Some fields are invalid", { fields });
}

/** Builds the demo organizations in the chosen language. */
export async function seedDb(lang: SeedLang): Promise<LocalDb> {
  const passwordHash = await hash(DEMO_PASSWORD);
  const db: LocalDb = {
    version: 1,
    lang,
    edited: false,
    users: [],
    orgs: [],
    memberships: [],
    boards: [],
    posts: [],
    votes: [],
    comments: [],
    invitations: [],
  };
  const userIds = new Map<string, string>();
  for (const u of SEED_USERS) {
    const id = `user_${u.key}`;
    userIds.set(u.key, id);
    db.users.push({
      id,
      name: u.name,
      email: u.email,
      passwordHash,
      createdAt: hoursAgo(24 * 120),
    });
  }
  const byName = new Map(SEED_USERS.map((u) => [u.name, userIds.get(u.key)!]));
  for (const o of SEED_ORGS) {
    const orgId = `org_${o.slug}`;
    db.orgs.push({
      id: orgId,
      name: o.name,
      slug: o.slug,
      plan: o.plan,
      createdAt: hoursAgo(24 * 120),
    });
    for (const m of o.members)
      db.memberships.push({
        orgId,
        userId: userIds.get(m.user)!,
        role: m.role,
        createdAt: hoursAgo(24 * 100),
      });
    for (const [i, b] of o.boards.entries()) {
      db.boards.push({
        id: `board_${o.slug}_${b.key}`,
        orgId,
        name: b.name[lang],
        slug: b.slug,
        description: b.description[lang],
        isPublic: b.isPublic,
        createdAt: hoursAgo(24 * 90 - i),
      });
    }
    for (const p of o.posts) {
      const postId = `post_${o.slug}_${p.key}`;
      const createdAt = hoursAgo(p.ageHours);
      db.posts.push({
        id: postId,
        orgId,
        boardId: `board_${o.slug}_${p.board}`,
        title: p.title[lang],
        body: p.body[lang],
        status: p.status,
        authorId: byName.get(p.author),
        authorName: p.author,
        voteCount: p.votes,
        createdAt,
        updatedAt: createdAt,
      });
      for (const [i, c] of p.comments.entries()) {
        db.comments.push({
          id: `comment_${p.key}_${i}`,
          orgId,
          postId,
          authorId: byName.get(c.author),
          authorName: c.author,
          body: c.body[lang],
          isInternal: Boolean(c.internal),
          createdAt: hoursAgo(c.ageHours),
        });
      }
    }
  }
  return db;
}

export class LocalBackend implements Backend {
  readonly kind = "local" as const;
  private db: LocalDb | null = null;

  constructor(
    private readonly store: KeyValueStore,
    private readonly seedLang: () => SeedLang = () => "en",
  ) {}

  /** Wipes the demo and loads fresh demo data in the current language. */
  async reset(): Promise<void> {
    this.db = await seedDb(this.seedLang());
    this.store.removeItem(SESSION_KEY);
    this.save(false);
  }

  /**
   * Reloads the demo data in the current language, but only while the visitor has not changed
   * anything, so their own posts and votes are never lost. The session is kept: demo ids are stable.
   * Returns true when the data was replaced.
   */
  async relocalize(): Promise<boolean> {
    const db = await this.load();
    const lang = this.seedLang();
    if (db.edited || (db.lang ?? "en") === lang) return false;
    this.db = await seedDb(lang);
    this.save(false);
    return true;
  }

  private async load(): Promise<LocalDb> {
    if (this.db) return this.db;
    const raw = this.store.getItem(DB_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as LocalDb;
        if (parsed?.version === 1 && Array.isArray(parsed.orgs))
          return (this.db = parsed);
      } catch {
        // Broken JSON: start over with fresh demo data.
      }
    }
    this.db = await seedDb(this.seedLang());
    this.save(false);
    return this.db;
  }

  private save(edited = true) {
    if (edited && this.db) this.db.edited = true;
    try {
      this.store.setItem(DB_KEY, JSON.stringify(this.db));
    } catch {
      // Storage full or blocked: keep working in memory.
    }
  }

  private userId(): string {
    const id = this.store.getItem(SESSION_KEY);
    if (!id) fail(401, "unauthorized", "Sign in first");
    return id;
  }

  private visitorKey(): string {
    let token = this.store.getItem(VISITOR_KEY);
    if (!token) {
      token = randomId("v");
      this.store.setItem(VISITOR_KEY, token);
    }
    return `visitor:${token}`;
  }

  /** Same contract as the API's inOrg: 404 when the user is not a member. */
  private async ctx(slug: string) {
    const db = await this.load();
    const userId = this.userId();
    const org = db.orgs.find((o) => o.slug === slug);
    const membership =
      org &&
      db.memberships.find((m) => m.orgId === org.id && m.userId === userId);
    if (!org || !membership) fail(404, "not_found", "Organization not found");
    const user = db.users.find((u) => u.id === userId)!;
    const require = (action: Action) => {
      if (!can(membership.role, action))
        fail(403, "forbidden", "You do not have permission to do this");
    };
    return { db, org, userId, name: user.name, role: membership.role, require };
  }

  private usage(db: LocalDb, orgId: string): Usage {
    return {
      boards: db.boards.filter((b) => b.orgId === orgId).length,
      members: db.memberships.filter((m) => m.orgId === orgId).length,
      posts: db.posts.filter((p) => p.orgId === orgId).length,
    };
  }

  private toPost(
    db: LocalDb,
    p: LocalDb["posts"][number],
    voterKey?: string,
    publicView = false,
  ): Post {
    const { orgId: _o, authorId: _a, ...rest } = p;
    return {
      ...rest,
      commentCount: db.comments.filter(
        (c) => c.postId === p.id && (!publicView || !c.isInternal),
      ).length,
      votedByMe: voterKey
        ? db.votes.some((v) => v.postId === p.id && v.voterKey === voterKey)
        : false,
    };
  }

  private toBoard(db: LocalDb, b: LocalDb["boards"][number]): Board {
    const { orgId: _o, ...rest } = b;
    return {
      ...rest,
      postCount: db.posts.filter((p) => p.boardId === b.id).length,
    };
  }

  private list(
    db: LocalDb,
    orgId: string,
    boardIds: string[] | undefined,
    filter: PostFilter,
    voterKey: string,
    publicView = false,
  ): PostPage {
    const rows = db.posts
      .filter(
        (p) =>
          p.orgId === orgId &&
          (!boardIds || boardIds.includes(p.boardId)) &&
          (!filter.status || p.status === filter.status),
      )
      .map((p) => this.toPost(db, p, voterKey, publicView))
      .filter((p) => matchesQuery(p, filter.q));
    return {
      posts: sortPosts(rows, filter.sort ?? "trending").slice(0, 50),
      total: rows.length,
    };
  }

  private addPost(
    db: LocalDb,
    org: Organization,
    input: {
      boardId: string;
      title: string;
      body: string;
      authorId?: string;
      authorName: string;
    },
    onlyPublic = false,
  ): Post {
    check(validatePost(input));
    const board = db.boards.find(
      (b) =>
        b.id === input.boardId &&
        b.orgId === org.id &&
        (!onlyPublic || b.isPublic),
    );
    if (!board) fail(404, "not_found", "Board not found");
    if (!canAdd(org.plan, this.usage(db, org.id), "posts"))
      fail(402, "plan_limit", "Post limit reached", { limit: "posts" });
    const post = {
      id: randomId("post_"),
      orgId: org.id,
      boardId: board.id,
      title: input.title.trim(),
      body: input.body.trim(),
      status: "OPEN" as Status,
      authorId: input.authorId,
      authorName: input.authorName,
      voteCount: 0,
      createdAt: now(),
      updatedAt: now(),
    };
    db.posts.push(post);
    this.save();
    return this.toPost(db, post);
  }

  private toggle(db: LocalDb, orgId: string, postId: string, voterKey: string) {
    const post = db.posts.find((p) => p.id === postId && p.orgId === orgId);
    if (!post) fail(404, "not_found", "Post not found");
    const i = db.votes.findIndex(
      (v) => v.postId === postId && v.voterKey === voterKey,
    );
    if (i >= 0) {
      db.votes.splice(i, 1);
      post.voteCount = Math.max(0, post.voteCount - 1);
    } else {
      db.votes.push({ orgId, postId, voterKey });
      post.voteCount++;
    }
    this.save();
    return { voted: i < 0, voteCount: post.voteCount };
  }

  // ---- account ---------------------------------------------------------

  async signIn(email: string, password: string) {
    const db = await this.load();
    const user = db.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || user.passwordHash !== (await hash(password)))
      fail(401, "invalid_credentials", "Email or password is wrong");
    this.store.setItem(SESSION_KEY, user.id);
  }

  async signUp(input: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
  }) {
    check(validateSignup(input));
    const db = await this.load();
    const email = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email))
      fail(409, "email_taken", "An account with this email already exists");
    const user = {
      id: randomId("user_"),
      name: input.name.trim(),
      email,
      passwordHash: await hash(input.password),
      createdAt: now(),
    };
    db.users.push(user);
    this.store.setItem(SESSION_KEY, user.id);
    const org = this.newOrg(db, user.id, input.organizationName);
    return { slug: org.slug };
  }

  private newOrg(db: LocalDb, userId: string, name: string): Organization {
    const org: Organization = {
      id: randomId("org_"),
      name: name.trim(),
      slug: uniqueSlug(slugify(name), (s) => db.orgs.some((o) => o.slug === s)),
      plan: "FREE",
      createdAt: now(),
    };
    db.orgs.push(org);
    db.memberships.push({
      orgId: org.id,
      userId,
      role: "OWNER",
      createdAt: now(),
    });
    db.boards.push({
      id: randomId("board_"),
      orgId: org.id,
      name: "Feedback",
      slug: "feedback",
      description: "",
      isPublic: true,
      createdAt: now(),
    });
    this.save();
    return org;
  }

  signOut() {
    this.store.removeItem(SESSION_KEY);
  }

  async session() {
    const db = await this.load();
    const id = this.store.getItem(SESSION_KEY);
    const user = db.users.find((u) => u.id === id);
    if (!user) return null;
    const organizations: OrgWithRole[] = db.memberships
      .filter((m) => m.userId === user.id)
      .map((m) => ({
        ...db.orgs.find((o) => o.id === m.orgId)!,
        role: m.role,
      }));
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      organizations,
    };
  }

  async updateProfile(name: string) {
    const db = await this.load();
    const user = db.users.find((u) => u.id === this.userId());
    const v = name.trim();
    check({
      name: !v
        ? "required"
        : v.length < LIMITS.name.min
          ? "too_short"
          : v.length > LIMITS.name.max
            ? "too_long"
            : undefined,
    });
    if (user) user.name = v;
    this.save();
  }

  async createOrganization(name: string) {
    const db = await this.load();
    const userId = this.userId();
    const n = name.trim();
    check({
      name: !n
        ? "required"
        : n.length < LIMITS.orgName.min
          ? "too_short"
          : n.length > LIMITS.orgName.max
            ? "too_long"
            : undefined,
    });
    return { ...this.newOrg(db, userId, n), role: "OWNER" as Role };
  }

  // ---- organization ----------------------------------------------------

  async org(slug: string) {
    const { db, org, role } = await this.ctx(slug);
    return {
      organization: org,
      role,
      usage: this.usage(db, org.id),
      limits: limitsJson(org.plan),
    };
  }

  async renameOrg(slug: string, name: string) {
    const { org, require } = await this.ctx(slug);
    require("org:rename");
    const n = name.trim();
    check({
      name: !n
        ? "required"
        : n.length < LIMITS.orgName.min
          ? "too_short"
          : n.length > LIMITS.orgName.max
            ? "too_long"
            : undefined,
    });
    org.name = n;
    this.save();
  }

  async checkout(slug: string, plan: Plan) {
    const { db, org, require } = await this.ctx(slug);
    require("billing:manage");
    const blockers = blockersForPlan(plan, this.usage(db, org.id));
    if (blockers.length)
      fail(402, "plan_limit", "Current usage does not fit this plan", {
        blockers,
      });
    org.plan = plan;
    this.save();
  }

  // ---- boards -----------------------------------------------------------

  async boards(slug: string) {
    const { db, org } = await this.ctx(slug);
    return db.boards
      .filter((b) => b.orgId === org.id)
      .map((b) => this.toBoard(db, b));
  }

  async createBoard(
    slug: string,
    input: { name: string; description: string; isPublic: boolean },
  ) {
    const { db, org, require } = await this.ctx(slug);
    require("board:manage");
    check(validateBoard(input));
    if (!canAdd(org.plan, this.usage(db, org.id), "boards"))
      fail(402, "plan_limit", "Board limit reached", { limit: "boards" });
    const board = {
      id: randomId("board_"),
      orgId: org.id,
      name: input.name.trim(),
      slug: uniqueSlug(slugify(input.name), (s) =>
        db.boards.some((b) => b.orgId === org.id && b.slug === s),
      ),
      description: input.description.trim(),
      isPublic: input.isPublic,
      createdAt: now(),
    };
    db.boards.push(board);
    this.save();
    return this.toBoard(db, board);
  }

  async updateBoard(
    slug: string,
    id: string,
    input: { name?: string; description?: string; isPublic?: boolean },
  ) {
    const { db, org, require } = await this.ctx(slug);
    require("board:manage");
    const board = db.boards.find((b) => b.id === id && b.orgId === org.id);
    if (!board) fail(404, "not_found", "Board not found");
    check(
      validateBoard({
        name: input.name ?? board.name,
        description: input.description ?? board.description,
      }),
    );
    if (input.name !== undefined) board.name = input.name.trim();
    if (input.description !== undefined)
      board.description = input.description.trim();
    if (input.isPublic !== undefined) board.isPublic = input.isPublic;
    this.save();
  }

  async deleteBoard(slug: string, id: string) {
    const { db, org, require } = await this.ctx(slug);
    require("board:manage");
    if (!db.boards.some((b) => b.id === id && b.orgId === org.id))
      fail(404, "not_found", "Board not found");
    const postIds = new Set(
      db.posts.filter((p) => p.boardId === id).map((p) => p.id),
    );
    db.boards = db.boards.filter((b) => b.id !== id);
    db.posts = db.posts.filter((p) => !postIds.has(p.id));
    db.votes = db.votes.filter((v) => !postIds.has(v.postId));
    db.comments = db.comments.filter((c) => !postIds.has(c.postId));
    this.save();
  }

  // ---- posts ------------------------------------------------------------

  async posts(slug: string, filter: PostFilter) {
    const { db, org, userId } = await this.ctx(slug);
    return this.list(
      db,
      org.id,
      filter.boardId ? [filter.boardId] : undefined,
      filter,
      `user:${userId}`,
    );
  }

  async post(slug: string, id: string): Promise<PostDetail> {
    const { db, org, userId } = await this.ctx(slug);
    const post = db.posts.find((p) => p.id === id && p.orgId === org.id);
    if (!post) fail(404, "not_found", "Post not found");
    const comments = db.comments
      .filter((c) => c.postId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ orgId: _o, authorId: _a, ...c }) => c);
    return { post: this.toPost(db, post, `user:${userId}`), comments };
  }

  async createPost(
    slug: string,
    input: { boardId: string; title: string; body: string },
  ) {
    const { db, org, userId, name, require } = await this.ctx(slug);
    require("post:create");
    return this.addPost(db, org, {
      ...input,
      authorId: userId,
      authorName: name,
    });
  }

  async updatePost(
    slug: string,
    id: string,
    input: { title?: string; body?: string; status?: Status; boardId?: string },
  ) {
    const { db, org, userId, require } = await this.ctx(slug);
    const post = db.posts.find((p) => p.id === id && p.orgId === org.id);
    if (!post) fail(404, "not_found", "Post not found");
    if (
      (input.title !== undefined || input.body !== undefined) &&
      post.authorId !== userId
    )
      require("post:edit-any");
    if (input.status !== undefined || input.boardId !== undefined)
      require("post:set-status");
    if (input.status !== undefined && !isStatus(input.status))
      check({ status: "invalid_value" });
    check(
      validatePost({
        title: input.title ?? post.title,
        body: input.body ?? post.body,
      }),
    );
    if (
      input.boardId &&
      !db.boards.some((b) => b.id === input.boardId && b.orgId === org.id)
    )
      fail(404, "not_found", "Board not found");
    if (input.title !== undefined) post.title = input.title.trim();
    if (input.body !== undefined) post.body = input.body.trim();
    if (input.status !== undefined) post.status = input.status;
    if (input.boardId !== undefined) post.boardId = input.boardId;
    post.updatedAt = now();
    this.save();
    return this.toPost(db, post, `user:${userId}`);
  }

  async deletePost(slug: string, id: string) {
    const { db, org, userId, require } = await this.ctx(slug);
    const post = db.posts.find((p) => p.id === id && p.orgId === org.id);
    if (!post) fail(404, "not_found", "Post not found");
    if (post.authorId !== userId) require("post:delete");
    db.posts = db.posts.filter((p) => p.id !== id);
    db.votes = db.votes.filter((v) => v.postId !== id);
    db.comments = db.comments.filter((c) => c.postId !== id);
    this.save();
  }

  async vote(slug: string, id: string) {
    const { db, org, userId, require } = await this.ctx(slug);
    require("post:vote");
    return this.toggle(db, org.id, id, `user:${userId}`);
  }

  async comment(
    slug: string,
    postId: string,
    input: { body: string; isInternal: boolean },
  ) {
    const { db, org, userId, name, require } = await this.ctx(slug);
    require("comment:create");
    if (input.isInternal) require("comment:internal");
    check(validateComment(input));
    if (!db.posts.some((p) => p.id === postId && p.orgId === org.id))
      fail(404, "not_found", "Post not found");
    const comment = {
      id: randomId("comment_"),
      orgId: org.id,
      postId,
      authorId: userId,
      authorName: name,
      body: input.body.trim(),
      isInternal: input.isInternal,
      createdAt: now(),
    };
    db.comments.push(comment);
    this.save();
    const { orgId: _o, authorId: _a, ...rest } = comment;
    return rest;
  }

  async deleteComment(slug: string, id: string) {
    const { db, org, userId, require } = await this.ctx(slug);
    const comment = db.comments.find((c) => c.id === id && c.orgId === org.id);
    if (!comment) fail(404, "not_found", "Comment not found");
    if (comment.authorId !== userId) require("post:delete");
    db.comments = db.comments.filter((c) => c.id !== id);
    this.save();
  }

  // ---- members ----------------------------------------------------------

  async members(slug: string) {
    const { db, org, role } = await this.ctx(slug);
    const members = db.memberships
      .filter((m) => m.orgId === org.id)
      .map((m) => {
        const u = db.users.find((x) => x.id === m.userId)!;
        return {
          userId: u.id,
          name: u.name,
          email: u.email,
          role: m.role,
          joinedAt: m.createdAt,
        };
      });
    const invitations =
      role === "MEMBER"
        ? []
        : db.invitations
            .filter((i) => i.orgId === org.id && !i.acceptedAt)
            .map(({ orgId: _o, acceptedAt: _a, ...i }) => i);
    return { members, invitations };
  }

  async invite(slug: string, email: string, role: Role) {
    const { db, org, role: actorRole, require } = await this.ctx(slug);
    require("member:invite");
    check({
      email: isEmail(email) ? undefined : "invalid_email",
      role: isRole(role) && role !== "OWNER" ? undefined : "invalid_value",
    });
    if (role === "ADMIN" && actorRole !== "OWNER")
      fail(403, "forbidden", "Only owners can invite admins");
    if (!canAdd(org.plan, this.usage(db, org.id), "members"))
      fail(402, "plan_limit", "No free seats", { limit: "members" });
    const normalized = email.trim().toLowerCase();
    const memberIds = new Set(
      db.memberships.filter((m) => m.orgId === org.id).map((m) => m.userId),
    );
    if (db.users.some((u) => u.email === normalized && memberIds.has(u.id)))
      fail(409, "already_member", "Already a member");
    const invitation = {
      id: randomId("inv_"),
      orgId: org.id,
      email: normalized,
      role,
      token: randomId("t"),
      createdAt: now(),
    };
    db.invitations.push(invitation);
    this.save();
    const { orgId: _o, ...rest } = invitation;
    return rest;
  }

  async cancelInvitation(slug: string, id: string) {
    const { db, org, require } = await this.ctx(slug);
    require("member:invite");
    const before = db.invitations.length;
    db.invitations = db.invitations.filter(
      (i) => !(i.id === id && i.orgId === org.id && !i.acceptedAt),
    );
    if (db.invitations.length === before)
      fail(404, "not_found", "Invitation not found");
    this.save();
  }

  async setRole(slug: string, userId: string, role: Role) {
    const { db, org, userId: me, role: myRole, require } = await this.ctx(slug);
    require("member:set-role");
    check({ role: isRole(role) ? undefined : "invalid_value" });
    const target = db.memberships.find(
      (m) => m.orgId === org.id && m.userId === userId,
    );
    if (!target) fail(404, "not_found", "Member not found");
    if (!canManageMember({ userId: me, role: myRole }, target))
      fail(403, "forbidden", "You cannot change this member");
    target.role = role;
    this.save();
  }

  async removeMember(slug: string, userId: string) {
    const { db, org, userId: me, role: myRole } = await this.ctx(slug);
    const target = db.memberships.find(
      (m) => m.orgId === org.id && m.userId === userId,
    );
    if (!target) fail(404, "not_found", "Member not found");
    if (userId === me) {
      const owners = db.memberships.filter(
        (m) => m.orgId === org.id && m.role === "OWNER",
      ).length;
      if (target.role === "OWNER" && owners === 1)
        fail(403, "forbidden", "Make someone else owner before you leave");
    } else if (!canManageMember({ userId: me, role: myRole }, target)) {
      fail(403, "forbidden", "You cannot remove this member");
    }
    db.memberships = db.memberships.filter((m) => m !== target);
    this.save();
  }

  async acceptInvitation(token: string) {
    const db = await this.load();
    const userId = this.userId();
    const invitation = db.invitations.find(
      (i) => i.token === token && !i.acceptedAt,
    );
    if (!invitation) fail(404, "not_found", "Invitation not found");
    const user = db.users.find((u) => u.id === userId)!;
    if (user.email !== invitation.email)
      fail(
        403,
        "forbidden",
        "This invitation was sent to another email address",
      );
    const org = db.orgs.find((o) => o.id === invitation.orgId)!;
    if (db.memberships.some((m) => m.orgId === org.id && m.userId === userId))
      fail(409, "already_member", "Already a member");
    if (!canAdd(org.plan, this.usage(db, org.id), "members"))
      fail(402, "plan_limit", "No free seats", { limit: "members" });
    db.memberships.push({
      orgId: org.id,
      userId,
      role: invitation.role,
      createdAt: now(),
    });
    invitation.acceptedAt = now();
    this.save();
    return { ...org, role: invitation.role };
  }

  // ---- public portal ----------------------------------------------------

  private async publicCtx(slug: string) {
    const db = await this.load();
    const org = db.orgs.find((o) => o.slug === slug);
    if (!org) fail(404, "not_found", "Organization not found");
    const boardIds = db.boards
      .filter((b) => b.orgId === org.id && b.isPublic)
      .map((b) => b.id);
    return { db, org, boardIds };
  }

  async publicOrg(slug: string) {
    const { db, org, boardIds } = await this.publicCtx(slug);
    return {
      organization: { name: org.name, slug: org.slug },
      boards: db.boards
        .filter((b) => boardIds.includes(b.id))
        .map((b) => this.toBoard(db, b)),
    };
  }

  async publicPosts(slug: string, filter: PostFilter) {
    const { db, org, boardIds } = await this.publicCtx(slug);
    const ids = filter.boardId
      ? boardIds.filter((id) => id === filter.boardId)
      : boardIds;
    return this.list(db, org.id, ids, filter, this.visitorKey(), true);
  }

  async publicPost(slug: string, id: string) {
    const { db, boardIds } = await this.publicCtx(slug);
    const post = db.posts.find(
      (p) => p.id === id && boardIds.includes(p.boardId),
    );
    if (!post) fail(404, "not_found", "Post not found");
    const comments = db.comments
      .filter((c) => c.postId === id && !c.isInternal)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ orgId: _o, authorId: _a, ...c }) => c);
    return { post: this.toPost(db, post, this.visitorKey(), true), comments };
  }

  async publicRoadmap(slug: string) {
    const { db, boardIds } = await this.publicCtx(slug);
    const posts = db.posts
      .filter(
        (p) =>
          boardIds.includes(p.boardId) && ROADMAP_COLUMNS.includes(p.status),
      )
      .map((p) => this.toPost(db, p, undefined, true));
    const groups = groupRoadmap(posts);
    return {
      columns: ROADMAP_COLUMNS.map((status) => ({
        status,
        posts: groups[status],
      })),
    };
  }

  async publicVote(slug: string, id: string) {
    const { db, org, boardIds } = await this.publicCtx(slug);
    if (!db.posts.some((p) => p.id === id && boardIds.includes(p.boardId)))
      fail(404, "not_found", "Post not found");
    return this.toggle(db, org.id, id, this.visitorKey());
  }

  async publicSubmit(
    slug: string,
    input: { boardId: string; title: string; body: string; authorName: string },
  ) {
    const { db, org } = await this.publicCtx(slug);
    return this.addPost(
      db,
      org,
      {
        ...input,
        authorName: input.authorName.trim().slice(0, 60) || "Anonymous",
      },
      true,
    );
  }
}
