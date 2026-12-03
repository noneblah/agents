# ContentOps Publisher

A self-hosted workspace that turns a brand brief into a reviewable campaign pack, then previews, approves, schedules, and publishes the exact LinkedIn version. It includes a web workspace, HTTP API, and MCP server while keeping LinkedIn credentials in the backend.

The built-in demo generator makes the complete workflow immediately testable without an AI account. For production content, connect any model or editorial system through the provider-neutral campaign webhook.

## Why use it

- LinkedIn OAuth credentials stay on infrastructure you control.
- One structured brief produces an article, LinkedIn post, visual brief, and source list.
- The approved article can publish through the embedded host or a website webhook.
- A campaign calendar keeps planned work, channel status, and destinations together.
- LinkedIn performance snapshots become transparent recommendations for the next campaign.
- Brand context is reused across campaigns and stays in the operator's browser.
- Generation is provider-neutral: use the safe demo or your own webhook backend.
- Previewing never publishes.
- Publication requires the fingerprint of the exact approved preview.
- Idempotency keys protect against duplicate posts.
- Posts can be published immediately or scheduled and cancelled.
- Text, article-link, and single-image posts are supported.
- Production tokens can be stored in Azure Key Vault.
- Publication and schedule state can be persisted in Azure Storage.

## Architecture

```text
web workspace, editorial client, or MCP client
            |
            | API key
            v
Azure Functions HTTP API ---- campaign generator webhook
            |
            +---------------- LinkedIn OAuth and Posts API
            |
            +---------------- website publishing webhook
            |
            +---- Key Vault (OAuth token)
            |
            +---- Table and Blob Storage (campaigns, idempotency, schedules, metrics)
```

The included in-memory stores are for local development only.

## Requirements

- Node.js 22 or newer
- pnpm 11
- Azure Functions Core Tools 4
- Azurite for local testing of Azure-backed storage, if needed
- A LinkedIn developer application with the product and permissions required by your use case

Every organization must use its own LinkedIn application and credentials. Do not share client secrets or access tokens. Access to Community Management APIs is reviewed separately by LinkedIn; cloning this repository does not grant API access.

See [LinkedIn setup](docs/linkedin-setup.md) before configuring OAuth. The [Community Management review walkthrough](docs/linkedin-review-walkthrough.md) explains the complete application, company verification, and Development Tier review process.

## Local setup

```bash
pnpm install
cp local.settings.example.json local.settings.json
pnpm verify
pnpm start
```

Replace every placeholder in `local.settings.json`. For local development, `LINKEDIN_TOKEN_FILE=.local/linkedin-token.json` stores the OAuth token outside version control. `PUBLICATION_STORE=memory` is non-persistent and must not be used in production.

Request an authorization URL:

```bash
curl -X POST http://localhost:7071/api/oauth/start \
  -H 'x-publisher-api-key: YOUR_KEY' \
  -H 'content-type: application/json' \
  -d '{}'
```

Open the returned URL, authorize the requested permissions, and allow LinkedIn to redirect to `/api/oauth/callback`.

## ContentOps Workspace

After starting the Functions host, open:

```text
http://localhost:7071/api/workspace
```

The workspace keeps the publisher API key in `sessionStorage` and brand context in `localStorage`; neither is embedded in the page. A campaign follows five visible stages:

1. Add brand context and a topic or source URL.
2. Generate one structured campaign pack.
3. Review the article, LinkedIn copy, visual direction, and sources together.
4. Approve and publish the exact website article; its URL becomes the LinkedIn destination.
5. Preview and publish the exact LinkedIn version, then refresh metrics and review next-content recommendations.

`CAMPAIGN_GENERATOR=demo` is the default and deliberately labels its output as a draft that must be edited and verified. To connect a real content engine, set `CAMPAIGN_GENERATOR=webhook` and follow the [campaign generator contract](docs/campaign-generator.md).

`SITE_PUBLISHER=embedded` serves approved articles directly from the Functions app for evaluation. Production websites can use the provider-neutral [website publisher contract](docs/website-publisher.md). The calendar uses `plannedAt` when present and otherwise falls back to campaign creation time.

LinkedIn insight refresh supports both organization and member posts when the application has the corresponding analytics permission. Recommendations use a documented heuristic and show their source signals; they are suggestions for the next experiment, not guaranteed performance claims.

## MCP configuration

Build the project and configure your MCP client to launch the server:

```json
{
  "command": "node",
    "args": ["/absolute/path/to/linkedin-content-publisher/dist/mcp/server.js"],
  "env": {
    "PUBLISHER_API_BASE_URL": "https://YOUR-FUNCTION.azurewebsites.net/api",
    "PUBLISHER_API_KEY": "YOUR_KEY"
  }
}
```

Available tools:

- `contentops_generate_campaign`
- `contentops_list_campaigns`
- `contentops_preview_site_article`
- `contentops_publish_site_article`
- `contentops_refresh_linkedin_insights`
- `linkedin_connection_status`
- `linkedin_authorization_url`
- `linkedin_preview_post`
- `linkedin_publish_post`
- `linkedin_schedule_post`
- `linkedin_get_schedule`
- `linkedin_cancel_schedule`
- `linkedin_get_post`

The reusable editorial workflow is in [`skills/content-publisher/SKILL.md`](skills/content-publisher/SKILL.md).

## Safe publication flow

1. Check the connection status.
2. Preview the exact final draft.
3. Show the preview to the account owner.
4. Publish or schedule only after approval, using the returned fingerprint.
5. Reuse the same idempotency key when checking an uncertain result. Never retry with a new key until the feed and original result have been checked.

## Deployment

See [Azure deployment](docs/azure-deployment.md). Other hosts can be supported by adapting the HTTP entry point and the token and state stores.

## Security

Never commit `local.settings.json`, `.env`, OAuth tokens, client secrets, storage connection strings, or real API keys. Review [SECURITY.md](SECURITY.md) before exposing the service to the internet.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), run `pnpm verify`, and keep provider-specific behavior covered by tests.

## License and trademarks

Licensed under the [MIT License](LICENSE).

LinkedIn is a trademark of LinkedIn Corporation. This project is independent and is not endorsed by or affiliated with LinkedIn Corporation or Microsoft Corporation.
