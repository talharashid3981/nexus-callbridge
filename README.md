# Nexus CallBridge

Nexus CallBridge is a call-centre CRM for supervisors and agents. It combines
customer management, browser-based calling, call records, team presence, and
performance reporting in one workspace.

The application is built with Next.js App Router and TypeScript. MongoDB stores
users, customers, calls, and related records through Mongoose. Authenticated
workspace updates use short-interval polling for serverless compatibility.

## Features

| Area | Available functionality |
| --- | --- |
| Authentication | Supervisor invitations, agent activation, login/logout, password reset/change, profiles, role-based access, and HTTP-only session cookies |
| Agent management | Agent directory, account status, availability, online presence, and activity history |
| Customer CRM | Search, assignment, profile management, phone validation, archive/restore, customer notes, and call history |
| Call management | Manual call records and Twilio incoming/outgoing call workflows, call assignment, answer/reject/end actions, statuses, and history filters |
| Call outcomes | Notes, dispositions, feedback, and follow-up flags/dates |
| Recordings | Twilio recording metadata and authorized playback through an authenticated server endpoint |
| Workspace updates | Polled agent presence, call status, persistent notifications, and connected-call duration |
| Notifications | Role-targeted event alerts, read/unread state, notification history, and supervisor system alerts |
| Supervisor monitoring | Live team status, active and missed calls, recent calls, and agent activity |
| Analytics | Call totals, direction, answered/missed counts, connected duration, agent performance, and daily/weekly/monthly trends |

The main workspace pages are `/dashboard`, `/dashboard/agents`,
`/dashboard/customers`, `/dashboard/calls`, `/dashboard/analytics`, and
`/dashboard/notifications`.
Workspace features require an authenticated account.

## Technology

- Node.js 20.9 or later and npm
- Next.js 16 App Router, React, and TypeScript
- MongoDB and Mongoose
- Twilio Voice JavaScript SDK and Programmable Voice
- Brevo transactional email for invitations and password-reset links
- Tailwind CSS

## Getting Started

### Prerequisites

Install Node.js 20.9 or later, npm, and either a local MongoDB server or a
MongoDB Atlas database. Brevo is needed to deliver invitation and password
reset emails. Twilio credentials and a publicly reachable HTTPS URL are needed
for browser/PSTN calls and provider webhooks.

### Install and configure

```bash
npm ci
```

Copy the example environment file to `.env.local`.

```powershell
Copy-Item .env.example .env.local
```

On macOS or Linux:

```bash
cp .env.example .env.local
```

