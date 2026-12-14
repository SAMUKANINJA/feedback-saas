import { blockersForPlan, LIMITS, PLAN_LIMITS, PLANS, type Plan } from "@signalboard/core";
import type { FastifyInstance } from "fastify";
import { inOrg, usageOf } from "../context.js";
import { AppError, assertValid } from "../errors.js";
import { toOrg } from "../serialize.js";
import { bearer, body, params } from "./schemas.js";

const limitsJson = (plan: Plan) =>
  Object.fromEntries(Object.entries(PLAN_LIMITS[plan]).map(([k, v]) => [k, Number.isFinite(v) ? v : null]));

export async function orgRoutes(app: FastifyInstance) {
  const auth = { onRequest: app.authenticate };

  app.get(
    "/orgs/:org",
    { ...auth, schema: { tags: ["organizations"], summary: "Organization, your role, usage and plan limits", params: params("org"), ...bearer } },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      return inOrg(app.db, request, slug, async ({ tx, org, actor }) => ({
        organization: toOrg(org as never),
        role: actor.role,
        usage: await usageOf(tx, org.id),
        limits: limitsJson(org.plan),
      }));
    },
  );

  app.patch(
    "/orgs/:org",
    {
      ...auth,
      schema: { tags: ["organizations"], summary: "Renames the organization (owner)", params: params("org"), body: body({ name: "string" }), ...bearer },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      const name = String((request.body as { name: string }).name ?? "").trim();
      return inOrg(app.db, request, slug, async ({ tx, org, require }) => {
        require("org:rename");
        assertValid({
          name: !name ? "required" : name.length < LIMITS.orgName.min ? "too_short" : name.length > LIMITS.orgName.max ? "too_long" : undefined,
        });
        return { organization: toOrg(await tx.organization.update({ where: { id: org.id }, data: { name } })) };
      });
    },
  );

  app.post(
    "/orgs/:org/billing/checkout",
    {
      ...auth,
      schema: {
        tags: ["organizations"],
        summary: "Changes the plan (owner). Simulated checkout: no payment provider is called.",
        params: params("org"),
        body: { type: "object", properties: { plan: { type: "string", enum: [...PLANS] } }, required: ["plan"] },
        ...bearer,
      },
    },
    async (request) => {
      const { org: slug } = request.params as { org: string };
      const { plan } = request.body as { plan: Plan };
      return inOrg(app.db, request, slug, async ({ tx, org, require }) => {
        require("billing:manage");
        const usage = await usageOf(tx, org.id);
        const blockers = blockersForPlan(plan, usage);
        if (blockers.length) {
          throw new AppError(402, "plan_limit", "Current usage does not fit this plan", { blockers });
        }
        const updated = await tx.organization.update({ where: { id: org.id }, data: { plan } });
        return { organization: toOrg(updated), usage, limits: limitsJson(plan) };
      });
    },
  );
}
