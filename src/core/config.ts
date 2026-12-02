export interface PublisherConfig {
  apiKey: string;
  publicBaseUrl: string;
  linkedInClientId: string;
  linkedInClientSecret: string;
  linkedInRedirectUri: string;
  linkedInScopes: string[];
  linkedInApiVersion: string;
  defaultAuthorUrn?: string;
  oauthStateSecret: string;
  keyVaultUrl?: string;
  tokenSecretName: string;
  tokenFile?: string;
  enableRefresh: boolean;
  publicationStore: "table" | "memory";
  storageConnectionString?: string;
  publicationTableName: string;
  scheduleTableName: string;
  scheduleContainerName: string;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function loadConfig(): PublisherConfig {
  const publicationStore = (process.env.PUBLICATION_STORE ?? "table") as "table" | "memory";
  if (!(["table", "memory"] as const).includes(publicationStore)) {
    throw new Error("PUBLICATION_STORE must be 'table' or 'memory'");
  }

  return {
    apiKey: required("PUBLISHER_API_KEY"),
    publicBaseUrl: required("PUBLISHER_PUBLIC_BASE_URL").replace(/\/$/, ""),
    linkedInClientId: required("LINKEDIN_CLIENT_ID"),
    linkedInClientSecret: required("LINKEDIN_CLIENT_SECRET"),
    linkedInRedirectUri: required("LINKEDIN_REDIRECT_URI"),
    linkedInScopes: required("LINKEDIN_OAUTH_SCOPES").split(/\s+/).filter(Boolean),
    linkedInApiVersion: required("LINKEDIN_API_VERSION"),
    defaultAuthorUrn: process.env.LINKEDIN_DEFAULT_AUTHOR_URN?.trim() || undefined,
    oauthStateSecret: required("OAUTH_STATE_SECRET"),
    keyVaultUrl: process.env.AZURE_KEY_VAULT_URL?.trim() || undefined,
    tokenSecretName: process.env.LINKEDIN_TOKEN_SECRET_NAME?.trim() || "linkedin-oauth-token-json",
    tokenFile: process.env.LINKEDIN_TOKEN_FILE?.trim() || undefined,
    enableRefresh: process.env.LINKEDIN_ENABLE_REFRESH === "true",
    publicationStore,
    storageConnectionString: process.env.AZURE_STORAGE_CONNECTION_STRING?.trim() || process.env.AzureWebJobsStorage?.trim() || undefined,
    publicationTableName: process.env.PUBLICATION_TABLE_NAME?.trim() || "LinkedInPublications",
    scheduleTableName: process.env.SCHEDULE_TABLE_NAME?.trim() || "LinkedInSchedules",
    scheduleContainerName: process.env.SCHEDULE_CONTAINER_NAME?.trim() || "linkedin-scheduled-posts",
  };
}
