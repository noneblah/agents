import { timingSafeEqual } from "node:crypto";
import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from "@azure/functions";
import { ZodError } from "zod";
import { CampaignGenerationRequestSchema, createCampaignGenerator, fingerprintCampaign, type CampaignPack } from "../core/campaign.js";
import { createCampaignStore } from "../core/campaign-store.js";
import { loadConfig } from "../core/config.js";
import { fingerprintDraft, previewDraft } from "../core/fingerprint.js";
import { createOAuthState, verifyOAuthState } from "../core/oauth-state.js";
import { createPublicationStore } from "../core/publication-store.js";
import { createScheduleStore } from "../core/schedule-store.js";
import { DraftSchema, PublishRequestSchema, ScheduleRequestSchema, resolveDraft } from "../core/schemas.js";
import { buildContentInsights } from "../core/insights.js";
import { createSitePublisher, fingerprintSiteArticle } from "../core/site-publisher.js";
import { createTokenStore } from "../core/token-store.js";
import { LinkedInApiError, LinkedInClient } from "../linkedin/client.js";
import { contentOpsWorkspace } from "../web/workspace.js";

function secureEqual(a: string, b: string): boolean {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function createServices() {
  const config = loadConfig();
  const tokens = createTokenStore(config);
  const publications = createPublicationStore({ kind: config.publicationStore, connectionString: config.storageConnectionString, tableName: config.publicationTableName });
  const schedules = createScheduleStore({ kind: config.publicationStore, connectionString: config.storageConnectionString, tableName: config.scheduleTableName, containerName: config.scheduleContainerName });
  const campaigns = createCampaignGenerator({ mode: config.campaignGenerator, url: config.campaignGeneratorUrl, apiKey: config.campaignGeneratorApiKey });
  const campaignRecords = createCampaignStore({ kind: config.publicationStore, connectionString: config.storageConnectionString, tableName: config.campaignTableName, containerName: config.campaignContainerName });
  const site = createSitePublisher({ mode: config.sitePublisher, publicBaseUrl: config.publicBaseUrl, url: config.sitePublisherUrl, apiKey: config.sitePublisherApiKey });
  return { config, publications, schedules, campaigns, campaignRecords, site, linkedIn: new LinkedInClient(config, tokens) };
}

let serviceCache: ReturnType<typeof createServices> | undefined;
function services(): ReturnType<typeof createServices> { return serviceCache ??= createServices(); }

function authorized(request: HttpRequest, apiKey: string): boolean {
  const supplied = request.headers.get("x-publisher-api-key") ?? "";
  return supplied.length > 0 && secureEqual(supplied, apiKey);
}

async function json(request: HttpRequest): Promise<unknown> { return request.json(); }
function response(status: number, body: unknown): HttpResponseInit { return { status, jsonBody: body }; }
function htmlResponse(status: number, body: string): HttpResponseInit {
  return { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }, body };
}

async function guarded(request: HttpRequest, context: InvocationContext, handler: (request: HttpRequest, service: ReturnType<typeof services>) => Promise<HttpResponseInit>): Promise<HttpResponseInit> {
  try {
    const service = services();
    if (!authorized(request, service.config.apiKey)) return response(401, { error: "Unauthorized" });
    return await handler(request, service);
  } catch (error) {
    context.error(error);
    if (error instanceof ZodError) return response(400, { error: "Invalid request", issues: error.issues });
    if (error instanceof LinkedInApiError) return response(502, { error: error.message, upstreamStatus: error.status, details: error.details });
    return response(500, { error: error instanceof Error ? error.message : "Unexpected error" });
  }
}

app.http("health", { methods: ["GET"], authLevel: "anonymous", route: "health", handler: async () => response(200, { status: "ok" }) });

app.http("workspace", { methods: ["GET"], authLevel: "anonymous", route: "workspace", handler: async () => htmlResponse(200, contentOpsWorkspace()) });

app.http("generateCampaign", { methods: ["POST"], authLevel: "anonymous", route: "campaigns/generate", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const input = CampaignGenerationRequestSchema.parse(await json(current));
  const campaign = await service.campaigns.generate(input);
  const record = await service.campaignRecords.create(campaign);
  return response(201, { ...record, campaignFingerprint: fingerprintCampaign(campaign) });
}) });

