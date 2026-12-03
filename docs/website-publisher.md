# Website publisher contract

Website publishing is approval-gated and provider-neutral. ContentOps Publisher creates a fingerprint of the exact article preview and calls the configured adapter only when that fingerprint is returned with a unique idempotency key.

## Embedded mode

```text
SITE_PUBLISHER=embedded
```

This mode serves approved articles at `/api/campaigns/{campaignId}/article`. It is useful for evaluation and simple deployments. The article URL is unavailable until publication has been explicitly approved.

## Webhook mode

```text
SITE_PUBLISHER=webhook
SITE_PUBLISHER_URL=https://cms.example/contentops/publish
SITE_PUBLISHER_API_KEY=<optional bearer token>
```

The publisher sends `POST` with JSON, an `idempotency-key` header, and an optional bearer token. The request contains `schemaVersion`, `idempotencyKey`, `campaignId`, `brand`, `brief`, `article`, and `sources`.

The receiving system can create an Astro or Markdown file, open a pull request, publish to a headless CMS, or trigger its existing deployment workflow. It must treat the idempotency key as unique and return the existing result when the same key is retried.

Expected response:

```json
{
  "url": "https://example.com/articles/approval-gated-content-operations",
  "externalId": "optional-cms-entry-id"
}
```

The returned `url` is stored in the campaign calendar and becomes the destination of the subsequent LinkedIn article post. If website publication changes after LinkedIn preview, a new LinkedIn preview and approval fingerprint are required.
