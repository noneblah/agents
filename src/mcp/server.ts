#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BrandProfileSchema, CampaignBriefSchema } from "../core/campaign.js";

const apiBaseUrl = process.env.PUBLISHER_API_BASE_URL?.replace(/\/$/, "");
const apiKey = process.env.PUBLISHER_API_KEY;
if (!apiBaseUrl || !apiKey) throw new Error("PUBLISHER_API_BASE_URL and PUBLISHER_API_KEY are required");

const authorUrn = z.string().regex(/^urn:li:(person|organization):[A-Za-z0-9_-]+$/).optional();
const article = z.object({ source: z.string().url(), title: z.string().min(1).max(200), description: z.string().min(1).max(1000) }).optional();
const imagePath = z.string().min(1).optional();
const draftShape = { authorUrn, commentary: z.string().min(1).max(3000), article, imagePath, imageAltText: z.string().min(1).max(4086).optional(), disableReshare: z.boolean().optional() };

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers: { "content-type": "application/json", "x-publisher-api-key": apiKey!, ...(init.headers ?? {}) } });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status}: ${JSON.stringify(body)}`);
  return body;
}

async function buildDraft(input: z.infer<z.ZodObject<typeof draftShape>>): Promise<Record<string, unknown>> {
  const image = input.imagePath ? {
    dataBase64: (await readFile(input.imagePath)).toString("base64"),
    mimeType: mimeType(input.imagePath),
    altText: input.imageAltText ?? (() => { throw new Error("imageAltText is required with imagePath"); })(),
    title: basename(input.imagePath),
  } : undefined;
  return { authorUrn: input.authorUrn, commentary: input.commentary, article: input.article, image, disableReshare: input.disableReshare ?? false };
}

function mimeType(path: string): "image/jpeg" | "image/png" | "image/gif" {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  throw new Error("Only PNG, JPEG, and GIF images are supported");
}

const server = new McpServer({ name: "content-publisher", version: "0.2.0" });
const output = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });

server.tool("contentops_generate_campaign", "Generate a structured campaign pack with an article, LinkedIn post, visual brief, and sources.", { brand: BrandProfileSchema, brief: CampaignBriefSchema }, async (input) => output(await call("/campaigns/generate", { method: "POST", body: JSON.stringify(input) })));
server.tool("contentops_list_campaigns", "List the campaign calendar with publication status, metrics, and recommendations.", { from: z.string().datetime({ offset: true }).optional(), to: z.string().datetime({ offset: true }).optional() }, async ({ from, to }) => {
  const query = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
  return output(await call(`/campaigns${query.size ? `?${query}` : ""}`));
});
server.tool("contentops_preview_site_article", "Preview the exact website article and create its approval fingerprint. This never publishes.", { campaignId: z.string().uuid() }, async ({ campaignId }) => output(await call(`/campaigns/${campaignId}/site/preview`, { method: "POST", body: "{}" })));
server.tool("contentops_publish_site_article", "Publish the exact approved website article through the configured site adapter.", { campaignId: z.string().uuid(), approvalFingerprint: z.string().regex(/^[a-f0-9]{64}$/), idempotencyKey: z.string().min(8).max(200) }, async ({ campaignId, approvalFingerprint, idempotencyKey }) => output(await call(`/campaigns/${campaignId}/site/publish`, { method: "POST", body: JSON.stringify({ approvalFingerprint, idempotencyKey }) })));
server.tool("contentops_refresh_linkedin_insights", "Refresh LinkedIn metrics for a published campaign and generate next-content recommendations.", { campaignId: z.string().uuid() }, async ({ campaignId }) => output(await call(`/campaigns/${campaignId}/metrics/refresh`, { method: "POST", body: "{}" })));
server.tool("linkedin_connection_status", "Check whether the LinkedIn OAuth connection is active.", {}, async () => output(await call("/connection")));
server.tool("linkedin_authorization_url", "Create a short-lived URL for the account owner to authorize LinkedIn publishing.", {}, async () => output(await call("/oauth/start", { method: "POST", body: "{}" })));
server.tool("linkedin_preview_post", "Build an exact preview and approval fingerprint. This never publishes.", draftShape, async (input) => output(await call("/posts/preview", { method: "POST", body: JSON.stringify(await buildDraft(input)) })));
server.tool("linkedin_publish_post", "Publish the exact previously previewed draft. Requires its approval fingerprint and a unique idempotency key.", { ...draftShape, approvalFingerprint: z.string().regex(/^[a-f0-9]{64}$/), idempotencyKey: z.string().min(8).max(200) }, async (input) => {
  const { approvalFingerprint, idempotencyKey, ...draftInput } = input;
  return output(await call("/posts/publish", { method: "POST", body: JSON.stringify({ draft: await buildDraft(draftInput), approvalFingerprint, idempotencyKey }) }));
});
server.tool("linkedin_schedule_post", "Schedule the exact previously previewed draft for later publication.", { ...draftShape, approvalFingerprint: z.string().regex(/^[a-f0-9]{64}$/), idempotencyKey: z.string().min(8).max(200), scheduleId: z.string().min(8).max(200), scheduledAt: z.string().datetime({ offset: true }) }, async (input) => {
  const { approvalFingerprint, idempotencyKey, scheduleId, scheduledAt, ...draftInput } = input;
  return output(await call("/schedules", { method: "POST", body: JSON.stringify({ draft: await buildDraft(draftInput), approvalFingerprint, idempotencyKey, scheduleId, scheduledAt }) }));
});
server.tool("linkedin_get_schedule", "Read the current state of a scheduled post.", { scheduleId: z.string().min(8).max(200) }, async ({ scheduleId }) => output(await call(`/schedules/${encodeURIComponent(scheduleId)}`)));
server.tool("linkedin_cancel_schedule", "Cancel a scheduled post that has not started publishing.", { scheduleId: z.string().min(8).max(200) }, async ({ scheduleId }) => output(await call(`/schedules/${encodeURIComponent(scheduleId)}`, { method: "DELETE" })));
server.tool("linkedin_get_post", "Verify a published LinkedIn post by its URN.", { postUrn: z.string().regex(/^urn:li:(share|ugcPost):[A-Za-z0-9_-]+$/) }, async ({ postUrn }) => output(await call(`/posts/status?urn=${encodeURIComponent(postUrn)}`)));

await server.connect(new StdioServerTransport());
