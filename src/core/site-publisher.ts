import { createHash } from "node:crypto";
import { z } from "zod";
import type { CampaignPack } from "./campaign.js";

export const SitePublishResultSchema = z.object({ url: z.string().url(), externalId: z.string().max(300).optional() });
export type SitePublishResult = z.output<typeof SitePublishResultSchema>;

export interface SitePublisher {
  publish(campaign: CampaignPack, idempotencyKey: string): Promise<SitePublishResult>;
}

function articlePayload(campaign: CampaignPack) {
  return { campaignId: campaign.id, brand: campaign.brand, brief: campaign.brief, article: campaign.content.article, sources: campaign.content.sources };
}

export function fingerprintSiteArticle(campaign: CampaignPack): string {
  return createHash("sha256").update(JSON.stringify(articlePayload(campaign))).digest("hex");
}

export class EmbeddedSitePublisher implements SitePublisher {
  constructor(private readonly publicBaseUrl: string) {}
  async publish(campaign: CampaignPack) { return { url: `${this.publicBaseUrl}/campaigns/${campaign.id}/article`, externalId: campaign.id }; }
}

export class WebhookSitePublisher implements SitePublisher {
  constructor(private readonly url: string, private readonly apiKey?: string, private readonly request: typeof fetch = fetch) {}
  async publish(campaign: CampaignPack, idempotencyKey: string) {
    const response = await this.request(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey, ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify({ schemaVersion: "1", idempotencyKey, ...articlePayload(campaign) }),
    });
    if (!response.ok) throw new Error(`Website publisher failed with HTTP ${response.status}`);
    return SitePublishResultSchema.parse(await response.json());
  }
}

export function createSitePublisher(options: { mode: "embedded" | "webhook"; publicBaseUrl: string; url?: string; apiKey?: string }): SitePublisher {
  if (options.mode === "embedded") return new EmbeddedSitePublisher(options.publicBaseUrl);
  if (!options.url) throw new Error("Website publisher URL is required");
  return new WebhookSitePublisher(options.url, options.apiKey);
}
