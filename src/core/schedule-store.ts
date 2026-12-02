import { createHash, randomUUID } from "node:crypto";
import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";
import { TableClient, type TableEntityResult } from "@azure/data-tables";
import type { Draft } from "./schemas.js";

export type ScheduleStatus = "scheduled" | "publishing" | "succeeded" | "failed" | "cancelled";

export interface ScheduleRecord {
  scheduleId: string;
  fingerprint: string;
  idempotencyKey: string;
  scheduledAt: string;
  status: ScheduleStatus;
  postUrn?: string;
  postUrl?: string;
  error?: string;
}

interface StoredSchedule extends ScheduleRecord {
  partitionKey: string;
  rowKey: string;
  scheduledAtEpoch: number;
  blobName: string;
  etag?: string;
}

export interface ScheduleStore {
  create(record: Omit<ScheduleRecord, "status">, draft: Draft): Promise<{ created: boolean; record: ScheduleRecord }>;
  get(scheduleId: string): Promise<ScheduleRecord | null>;
  cancel(scheduleId: string): Promise<ScheduleRecord | null>;
  due(now: number): Promise<StoredSchedule[]>;
  claim(record: StoredSchedule): Promise<boolean>;
  loadDraft(record: StoredSchedule): Promise<Draft>;
  complete(record: StoredSchedule, result: Pick<ScheduleRecord, "status" | "postUrn" | "postUrl" | "error">): Promise<void>;
}

