# LinkedIn application setup

LinkedIn controls access to its APIs. Running this project does not grant permissions, increase rate limits, or bypass product review.

## 1. Create an application

Create an application in the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps). Use accurate organization and contact information. Follow LinkedIn's current naming and branding requirements.

## 2. Verify the organization

Associate the application with the correct LinkedIn Page. A Page super admin must approve the association when LinkedIn requests verification.

## 3. Request the required product

For organization publishing and Page management, review the current [Community Management application review](https://learn.microsoft.com/linkedin/marketing/community-management-app-review) requirements and submit the access request in the Developer Portal.

Approval is not automatic. LinkedIn reviews the organization, website, business email, privacy policy, Page association, application, and use case. Development and Standard tiers have different restrictions and review processes.

For a practical description of every screen, verification email, and review status, follow the [Community Management review walkthrough](linkedin-review-walkthrough.md).

For member publishing, consult the current [Share on LinkedIn](https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/share-on-linkedin) documentation and the permissions shown for your application.

## 4. Configure OAuth

Add the exact callback URI used by the deployed service:

```text
https://<your-function-app>.azurewebsites.net/api/oauth/callback
```

Set `LINKEDIN_OAUTH_SCOPES` only to scopes actually granted to the application. Typical publishing scopes may include `w_member_social` or `w_organization_social`, depending on the approved product and author type. The authorizing member must have an eligible role for the target Page.

Performance feedback is optional and requires additional approved access. Organization share statistics use `rw_organization_admin`; member post analytics use `r_member_postAnalytics`. If these scopes are not granted, publishing continues to work but insight refresh returns the LinkedIn permission error. Request only the analytics access needed for the configured author type.

Set `LINKEDIN_DEFAULT_AUTHOR_URN` to the intended author:

```text
urn:li:person:<id>
urn:li:organization:<id>
```

## 5. Select an API version

LinkedIn Marketing APIs are versioned and versions expire. Set `LINKEDIN_API_VERSION` to a currently supported `YYYYMM` value and include version review in routine maintenance. Do not copy an old version from a tutorial without checking the current documentation.

## 6. Protect credentials

- Never commit the client secret or OAuth token.
- Never share one organization's application credentials with another organization.
- Use a separate production application when your operational policy requires isolation.
- Revoke and rotate a credential immediately if it is exposed.
- Delete tokens and stored LinkedIn data when required by the account owner or LinkedIn's terms.

Review the current [LinkedIn API Terms of Use](https://developer.linkedin.com/legal) before production use.