app.http("listCampaigns", { methods: ["GET"], authLevel: "anonymous", route: "campaigns", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const from = current.query.get("from") ?? undefined; const to = current.query.get("to") ?? undefined;
  if ((from && Number.isNaN(Date.parse(from))) || (to && Number.isNaN(Date.parse(to)))) return response(400, { error: "from and to must be ISO dates" });
  return response(200, { campaigns: await service.campaignRecords.list(from, to) });
}) });

app.http("getCampaign", { methods: ["GET"], authLevel: "anonymous", route: "campaigns/{campaignId}", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const record = await service.campaignRecords.get(current.params.campaignId ?? "");
  return record ? response(200, record) : response(404, { error: "Campaign not found" });
}) });

app.http("previewSiteArticle", { methods: ["POST"], authLevel: "anonymous", route: "campaigns/{campaignId}/site/preview", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const record = await service.campaignRecords.get(current.params.campaignId ?? "");
  if (!record) return response(404, { error: "Campaign not found" });
  return response(200, { article: record.campaign.content.article, approvalFingerprint: fingerprintSiteArticle(record.campaign) });
}) });

app.http("publishSiteArticle", { methods: ["POST"], authLevel: "anonymous", route: "campaigns/{campaignId}/site/publish", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const campaignId = current.params.campaignId ?? ""; const record = await service.campaignRecords.get(campaignId);
  if (!record) return response(404, { error: "Campaign not found" });
  if (record.websiteUrl) return response(200, { duplicatePrevented: true, url: record.websiteUrl });
  const body = await json(current) as { approvalFingerprint?: string; idempotencyKey?: string };
  if (body.approvalFingerprint !== fingerprintSiteArticle(record.campaign)) return response(409, { error: "Article changed after approval. Generate a new site preview." });
  if (!body.idempotencyKey || body.idempotencyKey.length < 8) return response(400, { error: "idempotencyKey must contain at least 8 characters" });
  const published = await service.site.publish(record.campaign, body.idempotencyKey);
  await service.campaignRecords.update(campaignId, { websiteUrl: published.url, websitePublishedAt: new Date().toISOString() });
  return response(201, published);
}) });

app.http("publicCampaignArticle", { methods: ["GET"], authLevel: "anonymous", route: "campaigns/{campaignId}/article", handler: async (request) => {
  const record = await services().campaignRecords.get(request.params.campaignId ?? "");
  if (!record?.websiteUrl) return htmlResponse(404, "<h1>Article not found</h1>");
  return htmlResponse(200, campaignArticleHtml(record.campaign));
} });

app.http("refreshCampaignMetrics", { methods: ["POST"], authLevel: "anonymous", route: "campaigns/{campaignId}/metrics/refresh", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const campaignId = current.params.campaignId ?? ""; const record = await service.campaignRecords.get(campaignId);
  if (!record) return response(404, { error: "Campaign not found" });
  if (!record.postUrn || !record.authorUrn) return response(409, { error: "Publish the LinkedIn post before refreshing metrics" });
  const metrics = await service.linkedIn.getPostAnalytics(record.authorUrn, record.postUrn);
  const insights = buildContentInsights(metrics);
  const updated = await service.campaignRecords.update(campaignId, { metrics, insights });
  return response(200, { metrics: updated.metrics, insights: updated.insights });
}) });

app.http("oauthStart", { methods: ["POST"], authLevel: "anonymous", route: "oauth/start", handler: async (request, context) => guarded(request, context, async (_request, service) => {
  const state = createOAuthState(service.config.oauthStateSecret);
  return response(200, { authorizationUrl: service.linkedIn.authorizationUrl(state), expiresInSeconds: 600 });
}) });

app.http("oauthCallback", { methods: ["GET"], authLevel: "anonymous", route: "oauth/callback", handler: async (request, context) => {
  try {
    const service = services();
    const error = request.query.get("error");
    if (error) return htmlResponse(400, `<h1>LinkedIn connection declined</h1><p>${escapeHtml(error)}</p>`);
    const code = request.query.get("code"); const state = request.query.get("state");
    if (!code || !state) return response(400, { error: "Missing code or state" });
    verifyOAuthState(state, service.config.oauthStateSecret);
    const token = await service.linkedIn.exchangeCode(code);
    return htmlResponse(200, `<h1>LinkedIn connected</h1><p>Authorization expires at ${new Date(token.expiresAt).toISOString()}.</p><p>You can close this window.</p>`);
  } catch (error) {
    context.error(error);
    return htmlResponse(400, `<h1>Connection failed</h1><p>${escapeHtml(error instanceof Error ? error.message : "Unexpected error")}</p>`);
  }
} });

