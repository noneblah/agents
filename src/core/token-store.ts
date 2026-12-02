import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DefaultAzureCredential } from "@azure/identity";
import { SecretClient } from "@azure/keyvault-secrets";

export interface TokenRecord {
  accessToken: string;
  expiresAt: number;
  refreshToken?: string;
  refreshTokenExpiresAt?: number;
  scope: string;
}

export interface TokenStore {
  get(): Promise<TokenRecord | null>;
  set(token: TokenRecord): Promise<void>;
}

export class FileTokenStore implements TokenStore {
  constructor(private readonly file: string) {}
  async get(): Promise<TokenRecord | null> {
    try { return JSON.parse(await readFile(this.file, "utf8")) as TokenRecord; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
  }
  async set(token: TokenRecord): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, JSON.stringify(token), { mode: 0o600 });
    await rename(temporary, this.file);
  }
}

export class KeyVaultTokenStore implements TokenStore {
  private readonly client: SecretClient;
  constructor(vaultUrl: string, private readonly secretName: string) {
    this.client = new SecretClient(vaultUrl, new DefaultAzureCredential());
  }
  async get(): Promise<TokenRecord | null> {
    try {
      const secret = await this.client.getSecret(this.secretName);
      return secret.value ? JSON.parse(secret.value) as TokenRecord : null;
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 404) return null;
      throw error;
    }
  }
  async set(token: TokenRecord): Promise<void> {
    await this.client.setSecret(this.secretName, JSON.stringify(token), { contentType: "application/json" });
  }
}

export function createTokenStore(options: { keyVaultUrl?: string; tokenSecretName: string; tokenFile?: string }): TokenStore {
  if (options.keyVaultUrl) return new KeyVaultTokenStore(options.keyVaultUrl, options.tokenSecretName);
  if (options.tokenFile) return new FileTokenStore(options.tokenFile);
  throw new Error("Configure AZURE_KEY_VAULT_URL for production or LINKEDIN_TOKEN_FILE for local development");
}
