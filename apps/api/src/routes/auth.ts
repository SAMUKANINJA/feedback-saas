import { canAdd, isEmail, LIMITS, slugify, uniqueSlug, validateSignup } from "@signalboard/core";
import type { FastifyInstance } from "fastify";
import { isUniqueViolation, setTenant, withTenant, type Tx } from "../db.js";
import { userIdOf, usageOf } from "../context.js";
import { AppError, assertValid, forbidden, notFound } from "../errors.js";
import { hashPassword, verifyPassword } from "../password.js";
import { toInvitation, toOrg, toUser } from "../serialize.js";
import { body, bearer } from "./schemas.js";

/** A real-looking hash, compared against when the email is unknown, so timing does not reveal accounts. */
const DUMMY_HASH = "scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function freeSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set(
    (await tx.organization.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((o) => o.slug),
  );
  return uniqueSlug(base, (s) => taken.has(s));
}

/** Creates an organization with the user as owner and a first board. Call inside a transaction. */
export async function createOrganization(tx: Tx, userId: string, name: string) {
  const org = await tx.organization.create({ data: { name: name.trim(), slug: await freeSlug(tx, name) } });
  await setTenant(tx, { orgId: org.id, userId });
  await tx.membership.create({ data: { orgId: org.id, userId, role: "OWNER" } });
  await tx.board.create({
    data: { orgId: org.id, name: "Feedback", slug: "feedback", description: "Share ideas and vote on what matters to you." },
  });
  return org;
}

export async function authRoutes(app: FastifyInstance) {
  const limited = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  app.post(
    "/auth/signup",
    {
      ...limited,
      schema: {
        tags: ["auth"],
        summary: "Creates an account and its first organization",
        body: body({ name: "string", email: "string", password: "string", organizationName: "string" }),
      },
    },
    async (request, reply) => {
      const input = request.body as { name: string; email: string; password: string; organizationName: string };
      assertValid(validateSignup(input));
      const email = input.email.trim().toLowerCase();
      const passwordHash = await hashPassword(input.password);
      try {
        const { user, org } = await app.db.$transaction(async (tx) => {
          const user = await tx.user.create({ data: { name: input.name.trim(), email, passwordHash } });
          const org = await createOrganization(tx, user.id, input.organizationName);
          return { user, org };
        });
        const token = app.jwt.sign({ sub: user.id });
        return reply.status(201).send({ token, user: toUser(user), organization: toOrg(org) });
      } catch (error) {
        if (isUniqueViolation(error)) throw new AppError(409, "email_taken", "An account with this email already exists");
        throw error;
      }
    },
  );

  app.post(
    "/auth/login",
    {
      ...limited,
      schema: { tags: ["auth"], summary: "Returns a token for 7 days", body: body({ email: "string", password: "string" }) },
    },
    async (request) => {
      const input = request.body as { email: string; password: string };
      const user = isEmail(input.email)
        ? await app.db.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
        : null;
      const ok = await verifyPassword(input.password ?? "", user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw new AppError(401, "invalid_credentials", "Email or password is wrong");
      return { token: app.jwt.sign({ sub: user.id }), user: toUser(user) };
    },
  );

  app.get(
    "/me",
    { onRequest: app.authenticate, schema: { tags: ["auth"], summary: "The signed-in user and their organizations", ...bearer } },
    async (request) => {
      const userId = userIdOf(request);
      return withTenant(app.db, { userId }, async (tx) => {
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user) throw new AppError(401, "unauthorized", "Sign in first");
        const memberships = await tx.membership.findMany({
          where: { userId },
          include: { org: true },
          orderBy: { createdAt: "asc" },
        });
        return { user: toUser(user), organizations: memberships.map((m) => ({ ...toOrg(m.org), role: m.role })) };
      });
    },
  );

  app.patch(
    "/me",
    {
      onRequest: app.authenticate,
      schema: { tags: ["auth"], summary: "Updates the user's name", body: body({ name: "string" }, []), ...bearer },
    },
    async (request) => {
      const input = request.body as { name?: string };
      const name = (input.name ?? "").trim();
      if (name.length < LIMITS.name.min || name.length > LIMITS.name.max) {
        assertValid({ name: name ? (name.length < LIMITS.name.min ? "too_short" : "too_long") : "required" });
      }
      const user = await app.db.user.update({ where: { id: userIdOf(request) }, data: { name } });
      return { user: toUser(user) };
    },
  );

  app.post(
    "/orgs",
    {
      onRequest: app.authenticate,
      schema: { tags: ["organizations"], summary: "Creates another organization", body: body({ name: "string" }), ...bearer },
    },
    async (request, reply) => {
      const { name } = request.body as { name: string };
      assertValid(validateSignup({ name: "ok", email: "a@b.co", password: "valid123", organizationName: name }));
      const userId = userIdOf(request);
      const org = await app.db.$transaction((tx) => createOrganization(tx, userId, name));
      return reply.status(201).send({ organization: { ...toOrg(org), role: "OWNER" } });
    },
  );

  app.post(
    "/invitations/:token/accept",
    { onRequest: app.authenticate, schema: { tags: ["members"], summary: "Joins an organization with an invitation", ...bearer } },
    async (request) => {
      const { token } = request.params as { token: string };
      const userId = userIdOf(request);
      return withTenant(app.db, { userId, inviteToken: token }, async (tx) => {
        const invitation = await tx.invitation.findUnique({ where: { token }, include: { org: true } });
        if (!invitation || invitation.acceptedAt) throw notFound("Invitation");
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (user.email !== invitation.email) throw forbidden("This invitation was sent to another email address");
        await setTenant(tx, { orgId: invitation.orgId, userId, inviteToken: token });
        if (!canAdd(invitation.org.plan, await usageOf(tx, invitation.orgId), "members")) {
          throw new AppError(402, "plan_limit", "This organization has no free seats on its plan", { limit: "members" });
        }
        const existing = await tx.membership.findUnique({ where: { orgId_userId: { orgId: invitation.orgId, userId } } });
        if (existing) throw new AppError(409, "already_member", "You are already a member of this organization");
        await tx.membership.create({ data: { orgId: invitation.orgId, userId, role: invitation.role } });
        await tx.invitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
        return { organization: { ...toOrg(invitation.org), role: invitation.role }, invitation: toInvitation(invitation) };
      });
    },
  );
}
