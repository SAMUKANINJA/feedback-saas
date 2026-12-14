import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "./generated/prisma/client.js";

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

export function createDb(databaseUrl: string): Db {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

export interface TenantContext {
  orgId?: string;
  userId?: string;
  inviteToken?: string;
}

/**
 * Runs `fn` in a transaction where PostgreSQL row-level security sees only the
 * given organization. The settings are local to the transaction, so they never
 * leak to the next request that reuses the connection.
 */
export function withTenant<T>(db: Db, ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await setTenant(tx, ctx);
    return fn(tx);
  });
}

/** Changes the tenant settings inside an open transaction. */
export async function setTenant(tx: Tx, ctx: TenantContext): Promise<void> {
  await tx.$executeRaw`SELECT
    set_config('app.org_id', ${ctx.orgId ?? ""}, true),
    set_config('app.user_id', ${ctx.userId ?? ""}, true),
    set_config('app.invite_token', ${ctx.inviteToken ?? ""}, true)`;
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
