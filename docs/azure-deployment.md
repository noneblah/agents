# Azure deployment

## Resources

Provision:

1. A Node.js 22 Azure Function App.
2. A Storage account for Functions, publication records, and scheduled draft blobs.
3. An Azure Key Vault.
4. Application Insights.

Enable a system-assigned managed identity on the Function App. Grant only the permissions it needs:

- `Key Vault Secrets User` and permission to set the single OAuth token secret;
- `Storage Table Data Contributor` and `Storage Blob Data Contributor` when Azure Storage is configured through managed identity.

The current storage adapters use a connection string. Keep it in a protected application setting or Key Vault reference. A future adapter can use service URIs with managed identity throughout.

## Application settings

Configure these values on the Function App:

```text
PUBLISHER_API_KEY=<long random secret>
PUBLISHER_PUBLIC_BASE_URL=https://<app>.azurewebsites.net/api
LINKEDIN_CLIENT_ID=<LinkedIn application client id>
LINKEDIN_CLIENT_SECRET=<LinkedIn application client secret>
LINKEDIN_REDIRECT_URI=https://<app>.azurewebsites.net/api/oauth/callback
LINKEDIN_OAUTH_SCOPES=<space-separated approved scopes>
LINKEDIN_API_VERSION=<currently supported YYYYMM version>
LINKEDIN_DEFAULT_AUTHOR_URN=urn:li:organization:<id>
OAUTH_STATE_SECRET=<different long random secret>
AZURE_KEY_VAULT_URL=https://<vault>.vault.azure.net
LINKEDIN_TOKEN_SECRET_NAME=linkedin-oauth-token-json
CAMPAIGN_GENERATOR=demo
SITE_PUBLISHER=embedded
PUBLICATION_STORE=table
PUBLICATION_TABLE_NAME=LinkedInPublications
SCHEDULE_TABLE_NAME=LinkedInSchedules
SCHEDULE_CONTAINER_NAME=linkedin-scheduled-posts
CAMPAIGN_TABLE_NAME=ContentOpsCampaigns
CAMPAIGN_CONTAINER_NAME=contentops-campaigns
AZURE_STORAGE_CONNECTION_STRING=<protected storage connection string>
LINKEDIN_ENABLE_REFRESH=false
```

`CAMPAIGN_GENERATOR=demo` needs no additional credential. For a production generator, use `CAMPAIGN_GENERATOR=webhook`, set `CAMPAIGN_GENERATOR_URL`, and optionally store `CAMPAIGN_GENERATOR_API_KEY` as a Key Vault reference. See the [campaign generator contract](campaign-generator.md).

`SITE_PUBLISHER=embedded` serves approved articles from the Function App. To publish into an existing CMS or website pipeline, use `SITE_PUBLISHER=webhook`, configure `SITE_PUBLISHER_URL`, and optionally store `SITE_PUBLISHER_API_KEY` as a Key Vault reference. See the [website publisher contract](website-publisher.md).

Use Key Vault references for the LinkedIn client secret, publisher API key, OAuth state secret, and storage connection string. The OAuth token is written directly to the configured Key Vault secret by the service.

Set `LINKEDIN_ENABLE_REFRESH=true` only when LinkedIn has explicitly enabled programmatic refresh tokens for the application. Otherwise reconnect when the access token expires.

## Deploy

```bash
pnpm install --frozen-lockfile
pnpm verify
pnpm build
func azure functionapp publish <function-app-name>
```

After deployment:

1. Add the exact production callback URI to the LinkedIn application.
2. Call `linkedin_authorization_url` or `POST /api/oauth/start`.
3. Complete authorization in the browser.
4. Check `linkedin_connection_status`.
5. Preview a harmless test post and inspect the complete payload.
6. Publish only after explicit approval, using a unique idempotency key.

Do not expose the Function App until authentication, Key Vault access, storage persistence, logging, and alerting have been verified.