Set `MONGODB_URI` to your database and replace `JWT_SECRET` with a unique
random secret. Generate one with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `APP_URL` to the origin agents use to access the application. Configure
Brevo before sending invitations or password-reset emails. Configure Twilio
before enabling real calls; see [Integrations](#integrations).

### Start the application

```bash
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login).

The application does not provide public supervisor registration, and the
repository has no seed command for creating the first supervisor. Provision
that account through an approved, secure deployment/bootstrap process. After
the first supervisor can sign in, they can invite agent accounts from the
workspace.

## Environment Variables

The complete example is in [`.env.example`](./.env.example). Keep credentials
server-side; never add secrets to variables prefixed with `NEXT_PUBLIC_`.

| Variable | Required when | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Always | MongoDB connection string |
| `JWT_SECRET` | Always | Signs and verifies application sessions; use a unique random secret |
| `APP_URL` | Sending invitations or password-reset email | Public application origin used to construct links |
| `BREVO_API_KEY` | Sending invitations or password-reset email | Brevo API credential |
| `BREVO_SENDER_EMAIL` | Sending invitations or password-reset email | Verified sender address in Brevo |
| `BREVO_SENDER_NAME` | Optional | Sender display name; defaults to `Nexus CallBridge` |
| `CRON_SECRET` | Scheduled follow-up processing | Bearer secret used to authenticate the Vercel Cron route |
| `TWILIO_ACCOUNT_SID` | Real Twilio voice | Twilio account SID |
| `TWILIO_AUTH_TOKEN` | Real Twilio voice and webhook verification | Twilio account auth token |
| `TWILIO_API_KEY_SID` | Real Twilio voice | Twilio API key SID |
| `TWILIO_API_KEY_SECRET` | Real Twilio voice | Twilio API key secret |
| `TWILIO_TWIML_APP_SID` | Real Twilio voice | TwiML Application SID |
| `TWILIO_PHONE_NUMBER` | Real Twilio voice | Voice-capable Twilio number in E.164 format |
| `TWILIO_WEBHOOK_BASE_URL` | Real Twilio voice | Public origin Twilio can reach; use HTTPS in production |
| `TWILIO_RECORD_CALLS` | Optional | Recording is enabled by default; set to `false` to disable it |

`TWILIO_WEBHOOK_BASE_URL` must be an origin (scheme and host only), without a
path, query string, or fragment. The application rejects invalid Twilio
configuration. If Twilio is not configured, real voice-token requests are
unavailable; a mock provider class exists in the code, but the provider factory
does not currently select it as a fallback.

## User Workflows

### Supervisor

1. Sign in to the supervisor account.
2. Invite agents by email, manage agent accounts, and review availability and
   activity.
3. Manage the customer directory and assign customers to active agents.
4. Monitor team presence, active calls, missed calls, recent call activity,
   and agent activity from the supervisor dashboard.
5. Receive missed/completed-call and agent-offline alerts; send system alerts
   to all active users, agents, or supervisors from Notifications.
6. Review call details, notes, outcomes, and recordings that are available.
7. Use Analytics to compare call volumes and outcomes by reporting period and
   agent.

Supervisors can access team-wide customers and call records. The workspace does
not include self-service supervisor signup; see [Getting Started](#getting-started).

### Agent

1. Accept a supervisor invitation and sign in.
2. Work with assigned customers and review their customer/call history.
3. Set availability. Online presence is based on the authenticated workspace
   connection; only eligible, available agents are routed incoming calls.
4. Start an outgoing call from a customer or the browser dialer, or answer or
   reject a routed incoming call.
5. End calls and record notes, disposition, feedback, and follow-up information.
6. Receive customer assignments, incoming calls, call outcomes, and due
   follow-up reminders in the notification inbox.
7. Review attributed calls and personal analytics.
8. Use the existing dialer to place calls through the configured Twilio
   integration.

Agents can access calls they handled and customer records allowed by their
assignment. Their Phase 11 performance totals specifically use calls attributed
to their agent account (`agentId`).

## Application Routes

| Route | Purpose | Access |
| --- | --- | --- |
| `/login` | Sign in | Public |
| `/accept-invitation` | Accept an agent invitation | Invitation token |
| `/forgot-password` and `/reset-password` | Request and complete a password reset | Public/token |
| `/dashboard` | Role-specific workspace dashboard | Authenticated |
| `/dashboard/agents` and `/dashboard/agents/[id]` | Agent directory, account management, and activity | Supervisor |
| `/dashboard/customers` and `/dashboard/customers/[id]` | Customer CRM and interaction history | Authenticated, assignment-limited for agents |
| `/dashboard/calls`, `/dashboard/calls/history`, `/dashboard/calls/[callId]` | Calls, history, and call detail/recordings | Authenticated, access-limited for agents |
| `/dashboard/calls/new` | Log a manual call | Authenticated |
| `/dashboard/analytics` | Role-specific analytics and reports | Authenticated |
| `/dashboard/notifications` | Notification history and read/unread management | Authenticated |

## API Reference

All application APIs use the `cb_session` HTTP-only cookie unless noted
otherwise. Supervisor-only operations are identified below; agents are limited
to their authorized records. Twilio webhook endpoints use Twilio signature
verification instead of the browser session.

### Authentication

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Authenticate and create a session |
| `POST` | `/api/auth/logout` | End the current session |
| `GET` | `/api/auth/me` | Return the current authenticated user |
| `POST` | `/api/auth/invitations` | Send an agent invitation (supervisor; requires Brevo) |
| `POST` | `/api/auth/invitations/accept` | Accept a one-time invitation |
| `POST` | `/api/auth/forgot-password` | Send a password-reset link (requires Brevo) |
| `POST` | `/api/auth/reset-password` | Set a password using a reset token |

### Users and agents

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/users` | Search/filter/paginate the agent directory (supervisor) |
| `GET`, `PATCH` | `/api/users/[userId]` | Read or update an agent account (supervisor) |
| `PATCH` | `/api/users/[userId]/status` | Activate or deactivate an account (supervisor) |
| `GET` | `/api/users/[userId]/activity` | Read an agent's activity history (supervisor) |
| `GET`, `PATCH` | `/api/users/me` | Read or update the current profile |
| `POST` | `/api/users/me/password` | Change the current user's password |
| `PATCH` | `/api/users/me/availability` | Update the agent's availability |
| `GET`, `POST` | `/api/users/me/presence` | Read or refresh authenticated presence |

### Customers

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/customers` | Search/list or create customers |
| `GET`, `PATCH` | `/api/customers/[customerId]` | Read or update a customer |
| `GET` | `/api/customers/check-phone` | Check a phone number for an existing active customer |
| `PATCH`, `POST` | `/api/customers/[customerId]/archive` | Archive a customer |
| `PATCH`, `POST` | `/api/customers/[customerId]/restore` | Restore an archived customer |
| `GET` | `/api/customers/[customerId]/calls` | Read customer call history |
| `GET`, `POST` | `/api/customers/[customerId]/notes` | Read or add customer notes |

### Calls and voice

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/calls` | Search/list calls or create a manual call record |
| `GET` | `/api/calls/history` | Call-history listing (same filters as `/api/calls`) |
| `POST` | `/api/calls/outgoing` | Initiate a Twilio outgoing call |
| `GET`, `PATCH` | `/api/calls/[callId]` | Read a call or update its notes/disposition |
| `POST` | `/api/calls/[callId]/accept` | Accept an assigned incoming call |
| `POST` | `/api/calls/[callId]/reject` | Reject an assigned incoming call |
| `POST` | `/api/calls/[callId]/terminate` | End an active call |
| `POST` | `/api/calls/[callId]/fail` | Record a call failure |
| `GET` | `/api/calls/[callId]/recording` | Stream an authorized recording |
| `GET` | `/api/voice/token` | Issue an agent Twilio Voice SDK token |
| `POST` | `/api/voice/presence` | Register or remove an agent voice device |
| `GET` | `/api/supervisor/monitoring` | Supervisor monitoring overview |
| `GET` | `/api/analytics` | Role-scoped metrics; accepts `interval=daily`, `weekly`, or `monthly` |

### Notifications

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/notifications` | List the current user's notifications and unread count |
| `PATCH` | `/api/notifications/[notificationId]` | Mark one owned notification read or unread |
| `POST` | `/api/notifications/read-all` | Mark all current-user notifications as read |
| `POST` | `/api/notifications/system` | Send a system alert to an audience (supervisor) |

List endpoints support pagination where applicable. Query filters are:

- `GET /api/users`: `search`, `active`, `availability`, `page`, `limit`
  (supervisor only).
- `GET /api/customers`: `search`, `status`, `archive`, `assignedAgentId`,
  `page`, `limit`. Agents are automatically restricted to assigned customers.
- `GET /api/calls` and `/api/calls/history`: `search`, `direction`, `status`,
  `agentId`, `customerId`, `dateFrom`, `dateTo`, `page`, `limit`.
- `GET /api/analytics`: `interval=daily|weekly|monthly`.
- `GET /api/notifications`: `page`, `limit`, and `unread=true|false`.

### Twilio webhooks

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/webhooks/twilio/voice` | Handle inbound calls and browser-originated Twilio calls |
| `POST` | `/api/webhooks/twilio/status` | Synchronize call lifecycle status |
| `POST` | `/api/webhooks/twilio/dial-complete` | Handle dial completion |
| `POST` | `/api/webhooks/twilio/recording` | Persist recording status and metadata |

## MongoDB Models

The application defines these Mongoose models, which map to MongoDB
collections using Mongoose's default collection-name pluralization. No separate
storage service is used for application records.

| Mongoose model | MongoDB collection | Stored data |
| --- | --- | --- |
| `User` | `users` | Supervisor/agent accounts, role, activation, and agent presence/availability |
| `Invitation` | `invitations` | Hashed one-time invitation tokens, expiry, and acceptance state |
| `PasswordResetToken` | `passwordresettokens` | Hashed password-reset tokens and expiry |
| `AgentActivity` | `agentactivities` | Agent account, profile, and availability events |
| `Customer` | `customers` | Contact details, assignment, status, archive state, and creation source |
| `CustomerNote` | `customernotes` | Customer interaction notes and author |
| `Call` | `calls` | Direction, phone numbers, customer/agent references, status, duration, notes, disposition, and provider references |
| `CallRecording` | `callrecordings` | Recording reference, status, duration, timestamps, and call association; audio remains with Twilio |
| `Notification` | `notifications` | Recipient, event type, message, destination, delivery/read timestamps, and deduplication key |

Customer primary phone numbers are stored in E.164 format. The database enforces
uniqueness for active customer primary numbers; archived records do not block
reuse, but a restore is rejected if the number is already active. Calls and
recordings are associated through database references and provider identifiers.

## Integrations

### Brevo email

Brevo is used to deliver agent invitations and password-reset links. Configure
`BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `APP_URL`; verify the sender address
in Brevo. `BREVO_SENDER_NAME` is optional.

### Twilio Voice

Configure all Twilio variables listed in [Environment Variables](#environment-variables).
In the Twilio Console, set the voice-capable number's incoming Voice URL and
the TwiML App Voice URL to:

```text
https://<public-host>/api/webhooks/twilio/voice
```

Use HTTP `POST`. Twilio must be able to reach the HTTPS host. The application
verifies webhook signatures and sends call-status, dial-completion, and
recording callbacks to its webhook routes. The browser receives a short-lived
Voice SDK token; the Twilio Auth Token and API-key secret remain server-side.

Connected incoming and outgoing calls are recorded from answer by default.
Recording metadata is stored in MongoDB, while audio is retained by Twilio and
streamed through an authenticated application endpoint. Supervisors can access
all call recordings; agents can access recordings only for calls assigned to
them, not other agents' calls for customers they share. Review applicable
recording consent and retention requirements before enabling recording.

The `VoiceProvider` interface and `MockVoiceProvider` class are present, but
`getVoiceProvider()` currently returns only a configured Twilio provider.
Browser calling requires valid Twilio configuration. Calls are not simulated
when the provider is unavailable or a call fails.

### Vercel deployment

The project uses standard Next.js commands and is deployable as Vercel
Functions. Dashboard updates and agent presence are polled every 15 seconds;
Twilio Voice SDK calls and signed Twilio webhooks continue to use the Next.js
API routes.

1. Push the project to GitHub and import the repository in Vercel using the
   Next.js framework preset.
2. Set the required production environment variables from the
   [Environment Variables](#environment-variables) table. Set `APP_URL` and
   `TWILIO_WEBHOOK_BASE_URL` to the production HTTPS origin. Set a random
   `CRON_SECRET` of at least 16 characters.
3. Configure MongoDB Atlas network access for the Vercel functions. Prefer
   Vercel static egress IPs or private connectivity where available; do not
   expose the database to all IPs unless you have explicitly accepted that
   risk.
4. Deploy, then update the Twilio phone number and TwiML App voice webhook
   URLs to `https://<production-host>/api/webhooks/twilio/voice`.
5. Test sign-in, invitation/reset email delivery, agent presence, a real
   incoming/outgoing call, call status updates, recording playback, and the
   scheduled follow-up route before inviting production agents.

`vercel.json` schedules follow-up reminders daily at 08:00 UTC so deployments
work on Vercel Hobby. Hobby schedules run once per day and may be delayed by up
to 59 minutes. For minute-level reminders, upgrade to Vercel Pro and change the
schedule to `* * * * *`. Configure the same `CRON_SECRET` value in Vercel; the
platform sends it in the scheduled request's `Authorization` header.

To run production locally:

```bash
npm run build
npm start
```

## Notifications and Follow-ups

Notifications are persisted in MongoDB. The dashboard polls for changes, while
the notification history page supports pagination, read/unread filters, and
per-item or bulk read changes. Agents receive invitation, customer assignment,
incoming-call, and follow-up notifications. Supervisors receive
missed/completed-call and agent-offline notifications and can send system
alerts to all active users or a selected role.

The secured `/api/cron/follow-ups` route processes due reminders. A unique
notification deduplication key and a processed timestamp on each call prevent
duplicate delivery across repeated schedules. A reminder is generated only
when a call has `followUpRequired` set, a due `followUpAt`, a non-active call
status, and an assigned/handling agent. Unread notifications remain available
from the API and inbox when a user is offline.

Official Twilio references: [Voice JavaScript SDK](https://www.twilio.com/docs/voice/sdks/javascript),
[Access Tokens](https://www.twilio.com/docs/iam/access-tokens),
[TwiML](https://www.twilio.com/docs/voice/twiml), and
[Webhook security](https://www.twilio.com/docs/usage/webhooks/webhooks-security).

## Analytics Definitions

Analytics are calculated from stored `Call` records, not fixed sample values.
Reports use UTC and include the current period:

- Daily: current UTC day plus the preceding 29 days.
- Weekly: current UTC week plus the preceding 11 weeks.
- Monthly: current UTC month plus the preceding 11 months.

`Answered` includes calls with `Answered` or `Completed` status. `Missed` counts
records with the `Missed` status (not `No Answer`). Average call duration is
calculated over completed calls only. Talk time sums stored connected duration
for answered/completed calls. Agent analytics use calls attributed to that
agent's `agentId`. Follow-up totals count all attributed calls marked
`followUpRequired`; the call model does not track follow-up completion.

## Validation and Tests

Available package scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the custom development server |
| `npm run lint` | Run ESLint |
| `npm run build` | Create a production build; Next.js also performs TypeScript validation |
| `npm start` | Start the custom production server; build first |

Run a separate TypeScript check with `npx tsc --noEmit`. There is currently no
`npm test` script or configured automated unit/end-to-end test suite. A
successful build does not verify authenticated database workflows, live Twilio
calls, external webhook delivery, microphone permissions, or recording
playback. Verify those in a configured test environment before production use.

## Security Notes

- Use strong, unique secrets and keep `.env.local` out of source control.
- Production application and Twilio webhook URLs should use HTTPS.
- Twilio webhooks are signature-verified; recordings are served only after
  application authorization.
- Confirm caller consent and applicable legal/policy requirements before
  recording calls.
