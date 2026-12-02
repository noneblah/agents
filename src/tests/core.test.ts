import assert from "node:assert/strict";
import test from "node:test";
import { fingerprintDraft, previewDraft } from "../core/fingerprint.js";
import { createOAuthState, verifyOAuthState } from "../core/oauth-state.js";
import { resolveDraft } from "../core/schemas.js";
import { MemoryPublicationStore } from "../core/publication-store.js";
import { MemoryScheduleStore } from "../core/schedule-store.js";

test("fingerprint changes when visible content changes", () => {
  const first = resolveDraft({ commentary: "One" }, "urn:li:person:123");
  const second = resolveDraft({ commentary: "Two" }, "urn:li:person:123");
  assert.notEqual(fingerprintDraft(first), fingerprintDraft(second));
});

test("preview hashes image bytes without returning base64", () => {
  const draft = resolveDraft({ commentary: "Post", image: { dataBase64: Buffer.from("image").toString("base64"), mimeType: "image/png", altText: "Diagram" } }, "urn:li:organization:123");
  const preview = previewDraft(draft);
  assert.equal(preview.image?.bytes, 5);
  assert.equal("dataBase64" in (preview.image ?? {}), false);
});

test("OAuth state is signed and expires", () => {
  const state = createOAuthState("secret", 1_000);
  assert.ok(verifyOAuthState(state, "secret", 1_001).nonce);
  assert.throws(() => verifyOAuthState(`${state}x`, "secret", 1_001));
  assert.throws(() => verifyOAuthState(state, "secret", 1_000 + 10 * 60_000 + 1));
});

test("publication store prevents duplicate keys", async () => {
  const store = new MemoryPublicationStore();
  assert.equal((await store.reserve("campaign-post-1", "a")).acquired, true);
  assert.equal((await store.reserve("campaign-post-1", "a")).acquired, false);
});

test("schedule store returns due posts and supports cancellation", async () => {
  const store = new MemoryScheduleStore();
  const draft = resolveDraft({ commentary: "Scheduled" }, "urn:li:person:123");
  await store.create({ scheduleId: "schedule-1", fingerprint: fingerprintDraft(draft), idempotencyKey: "post-key-1", scheduledAt: new Date(1_000).toISOString() }, draft);
  assert.equal((await store.due(999)).length, 0);
  assert.equal((await store.due(1_000)).length, 1);
  assert.equal((await store.cancel("schedule-1"))?.status, "cancelled");
});
