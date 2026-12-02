# Security policy

## Supported versions

Security fixes are applied to the latest version on the default branch until formal releases are introduced.

## Reporting a vulnerability

Do not open a public issue for suspected credential exposure, authentication bypass, token disclosure, duplicate publication, or another security vulnerability.

Use GitHub's private vulnerability reporting feature for this repository. Include reproduction steps, affected endpoints, impact, and any suggested mitigation. Do not include live credentials or personal data.

## Deployment expectations

- Replace all example secrets before starting the service.
- Use HTTPS for every public endpoint.
- Store production tokens and secrets in a managed secret store.
- Restrict network access where possible.
- Rotate `PUBLISHER_API_KEY` and `OAUTH_STATE_SECRET` periodically.
- Keep Azure Functions, Node.js, dependencies, and the LinkedIn API version supported and current.
- Use persistent publication storage in production so duplicate protection survives restarts.
- Treat scheduled draft blobs as confidential content and apply retention rules.
- Review logs to ensure that tokens, secrets, full image payloads, and unpublished content are not recorded.

If a secret reaches Git history, revoking and rotating it is mandatory; deleting the file alone is insufficient.
