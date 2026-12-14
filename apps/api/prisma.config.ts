import { defineConfig } from "prisma/config";

// `prisma generate` needs no database, so builds work without DATABASE_URL.
// Migrations and the app itself read the real value.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/signalboard" },
});
