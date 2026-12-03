import assert from "node:assert/strict";
import test from "node:test";
import {
  CampaignPackSchema,
  DemoCampaignGenerator,
  WebhookCampaignGenerator,
  fingerprintCampaign,
  type CampaignGenerationRequest,
} from "../core/campaign.js";

const request: CampaignGenerationRequest = {
  brand: {
    name: "Example",
    website: "https://example.com",
    description: "A company that makes complex publishing workflows easier.",
    audience: ["marketing teams"],
    services: ["content operations"],
    tone: ["credible", "practical"],
    defaultCta: "Read the implementation guide.",
    prohibitedClaims: ["Do not invent customer results."],
  },
  brief: {
    topic: "Approval-gated content operations",
    sourceUrl: "https://example.com/guide",
    language: "en",
    objective: "educate",
  },
};

test("demo generator returns a complete, validated campaign pack", async () => {
  const campaign = await new DemoCampaignGenerator().generate(request);
  assert.equal(CampaignPackSchema.parse(campaign).generator, "demo");
  assert.match(campaign.content.article.intro, /demonstration draft/i);
  assert.equal(campaign.content.sources[0]?.url, request.brief.sourceUrl);
  assert.ok(campaign.content.linkedIn.commentary.length > 100);
});

test("campaign fingerprint changes when approved content changes", async () => {
  const campaign = await new DemoCampaignGenerator().generate(request);
  const changed = structuredClone(campaign);
  changed.content.linkedIn.commentary += " Updated.";
  assert.notEqual(fingerprintCampaign(campaign), fingerprintCampaign(changed));
});

test("webhook generator sends structured context and validates the response", async () => {
  let authorization = "";
  let payload: unknown;
  const content = (await new DemoCampaignGenerator().generate(request)).content;
  const fakeFetch: typeof fetch = async (_input, init) => {
    authorization = new Headers(init?.headers).get("authorization") ?? "";
    payload = JSON.parse(String(init?.body));
    return new Response(JSON.stringify(content), { status: 200, headers: { "content-type": "application/json" } });
  };
  const campaign = await new WebhookCampaignGenerator("https://generator.example/campaign", "secret", fakeFetch).generate(request);
  assert.equal(authorization, "Bearer secret");
  assert.equal((payload as { schemaVersion: string }).schemaVersion, "1");
  assert.equal(campaign.generator, "webhook");
  assert.equal(campaign.brand.name, request.brand.name);
});
