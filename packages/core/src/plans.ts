import type { Plan, Usage } from "./types.js";

export interface PlanLimits {
  boards: number;
  members: number;
  posts: number;
}

/** What each plan allows. Infinity means no limit. */
export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  FREE: { boards: 1, members: 3, posts: 50 },
  PRO: { boards: Infinity, members: 25, posts: Infinity },
};

/** Monthly price in US dollars, shown on the billing page. */
export const PLAN_PRICES: Record<Plan, number> = { FREE: 0, PRO: 29 };

export type LimitKey = keyof PlanLimits;

/** True when one more item of this kind still fits in the plan. */
export function canAdd(plan: Plan, usage: Usage, key: LimitKey): boolean {
  return usage[key] < PLAN_LIMITS[plan][key];
}

/** The limits that current usage already exceeds on another plan. Empty means the switch is allowed. */
export function blockersForPlan(target: Plan, usage: Usage): LimitKey[] {
  const limits = PLAN_LIMITS[target];
  return (Object.keys(limits) as LimitKey[]).filter((key) => usage[key] > limits[key]);
}
