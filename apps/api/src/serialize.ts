import type { Board, Comment, Invitation, Member, Organization, Post, User } from "@signalboard/core";
import type * as M from "./generated/prisma/models.js";

const iso = (d: Date) => d.toISOString();

export const toOrg = (o: M.OrganizationModel): Organization => ({
  id: o.id,
  name: o.name,
  slug: o.slug,
  plan: o.plan,
  createdAt: iso(o.createdAt),
});

export const toUser = (u: M.UserModel): User => ({ id: u.id, name: u.name, email: u.email, createdAt: iso(u.createdAt) });

export const toMember = (m: M.MembershipModel & { user: M.UserModel }): Member => ({
  userId: m.userId,
  name: m.user.name,
  email: m.user.email,
  role: m.role,
  joinedAt: iso(m.createdAt),
});

export const toBoard = (b: M.BoardModel & { _count?: { posts: number } }): Board => ({
  id: b.id,
  name: b.name,
  slug: b.slug,
  description: b.description,
  isPublic: b.isPublic,
  postCount: b._count?.posts ?? 0,
  createdAt: iso(b.createdAt),
});

export const toPost = (p: M.PostModel & { _count?: { comments: number } }, votedByMe = false): Post => ({
  id: p.id,
  boardId: p.boardId,
  title: p.title,
  body: p.body,
  status: p.status,
  authorName: p.authorName,
  voteCount: p.voteCount,
  commentCount: p._count?.comments ?? 0,
  votedByMe,
  createdAt: iso(p.createdAt),
  updatedAt: iso(p.updatedAt),
});

export const toComment = (c: M.CommentModel): Comment => ({
  id: c.id,
  postId: c.postId,
  authorName: c.authorName,
  body: c.body,
  isInternal: c.isInternal,
  createdAt: iso(c.createdAt),
});

export const toInvitation = (i: M.InvitationModel): Invitation => ({
  id: i.id,
  email: i.email,
  role: i.role,
  token: i.token,
  createdAt: iso(i.createdAt),
});
