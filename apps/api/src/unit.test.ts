import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";
import { invalid } from "./errors.js";
import { hashPassword, randomToken, verifyPassword } from "./password.js";

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword("secret123");
    const b = await hashPassword("secret123");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("secret123", a)).toBe(true);
    expect(await verifyPassword("secret124", a)).toBe(false);
    expect(await verifyPassword("secret123", "plain-text")).toBe(false);
  });

  it("makes url-safe random tokens", () => {
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });
});

describe("config", () => {
  it("needs a database and a long JWT secret", () => {
    expect(() => loadConfig({})).toThrow("DATABASE_URL");
    expect(() => loadConfig({ DATABASE_URL: "postgres://x", JWT_SECRET: "short" })).toThrow("JWT_SECRET");
    const config = loadConfig({ DATABASE_URL: "postgres://x", JWT_SECRET: "x".repeat(32), CORS_ORIGINS: "http://a.com, http://b.com" });
    expect(config).toMatchObject({ port: 3001, corsOrigins: ["http://a.com", "http://b.com"] });
  });
});

describe("errors", () => {
  it("ignores fields that passed", () => {
    expect(invalid({ email: undefined })).toBeUndefined();
    expect(invalid({ email: "invalid_email", name: undefined })?.details).toEqual({ fields: { email: "invalid_email" } });
  });
});