function key(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function publicRecord(value: StoredSchedule): ScheduleRecord {
  return { scheduleId: value.scheduleId, fingerprint: value.fingerprint, idempotencyKey: value.idempotencyKey, scheduledAt: value.scheduledAt, status: value.status, postUrn: value.postUrn, postUrl: value.postUrl, error: value.error };
}
function stored(value: TableEntityResult<Record<string, unknown>>): StoredSchedule {
  return {
    partitionKey: value.partitionKey!,
    rowKey: value.rowKey!,
    etag: value.etag,
    scheduleId: String(value.scheduleId),
    fingerprint: String(value.fingerprint),
    idempotencyKey: String(value.idempotencyKey),
    scheduledAt: String(value.scheduledAt),
    scheduledAtEpoch: Number(value.scheduledAtEpoch),
    blobName: String(value.blobName),
    status: String(value.status) as ScheduleStatus,
    postUrn: value.postUrn ? String(value.postUrn) : undefined,
    postUrl: value.postUrl ? String(value.postUrl) : undefined,
    error: value.error ? String(value.error) : undefined,
  };
}

export class MemoryScheduleStore implements ScheduleStore {
  private readonly records = new Map<string, { record: StoredSchedule; draft: Draft }>();
  async create(record: Omit<ScheduleRecord, "status">, draft: Draft) {
    const existing = this.records.get(record.scheduleId);
    if (existing) return { created: false, record: publicRecord(existing.record) };
    const item: StoredSchedule = { ...record, partitionKey: "linkedin", rowKey: key(record.scheduleId), scheduledAtEpoch: Date.parse(record.scheduledAt), blobName: "memory", status: "scheduled" };
    this.records.set(record.scheduleId, { record: item, draft });
    return { created: true, record: publicRecord(item) };
  }
  async get(scheduleId: string) { const item = this.records.get(scheduleId); return item ? publicRecord(item.record) : null; }
  async cancel(scheduleId: string) { const item = this.records.get(scheduleId); if (!item || item.record.status !== "scheduled") return item ? publicRecord(item.record) : null; item.record.status = "cancelled"; return publicRecord(item.record); }
  async due(now: number) { return [...this.records.values()].map(({ record }) => record).filter((record) => record.status === "scheduled" && record.scheduledAtEpoch <= now); }
  async claim(record: StoredSchedule) { const item = this.records.get(record.scheduleId); if (!item || item.record.status !== "scheduled") return false; item.record.status = "publishing"; return true; }
  async loadDraft(record: StoredSchedule) { const item = this.records.get(record.scheduleId); if (!item) throw new Error("Scheduled draft not found"); return item.draft; }
  async complete(record: StoredSchedule, result: Pick<ScheduleRecord, "status" | "postUrn" | "postUrl" | "error">) { const item = this.records.get(record.scheduleId); if (!item) throw new Error("Scheduled post not found"); Object.assign(item.record, result); }
}

export class AzureScheduleStore implements ScheduleStore {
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
  async create(record: Omit<ScheduleRecord, "status">, draft: Draft) {
    await this.init();
    const rowKey = key(record.scheduleId);
    const blobName = `${rowKey}-${randomUUID()}.json`;
    const payload = JSON.stringify(draft);
    await this.container.getBlockBlobClient(blobName).upload(payload, Buffer.byteLength(payload), { blobHTTPHeaders: { blobContentType: "application/json" }, conditions: { ifNoneMatch: "*" } });
    const entity = { partitionKey: "linkedin", rowKey, ...record, scheduledAtEpoch: Date.parse(record.scheduledAt), blobName, status: "scheduled" as const, createdAt: new Date().toISOString() };
    try {
      await this.table.createEntity(entity);
      return { created: true, record: publicRecord(entity) };
    } catch (error) {
      await this.container.deleteBlob(blobName).catch(() => undefined);
      if ((error as { statusCode?: number }).statusCode !== 409) throw error;
      const existing = stored(await this.table.getEntity("linkedin", rowKey));
      return { created: false, record: publicRecord(existing) };
    }
  }
  async get(scheduleId: string) {
    await this.init();
    try { return publicRecord(stored(await this.table.getEntity("linkedin", key(scheduleId)))); }
    catch (error) { if ((error as { statusCode?: number }).statusCode === 404) return null; throw error; }
  }
  async cancel(scheduleId: string) {
    await this.init();
    let item: StoredSchedule;
    try { item = stored(await this.table.getEntity("linkedin", key(scheduleId))); }
    catch (error) { if ((error as { statusCode?: number }).statusCode === 404) return null; throw error; }
    if (item.status !== "scheduled") return publicRecord(item);
    try {
      await this.table.updateEntity({ partitionKey: item.partitionKey, rowKey: item.rowKey, status: "cancelled", updatedAt: new Date().toISOString() }, "Merge", { etag: item.etag });
      await this.container.deleteBlob(item.blobName).catch(() => undefined);
      return { ...publicRecord(item), status: "cancelled" as const };
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 412) return this.get(scheduleId);
      throw error;
    }
  }
  async due(now: number) {
    await this.init();
    const items: StoredSchedule[] = [];
    const filter = `PartitionKey eq 'linkedin' and status eq 'scheduled' and scheduledAtEpoch le ${now}`;
    for await (const entity of this.table.listEntities<Record<string, unknown>>({ queryOptions: { filter } }).byPage({ maxPageSize: 20 })) {
      for (const item of entity) items.push(stored(item));
      break;
    }
    return items;
  }
  async claim(record: StoredSchedule) {
    try {
      await this.table.updateEntity({ partitionKey: record.partitionKey, rowKey: record.rowKey, status: "publishing", updatedAt: new Date().toISOString() }, "Merge", { etag: record.etag });
      return true;
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 412) return false;
      throw error;
    }
  }
  async loadDraft(record: StoredSchedule) {
    const download = await this.container.getBlobClient(record.blobName).download();
    const text = await streamToString(download.readableStreamBody);
    return JSON.parse(text) as Draft;
  }
  async complete(record: StoredSchedule, result: Pick<ScheduleRecord, "status" | "postUrn" | "postUrl" | "error">) {
    await this.table.updateEntity({ partitionKey: record.partitionKey, rowKey: record.rowKey, ...result, updatedAt: new Date().toISOString() }, "Merge");
    if (result.status === "succeeded" || result.status === "cancelled") await this.container.deleteBlob(record.blobName).catch(() => undefined);
  }
}

async function streamToString(stream?: NodeJS.ReadableStream): Promise<string> {
  if (!stream) throw new Error("Scheduled draft blob was empty");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

export function createScheduleStore(options: { kind: "table" | "memory"; connectionString?: string; tableName: string; containerName: string }): ScheduleStore {
  if (options.kind === "memory") return new MemoryScheduleStore();
  if (!options.connectionString) throw new Error("Azure storage is required for scheduled posts");
  return new AzureScheduleStore(options.connectionString, options.tableName, options.containerName);
}