function escapeHtml(value: string): string { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]!); }

function campaignArticleHtml(campaign: CampaignPack): string {
  const article = campaign.content.article;
  const sections = article.sections.map((section) => `<section><h2>${escapeHtml(section.heading)}</h2><p>${escapeHtml(section.body)}</p></section>`).join("");
  const takeaways = article.takeaways.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  const sources = campaign.content.sources.map((source) => `<li><a href="${escapeHtml(source.url)}" rel="noreferrer">${escapeHtml(source.label)}</a></li>`).join("");
  return `<!doctype html><html lang="${campaign.brief.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(article.seoTitle)}</title><meta name="description" content="${escapeHtml(article.description)}"><style>body{margin:0;background:#f6f9fc;color:#17233a;font:18px/1.7 system-ui,sans-serif}main{max-width:780px;margin:auto;padding:64px 24px}header{border-bottom:1px solid #dce5ef;padding-bottom:30px;margin-bottom:34px}.brand{color:#087b9e;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:13px}h1{font-size:clamp(38px,7vw,68px);line-height:1.04;margin:12px 0 18px}h2{margin-top:42px}.lead{font-size:22px;color:#52647a}.takeaways{background:#e8f6fb;padding:20px 28px;border-radius:14px}a{color:#076d9a}footer{margin-top:60px;color:#687b90;font-size:14px}</style></head><body><main><header><div class="brand">${escapeHtml(campaign.brand.name)}</div><h1>${escapeHtml(article.title)}</h1><p class="lead">${escapeHtml(article.intro)}</p></header><aside class="takeaways"><strong>Key takeaways</strong><ul>${takeaways}</ul></aside>${sections}${sources ? `<section><h2>Sources</h2><ul>${sources}</ul></section>` : ""}<footer>Published with ContentOps Publisher</footer></main></body></html>`;
}

app.http("connectionStatus", { methods: ["GET"], authLevel: "anonymous", route: "connection", handler: async (request, context) => guarded(request, context, async (_request, service) => response(200, await service.linkedIn.connectionStatus())) });

app.http("previewPost", { methods: ["POST"], authLevel: "anonymous", route: "posts/preview", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const draft = resolveDraft(DraftSchema.parse(await json(current)), service.config.defaultAuthorUrn);
  return response(200, { preview: previewDraft(draft), approvalFingerprint: fingerprintDraft(draft) });
}) });

app.http("publishPost", { methods: ["POST"], authLevel: "anonymous", route: "posts/publish", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const parsed = PublishRequestSchema.parse(await json(current));
  const draft = resolveDraft(parsed.draft, service.config.defaultAuthorUrn);
  const fingerprint = fingerprintDraft(draft);
  if (fingerprint !== parsed.approvalFingerprint) return response(409, { error: "Draft changed after approval. Generate a new preview and approve its fingerprint." });
  const reservation = await service.publications.reserve(parsed.idempotencyKey, fingerprint);
  if (!reservation.acquired) {
    if (reservation.record.fingerprint !== fingerprint) return response(409, { error: "Idempotency key was already used for a different draft" });
    if (parsed.campaignId && reservation.record.status === "succeeded" && reservation.record.postUrn && reservation.record.postUrl) {
      await service.campaignRecords.update(parsed.campaignId, { postUrn: reservation.record.postUrn, postUrl: reservation.record.postUrl, authorUrn: draft.authorUrn, linkedInPublishedAt: new Date().toISOString() });
    }
    return response(reservation.record.status === "succeeded" ? 200 : 409, { duplicatePrevented: true, ...reservation.record });
  }
  try {
    const published = await service.linkedIn.publish(draft);
    const record = { fingerprint, status: "succeeded" as const, ...published };
    await service.publications.complete(parsed.idempotencyKey, record);
    if (parsed.campaignId) await service.campaignRecords.update(parsed.campaignId, { ...published, authorUrn: draft.authorUrn, linkedInPublishedAt: new Date().toISOString() });
    return response(201, record);
  } catch (error) {
    await service.publications.complete(parsed.idempotencyKey, { fingerprint, status: "failed", error: error instanceof Error ? error.message : "Unknown publication failure" });
    throw error;
  }
}) });

