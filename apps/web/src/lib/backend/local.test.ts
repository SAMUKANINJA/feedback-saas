import { DEMO_PASSWORD } from "@signalboard/core";
import { beforeEach, describe, expect, it } from "vitest";
import { memoryStore, type KeyValueStore } from "../storage";
import { DB_KEY, LocalBackend } from "./local";
import { BackendError } from "./types";

async function rejects(
  promise: Promise<unknown>,
  status: number,
  code: string,
) {
  const error = await promise.then(
    () => undefined,
    (e) => e,
  );
  expect(error).toBeInstanceOf(BackendError);
  expect(error).toMatchObject({ status, code });
  return error as BackendError;
}

describe("LocalBackend (browser demo)", () => {
  let store: KeyValueStore;
  let api: LocalBackend;

  beforeEach(() => {
    store = memoryStore();
    api = new LocalBackend(store, () => "pt");
  });

  it("loads demo data in the chosen language and keeps it in storage", async () => {
    await api.signIn("alex@orbitly.dev", DEMO_PASSWORD);
    const session = await api.session();
    expect(session?.user.name).toBe("Alex Morgan");
    expect(session?.organizations.map((o) => [o.slug, o.role])).toEqual([
      ["orbitly", "OWNER"],
    ]);

    const boards = await api.boards("orbitly");
    expect(boards.map((b) => b.name)).toEqual([
      "Pedidos de funcionalidade",
      "Relatos de bugs",
      "Ideias internas",
    ]);
    expect(store.getItem(DB_KEY)).toContain("Pedidos de funcionalidade");

    // A new instance reads the same saved data.
    const again = new LocalBackend(store, () => "en");
    expect((await again.boards("orbitly"))[0].name).toBe(
      "Pedidos de funcionalidade",
    );
  });

  it("follows the language while the demo is untouched, and never drops the visitor's changes", async () => {
    let lang: "en" | "pt" | "es" = "pt";
    const demo = new LocalBackend(store, () => lang);
    await demo.signIn("alex@orbitly.dev", DEMO_PASSWORD);

    lang = "es";
    expect(await demo.relocalize()).toBe(true);
    expect((await demo.boards("orbitly"))[0].name).toBe(
      "Solicitudes de funciones",
    );
    expect((await demo.session())?.user.name).toBe("Alex Morgan");
    expect(await demo.relocalize()).toBe(false);

    await demo.createPost("orbitly", {
      boardId: "board_orbitly_features",
      title: "Exportar a Excel",
      body: "",
    });
    lang = "en";
    expect(await demo.relocalize()).toBe(false);
    expect((await demo.boards("orbitly"))[0].name).toBe(
      "Solicitudes de funciones",
    );
  });

  it("rejects a wrong password and other organizations", async () => {
    await rejects(
      api.signIn("alex@orbitly.dev", "wrong"),
      401,
      "invalid_credentials",
    );
    await api.signIn("alex@orbitly.dev", DEMO_PASSWORD);
    await rejects(api.posts("lumen-labs", {}), 404, "not_found");
  });

  it("applies roles: members post and vote, admins change status", async () => {
    await api.signIn("diego@orbitly.dev", DEMO_PASSWORD);
    const [features] = await api.boards("orbitly");
    const post = await api.createPost("orbitly", {
      boardId: features.id,
      title: "Atalhos de teclado",
      body: "",
    });
    expect(await api.vote("orbitly", post.id)).toEqual({
      voted: true,
      voteCount: 1,
    });
    await rejects(
      api.updatePost("orbitly", post.id, { status: "DONE" }),
      403,
      "forbidden",
    );
    await rejects(
      api.comment("orbitly", post.id, { body: "nota", isInternal: true }),
      403,
      "forbidden",
    );

    api.signOut();
    await api.signIn("priya@orbitly.dev", DEMO_PASSWORD);
    expect(
      (await api.updatePost("orbitly", post.id, { status: "PLANNED" })).status,
    ).toBe("PLANNED");
  });

  it("searches without accents and sorts by votes", async () => {
    await api.signIn("alex@orbitly.dev", DEMO_PASSWORD);
    const found = await api.posts("orbitly", { q: "exportar" });
    expect(found.posts.map((p) => p.title)).toEqual([
      "Exportar relatórios para CSV e Excel",
    ]);
    const top = await api.posts("orbitly", { sort: "top" });
    expect(top.posts.slice(0, 2).map((p) => p.voteCount)).toEqual([48, 36]);
  });

  it("enforces the free plan and lets the owner upgrade", async () => {
    await api.signIn("mia@lumenlabs.dev", DEMO_PASSWORD);
    const error = await rejects(
      api.createBoard("lumen-labs", {
        name: "Bugs",
        description: "",
        isPublic: true,
      }),
      402,
      "plan_limit",
    );
    expect(error.limit).toBe("boards");
    await api.checkout("lumen-labs", "PRO");
    await api.createBoard("lumen-labs", {
      name: "Bugs",
      description: "",
      isPublic: true,
    });
    const downgrade = await rejects(
      api.checkout("lumen-labs", "FREE"),
      402,
      "plan_limit",
    );
    expect(downgrade.blockers).toEqual(["boards"]);
  });

  it("hides private boards and internal comments on the public portal", async () => {
    const portal = await api.publicOrg("orbitly");
    expect(portal.boards.map((b) => b.slug)).toEqual(["features", "bugs"]);
    const posts = await api.publicPosts("orbitly", {});
    expect(posts.posts.some((p) => p.title.includes("Checklist"))).toBe(false);
    const csv = posts.posts.find((p) => p.title.startsWith("Exportar"))!;
    expect(csv.commentCount).toBe(1);
    const detail = await api.publicPost("orbitly", csv.id);
    expect(detail.comments.every((c) => !c.isInternal)).toBe(true);
    expect((await api.publicVote("orbitly", csv.id)).voteCount).toBe(49);
    expect((await api.publicVote("orbitly", csv.id)).voteCount).toBe(48);
  });

  it("signs up, invites and accepts", async () => {
    const { slug } = await api.signUp({
      name: "Ana",
      email: "ana@example.com",
      password: "secret123",
      organizationName: "Café & Co",
    });
    expect(slug).toBe("cafe-co");
    const invitation = await api.invite(slug, "bia@example.com", "MEMBER");
    api.signOut();
    await api.signUp({
      name: "Bia",
      email: "bia@example.com",
      password: "secret123",
      organizationName: "Bia Ltda",
    });
    const joined = await api.acceptInvitation(invitation.token);
    expect(joined).toMatchObject({ slug, role: "MEMBER" });
    const errors = await rejects(
      api.signUp({ name: "", email: "x", password: "1", organizationName: "" }),
      400,
      "validation_failed",
    );
    expect(Object.keys(errors.fields)).toEqual([
      "name",
      "email",
      "password",
      "organizationName",
    ]);
  });

  it("starts over on reset", async () => {
    await api.signIn("alex@orbitly.dev", DEMO_PASSWORD);
    await api.renameOrg("orbitly", "Renamed");
    await api.reset();
    expect(await api.session()).toBeNull();
    await api.signIn("alex@orbitly.dev", DEMO_PASSWORD);
    expect((await api.org("orbitly")).organization.name).toBe("Orbitly");
  });
});
