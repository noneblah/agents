# Content Publisher

A self-hosted service for previewing, approving, scheduling, and publishing content to LinkedIn member profiles and organization pages. It provides an HTTP API and an MCP server while keeping LinkedIn credentials in the backend.

This project does not generate content by itself. Bring your preferred editorial workflow, application, or automation and use the protected publishing interface for the final delivery step.

## Why use it

- LinkedIn OAuth credentials stay on infrastructure you control.
- Previewing never publishes.
- Publication requires the fingerprint of the exact approved preview.
- Idempotency keys protect against duplicate posts.
- Posts can be published immediately or scheduled and cancelled.
- Text, article-link, and single-image posts are supported.
- Production tokens can be stored in Azure Key Vault.
- Publication and schedule state can be persisted in Azure Storage.

## Architecture

```text
editorial client or MCP client
            |
            | API key
            v
Azure Functions HTTP API ---- LinkedIn OAuth and Posts API
            |
            +---- Key Vault (OAuth token)
            |
            +---- Table and Blob Storage (idempotency and schedules)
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
