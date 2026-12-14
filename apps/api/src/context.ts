import { can, type Action, type Plan, type Role, type Usage } from "@signalboard/core";
import type { FastifyRequest } from "fastify";
import { withTenant, type Db, type Tx } from "./db.js";
import { AppError, forbidden, notFound } from "./errors.js";

export interface Actor {
  userId: string;
  name: string;
  role: Role;
}

export interface OrgContext {
  tx: Tx;
  org: { id: string; name: string; slug: string; plan: Plan };
  actor: Actor;
  /** Throws 403 unless the actor's role allows the action. */
  require: (action: Action) => void;
}

export function userIdOf(request: FastifyRequest): string {
  const sub = (request.user as { sub?: string } | undefined)?.sub;
  if (!sub) throw new AppError(401, "unauthorized", "Sign in first");
  return sub;
}

/**
 * Opens a tenant transaction for a signed-in member of the organization.
 * Organizations the user does not belong to answer 404, so their existence is not revealed.
 */
export async function inOrg<T>(db: Db, request: FastifyRequest, slug: string, fn: (ctx: OrgContext) => Promise<T>): Promise<T> {
  const userId = userIdOf(request);
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) throw notFound("Organization");
  return withTenant(db, { orgId: org.id, userId }, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { orgId_userId: { orgId: org.id, userId } },
      include: { user: true },
    });
    if (!membership) throw notFound("Organization");
    const actor: Actor = { userId, name: membership.user.name, role: membership.role };
    return fn({
      tx,
      org,
      actor,
      require: (action) => {
        if (!can(actor.role, action)) throw forbidden();
      },
    });
  });
}

export async function usageOf(tx: Tx, orgId: string): Promise<Usage> {
  const [boards, members, posts] = await Promise.all([
    tx.board.count({ where: { orgId } }),
    tx.membership.count({ where: { orgId } }),
    tx.post.count({ where: { orgId } }),
  ]);
  return { boards, members, posts };
}
