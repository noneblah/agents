import type { PublisherConfig } from "../core/config.js";
import type { Draft } from "../core/schemas.js";
import type { TokenRecord, TokenStore } from "../core/token-store.js";
import { LinkedInMetricsSchema, type LinkedInMetrics } from "../core/insights.js";

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  scope?: string;
}

interface ImageUploadResponse { value: { uploadUrl: string; image: string } }

export class LinkedInApiError extends Error {
  constructor(message: string, readonly status: number, readonly details: string) { super(message); }
}

export class LinkedInClient {
  constructor(private readonly config: PublisherConfig, private readonly tokens: TokenStore, private readonly request: typeof fetch = fetch) {}

  authorizationUrl(state: string): string {
    const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
    url.search = new URLSearchParams({ response_type: "code", client_id: this.config.linkedInClientId, redirect_uri: this.config.linkedInRedirectUri, state, scope: this.config.linkedInScopes.join(" ") }).toString();
    return url.toString();
  }

  async exchangeCode(code: string): Promise<TokenRecord> {
    return this.exchangeToken(new URLSearchParams({ grant_type: "authorization_code", code, client_id: this.config.linkedInClientId, client_secret: this.config.linkedInClientSecret, redirect_uri: this.config.linkedInRedirectUri }));
  }

  private async exchangeToken(body: URLSearchParams, previous?: TokenRecord): Promise<TokenRecord> {
    const response = await this.request("https://www.linkedin.com/oauth/v2/accessToken", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body });
    if (!response.ok) throw new LinkedInApiError("LinkedIn token exchange failed", response.status, await response.text());
    const result = await response.json() as TokenResponse;
    const now = Date.now();
    const record: TokenRecord = {
      accessToken: result.access_token,
      expiresAt: now + result.expires_in * 1000,
      refreshToken: result.refresh_token ?? previous?.refreshToken,
      refreshTokenExpiresAt: result.refresh_token_expires_in ? now + result.refresh_token_expires_in * 1000 : previous?.refreshTokenExpiresAt,
      scope: result.scope ?? previous?.scope ?? this.config.linkedInScopes.join(" "),
    };
    await this.tokens.set(record);
    return record;
  }

  private async accessToken(): Promise<string> {
    const token = await this.tokens.get();
    if (!token) throw new Error("LinkedIn is not connected. Complete the OAuth flow first.");
    if (token.expiresAt > Date.now() + 60_000) return token.accessToken;
    if (this.config.enableRefresh && token.refreshToken && (!token.refreshTokenExpiresAt || token.refreshTokenExpiresAt > Date.now())) {
      const refreshed = await this.exchangeToken(new URLSearchParams({ grant_type: "refresh_token", refresh_token: token.refreshToken, client_id: this.config.linkedInClientId, client_secret: this.config.linkedInClientSecret }), token);
      return refreshed.accessToken;
    }
    throw new Error("LinkedIn authorization has expired. Reconnect the account.");
  }

  private async headers(contentType = true): Promise<Record<string, string>> {
    return {
      authorization: `Bearer ${await this.accessToken()}`,
      "Linkedin-Version": this.config.linkedInApiVersion,
      "X-Restli-Protocol-Version": "2.0.0",
      ...(contentType ? { "content-type": "application/json" } : {}),
    };
  }

  async connectionStatus(): Promise<{ connected: boolean; expiresAt?: string; scope?: string }> {
    const token = await this.tokens.get();
    return token ? { connected: token.expiresAt > Date.now(), expiresAt: new Date(token.expiresAt).toISOString(), scope: token.scope } : { connected: false };
  }

  async uploadImage(owner: string, image: NonNullable<Draft["image"]>): Promise<string> {
    const initialized = await this.request("https://api.linkedin.com/rest/images?action=initializeUpload", { method: "POST", headers: await this.headers(), body: JSON.stringify({ initializeUploadRequest: { owner } }) });
    if (!initialized.ok) throw new LinkedInApiError("LinkedIn image initialization failed", initialized.status, await initialized.text());
    const upload = await initialized.json() as ImageUploadResponse;
    const bytes = Buffer.from(image.dataBase64, "base64");
    const uploaded = await this.request(upload.value.uploadUrl, { method: "PUT", headers: { authorization: `Bearer ${await this.accessToken()}`, "content-type": image.mimeType }, body: bytes });
    if (!uploaded.ok) throw new LinkedInApiError("LinkedIn image upload failed", uploaded.status, await uploaded.text());
    return upload.value.image;
  }

  buildPostBody(draft: Draft, imageUrn?: string): Record<string, unknown> {
    const content = draft.article
      ? { article: { ...draft.article, ...(imageUrn ? { thumbnail: imageUrn } : {}) } }
      : imageUrn
        ? { media: { id: imageUrn, altText: draft.image?.altText, ...(draft.image?.title ? { title: draft.image.title } : {}) } }
        : undefined;
    return {
      author: draft.authorUrn,
      commentary: draft.commentary,
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(content ? { content } : {}),
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: draft.disableReshare,
    };
  }

  async publish(draft: Draft): Promise<{ postUrn: string; postUrl: string }> {
    const imageUrn = draft.image ? await this.uploadImage(draft.authorUrn!, draft.image) : undefined;
    const response = await this.request("https://api.linkedin.com/rest/posts", { method: "POST", headers: await this.headers(), body: JSON.stringify(this.buildPostBody(draft, imageUrn)) });
    if (!response.ok) throw new LinkedInApiError("LinkedIn post creation failed", response.status, await response.text());
    const postUrn = response.headers.get("x-restli-id");
    if (!postUrn) throw new Error("LinkedIn created the post but did not return x-restli-id; verify the feed before retrying");
    return { postUrn, postUrl: `https://www.linkedin.com/feed/update/${postUrn}/` };
  }

  async getPost(postUrn: string): Promise<unknown> {
    const response = await this.request(`https://api.linkedin.com/rest/posts/${encodeURIComponent(postUrn)}?viewContext=AUTHOR`, { headers: await this.headers(false) });
    if (!response.ok) throw new LinkedInApiError("LinkedIn post lookup failed", response.status, await response.text());
    return response.json();
  }

  async getPostAnalytics(authorUrn: string, postUrn: string): Promise<LinkedInMetrics> {
    if (authorUrn.startsWith("urn:li:organization:")) return this.getOrganizationPostAnalytics(authorUrn, postUrn);
    return this.getMemberPostAnalytics(postUrn);
  }

  private async getOrganizationPostAnalytics(authorUrn: string, postUrn: string): Promise<LinkedInMetrics> {
    const url = new URL("https://api.linkedin.com/rest/organizationalEntityShareStatistics");
    url.searchParams.set("q", "organizationalEntity");
    url.searchParams.set("organizationalEntity", authorUrn);
    url.searchParams.set(postUrn.startsWith("urn:li:share:") ? "shares" : "ugcPosts", `List(${postUrn})`);
    const response = await this.request(url, { headers: await this.headers(false) });
    if (!response.ok) throw new LinkedInApiError("LinkedIn organization analytics lookup failed", response.status, await response.text());
    const body = await response.json() as { elements?: Array<{ totalShareStatistics?: Record<string, number> }> };
    const stats = body.elements?.[0]?.totalShareStatistics ?? {};
    return LinkedInMetricsSchema.parse({
      capturedAt: new Date().toISOString(), impressions: stats.impressionCount ?? 0, uniqueImpressions: stats.uniqueImpressionsCount,
      clicks: stats.clickCount, reactions: stats.likeCount ?? 0, comments: stats.commentCount ?? 0, reshares: stats.shareCount ?? 0, engagementRate: stats.engagement,
    });
  }

  private async getMemberPostAnalytics(postUrn: string): Promise<LinkedInMetrics> {
    const metrics = ["IMPRESSION", "MEMBERS_REACHED", "REACTION", "COMMENT", "RESHARE", "LINK_CLICKS"] as const;
    const values = await Promise.all(metrics.map(async (metric) => {
      const url = new URL("https://api.linkedin.com/rest/memberCreatorPostAnalytics");
      const kind = postUrn.startsWith("urn:li:share:") ? "share" : "ugc";
      url.searchParams.set("q", "entity"); url.searchParams.set("entity", `(${kind}:${postUrn})`); url.searchParams.set("queryType", metric); url.searchParams.set("aggregation", "TOTAL");
      const response = await this.request(url, { headers: await this.headers(false) });
      if (!response.ok) throw new LinkedInApiError(`LinkedIn member analytics lookup failed for ${metric}`, response.status, await response.text());
      const body = await response.json() as { elements?: Array<{ count?: number }> };
      return [metric, body.elements?.reduce((sum, item) => sum + (item.count ?? 0), 0) ?? 0] as const;
    }));
    const result = Object.fromEntries(values) as Record<(typeof metrics)[number], number>;
    const impressions = result.IMPRESSION;
    const interactions = result.REACTION + result.COMMENT + result.RESHARE;
    return LinkedInMetricsSchema.parse({ capturedAt: new Date().toISOString(), impressions, uniqueImpressions: result.MEMBERS_REACHED, clicks: result.LINK_CLICKS, reactions: result.REACTION, comments: result.COMMENT, reshares: result.RESHARE, engagementRate: impressions > 0 ? interactions / impressions : 0 });
  }
}
