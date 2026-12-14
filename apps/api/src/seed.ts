import { DEMO_PASSWORD, SEED_ORGS, SEED_USERS, type SeedLang } from "@signalboard/core";
import { createDb, setTenant } from "./db.js";
import { hashPassword } from "./password.js";

/**
 * Loads the demo organizations (Orbitly on PRO, Lumen Labs on FREE).
 * Run with SEED_LANG=pt or es for Portuguese or Spanish texts. Safe to run twice.
 */
const lang = (["en", "pt", "es"] as const).find((l) => l === process.env.SEED_LANG) ?? ("en" satisfies SeedLang);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
const db = createDb(databaseUrl);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

try {
  if (await db.organization.findUnique({ where: { slug: SEED_ORGS[0].slug } })) {
    console.log("Demo data is already loaded.");
  } else {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    await db.$transaction(async (tx) => {
      const users = new Map<string, { id: string; name: string }>();
      for (const u of SEED_USERS) {
        const user = await tx.user.upsert({ where: { email: u.email }, update: {}, create: { name: u.name, email: u.email, passwordHash } });
        users.set(u.key, user);
      }
      const byName = new Map([...users.values()].map((u) => [u.name, u.id]));

      for (const o of SEED_ORGS) {
        const org = await tx.organization.create({ data: { name: o.name, slug: o.slug, plan: o.plan } });
        await setTenant(tx, { orgId: org.id });
        for (const m of o.members) await tx.membership.create({ data: { orgId: org.id, userId: users.get(m.user)!.id, role: m.role } });

        const boards = new Map<string, string>();
        for (const [i, b] of o.boards.entries()) {
          const board = await tx.board.create({
            data: { orgId: org.id, name: b.name[lang], slug: b.slug, description: b.description[lang], isPublic: b.isPublic, createdAt: hoursAgo(24 * 90 - i) },
          });
          boards.set(b.key, board.id);
        }

        for (const p of o.posts) {
          const createdAt = hoursAgo(p.ageHours);
          const post = await tx.post.create({
            data: {
              orgId: org.id,
              boardId: boards.get(p.board)!,
              title: p.title[lang],
              body: p.body[lang],
              status: p.status,
              authorId: byName.get(p.author),
              authorName: p.author,
              voteCount: p.votes,
              createdAt,
            },
          });
          await tx.vote.createMany({
            data: Array.from({ length: p.votes }, (_, n) => ({ orgId: org.id, postId: post.id, voterKey: `seed:${p.key}-${n}` })),
          });
          for (const c of p.comments) {
            await tx.comment.create({
              data: {
                orgId: org.id,
                postId: post.id,
                authorId: byName.get(c.author),
                authorName: c.author,
                body: c.body[lang],
                isInternal: Boolean(c.internal),
                createdAt: hoursAgo(c.ageHours),
              },
            });
          }
        }
      }
    });
    console.log(`Demo data loaded (${lang}). Sign in as ${SEED_USERS[0].email} with password ${DEMO_PASSWORD}.`);
  }
} finally {
  await db.$disconnect();
}
