import type { Role } from "./types.js";

export type Action =
  | "post:create"
  | "post:vote"
  | "comment:create"
  | "comment:internal"
  | "post:edit-any"
  | "post:set-status"
  | "post:delete"
  | "board:manage"
  | "member:invite"
  | "member:remove"
  | "member:set-role"
  | "org:rename"
  | "billing:manage";

const MEMBER: Action[] = ["post:create", "post:vote", "comment:create"];
const ADMIN: Action[] = [
  ...MEMBER,
  "comment:internal",
  "post:edit-any",
  "post:set-status",
  "post:delete",
  "board:manage",
  "member:invite",
  "member:remove",
];
const OWNER: Action[] = [...ADMIN, "member:set-role", "org:rename", "billing:manage"];

const GRANTS: Record<Role, ReadonlySet<Action>> = {
  MEMBER: new Set(MEMBER),
  ADMIN: new Set(ADMIN),
  OWNER: new Set(OWNER),
};

export function can(role: Role, action: Action): boolean {
  return GRANTS[role].has(action);
}

const RANK: Record<Role, number> = { MEMBER: 0, ADMIN: 1, OWNER: 2 };

/**
 * Whether `actor` may remove `target` or change the target's role.
 * Admins manage members only; owners manage everyone but themselves.
 */
export function canManageMember(actor: { userId: string; role: Role }, target: { userId: string; role: Role }): boolean {
  if (actor.userId === target.userId) return false;
  if (actor.role === "OWNER") return true;
  return actor.role === "ADMIN" && RANK[target.role] < RANK.ADMIN;
}
