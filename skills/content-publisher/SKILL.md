---
name: content-publisher
description: "Prepare website articles and matching LinkedIn posts, then preview, publish, schedule, verify, or cancel them through this repository's protected publisher service. Use for editorial workflows that include a website and LinkedIn delivery."
---

# Content Publisher

Turn an approved topic into a credible website article and a distinct LinkedIn post. Inspect the target website repository before editing it; its content schema and delivery process remain authoritative.

## Content

- Confirm or infer the topic, audience, language, destination, call to action, and intended publication time. Ask only when an unresolved choice would materially change the result.
- Verify current or unfamiliar factual claims with primary sources. Do not invent delivery experience, partnerships, customer results, or performance numbers.
- Match the website's native article schema, SEO fields, internal links, language rules, and validation commands.
- Write the LinkedIn post for the feed instead of copying the article summary. Use a clear opening, short readable blocks, one practical idea, the canonical article URL with consistent campaign parameters, and a restrained set of relevant hashtags.
- If an image is used, check feed-size legibility and supply useful alt text. An image should explain something, not merely repeat the headline.

## Approval and publication

Preparing content does not authorize website deployment or LinkedIn publication.

1. Use `linkedin_connection_status` before a planned publication. If disconnected, obtain `linkedin_authorization_url` and let the account owner complete LinkedIn's OAuth screen.
2. Use `linkedin_preview_post` with the exact final text, author, article metadata, and image. Show the returned preview and approval fingerprint to the account owner.
3. Call `linkedin_publish_post` only after approval of that exact preview, or when the current request explicitly approves the exact final content and destination. Use a stable, unique idempotency key.
4. For a future time, call `linkedin_schedule_post` with an ISO 8601 timestamp that includes the account owner's timezone offset. Return the schedule ID and scheduled time. Use `linkedin_get_schedule` to check it and `linkedin_cancel_schedule` only when requested.
5. After immediate publication, use `linkedin_get_post` to verify the returned post URN and provide the post URL.

If a publish call times out or returns an uncertain result, do not use a new idempotency key. Check the original result and the LinkedIn feed before any retry to avoid a duplicate post.

Never expose access tokens, client secrets, API keys, OAuth state values, image base64, or unpublished drafts in output, repository files, logs, or delivery metadata.
