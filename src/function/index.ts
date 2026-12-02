import { timingSafeEqual } from "node:crypto";
import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from "@azure/functions";
import { ZodError } from "zod";
import { loadConfig } from "../core/config.js";
import { fingerprintDraft, previewDraft } from "../core/fingerprint.js";
import { createOAuthState, verifyOAuthState } from "../core/oauth-state.js";
import { createPublicationStore } from "../core/publication-store.js";
import { createScheduleStore } from "../core/schedule-store.js";
import { DraftSchema, PublishRequestSchema, ScheduleRequestSchema, resolveDraft } from "../core/schemas.js";
import { createTokenStore } from "../core/token-store.js";
import { LinkedInApiError, LinkedInClient } from "../linkedin/client.js";

function secureEqual(a: string, b: string): boolean {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function services() {
  const config = loadConfig();
  const tokens = createTokenStore(config);
  const publications = createPublicationStore({ kind: config.publicationStore, connectionString: config.storageConnectionString, tableName: config.publicationTableName });
  const schedules = createScheduleStore({ kind: config.publicationStore, connectionString: config.storageConnectionString, tableName: config.scheduleTableName, containerName: config.scheduleContainerName });
  return { config, publications, schedules, linkedIn: new LinkedInClient(config, tokens) };
}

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
    return response(reservation.record.status === "succeeded" ? 200 : 409, { duplicatePrevented: true, ...reservation.record });
  }
  try {
    const published = await service.linkedIn.publish(draft);
    const record = { fingerprint, status: "succeeded" as const, ...published };
    await service.publications.complete(parsed.idempotencyKey, record);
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
