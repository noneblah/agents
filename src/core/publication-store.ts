import { createHash } from "node:crypto";
import { TableClient } from "@azure/data-tables";

export interface PublicationRecord {
  fingerprint: string;
  status: "pending" | "succeeded" | "failed";
  postUrn?: string;
  postUrl?: string;
  error?: string;
}

export interface Reservation {
  acquired: boolean;
  record: PublicationRecord;
}

export interface PublicationStore {
  reserve(key: string, fingerprint: string): Promise<Reservation>;
  complete(key: string, record: PublicationRecord): Promise<void>;
}

function rowKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export class MemoryPublicationStore implements PublicationStore {
  private readonly records = new Map<string, PublicationRecord>();
  async reserve(key: string, fingerprint: string): Promise<Reservation> {
    const existing = this.records.get(key);
    if (existing) return { acquired: false, record: existing };
    const record: PublicationRecord = { fingerprint, status: "pending" };
    this.records.set(key, record);
    return { acquired: true, record };
  }
  async complete(key: string, record: PublicationRecord): Promise<void> { this.records.set(key, record); }
}

export class TablePublicationStore implements PublicationStore {
  private initialized = false;
  private readonly client: TableClient;
  constructor(connectionString: string, tableName: string) {
    this.client = TableClient.fromConnectionString(connectionString, tableName);
  }
  private async init(): Promise<void> {
    if (!this.initialized) { await this.client.createTable().catch((error: { statusCode?: number }) => { if (error.statusCode !== 409) throw error; }); this.initialized = true; }
  }
  async reserve(key: string, fingerprint: string): Promise<Reservation> {
    await this.init();
    const entity = { partitionKey: "linkedin", rowKey: rowKey(key), fingerprint, status: "pending", createdAt: new Date().toISOString() };
    try {
      await this.client.createEntity(entity);
      return { acquired: true, record: { fingerprint, status: "pending" } };
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode !== 409) throw error;
      const current = await this.client.getEntity<Record<string, unknown>>("linkedin", entity.rowKey);
      return { acquired: false, record: {
        fingerprint: String(current.fingerprint),
        status: String(current.status) as PublicationRecord["status"],
        postUrn: current.postUrn ? String(current.postUrn) : undefined,
        postUrl: current.postUrl ? String(current.postUrl) : undefined,
        error: current.error ? String(current.error) : undefined,
      } };
    }
  }
  async complete(key: string, record: PublicationRecord): Promise<void> {
    await this.init();
    await this.client.updateEntity({ partitionKey: "linkedin", rowKey: rowKey(key), ...record, updatedAt: new Date().toISOString() }, "Merge");
  }
}

export function createPublicationStore(options: { kind: "table" | "memory"; connectionString?: string; tableName: string }): PublicationStore {
  if (options.kind === "memory") return new MemoryPublicationStore();
  if (!options.connectionString) throw new Error("AZURE_STORAGE_CONNECTION_STRING or AzureWebJobsStorage is required for table publication storage");
  return new TablePublicationStore(options.connectionString, options.tableName);
}
