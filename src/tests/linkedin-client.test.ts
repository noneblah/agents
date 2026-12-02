import assert from "node:assert/strict";
import test from "node:test";
import type { PublisherConfig } from "../core/config.js";
import { resolveDraft } from "../core/schemas.js";
import type { TokenStore } from "../core/token-store.js";
import { LinkedInClient } from "../linkedin/client.js";

const config: PublisherConfig = {
  apiKey: "key", publicBaseUrl: "https://example.test/api", linkedInClientId: "client", linkedInClientSecret: "secret", linkedInRedirectUri: "https://example.test/callback", linkedInScopes: ["w_member_social"], linkedInApiVersion: "202601", defaultAuthorUrn: "urn:li:person:123", oauthStateSecret: "state", tokenSecretName: "token", enableRefresh: false, publicationStore: "memory", publicationTableName: "Publications", scheduleTableName: "Schedules", scheduleContainerName: "scheduled-posts",
};
const tokens: TokenStore = { get: async () => ({ accessToken: "token", expiresAt: Date.now() + 60_000, scope: "w_member_social" }), set: async () => undefined };

test("builds an article post with thumbnail", () => {
  const client = new LinkedInClient(config, tokens);
  const draft = resolveDraft({ commentary: "Read this", article: { source: "https://example.com/article", title: "Title", description: "Description" }, image: { dataBase64: Buffer.from("x").toString("base64"), mimeType: "image/png", altText: "Thumbnail" } }, config.defaultAuthorUrn);
  const body = client.buildPostBody(draft, "urn:li:image:abc") as { content: { article: { thumbnail: string } } };
  assert.equal(body.content.article.thumbnail, "urn:li:image:abc");
});

test("builds an image post with alt text", () => {
  const client = new LinkedInClient(config, tokens);
  const draft = resolveDraft({ commentary: "Diagram", image: { dataBase64: Buffer.from("x").toString("base64"), mimeType: "image/png", altText: "Architecture diagram" } }, config.defaultAuthorUrn);
  const body = client.buildPostBody(draft, "urn:li:image:abc") as { content: { media: { altText: string } } };
  assert.equal(body.content.media.altText, "Architecture diagram");
});
