export const PLANS = ["FREE", "PRO"] as const;
export type Plan = (typeof PLANS)[number];

export const ROLES = ["OWNER", "ADMIN", "MEMBER"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ["OPEN", "PLANNED", "IN_PROGRESS", "DONE", "CLOSED"] as const;
export type Status = (typeof STATUSES)[number];

export const SORTS = ["trending", "top", "new"] as const;
export type Sort = (typeof SORTS)[number];

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: Plan;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

export interface Board {
  id: string;
  name: string;
  slug: string;
  description: string;
  isPublic: boolean;
  postCount: number;
  createdAt: string;
}

export interface Post {
  id: string;
  boardId: string;
  title: string;
  body: string;
  status: Status;
  authorName: string;
  voteCount: number;
  commentCount: number;
  votedByMe: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorName: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  token: string;
  createdAt: string;
}

export interface Usage {
  boards: number;
  members: number;
  posts: number;
}

export interface PostFilter {
  boardId?: string;
  status?: Status;
  sort?: Sort;
  q?: string;
}
