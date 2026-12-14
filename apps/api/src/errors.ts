import type { FieldError } from "@signalboard/core";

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
  | "internal";

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, "not_found", `${what} not found`);
export const forbidden = (message = "You do not have permission to do this") => new AppError(403, "forbidden", message);

export function invalid(fields: Partial<Record<string, FieldError | undefined>>): AppError | undefined {
  const failed = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
  return Object.keys(failed).length ? new AppError(400, "validation_failed", "Some fields are invalid", { fields: failed }) : undefined;
}

export function assertValid(fields: Partial<Record<string, FieldError | undefined>>): void {
  const error = invalid(fields);
  if (error) throw error;
}
