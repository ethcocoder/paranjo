import { afterAll, beforeAll, beforeEach, describe, expect, it } from "@jest/globals";
import { initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "diary-path-rules-test",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    await context.firestore().doc("users/owner").set({ email: "owner@example.com", createdAt: "2026-01-01T00:00:00.000Z", lastActive: "2026-01-01T00:00:00.000Z", disabled: false, telegramLinked: false });
    await context.firestore().doc("users/owner/entries/slot").set({ text: "private" });
  });
});
afterAll(async () => { await env.cleanup(); });

describe("Firestore ownership rules", () => {
  it("allows a user to read their own tree", async () => {
    const snapshot = await env.authenticatedContext("owner").firestore().doc("users/owner/entries/slot").get();
    expect(snapshot.data()?.text).toBe("private");
  });
  it("blocks other users and admins from reading entries", async () => {
    await expect(env.authenticatedContext("other").firestore().doc("users/owner/entries/slot").get()).rejects.toBeDefined();
    await expect(env.authenticatedContext("admin", { admin: true }).firestore().doc("users/owner/entries/slot").get()).rejects.toBeDefined();
  });
  it("allows admins to read account profiles but not modify them", async () => {
    const db = env.authenticatedContext("admin", { admin: true }).firestore();
    expect((await db.doc("users/owner").get()).data()?.email).toBe("owner@example.com");
    await expect(db.doc("users/owner").update({ disabled: true })).rejects.toBeDefined();
  });
  it("blocks clients from server-owned Telegram and audit collections", async () => {
    const db = env.authenticatedContext("owner").firestore();
    await expect(db.doc("telegramChats/chat").set({ uid: "owner" })).rejects.toBeDefined();
    await expect(db.doc("linkCodes/secret").set({ uid: "owner" })).rejects.toBeDefined();
    await expect(db.doc("auditLog/entry").set({ action: "test" })).rejects.toBeDefined();
  });
  it("prevents a user from changing admin-controlled disabled/link flags", async () => {
    const db = env.authenticatedContext("owner").firestore();
    await expect(db.doc("users/owner").set({ email: "x@example.com", disabled: true, telegramLinked: false })).rejects.toBeDefined();
    await expect(db.doc("users/owner").update({ disabled: true })).rejects.toBeDefined();
  });
});
