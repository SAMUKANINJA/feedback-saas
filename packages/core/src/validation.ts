import { ROLES, STATUSES, type Role, type Status } from "./types.js";
import { normalize } from "./ranking.js";

/** Error codes, translated by the web app and returned as-is by the API. */
export type FieldError =
  | "required"
  | "too_short"
  | "too_long"
  | "invalid_email"
  | "invalid_slug"
  | "invalid_value"
  | "weak_password";

export type Errors<K extends string> = Partial<Record<K, FieldError>>;

export const LIMITS = {
  name: { min: 2, max: 80 },
  orgName: { min: 2, max: 60 },
  boardName: { min: 2, max: 40 },
  boardDescription: { max: 200 },
  title: { min: 4, max: 120 },
  body: { max: 4000 },
  comment: { min: 1, max: 2000 },
  password: { min: 8, max: 128 },
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function text(value: unknown, min: number, max: number, required = true): FieldError | undefined {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) return required ? "required" : undefined;
  if (v.length < min) return "too_short";
  if (v.length > max) return "too_long";
  return undefined;
}

function clean<K extends string>(errors: Record<K, FieldError | undefined>): Errors<K> {
  const out: Errors<K> = {};
  for (const [k, v] of Object.entries(errors) as [K, FieldError | undefined][]) if (v) out[k] = v;
  return out;
}

export function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && EMAIL.test(value.trim());
}

export function validateSignup(input: { name?: unknown; email?: unknown; password?: unknown; organizationName?: unknown }) {
  const pw = typeof input.password === "string" ? input.password : "";
  return clean({
    name: text(input.name, LIMITS.name.min, LIMITS.name.max),
    email: input.email ? (isEmail(input.email) ? undefined : "invalid_email") : "required",
    password: !pw
      ? "required"
      : pw.length < LIMITS.password.min
        ? "weak_password"
        : pw.length > LIMITS.password.max
          ? "too_long"
          : !/[a-zA-Z]/.test(pw) || !/\d/.test(pw)
            ? "weak_password"
            : undefined,
    organizationName: text(input.organizationName, LIMITS.orgName.min, LIMITS.orgName.max),
  });
}

export function validateBoard(input: { name?: unknown; description?: unknown }) {
  return clean({
    name: text(input.name, LIMITS.boardName.min, LIMITS.boardName.max),
    description: text(input.description, 0, LIMITS.boardDescription.max, false),
  });
}

export function validatePost(input: { title?: unknown; body?: unknown }) {
  return clean({
    title: text(input.title, LIMITS.title.min, LIMITS.title.max),
    body: text(input.body, 0, LIMITS.body.max, false),
  });
}

export function validateComment(input: { body?: unknown }) {
  return clean({ body: text(input.body, LIMITS.comment.min, LIMITS.comment.max) });
}

export function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 48 && SLUG.test(value);
}

/** "Café & Co. Ltda" -> "cafe-co-ltda". Falls back to "workspace" when nothing is left. */
export function slugify(text: string): string {
  const slug = normalize(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "workspace";
}

/** Returns `base`, or `base-2`, `base-3`... until it is not taken. */
export function uniqueSlug(base: string, taken: (slug: string) => boolean): string {
  if (!taken(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken(candidate)) return candidate;
  }
}
