import type { Board, Comment, Invitation, Member, Plan, Post, PostFilter, Role, Status } from "@signalboard/core";
import { randomId, type KeyValueStore } from "../storage";
import {
  BackendError,
  type Backend,
  type OrgDetails,
  type OrgWithRole,
  type PostDetail,
  type PostPage,
  type PublicOrg,
  type Roadmap,
  type Session,
} from "./types";

export const TOKEN_KEY = "signalboard.token";
const VISITOR_KEY = "signalboard.visitor";

/** Talks to the Signalboard API. The JWT is kept in localStorage for this demo. */
export class HttpBackend implements Backend {
  readonly kind = "http" as const;

  constructor(
    private readonly baseUrl: string,
    private readonly store: KeyValueStore,
  ) {}

  private visitor(): string {
    let token = this.store.getItem(VISITOR_KEY);
    if (!token) {
      token = randomId("v");
      this.store.setItem(VISITOR_KEY, token);
    }
    return token;
  }

  private async request<T>(method: string, path: string, body?: unknown, opts: { visitor?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = {};
    const token = this.store.getItem(TOKEN_KEY);
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    if (opts.visitor) headers["x-visitor-token"] = this.visitor();
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new BackendError(0, "network", "Could not reach the API");
    }
    if (res.status === 204) return undefined as T;
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = json?.error ?? {};
      if (res.status === 401 && path !== "/auth/login") this.store.removeItem(TOKEN_KEY);
      throw new BackendError(res.status, e.code ?? "internal", e.message ?? res.statusText, e.fields ?? {}, e.limit, e.blockers ?? []);
    }
    return json as T;
  }

  private qs(filter: PostFilter): string {
    const params = new URLSearchParams();
    if (filter.boardId) params.set("board", filter.boardId);
    if (filter.status) params.set("status", filter.status);
    if (filter.sort) params.set("sort", filter.sort);
    if (filter.q) params.set("q", filter.q);
    const s = params.toString();
    return s ? `?${s}` : "";
  }

  private o(slug: string) {
    return `/orgs/${encodeURIComponent(slug)}`;
  }

  async signIn(email: string, password: string) {
    const { token } = await this.request<{ token: string }>("POST", "/auth/login", { email, password });
    this.store.setItem(TOKEN_KEY, token);
  }

  async signUp(input: { name: string; email: string; password: string; organizationName: string }) {
    const res = await this.request<{ token: string; organization: { slug: string } }>("POST", "/auth/signup", input);
    this.store.setItem(TOKEN_KEY, res.token);
    return { slug: res.organization.slug };
  }

  signOut() {
    this.store.removeItem(TOKEN_KEY);
  }

  async session() {
    if (!this.store.getItem(TOKEN_KEY)) return null;
    try {
      return await this.request<Session>("GET", "/me");
    } catch (error) {
      if (error instanceof BackendError && error.status === 401) return null;
      throw error;
    }
  }

  async updateProfile(name: string) {
    await this.request("PATCH", "/me", { name });
  }

  async createOrganization(name: string) {
    return (await this.request<{ organization: OrgWithRole }>("POST", "/orgs", { name })).organization;
  }

  org(slug: string) {
    return this.request<OrgDetails>("GET", this.o(slug));
  }

  async renameOrg(slug: string, name: string) {
    await this.request("PATCH", this.o(slug), { name });
  }

  async checkout(slug: string, plan: Plan) {
    await this.request("POST", `${this.o(slug)}/billing/checkout`, { plan });
  }

  async boards(slug: string) {
    return (await this.request<{ boards: Board[] }>("GET", `${this.o(slug)}/boards`)).boards;
  }

  async createBoard(slug: string, input: { name: string; description: string; isPublic: boolean }) {
    return (await this.request<{ board: Board }>("POST", `${this.o(slug)}/boards`, input)).board;
  }

  async updateBoard(slug: string, id: string, input: { name?: string; description?: string; isPublic?: boolean }) {
    await this.request("PATCH", `${this.o(slug)}/boards/${id}`, input);
  }

  async deleteBoard(slug: string, id: string) {
    await this.request("DELETE", `${this.o(slug)}/boards/${id}`);
  }

  posts(slug: string, filter: PostFilter) {
    return this.request<PostPage>("GET", `${this.o(slug)}/posts${this.qs(filter)}`);
  }

  post(slug: string, id: string) {
    return this.request<PostDetail>("GET", `${this.o(slug)}/posts/${id}`);
  }

  async createPost(slug: string, input: { boardId: string; title: string; body: string }) {
    return (await this.request<{ post: Post }>("POST", `${this.o(slug)}/posts`, input)).post;
  }

  async updatePost(slug: string, id: string, input: { title?: string; body?: string; status?: Status; boardId?: string }) {
    return (await this.request<{ post: Post }>("PATCH", `${this.o(slug)}/posts/${id}`, input)).post;
  }

  async deletePost(slug: string, id: string) {
    await this.request("DELETE", `${this.o(slug)}/posts/${id}`);
  }

  vote(slug: string, id: string) {
    return this.request<{ voted: boolean; voteCount: number }>("POST", `${this.o(slug)}/posts/${id}/vote`);
  }

  async comment(slug: string, postId: string, input: { body: string; isInternal: boolean }) {
    return (await this.request<{ comment: Comment }>("POST", `${this.o(slug)}/posts/${postId}/comments`, input)).comment;
  }

  async deleteComment(slug: string, id: string) {
    await this.request("DELETE", `${this.o(slug)}/comments/${id}`);
  }

  members(slug: string) {
    return this.request<{ members: Member[]; invitations: Invitation[] }>("GET", `${this.o(slug)}/members`);
  }

  async invite(slug: string, email: string, role: Role) {
    return (await this.request<{ invitation: Invitation }>("POST", `${this.o(slug)}/invitations`, { email, role })).invitation;
  }

  async cancelInvitation(slug: string, id: string) {
    await this.request("DELETE", `${this.o(slug)}/invitations/${id}`);
  }

  async setRole(slug: string, userId: string, role: Role) {
    await this.request("PATCH", `${this.o(slug)}/members/${userId}`, { role });
  }

  async removeMember(slug: string, userId: string) {
    await this.request("DELETE", `${this.o(slug)}/members/${userId}`);
  }

  async acceptInvitation(token: string) {
    return (await this.request<{ organization: OrgWithRole }>("POST", `/invitations/${encodeURIComponent(token)}/accept`)).organization;
  }

  publicOrg(slug: string) {
    return this.request<PublicOrg>("GET", `/public/${encodeURIComponent(slug)}`);
  }

  publicPosts(slug: string, filter: PostFilter) {
    return this.request<PostPage>("GET", `/public/${encodeURIComponent(slug)}/posts${this.qs(filter)}`, undefined, { visitor: true });
  }

  publicPost(slug: string, id: string) {
    return this.request<PostDetail>("GET", `/public/${encodeURIComponent(slug)}/posts/${id}`, undefined, { visitor: true });
  }

  publicRoadmap(slug: string) {
    return this.request<Roadmap>("GET", `/public/${encodeURIComponent(slug)}/roadmap`);
  }

  publicVote(slug: string, id: string) {
    return this.request<{ voted: boolean; voteCount: number }>("POST", `/public/${encodeURIComponent(slug)}/posts/${id}/vote`, undefined, { visitor: true });
  }

  async publicSubmit(slug: string, input: { boardId: string; title: string; body: string; authorName: string }) {
    return (await this.request<{ post: Post }>("POST", `/public/${encodeURIComponent(slug)}/posts`, input)).post;
  }
}
