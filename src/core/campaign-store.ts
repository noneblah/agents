import { createHash } from "node:crypto";
import { TableClient, type TableEntityResult } from "@azure/data-tables";
import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";
import type { CampaignPack } from "./campaign.js";
import type { ContentInsights, LinkedInMetrics } from "./insights.js";

export interface CampaignRecord {
  campaign: CampaignPack;
  status: "draft" | "partially_published" | "published";
  websiteUrl?: string;
  websitePublishedAt?: string;
  postUrn?: string;
  postUrl?: string;
  linkedInPublishedAt?: string;
  authorUrn?: string;
  metrics?: LinkedInMetrics;
  insights?: ContentInsights;
}

export type CampaignUpdate = Omit<Partial<CampaignRecord>, "campaign" | "status">;

export interface CampaignStore {
  create(campaign: CampaignPack): Promise<CampaignRecord>;
  get(id: string): Promise<CampaignRecord | null>;
  list(from?: string, to?: string): Promise<CampaignRecord[]>;
  update(id: string, update: CampaignUpdate): Promise<CampaignRecord>;
}

function status(record: CampaignUpdate): CampaignRecord["status"] {
  if (record.websiteUrl && record.postUrn) return "published";
  if (record.websiteUrl || record.postUrn) return "partially_published";
  return "draft";
}

function sortDate(record: CampaignRecord): string {
  return record.campaign.brief.plannedAt ?? record.campaign.createdAt;
}

export class MemoryCampaignStore implements CampaignStore {
  private readonly records = new Map<string, CampaignRecord>();
  async create(campaign: CampaignPack) {
    const existing = this.records.get(campaign.id);
    if (existing) return structuredClone(existing);
    const record: CampaignRecord = { campaign: structuredClone(campaign), status: "draft" };
    this.records.set(campaign.id, record);
    return structuredClone(record);
  }
  async get(id: string) { const record = this.records.get(id); return record ? structuredClone(record) : null; }
  async list(from?: string, to?: string) {
    const start = from ? Date.parse(from) : Number.NEGATIVE_INFINITY;
    const end = to ? Date.parse(to) : Number.POSITIVE_INFINITY;
    return [...this.records.values()]
      .filter((record) => { const time = Date.parse(sortDate(record)); return time >= start && time <= end; })
      .sort((a, b) => sortDate(a).localeCompare(sortDate(b)))
      .map((record) => structuredClone(record));
  }
  async update(id: string, update: CampaignUpdate) {
    const current = this.records.get(id);
    if (!current) throw new Error("Campaign not found");
    const record: CampaignRecord = { ...current, ...structuredClone(update), status: status({ ...current, ...update }) };
    this.records.set(id, record);
    return structuredClone(record);
  }
}

interface CampaignEntity {
  partitionKey: string;
  rowKey: string;
  campaignId: string;
  blobName: string;
  sortDate: string;
  status: CampaignRecord["status"];
  websiteUrl?: string;
  websitePublishedAt?: string;
  postUrn?: string;
  postUrl?: string;
  linkedInPublishedAt?: string;
  authorUrn?: string;
  metricsJson?: string;
  insightsJson?: string;
}

function rowKey(id: string): string { return createHash("sha256").update(id).digest("hex"); }
function entity(value: TableEntityResult<Record<string, unknown>>): CampaignEntity {
  return {
    partitionKey: value.partitionKey!, rowKey: value.rowKey!, campaignId: String(value.campaignId), blobName: String(value.blobName), sortDate: String(value.sortDate),
    status: String(value.status) as CampaignRecord["status"], websiteUrl: value.websiteUrl ? String(value.websiteUrl) : undefined,
    websitePublishedAt: value.websitePublishedAt ? String(value.websitePublishedAt) : undefined, postUrn: value.postUrn ? String(value.postUrn) : undefined,
    postUrl: value.postUrl ? String(value.postUrl) : undefined, linkedInPublishedAt: value.linkedInPublishedAt ? String(value.linkedInPublishedAt) : undefined,
    authorUrn: value.authorUrn ? String(value.authorUrn) : undefined,
    metricsJson: value.metricsJson ? String(value.metricsJson) : undefined, insightsJson: value.insightsJson ? String(value.insightsJson) : undefined,
  };
}

