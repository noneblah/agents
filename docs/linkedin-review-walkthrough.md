# Community Management review walkthrough

This guide documents the practical process for connecting a self-hosted publisher to a LinkedIn organization Page. LinkedIn may change labels or screen layout; the requirements and links below should be checked against the current official documentation before applying.

## What this process grants

The Community Management API is a vetted LinkedIn product for commercial use by registered legal organizations. Creating a developer application is not sufficient. LinkedIn separately reviews the organization, application, business email, website, Page association, and proposed use case.

There are two distinct approvals:

1. **Company verification** associates the developer application with a LinkedIn Page.
2. **Product access review** grants Community Management API permissions and a tier.

Completing the first does not imply approval of the second.

## Before starting

Prepare:

- a registered legal organization;
- a LinkedIn Page for that organization;
- a LinkedIn member who is a super admin of the Page;
- a working organization website on the same business identity;
- a public privacy policy URL;
- a business-domain email address that can receive a verification code;
- the legal organization name and registered address;
- a precise commercial use case, such as Page publishing, Page management, or Page analytics;
- a square application logo that does not use LinkedIn or Microsoft branding.

LinkedIn states that personal email addresses do not pass Community Management vetting. The application name must also follow LinkedIn's current naming and branding requirements.

## Step 1: Create the developer application

Open the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps) and create an application. Supply accurate information:

- application name;
- associated LinkedIn Page;
- privacy policy URL;
- application logo;
- contact information requested by the portal.

After creation, record the client ID for configuration. Treat the client secret as a production secret: never place it in source control, issue text, screenshots, logs, or chat messages.

An application is permanently associated with its selected Page. Check the Page carefully before continuing; LinkedIn says the association cannot be transferred to another Page.

## Step 2: Verify the Page association

In the application's **Settings** tab, start company verification. Depending on the account and interface, the developer may be asked to generate a unique verification URL and send it to a Page super admin.

The Page super admin opens the URL, checks the application and Page details, and approves or denies the association. LinkedIn currently gives the admin 30 days to use the verification link. Approval is a consequential action: LinkedIn states that it cannot be undone.

After approval:

- the application Settings page shows the company or Page as verified;
- the developer may receive an email such as **Your app is now verified**;
- the Page admin may receive an email such as **A LinkedIn Page admin verified an app**.

Those messages describe the same Page-association event. They do **not** mean that Community Management API access has been granted.

## Step 3: Request Development Tier access

Open the application's **Products** tab, find **Community Management API**, and choose **Request access**.

Complete business-email verification if prompted. Then submit the access request form with accurate information. The form may request:

- verified business email;
- legal organization name;
- registered address;
- organization website and domain;
- privacy policy;
- application and Page details;
- primary use case;
- the Community Management capabilities the application will use.

Describe only functionality the application actually provides or is being built to provide. Incomplete or inconsistent information can result in rejection.

## Step 4: Confirm submission

A successful form submission normally displays an explicit confirmation page. Return to the Developer Portal and inspect the Community Management product card.

When it shows **Review in progress**, LinkedIn has the request and is reviewing it. Do not submit duplicate forms merely because the company-verification emails also arrive.

LinkedIn or its vetting provider may contact the business email for supporting information. Monitor inbox, spam, junk, social, and promotions folders.

## How to interpret the messages and statuses

| Message or status | Meaning | Next action |
| --- | --- | --- |
| `Verify` or `Generate URL` | The application is not yet verified by the Page super admin. | Send the generated link to the correct super admin. |
| `Your app is now verified` | The application-to-Page association was approved. | Continue or wait for the separate product review. |
| `A LinkedIn Page admin verified an app` | The Page admin approved the same association. | No second verification is required. |
| `Request access` | No active access request is recorded for that product. | Complete the business verification and access form. |
| `Review in progress` | The Community Management access request is under review. | Wait for the decision or a request for evidence. |
| Development Tier shown as approved or available | Product access was granted with Development Tier limits. | Configure OAuth, deploy, and test the approved use case. |
| Rejection email | The application or use case did not pass review. | Read the reason carefully; LinkedIn may require a new application before reapplying. |

## Step 5: Configure OAuth after approval

Do not treat the client ID and Page verification as sufficient authorization. After product access is granted:

1. Deploy the service and determine its exact HTTPS callback URL.
2. Add that callback URL to the application's **Auth** configuration.
3. Configure the client ID and client secret in a managed secret store.
4. Configure only the OAuth scopes granted to the application.
5. Set the intended organization author URN.
6. Start the authorization flow and let an eligible Page admin approve access.
7. Check `linkedin_connection_status` before previewing a test post.
8. Preview and approve a harmless test post before publication.

The authorization flow is still required even when the company and API product have been approved.

## Development Tier limits

At the time this guide was written, LinkedIn documented Development Tier as a build-and-test tier that must be used to complete the integration within 12 months. The documented limits were:

- 500 API calls per application per 24 hours;
- 100 API calls per member per application per 24 hours;
- no `BATCH_GET` calls;
- no Social Actions webhook push notifications.

These limits can change. Check [Increasing Access](https://learn.microsoft.com/linkedin/marketing/increasing-access) before relying on them.

## Moving to Standard Tier

Standard Tier is a separate application and review step. LinkedIn expects a completed integration and may require:

- a company and product overview;
- a precise description of every requested use case;
- test access for reviewers;
- a high-resolution downloadable screencast showing the complete OAuth flow and each requested capability;
- evidence of privacy, security, data-handling, and policy compliance.

For Page management, the screencast requirements can include publishing through the application and showing how comments or member data are displayed. Demonstrate only features present in the product and explain any listed test case that does not apply.

## Common mistakes

- Treating company verification as API approval.
- Using a personal email instead of a business-domain address.
- Selecting the wrong Page before creating the application.
- Using an application name or logo that conflicts with LinkedIn's branding rules.
- Supplying a website, legal entity, email domain, and Page that do not clearly represent the same organization.
- Publishing a privacy policy that does not describe the application's data processing.
- Requesting scopes or use cases that the application does not need.
- Committing the client secret or OAuth token.
- Retrying publication with a new idempotency key after an uncertain response.
- Assuming Development Tier is unrestricted production access.

## Official references

- [Community Management App Review](https://learn.microsoft.com/linkedin/marketing/community-management-app-review)
- [Increasing Access](https://learn.microsoft.com/linkedin/marketing/increasing-access)
- [Associate an app with a LinkedIn Page](https://www.linkedin.com/help/linkedin/answer/a548360)
- [Send an app verification request](https://www.linkedin.com/help/linkedin/answer/a1665329)
- [Approve or deny an app verification request](https://www.linkedin.com/help/linkedin/answer/a1669245)
- [LinkedIn API Terms of Use](https://developer.linkedin.com/legal)
