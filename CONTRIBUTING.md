# Contributing

Thank you for improving Content Publisher.

## Before opening a change

1. Search existing issues and pull requests.
2. Keep the change focused and explain the user-visible behavior.
3. Do not include real credentials, tokens, organization identifiers, unpublished content, or personal data.
4. Add or update tests for behavior changes.
5. Run:

```bash
pnpm install --frozen-lockfile
pnpm verify
```

## Pull requests

Describe the problem, the chosen behavior, security implications, and verification performed. Provider API changes should link to current official documentation.

Publication safety is a compatibility requirement. Changes must preserve explicit preview approval, fingerprint validation, and idempotency unless a stronger mechanism replaces them.
