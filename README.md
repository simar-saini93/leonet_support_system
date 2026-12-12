# Leonet Managed IT Services

A multi-company managed IT service portal for Belize, built on the existing Leonet ticketing application. Plans and rates reflect the supplied draft proposal, with the name Leonet retained. Pricing and service terms are proposed, subject to signed agreement.

## Existing installation (upgrade without losing data)

1. Back up the MySQL database and save the current .env outside the project.
2. Extract this archive into a new directory. Copy your original .env into the new project root. Do not change DATABASE_URL or BETTER_AUTH_SECRET.
3. Add the Resend and optional business calendar settings below.
4. Stop the old development server and run:

```sh
npm ci
npm run migrate
npm run generate
npm run dev
```

Do not reset the database, run db push, or create another bootstrap admin. The migrations retain existing accounts, ticket history and attachment labels. Existing tickets have no company or SLA by default; they remain available to their original requester and support staff. Link new and existing client accounts to companies in Workspace > Members. Company links determine access to new company tickets. The existing Compose project and database identifiers intentionally remain unchanged to preserve the data volume.

## Fresh installation

Node.js 24 LTS, npm, Docker Desktop / Compose, and a Resend account with a verified sending domain. From the project root:

```sh
npm ci
npm run setup
npm run admin -- you@example.com
npm run dev
```

Setup starts MySQL locally on port 3307, creates .env if absent, and runs migrations. Keep the generated admin password safe. For a custom existing MySQL database, configure .env and run npm run migrate and npm run generate instead of setup. Only run the admin command for a new database with no existing administrator.

## Resend

Configure your existing .env, preserving all existing database and authentication settings:

```dotenv
RESEND_API_KEY=re_your_actual_api_key
MAIL_FROM="Leonet Support <support@your-verified-domain.example>"
INVOICE_GST_PERCENT=12.5
BELIZE_HOLIDAYS=2026-12-25,2026-12-26
```

Use an actual sender from a verified Resend domain. The holiday values are examples only; replace them with the applicable Belize holiday calendar. The GST rate is the draft's proposed value and is configurable. No live Resend account is bundled. Invitations and password reset require configured email. Ticket updates retain in-app notices even when email fails; email is attempted after commit, with no automatic retry. Remove unused SMTP_URL from .env if desired. Do not expose RESEND_API_KEY in client code.

## Daily workflow

- Public pricing planner calculates the base fee plus per-device, network and server rates. The public enquiry form creates a lead in Workspace > Enquiries. There is no public account creation or direct payment.
- Admin, operations and sales create a company and a service agreement in Workspace. Activate the plan after confirming the contract. Admin creates invited accounts in Users & roles and links client accounts in Workspace > Members.
- Operations creates branches and covered device records. Device counts determine current monthly price. Monitoring status is recorded manually; no remote monitoring agent or third-party RMM service is installed by this application.
- Clients submit tickets with attachments, optionally associate a covered device, and receive response SLA deadlines for contracted tickets. Agents record active response using Start response or sending the first public reply. SLA targets are response targets, not resolution guarantees. Critical and High run 24/7; other tickets use Belize business hours (Mon–Fri 8–5, Sat 8–12, excluding configured dates). Day-based targets use the end of the applicable subsequent business day; after-hours requests begin on the next open day. Confirm this convention in the final agreement.
- Operations schedules onsite visits against an existing company ticket. Field staff record actual visit start and duration, with included-hour usage rounded in 30-minute blocks, no rollover and separate trip fees. After-hours pricing is based on actual start and explicit override; mixed-rate visits should be reviewed and quoted separately. Quarterly visits and health reports are human-scheduled.
- Sales creates a professional services quote with the final agreed amount (after discounts, before GST). Client admins/approvers accept or decline. Operations records completion.
- Finance issues the current month's invoice from covered counts, onboarding if applicable, unbilled completed visits and work orders, and manually confirmed service credits. The unique company/month key prevents duplicate monthly invoices. Review the invoice before issuing; payment is recorded manually. GST is computed in integer cents. Completed charges added after issuance are picked up on the next invoice. The system flags potential 10% critical-response service credits for review, not automatic granting.

## Roles

| Role key | Access |
| --- | --- |
| admin | Full platform access, invites and company membership |
| operations | Company agreements, assets, support, dispatch, service work |
| agent | NOC ticket queue and company inventory |
| field | Ticket queue, onsite visit completion |
| sales | Enquiries, companies, contracts and service quotes |
| finance | Company overview, invoice issuance/payment and work order review |
| client_admin | Own company workspace, tickets and service approvals |
| approver | Own company workspace, tickets and service approvals |
| client | Own requests, company device inventory and visits associated with own requests |

Cross-company ticket and attachment access is scoped server-side. Legacy client requests without company remain isolated to their requester. Never associate a client account with the wrong company. Role changes revoke existing sessions.

## Scope and operational limitations

This release provides the commercial website, pricing and lead management, company workspace, contract/asset register, ticket/attachment workflow, response SLA, visit recording, professional service approval and manual billing workflow. It does not deploy actual 24/7 staff, RMM agents, antivirus, EDR, cloud backups, remote desktop, automated payment collection, accounting integration, automated recurring invoice scheduling, or automated SLA escalation notifications. The SLA display updates on navigation/refresh. Those require provider integration, operational policies and a durable scheduler/outbox. The existing attachment limit remains three files / four MiB total per message, stored in MySQL with protected access. Move to private object storage before scaling substantially. Public quote requests have basic database-backed rate limits; add reverse-proxy IP throttling or CAPTCHA for public deployments. Review final prices, tax and holiday schedules before production.

## Production notes

Use HTTPS, a stable BETTER_AUTH_SECRET (at least 32 random characters), a least-privilege MySQL account, protected backups, a trusted IP header from your reverse proxy and verified Resend identity. Configure MYSQL_TLS=true where appropriate. Deploy migrations before starting the new version. Keep .env private. Run npm run check before deployment. Dockerfile provides a production image; run migrations using the full source environment before starting the runtime image. Do not remove the existing Compose volume.

## Tests

```sh
npm run check
```

End-to-end tests must use a separate disposable local database, never production. Run migrations and build against it, then:

```sh
npx playwright install chromium
ALLOW_TEST_DATA=1 npm run test:e2e
```

The test configuration uses a loopback Resend HTTP fixture, not a live Resend account.


## your@email.com
RAMixKIwACe4mcswfzNzXXWL-YfH