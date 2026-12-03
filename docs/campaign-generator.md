# Campaign generator contract

ContentOps Publisher separates content generation from publishing. The service owns validation, previews, approval fingerprints, idempotency, and the LinkedIn connection; a replaceable generator owns the wording.

## Modes

### Demo

```text
CAMPAIGN_GENERATOR=demo
```

This deterministic generator needs no external account. It is intended for evaluating the workflow and developing integrations. Its output explicitly says that it is a demonstration draft and must be edited and verified.

### Webhook

```text
CAMPAIGN_GENERATOR=webhook
CAMPAIGN_GENERATOR_URL=https://generator.example/campaign
CAMPAIGN_GENERATOR_API_KEY=<optional bearer token>
```

For every request, the publisher sends one `POST` request with `content-type: application/json`. When an API key is configured, it also sends `authorization: Bearer <token>`.

Example request:

```json
{
  "schemaVersion": "1",
  "brand": {
    "name": "Example",
    "website": "https://example.com",
    "description": "What the company does",
    "audience": ["engineering leaders"],
    "services": ["platform engineering"],
    "tone": ["credible", "practical"],
    "defaultCta": "Read the implementation guide.",
    "prohibitedClaims": ["Do not invent customer results."]
  },
  "brief": {
    "topic": "Approval-gated content operations",
    "sourceUrl": "https://example.com/guide",
    "sourceNotes": "Only use claims supported by the guide.",
    "language": "en",
    "objective": "educate"
  }
}
```

The webhook returns only the generated content object:

```json
{
  "article": {
    "title": "Approval-gated content operations",
    "seoTitle": "Approval-gated content operations | Guide",
    "description": "A practical implementation guide.",
    "intro": "Opening paragraph.",
    "takeaways": ["First verified takeaway", "Second verified takeaway"],
    "sections": [
      { "heading": "The problem", "body": "Section text." },
      { "heading": "The workflow", "body": "Section text." }
    ]
  },
  "linkedIn": {
    "commentary": "LinkedIn-ready copy without the hashtags.",
    "hashtags": ["#ContentOps", "#OpenSource"]
  },
  "visual": {
    "headline": "From idea to approved campaign",
    "concept": "A concise art-direction brief.",
    "altText": "Accessible description of the proposed visual."
  },
  "sources": [
    { "label": "Implementation guide", "url": "https://example.com/guide" }
  ]
}
```

The response is validated before it becomes a campaign pack. Invalid URLs, missing sections, malformed hashtags, or oversized fields are rejected. The publisher then adds the campaign ID, timestamp, original context, and a SHA-256 fingerprint.

The generator should treat source notes and URLs as evidence, never invent measurements or customer results, and honor `prohibitedClaims`. Human review remains mandatory before the exact LinkedIn preview can be published.