app.http("getPost", { methods: ["GET"], authLevel: "anonymous", route: "posts/status", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const postUrn = current.query.get("urn");
  if (!postUrn?.match(/^urn:li:(share|ugcPost):[A-Za-z0-9_-]+$/)) return response(400, { error: "A valid post urn query parameter is required" });
  return response(200, await service.linkedIn.getPost(postUrn));
}) });

app.http("schedulePost", { methods: ["POST"], authLevel: "anonymous", route: "schedules", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const parsed = ScheduleRequestSchema.parse(await json(current));
  const draft = resolveDraft(parsed.draft, service.config.defaultAuthorUrn);
  const fingerprint = fingerprintDraft(draft);
  if (fingerprint !== parsed.approvalFingerprint) return response(409, { error: "Draft changed after approval. Generate a new preview and approve its fingerprint." });
  const scheduledAt = Date.parse(parsed.scheduledAt);
  if (scheduledAt < Date.now() + 30_000) return response(400, { error: "scheduledAt must be at least 30 seconds in the future" });
  if (scheduledAt > Date.now() + 366 * 24 * 60 * 60_000) return response(400, { error: "scheduledAt cannot be more than 366 days in the future" });
  const result = await service.schedules.create({ scheduleId: parsed.scheduleId, fingerprint, idempotencyKey: parsed.idempotencyKey, scheduledAt: new Date(scheduledAt).toISOString() }, draft);
  return response(result.created ? 201 : 200, result);
}) });

app.http("getSchedule", { methods: ["GET"], authLevel: "anonymous", route: "schedules/{scheduleId}", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const scheduleId = current.params.scheduleId;
  if (!scheduleId) return response(400, { error: "scheduleId is required" });
  const result = await service.schedules.get(scheduleId);
  return result ? response(200, result) : response(404, { error: "Schedule not found" });
}) });

app.http("cancelSchedule", { methods: ["DELETE"], authLevel: "anonymous", route: "schedules/{scheduleId}", handler: async (request, context) => guarded(request, context, async (current, service) => {
  const scheduleId = current.params.scheduleId;
  if (!scheduleId) return response(400, { error: "scheduleId is required" });
  const result = await service.schedules.cancel(scheduleId);
  return result ? response(200, result) : response(404, { error: "Schedule not found" });
}) });

app.timer("scheduledPublisher", { schedule: "0 * * * * *", handler: async (_timer, context) => {
  const service = services();
  const due = await service.schedules.due(Date.now());
  for (const item of due) {
    if (!await service.schedules.claim(item)) continue;
    let publicationReserved = false;
    try {
      const draft = await service.schedules.loadDraft(item);
      if (fingerprintDraft(draft) !== item.fingerprint) throw new Error("Scheduled draft fingerprint mismatch");
      const reservation = await service.publications.reserve(item.idempotencyKey, item.fingerprint);
      if (!reservation.acquired) {
        if (reservation.record.status === "succeeded") {
          await service.schedules.complete(item, { status: "succeeded", postUrn: reservation.record.postUrn, postUrl: reservation.record.postUrl });
          continue;
        }
        throw new Error(`Publication idempotency key is already ${reservation.record.status}; manual verification is required`);
      }
      publicationReserved = true;
      const published = await service.linkedIn.publish(draft);
      await service.publications.complete(item.idempotencyKey, { fingerprint: item.fingerprint, status: "succeeded", ...published });
      await service.schedules.complete(item, { status: "succeeded", ...published });
    } catch (error) {
      context.error(`Scheduled publication ${item.scheduleId} failed`, error);
      if (publicationReserved) {
        await service.publications.complete(item.idempotencyKey, { fingerprint: item.fingerprint, status: "failed", error: error instanceof Error ? error.message : "Unknown publication failure" });
      }
      await service.schedules.complete(item, { status: "failed", error: error instanceof Error ? error.message : "Unknown publication failure" });
    }
  }
} });
