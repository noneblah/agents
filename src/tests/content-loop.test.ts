import assert from "node:assert/strict";
import test from "node:test";
import { DemoCampaignGenerator } from "../core/campaign.js";
import { MemoryCampaignStore } from "../core/campaign-store.js";
import { buildContentInsights } from "../core/insights.js";
import { EmbeddedSitePublisher, WebhookSitePublisher, fingerprintSiteArticle } from "../core/site-publisher.js";

const request = {
  brand: { name: "Example", website: "https://example.com", description: "Content operations company", audience: ["marketing teams"], services: ["publishing"], tone: ["credible"], defaultCta: "Read more.", prohibitedClaims: [] },
  brief: { topic: "Closed-loop content operations", language: "en" as const, objective: "educate" as const, plannedAt: "2027-01-15T10:00:00.000Z" },
};

test("campaign store powers calendar state across both publication channels", async () => {
  const campaign = await new DemoCampaignGenerator().generate(request);
  const store = new MemoryCampaignStore();
  await store.create(campaign);
  assert.equal((await store.list())[0]?.status, "draft");
  await store.update(campaign.id, { websiteUrl: "https://example.com/article", websitePublishedAt: new Date().toISOString() });
  assert.equal((await store.get(campaign.id))?.status, "partially_published");
  await store.update(campaign.id, { postUrn: "urn:li:share:123", postUrl: "https://linkedin.com/feed/update/urn:li:share:123/", authorUrn: "urn:li:organization:1" });
  assert.equal((await store.get(campaign.id))?.status, "published");
});

test("site article fingerprint protects the exact article and embedded publishing returns its public URL", async () => {
  const campaign = await new DemoCampaignGenerator().generate(request);
  const before = fingerprintSiteArticle(campaign);
  campaign.content.article.intro += " Changed.";
  assert.notEqual(fingerprintSiteArticle(campaign), before);
  const result = await new EmbeddedSitePublisher("https://publisher.example/api").publish(campaign);
  assert.equal(result.url, `https://publisher.example/api/campaigns/${campaign.id}/article`);
});

test("website webhook receives an idempotency key and validated article payload", async () => {
  const campaign = await new DemoCampaignGenerator().generate(request);
  let header = ""; let body: Record<string, unknown> = {};
  const fakeFetch: typeof fetch = async (_input, init) => {
    header = new Headers(init?.headers).get("idempotency-key") ?? "";
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ url: "https://example.com/articles/closed-loop" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const result = await new WebhookSitePublisher("https://site.example/publish", "secret", fakeFetch).publish(campaign, "unique-website-key");
  assert.equal(header, "unique-website-key");
  assert.equal(body.campaignId, campaign.id);
  assert.equal(result.url, "https://example.com/articles/closed-loop");
});

test("performance snapshot becomes transparent next-content recommendations", () => {
  const insights = buildContentInsights({ capturedAt: new Date().toISOString(), impressions: 1000, clicks: 4, reactions: 3, comments: 0, reshares: 0 });
  assert.match(insights.summary, /1000 impressions/);
  assert.ok(insights.recommendations.some((item) => item.includes("opening")));
  assert.ok(insights.recommendations.some((item) => item.includes("question")));
  assert.equal(insights.method, "heuristic-v1");
});
