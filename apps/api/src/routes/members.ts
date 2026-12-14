import {
  canAdd,
  canManageMember,
  isEmail,
  isRole,
  type Role,
} from "@signalboard/core";
import type { FastifyInstance } from "fastify";
import { inOrg, usageOf } from "../context.js";
import { AppError, assertValid, forbidden, notFound } from "../errors.js";
import { randomToken } from "../password.js";
import { toInvitation, toMember } from "../serialize.js";
import { bearer, body, params } from "./schemas.js";

export async function memberRoutes(app: FastifyInstance) {
  const auth = { onRequest: app.authenticate };

  app.get(
    "/orgs/:org/members",
    {
      ...auth,
      schema: {
        tags: ["members"],
        summary: "Members and open invitations",
        params: params("org"),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      return inOrg(app.db, request, slug, async ({ tx, org, actor }) => {
        const members = await tx.membership.findMany({
          where: { orgId: org.id },
          include: { user: true },
          orderBy: { createdAt: "asc" },
        });
        const canSeeInvites = actor.role !== "MEMBER";
        const invitations = canSeeInvites
          ? await tx.invitation.findMany({
              where: { orgId: org.id, acceptedAt: null },
              orderBy: { createdAt: "desc" },
            })
          : [];
        return {
          members: members.map(toMember),
          invitations: invitations.map(toInvitation),
        };
      });
    },
  );

  app.post(
    "/orgs/:org/invitations",
    {
      ...auth,
      schema: {
        tags: ["members"],
        summary:
          "Invites someone by email (admin). Returns the invitation token; this demo sends no email.",
        params: params("org"),
        body: body({ email: "string", role: "string" }, ["email"]),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug } = request.params as { org: string };
      const input = request.body as { email: string; role?: Role };
      return inOrg(
        app.db,
        request,
        slug,
        async ({ tx, org, actor, require }) => {
          require("member:invite");
          const role = input.role ?? "MEMBER";
          assertValid({
            email: isEmail(input.email) ? undefined : "invalid_email",
            role:
              isRole(role) && role !== "OWNER" ? undefined : "invalid_value",
          });
          if (role === "ADMIN" && actor.role !== "OWNER")
            throw forbidden("Only owners can invite admins");
          if (!canAdd(org.plan, await usageOf(tx, org.id), "members")) {
            throw new AppError(
              402,
              "plan_limit",
              "Your plan has no free seats",
              { limit: "members" },
            );
          }
          const email = input.email.trim().toLowerCase();
          const existing = await tx.membership.findFirst({
            where: { orgId: org.id, user: { email } },
          });
          if (existing)
            throw new AppError(
              409,
              "already_member",
              "This person is already a member",
            );
          const invitation = await tx.invitation.create({
            data: { orgId: org.id, email, role, token: randomToken() },
          });
          reply.status(201);
          return { invitation: toInvitation(invitation) };
        },
      );
    },
  );

  app.delete(
    "/orgs/:org/invitations/:invitationId",
    {
      ...auth,
      schema: {
        tags: ["members"],
        summary: "Cancels an invitation (admin)",
        params: params("org", "invitationId"),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, invitationId } = request.params as {
        org: string;
        invitationId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, require }) => {
        require("member:invite");
        const { count } = await tx.invitation.deleteMany({
          where: { id: invitationId, acceptedAt: null },
        });
        if (!count) throw notFound("Invitation");
        reply.status(204);
        return null;
      });
    },
  );

  app.patch(
    "/orgs/:org/members/:userId",
    {
      ...auth,
      schema: {
        tags: ["members"],
        summary: "Changes a member's role (owner)",
        params: params("org", "userId"),
        body: body({ role: "string" }),
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug, userId } = request.params as {
        org: string;
        userId: string;
      };
      const { role } = request.body as { role: Role };
      return inOrg(
        app.db,
        request,
        slug,
        async ({ tx, org, actor, require }) => {
          require("member:set-role");
          assertValid({ role: isRole(role) ? undefined : "invalid_value" });
          const target = await tx.membership.findUnique({
            where: { orgId_userId: { orgId: org.id, userId } },
            include: { user: true },
          });
          if (!target) throw notFound("Member");
          if (!canManageMember(actor, target))
            throw forbidden("You cannot change this member");
          const updated = await tx.membership.update({
            where: { id: target.id },
            data: { role },
            include: { user: true },
          });
          return { member: toMember(updated) };
        },
      );
    },
  );

  app.delete(
    "/orgs/:org/members/:userId",
    {
      ...auth,
      schema: {
        tags: ["members"],
        summary:
          "Removes a member (admin), or leaves the organization (yourself)",
        params: params("org", "userId"),
        ...bearer,
      },
    },
    async (request, reply) => {
      const { org: slug, userId } = request.params as {
        org: string;
        userId: string;
      };
      return inOrg(app.db, request, slug, async ({ tx, org, actor }) => {
        const target = await tx.membership.findUnique({
          where: { orgId_userId: { orgId: org.id, userId } },
        });
        if (!target) throw notFound("Member");
        const leaving = userId === actor.userId;
        if (leaving) {
          const owners = await tx.membership.count({
            where: { orgId: org.id, role: "OWNER" },
          });
          if (target.role === "OWNER" && owners === 1)
            throw forbidden("Make someone else owner before you leave");
        } else if (!canManageMember(actor, target)) {
          throw forbidden("You cannot remove this member");
        }
        await tx.membership.delete({ where: { id: target.id } });
        reply.status(204);
        return null;
      });
    },
  );
}
