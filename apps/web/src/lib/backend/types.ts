import type {
  Board,
  Comment,
  FieldError,
  Invitation,
  LimitKey,
  Member,
  Organization,
  Plan,
  Post,
  PostFilter,
  Role,
  Status,
  Usage,
  User,
} from "@signalboard/core";

export type OrgWithRole = Organization & { role: Role };
export type Limits = Record<LimitKey, number | null>;

export interface OrgDetails {
  organization: Organization;
  role: Role;
  usage: Usage;
  limits: Limits;
}

export interface PostPage {
  posts: Post[];
  total: number;
}

export interface PostDetail {
  post: Post;
  comments: Comment[];
}

export interface Session {
  user: User;
  organizations: OrgWithRole[];
}

export interface PublicOrg {
  organization: { name: string; slug: string };
  boards: Board[];
}

export interface Roadmap {
  columns: { status: Status; posts: Post[] }[];
}

/**
 * Everything the web app needs from a backend. Two implementations:
 * HttpBackend calls the Fastify API, LocalBackend keeps a demo database in the browser.
 * Both follow the same rules from @signalboard/core and raise the same error codes.
 */
export interface Backend {
  readonly kind: "http" | "local";

  signIn(email: string, password: string): Promise<void>;
  signUp(input: { name: string; email: string; password: string; organizationName: string }): Promise<{ slug: string }>;
  signOut(): void;
  session(): Promise<Session | null>;
  updateProfile(name: string): Promise<void>;
  createOrganization(name: string): Promise<OrgWithRole>;

  org(slug: string): Promise<OrgDetails>;
  renameOrg(slug: string, name: string): Promise<void>;
  checkout(slug: string, plan: Plan): Promise<void>;

  boards(slug: string): Promise<Board[]>;
  createBoard(slug: string, input: { name: string; description: string; isPublic: boolean }): Promise<Board>;
  updateBoard(slug: string, id: string, input: { name?: string; description?: string; isPublic?: boolean }): Promise<void>;
  deleteBoard(slug: string, id: string): Promise<void>;

  posts(slug: string, filter: PostFilter): Promise<PostPage>;
  post(slug: string, id: string): Promise<PostDetail>;
  createPost(slug: string, input: { boardId: string; title: string; body: string }): Promise<Post>;
  updatePost(slug: string, id: string, input: { title?: string; body?: string; status?: Status; boardId?: string }): Promise<Post>;
  deletePost(slug: string, id: string): Promise<void>;
  vote(slug: string, id: string): Promise<{ voted: boolean; voteCount: number }>;
  comment(slug: string, postId: string, input: { body: string; isInternal: boolean }): Promise<Comment>;
  deleteComment(slug: string, id: string): Promise<void>;

  members(slug: string): Promise<{ members: Member[]; invitations: Invitation[] }>;
  invite(slug: string, email: string, role: Role): Promise<Invitation>;
  cancelInvitation(slug: string, id: string): Promise<void>;
  setRole(slug: string, userId: string, role: Role): Promise<void>;
  removeMember(slug: string, userId: string): Promise<void>;
  acceptInvitation(token: string): Promise<OrgWithRole>;

  publicOrg(slug: string): Promise<PublicOrg>;
  publicPosts(slug: string, filter: PostFilter): Promise<PostPage>;
  publicPost(slug: string, id: string): Promise<PostDetail>;
  publicRoadmap(slug: string): Promise<Roadmap>;
  publicVote(slug: string, id: string): Promise<{ voted: boolean; voteCount: number }>;
  publicSubmit(slug: string, input: { boardId: string; title: string; body: string; authorName: string }): Promise<Post>;
}

export type ErrorCode =
  | "validation_failed"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "email_taken"
  | "invalid_credentials"
  | "plan_limit"
  | "already_member"
  | "rate_limited"
  | "network"
  | "internal";

export class BackendError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly fields: Partial<Record<string, FieldError>> = {},
    readonly limit?: LimitKey,
    readonly blockers: LimitKey[] = [],
  ) {
    super(message);
  }
}