export class AzureCampaignStore implements CampaignStore {
  private initialized = false;
  private readonly table: TableClient;
  private readonly container: ContainerClient;
  constructor(connectionString: string, tableName: string, containerName: string) {
    this.table = TableClient.fromConnectionString(connectionString, tableName);
    this.container = BlobServiceClient.fromConnectionString(connectionString).getContainerClient(containerName);
  }
  private async init() {
    if (this.initialized) return;
    await Promise.all([
      this.table.createTable().catch((error: { statusCode?: number }) => { if (error.statusCode !== 409) throw error; }),
      this.container.createIfNotExists(),
    ]);
    this.initialized = true;
  }
  private async pack(blobName: string): Promise<CampaignPack> {
    const response = await this.container.getBlobClient(blobName).download();
    if (!response.readableStreamBody) throw new Error("Campaign blob was empty");
    const chunks: Buffer[] = [];
    for await (const chunk of response.readableStreamBody) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as CampaignPack;
  }
  private async record(item: CampaignEntity): Promise<CampaignRecord> {
    return {
      campaign: await this.pack(item.blobName), status: item.status, websiteUrl: item.websiteUrl, websitePublishedAt: item.websitePublishedAt,
      postUrn: item.postUrn, postUrl: item.postUrl, linkedInPublishedAt: item.linkedInPublishedAt, authorUrn: item.authorUrn,
      metrics: item.metricsJson ? JSON.parse(item.metricsJson) as LinkedInMetrics : undefined,
      insights: item.insightsJson ? JSON.parse(item.insightsJson) as ContentInsights : undefined,
    };
  }
  async create(campaign: CampaignPack) {
    await this.init();
    const key = rowKey(campaign.id); const blobName = `${key}.json`; const payload = JSON.stringify(campaign);
    await this.container.getBlockBlobClient(blobName).upload(payload, Buffer.byteLength(payload), { blobHTTPHeaders: { blobContentType: "application/json" } });
    const item: CampaignEntity = { partitionKey: "campaign", rowKey: key, campaignId: campaign.id, blobName, sortDate: campaign.brief.plannedAt ?? campaign.createdAt, status: "draft" };
    await this.table.upsertEntity({ ...item, createdAt: new Date().toISOString() }, "Replace");
    return this.record(item);
  }
  async get(id: string) {
    await this.init();
    try { return await this.record(entity(await this.table.getEntity("campaign", rowKey(id)))); }
    catch (error) { if ((error as { statusCode?: number }).statusCode === 404) return null; throw error; }
  }
  async list(from?: string, to?: string) {
    await this.init(); const records: CampaignRecord[] = [];
    for await (const item of this.table.listEntities<Record<string, unknown>>({ queryOptions: { filter: "PartitionKey eq 'campaign'" } })) {
      const current = entity(item); const time = Date.parse(current.sortDate);
      if ((!from || time >= Date.parse(from)) && (!to || time <= Date.parse(to))) records.push(await this.record(current));
      if (records.length >= 100) break;
    }
    return records.sort((a, b) => sortDate(a).localeCompare(sortDate(b)));
  }
  async update(id: string, update: CampaignUpdate) {
    await this.init(); const current = await this.get(id); if (!current) throw new Error("Campaign not found");
    const merged = { ...current, ...update }; const patch: Record<string, unknown> = { partitionKey: "campaign", rowKey: rowKey(id), status: status(merged), updatedAt: new Date().toISOString() };
    for (const [key, value] of Object.entries(update)) if (value !== undefined) patch[key === "metrics" || key === "insights" ? `${key}Json` : key] = key === "metrics" || key === "insights" ? JSON.stringify(value) : value;
    await this.table.updateEntity(patch as { partitionKey: string; rowKey: string }, "Merge");
    return (await this.get(id))!;
  }
}

export function createCampaignStore(options: { kind: "table" | "memory"; connectionString?: string; tableName: string; containerName: string }): CampaignStore {
  if (options.kind === "memory") return new MemoryCampaignStore();
  if (!options.connectionString) throw new Error("Azure storage is required for campaign persistence");
  return new AzureCampaignStore(options.connectionString, options.tableName, options.containerName);
}
