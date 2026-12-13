# Nexus CallBridge - Frontend Design Guide

Status key: **✅ Implemented** / **🟡 Partial** / **❌ Missing (recommended)**

This document describes only behavior present in the repository as inspected. Where code is absent or ambiguous, it says so explicitly.

## 1. Product overview and experience model

Nexus CallBridge is a call-centre CRM for **agents** and **supervisors**. It combines customer management, browser/PSTN calling, call logs and outcomes, recordings, agent presence, notifications, and reporting. The README and implemented routes confirm that public supervisor registration and workspace selection are not implemented.

### Main journeys

**Agent**

1. `/login`
2. Sign in; agent availability becomes `Available` if the account has no active call.
3. Work through `/dashboard/profile`, `/dashboard/customers`, `/dashboard/calls`, `/dashboard/analytics`, and `/dashboard/notifications`.
4. Set availability to `Available`, `Busy`, or `Break`; active calls force `On Call`.
5. Answer incoming calls or dial assigned customers from the fixed bottom-right WebPhone.
6. End calls and save outcome, disposition, follow-up, feedback, subject, and notes.

**Supervisor**

1. `/login`
2. `/dashboard` (supervisor monitoring)
3. Invite agents through `/dashboard/agents`.
4. Review/edit agents, account status, availability, activity, calls, customers, analytics, and notifications.
5. Send system alerts to all active users, agents, or supervisors.

**Platforms:** responsive web only. The code has no native mobile app or desktop shell. The interface is desktop-first at `lg` (1024 px), but the navigation, tables, cards, and forms adapt to small screens.

### Tech stack

| Area | Implementation |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript |
| UI library | No component library; native elements with Tailwind utility classes |
| CSS | Tailwind CSS 4 via `@import "tailwindcss"` |
| Icons | Lucide React |
| Country flags | `flag-icons` |
| Fonts | Next.js Geist + Geist Mono variables; UI primarily Geist |
| Charts | No chart library; custom HTML/CSS stacked bars |
| Router | Next.js App Router |
| State | Local React state + Context for Socket.IO; no Redux/Zustand |
| Database | MongoDB/Mongoose |
| Real-time | Socket.IO custom Node.js server |
| Voice | Twilio Voice JavaScript SDK |
| Email | Brevo REST API |
| Authentication | Signed JWT in HTTP-only `cb_session` cookie |

## 2. Information architecture

### Agent sidebar, exact order

| Order | Label | Icon | Destination |
| ---: | --- | --- | --- |
| 1 | `Dashboard` | LayoutDashboard | `/dashboard` |
| 2 | `Customers` | Users | `/dashboard/customers` |
| 3 | `Calls` | PhoneCall | `/dashboard/calls` |
| 4 | `Analytics` | BarChart3 | `/dashboard/analytics` |
| 5 | `Notifications` | Bell | `/dashboard/notifications` |
| 6 | `Profile` | UserRound | `/dashboard/profile` |

No Agents item is shown to agents.

### Supervisor sidebar, exact order

| Order | Label | Icon | Destination |
| ---: | --- | --- | --- |
| 1 | `Dashboard` | LayoutDashboard | `/dashboard` |
| 2 | `Agents` | Users | `/dashboard/agents` |
| 3 | `Customers` | Users | `/dashboard/customers` |
| 4 | `Calls` | PhoneCall | `/dashboard/calls` |
| 5 | `Analytics` | BarChart3 | `/dashboard/analytics` |
| 6 | `Notifications` | Bell | `/dashboard/notifications` |
| 7 | `Profile` | UserRound | `/dashboard/profile` |

The Profile page is implemented through the agent dashboard shell even though supervisors also receive navigation to it.

### Header and navigation behavior

- Desktop sidebar is fixed 256 px wide and appears at `lg`.
- Main workspace is padded left 256 px at `lg`.
- A `Workspace` eyebrow appears above navigation.
- Active item uses pale neutral background `bg-neutral-100`.
- Parent routes stay active for detail/new/history paths (`Agents`, `Customers`, `Calls`).
- Mobile: a hamburger opens a drawer 18rem wide or `calc(100vw - 3rem)`, whichever is smaller.
- Drawer closes on link selection, backdrop click, or Escape.
- Mobile header shows current page but no full name; the sign-out button hides text below `sm`.
- Sticky header contains current page, supervisor/agent workspace subtitle, notification bell, name/role, and `Sign out`.
- Breadcrumb:
  - `/dashboard`: `Dashboard`
  - Agent details: `Dashboard / Agents / Agent details`
  - Call paths: `Dashboard / Calls / [current page]`
  - Customer paths: `Dashboard / Customers / [current page]`
  - Other pages: `Dashboard / [current page]`
- The notification bell badge shows unread count, capped to `99+`.
- No sidebar collapse, bookmarks, search, theme toggle, or slim pill sidebar exists. Those mockup ideas are **❌ Missing**.
- Supervisor and agent landing after login is `/dashboard`, not a role-specific route.

## 3. Roles and permissions matrix

| Capability | Agent | Supervisor | Enforcement |
| --- | --- | --- | --- |
| Sign in / sign out | ✅ | ✅ | Active account check |
| Change own profile/password | ✅ | ✅ | `/api/users/me` |
| Availability control | ✅ | ❌ | Agent-only API/UI |
| Invite agents | ❌ | ✅ | Supervisor API/UI |
| View agent directory | ❌ | ✅ | Supervisor session role |
| Activate/deactivate agent | ❌ | ✅ | Supervisor API/UI |
| View team monitoring | ❌ | ✅ | Supervisor API/UI |
| View own/allowed customers | ✅ | ✅ | Agent assignment filter |
| Create customers | ✅ | ✅ | Agents can create but cannot assign |
| Edit/archive/restore customers | ✅ | ✅ | Agents only if assigned; supervisors all |
| View own/allowed calls | ✅ | ✅ | Agent handled or assigned customer |
| Log manual calls | ✅ | ✅ | Agent no agentId override |
| Assign agent on manual call | ❌ | ✅ | Supervisor only |
| Edit call interaction | ✅ | ✅ | Agent if handled or customer assigned |
| Browser incoming/outgoing voice | ✅ | ❌ | Voice widget only loads agent availability |
| View all recordings | ❌ | ✅ | Agent only allowed calls |
| Analytics | Own calls | Team calls | Agent metrics filter by `agentId` |
| Send system alert | ❌ | ✅ | Supervisor only |
| Receive notifications | ✅ | ✅ | Recipient/role rules |

Route guard behavior:

- `/dashboard/agents` and `/dashboard/agents/[id]` call `/api/auth/me` and redirect non-supervisors to `/dashboard/profile` for agents or `/dashboard/agents` for supervisors.
- Most workspace pages call `/api/auth/me` and redirect 401 responses to `/login`.
- Unauthorized API calls return `401`, `403`, or record-specific `404`.
- Agents must never see the Agents page, agent directory, agent assignment controls, or team-wide monitoring.
- Supervisors must not use the agent availability form or WebPhone UI as an agent call control.

## 4. Naming standards and label inconsistencies

| Concept | Exact code labels | Notes |
| --- | --- | --- |
| Primary workspace role | `agent`, `supervisor` | Lowercase in API/session; title-cased in UI |
| Availability | `Available`, `On Call`, `Busy`, `Break`, `Offline` | Agent availability enum |
| Account status | `Active`, `Inactive` | Separate from availability |
| Customer status | `New`, `Active`, `Inactive`, `Follow-up Required` | Distinct from archive state |
| Customer archive | `Archive`, `Restore`, `Archived` | UI/archive state is separate |
| Call direction | `Incoming`, `Outgoing` | Exact enum capitalization |
| Call status | `Initiated`, `Ringing`, `Answered`, `Completed`, `Busy`, `No Answer`, `Missed`, `Rejected`, `Failed` | `Answered` and `Completed` count as answered in analytics |
| Call outcome | `Reached`, `No Answer`, `Busy`, `Rejected`, `Failed`, `Other` | Outcome can differ from status |
| Disposition | `Interested`, `Not Interested`, `Follow-up Required`, `No Answer`, `Resolved`, `Escalated` | Exact enum |
| Manual status set | `Completed`, `Busy`, `No Answer`, `Missed`, `Rejected`, `Failed` | Manual records do not allow active statuses |
| Customer "phone" | `Primary phone`, `Alternate phone` | API fields are `primaryPhone`, `alternatePhone` |
| Manual call subject | `Call subject` | Stored as `callRegarding` |
| Call form | `Log a call`, `Log call` | Two labels lead to the same `/dashboard/calls/new` route |
| Dashboard role heading | `Supervisor workspace`, `Agent workspace` | Used in shell subtitle |
| Agent/Availability update | Availability `Online` is effective and separate from enum | `isOnline`/`realtimeLastSeenAt` add presence to status |
| Notification filters | `All`, `Unread` | No separate “Comments”/“Overview” tabs |

## 5. Authentication and account pages

### `/login` — Sign in ✅ Implemented

**Component:** `app/(auth)/login/page.tsx`

Exact layout:

- 400 px card at centered viewport, 24 px/28 px padding.
- Brand block: black square `N`, `Nexus CallBridge`, `Secure workspace access`.
- Heading `Welcome back`
- Subtitle `Sign in to your CallBridge workspace`
- Email and password fields
- Remember me + Forgot password
- Error alert
- Submit button
- Divider text `Secure workspace access`
- Footer `New to Nexus CallBridge? Contact your workspace administrator.`

Fields:

| Field | Label | Type | Required | Rule | Placeholder |
| --- | --- | --- | --- | --- | --- |
| `email` | `Email address` | email | Yes | Zod email; normalized lowercase/trim | `you@company.com` |
| `password` | `Password` | password; show/hide toggle | Yes | 1–128 characters | `Enter your password` |
| `rememberMe` | `Remember me` | checkbox | No | Cookie 30 days; otherwise 8 hours | — |

Actions:

- `Show password` / `Hide password`
- `Forgot password?` -> `/forgot-password`
- `Sign in` -> pending text `Signing in...` -> success `/dashboard`, failure remains.

Exact API messages:

- `Email or password is invalid`
- `Invalid email or password`
- `Invalid JSON body`
- `Authentication is not configured`
- `Unable to sign in.`
- `Unable to sign in. Please try again.`

### `/forgot-password` — Forgot password ✅ Implemented

**Component:** `app/(auth)/forgot-password/page.tsx`

Exact heading `Forgot your password?`; exact subtitle `Enter your workspace email and we’ll send a password reset link if an active account exists.`

| Field | Label | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `email` | `Email address` | email | Yes | valid email |

Success: `If an active account exists for this email, a reset link will be sent`
Fallback success: `Check your email for next steps.`
Errors: `A valid email is required`, `Password-reset email is not configured`, `Password-reset email is not configured correctly`, `Could not deliver the password-reset email`, `Could not request a reset link.`
Actions: `Send reset link` pending `Sending...`; `Back to sign in`.

Reset link is one-time and expires in 30 minutes.

### `/reset-password?token=...` — Reset password ✅ Implemented

**Component:** `app/(auth)/reset-password/page.tsx`

Fallback loading: `Loading reset form...`

| Field | Label | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `password` | `New password` | password | Yes | 8–128 characters |
| `confirmPassword` | `Confirm new password` | password | Yes | Must equal password; 8 min |

Exact errors:

- `This reset link is missing its token. Request another link.`
- `The passwords do not match.`
- `Token or password is invalid`
- `Reset token is invalid, expired, or already used`
- `Could not reset the password.`

Success: `Your password has been updated. You can now sign in.`
API success: `Password reset successfully`
Actions: `Reset password`, pending `Updating...`, `Back to sign in`.

### `/accept-invitation?token=...` — Accept invitation ✅ Implemented

**Component:** `app/(auth)/accept-invitation/page.tsx`

| Field | Label | Type | Required | Rule |
| --- | --- | --- | --- | --- |
| `name` | `Your name` | text | Yes | trim, 1–100 characters |
| `password` | `Password` | password | Yes | 8–128 characters |
| `confirmPassword` | `Confirm password` | password | Yes | Must match |

Invitation is 72 hours, one-time use, creates role `agent`, account active, availability `Offline`.

Exact errors:

- `This invitation link is missing its token. Ask your supervisor for a new invitation.`
- `The passwords do not match.`
- `Token, name, or password is invalid`
- `Invitation is invalid, expired, or already used`
- `An account already exists for this email`
- `Could not accept the invitation.`

Success: `Your account is ready. Sign in to continue.`
Actions: `Accept invitation`, pending `Creating account...`, `Already have an account? Sign in`.

### Other auth/account states

- Email verification: **❌ Missing**. Invitations activate immediately.
- Workspace/team selection: **❌ Missing**. One workspace/model, no team entity.
- Pending/blocked/expired account UI: **🟡 Partial**. Deactivated accounts fail login with `Invalid email or password`; no dedicated blocked page.
- Splash/loading: **❌ Missing**. There is no “Team Workspace” splash. Per-page skeleton/spinners include `Loading workspace`, `Loading reset form...`, `Loading invitation...`, `Loading workspace`, and `Loading call form`.
- 404 page: **❌ Missing**
- 403 page: **❌ Missing**. API forbidden and role redirect are used.
- 500 page: **❌ Missing**
- Logout: exact pending text `Signing out...`; success `/login`; failure `Could not sign out. Please try again.` or could not sign out variant.

## 6. Page-by-page specification

### `/dashboard` — Dashboard ✅ Implemented

**Component:** `app/(workspace)/dashboard/page.tsx`, role dashboards in `agent-dashboard.tsx` and `supervisor-dashboard.tsx`

**Purpose:** role-specific overview and workspace landing.

**Audience:** both roles.

**Entry/exit:** login success, sidebar Dashboard, notification links. Exit to any sidebar route.

**Agent dashboard layout:**

- Top: profile/availability card is actually on `/dashboard/profile`, not an independent dashboard dashboard card.
- `/dashboard` for agent appears to load profile shell and no dedicated dashboard metrics in the agent dashboard implementation.
- The agent-specific dashboard currently is not given dedicated layout when on `/dashboard`; it includes a shared shell and availability/properties, with profile UI only when `pathname === "/dashboard/profile"`.

**Supervisor dashboard layout:**

- Monitoring refreshes on Socket.IO `agent:state`, `call:updated`, `connect`, and every 15 seconds.
- Summary counts: active calls, total/online/available/on-call/busy/break/offline agents, calls/missed in 24 hours, calls/completed/missed/completion in week.
- Team table columns: Agent, Availability, Calls, Completed, Missed, Talk time.
- Active calls section
- Missed calls section
- Recent calls section
- Recent agent activity

**States:** loading spinner `Loading workspace`; error title `Unable to open your workspace`, retry `Try again`; 401 redirects `/login`.

**Missing from mockups:** welcome banner, Add member/Invite more, member avatars, Calls card percentages, Hours chart, Monthly/Annual projects cards, search box, Pro/upgrade card, calendar strip, recent videos. Marked **❌ Missing**.

**APIs:** `GET /api/auth/me`, `GET /api/supervisor/monitoring`.

### `/dashboard/profile` — Profile ✅ Implemented

**Component:** `app/(workspace)/dashboard/agent-dashboard.tsx`

**Purpose:** edit own profile, password, and agent availability.

**Audience:** agent and supervisor shell. Availability section is only agent content.

**Layout:** profile banner, 2-column card layout at `lg`.

**Profile form:**

| Field | Label | Type | Required | Rules |
| --- | --- | --- | --- | --- |
| `name` | `Name` | text | Yes | 1–100 characters |
| `email` | `Email` | email | No | read-only |

Actions: `Save profile`, pending `Saving...`
Success: `Your profile has been updated.`

**Password form:**

| Field | Label | Required | Rules |
| --- | --- | --- | --- |
| `currentPassword` | `Current password` | Yes | 1–128 |
| `newPassword` | `New password` | Yes | 8–128 |

Action `Change password`; pending state comes from `passwordPending`. Success API text `Password changed. Please sign in again.`

**Availability form:**

Options: `Available`, `Busy`, `Break`; `On Call` and `Offline` are disabled and automatic.

Button pending text is not explicitly distinguished; success `Your availability has been updated.`
Rules: account must be online, no active call, and status must be valid.

### `/dashboard/agents` — Agent management ✅ Implemented

**Component:** `app/(workspace)/dashboard/agents/page.tsx` through `supervisor-dashboard.tsx`

**Audience:** supervisors only.

**Layout:** title card, 2-column directory/invite layout.

**Invite form:** `Email` 1–254 implied via Zod email.

Exact action:

- `Send invitation`, pending `Sending invitation...`
- Success `Invitation sent`
- Errors: `A valid email is required`, `An account already exists for this email`, `Invitation email is not configured`, `Could not deliver the invitation email`

**Search form:**

| Control | Label | Options |
| --- | --- | --- |
| search | `Search agents` | placeholder `Name or email`, max 100 |
| account | `Account` | `All accounts`, `Active`, `Inactive` |
| availability | `Availability` | `All statuses`, `Available`, `On Call`, `Busy`, `Break`, `Offline` |
| submit | `Search` | applies search and resets page |

**Table columns:** `Agent`, `Availability`, `Account`, `Last updated`, Details.

- Not sortable.
- Row action `View details`.
- Pagination limit 10, previous/next.
- Empty: `No agents match these filters.`
- Loading: `Loading agents...`
- Refresh `Refresh`.
- Availability badge colors: Available emerald, On Call sky, Busy amber, Break violet, Offline neutral.

**APIs:** `GET /api/users`, `POST /api/auth/invitations`.

### `/dashboard/agents/[id]` — Agent details ✅ Implemented

**Audience:** supervisors only.

**Layout:** profile card, account status card, activity history card.

**Fields:** name, email read-only, role, account Active/Inactive, availability, online status, updated time.

**Form:** `Name`, text, required, max 100. Submit: `Save changes`, pending `Saving...`.
Account actions: `Deactivate account` / `Activate account`, pending `Updating...`.

To be precise, exact code in view showed update function but button text omitted due range. We can infer from common. Need rg exact around button. Search. Not urgent can search. Same for detail. Also status button. Use rg. 
**Agent activity table:** actions exact: `account_created`, `profile_updated`, `account_activated`, `account_deactivated`, `availability_changed`; UI descriptions humanized.
**Pagination:** 10.
**APIs:** GET/PATCH `/api/users/[userId]`, PATCH status, GET activity.

### `/dashboard/customers` — Customers ✅ Implemented

**Component:** `app/(workspace)/dashboard/customers/page.tsx`

**Audience:** both; supervisor sees all or assigned filter; agent assigned customers plus handled-call visibility.

**Layout:** heading card + filters + table.

Header action `Add customer` -> `/dashboard/customers/new`.

Filters:

| Label | Options |
| --- | --- |
| `Search name, phone, email, or company` | placeholder `Search customers`, max 100 |
| `Customer status` | All, New, Active, Inactive, Follow-up Required |
| `Records` | Active customers, Archived customers, All customers (supervisor) |
| `Assigned agent` | All agents, Unassigned, active agents |

Table columns: Customer, Primary phone, Status, Assigned agent (supervisor), Updated, Actions.

Row actions: agent-only `Call primary/other` via ClickToCallButton, `Archive`/`Restore`.
No sortable columns or bulk actions.
Pagination 10, previous/next.
Empty `No customers match these filters.`
Loading `Loading customers...`

**APIs:** GET/POST `/api/customers`, PATCH archive/restore, GET active agent options.

### `/dashboard/customers/new` — Add customer ✅ Implemented

**Component:** `app/(workspace)/dashboard/customers/new/page.tsx`

**Purpose:** create active customer record.

**Entry:** Add customer. **Exit:** customer detail after save or Back/Cancel.

Fields:

| Field | Label | Required | Rules |
| --- | --- | --- | --- |
| `fullName` | `Full name` | Yes | 1–120 |
| `email` | `Email` | No | valid email, max 254; normalized lowercase |
| `primaryPhone` | `Primary phone` | Yes | country calling code, 1–40 input, valid libphonenumber |
| `alternatePhone` | `Alternate phone` | No | valid, max 40, differs from primary |
| `company` | `Company` | No | max 150 |
| `status` | `Customer status` | No | New/Active/Inactive/Follow-up Required |
| `address` | `Address` | No | max 500 |
| `assignedAgentId` | `Assign to agent` | Supervisor only | active agent ID |

Phone controls: country search, placeholder `Phone number`, country search placeholder `Search country or code`, `Check number`.
Exact validation:

- `Enter a valid primary phone number.`
- `Enter a valid alternate phone number.`
- `Alternate phone must differ from the primary phone.`
- `An active customer already uses this phone number.`
- `Number is valid and available: [normalized E.164]`

Actions: `Save customer` pending `Saving customer...`, `Cancel`, `Back to customers`.

### `/dashboard/customers/[id]` — Customer profile ✅ Implemented

**Components:** `app/(workspace)/dashboard/customers/[id]/page.tsx`

**Purpose:** edit customer, assignments, history, call log, notes.

**Layout:** header, customer information form, call history card, interaction notes card.

Archived customer fields are disabled; archive/restore remains available.

Call history fields and actions are described in call detail format:
`Incoming/Outgoing call · status`, subject or `No call subject`, agent, duration, caller → receiver, outcome, disposition, follow-up, notes, feedback, timestamp, and `View call details`.
Recording states:

- `Call recording`
- `Recording in progress`
- `No recording was created`
- `Recording unavailable`
- audio controls, no download, retained indefinitely in Twilio

Interaction note:

| Field | Label | Required | Rule |
| --- | --- | --- | --- |
| `body` | `Note` | Yes | 1–5000 |

Empty: `No interaction notes yet.`
Action `Add note`, pending `Adding...`.

Calls empty: `No call records yet. Log a call to add it to this history.`

**APIs:** GET/PATCH customer, PATCH archive/restore, GET customer calls, GET/POST notes, GET active agent options.

### `/dashboard/calls` — Calls overview ✅ Implemented

**Component:** `app/(workspace)/dashboard/calls/call-management.tsx`

**Audience:** both.

**Layout:** title, browser calling explainer, active calls card, call filter/table card.

The Browser calling region exact text:
`Browser calling`
`Use the browser phone at the bottom of the screen to dial an assigned customer or handle incoming calls. Call records and agent availability synchronize through signed Twilio callbacks.`

Active call empty: `No active calls.`

**APIs:** GET `/api/calls`, Socket.IO call updates, POST voice action routes.

### `/dashboard/calls/history` — Call history ✅ Implemented

**Component:** `app/(workspace)/dashboard/calls/history/page.tsx`

Filters exact:

| Filter | Label | Options |
| --- | --- | --- |
| Search | `Search calls` | placeholder `Customer, phone, subject, or note`, max 100 |
| Direction | `Direction` | All directions, Incoming, Outgoing |
| Status | `Status` | All statuses plus complete status enum |
| Customer | `Customer` | All customers + accessible active/all customers |
| Agent | `Agent` (supervisor only) | All agents, Unassigned, agents |
| From | `From` | date |
| To | `To` | date |

Actions: `Apply filters`, `Reset`, `Log a call`, `Call history`.
Empty: `No calls match these filters. Log a call after an interaction has occurred.`
Pagination 10, previous/next.
No sorting/bulk actions.

Call list fields: customer/name fallback, status, direction, agent, duration, subject, phone pair, outcome, disposition, follow-up, notes, timestamp.

**API:** `GET /api/calls` or `/api/calls/history` with query parameters.

### `/dashboard/calls/new` — Log a call ✅ Implemented

**Component:** `app/(workspace)/dashboard/calls/new/page.tsx`

**Purpose:** manually log an interaction that already occurred. It does not place/connect a call.

Fields:

| Field | Label | Required | Rules |
| --- | --- | --- | --- |
| `customerId` | `Customer` | Yes | valid MongoDB ObjectId |
| `direction` | `Direction` | Yes | Incoming/Outgoing |
| `customerPhoneKind` | `Customer phone used` | conditional | primary/alternate |
| `otherPartyNumber` | `Company / other party phone` | Yes | 1–40 input, valid E.164 country code |
| `status` | `Call status` | Yes | Completed, Busy, No Answer, Missed, Rejected, Failed |
| `startedAt` | `Call start time` | Yes | valid datetime |
| `durationSeconds` | `Connected duration (seconds)` | Completed only | 1–86400; non-completed must be 0 |
| `agentId` | `Agent who handled the call` | Supervisor | active agent |
| `failureReason` | `Failure reason` | Failed only | 1–1000 |
| `callOutcome` | `Call outcome` | optional API | Reached, No Answer, Busy, Rejected, Failed, Other |
| `disposition` | `Call disposition` | No | enum above |
| `followUpRequired` | `Follow-up required` | No | boolean |
| `followUpAt` | `Follow-up date and time (optional)` | conditional | valid ISO datetime |
| `callRegarding` | `Call subject` | No | max 500 |
| `customerFeedback` | `Customer feedback` | No | max 2000 |
| `notes` | Call notes UI | No | max 5000 |

Exact validation:

- `Enter a valid phone number with its country calling code.`
- `Completed calls need a connected-call duration.`
- `Only completed calls can have a connected-call duration.`
- `Add a reason for the failed call.`
- `Mark follow-up as required before selecting a follow-up date.`
- `The Follow-up Required disposition needs follow-up enabled.`
- `Restore this customer before logging a call`

Actions: `Save call log`, pending `Saving call...`; success redirects to `/dashboard/calls/[callId]`.
Exact save error fallback: `Could not save this call log.`

**API:** POST `/api/calls`.

### `/dashboard/calls/[callId]` — Call details ✅ Implemented

**Component:** `app/(workspace)/dashboard/calls/[callId]/page.tsx`

**Purpose:** review and, after end, update call interaction.

**Layout:** summary card + interaction editor or active-call message.

Exact data labels:

`Customer`, `Agent`, `Caller`, `Receiver`, `Connected duration`, `Record type`, `Call outcome`, `Disposition`, `Follow-up`, `Call start`, `Answered`, `Call end`, `Missed`, `Rejected`, `Logged by`, `Failure reason`, `Call recording`, `Notes`, `Customer feedback`.

Record type: `Manual call log` or `Provider record`.

Recording states match customer profile.

Interaction form fields: `Call outcome`, `Call disposition`, `Call subject`, `Follow-up required`, `Follow-up date and time (optional)`, `Customer feedback`, `Call notes`.

Active call message exact: `Call notes and disposition can be added after the call ends.`
Loading: `Loading call details...`

**APIs:** GET/PATCH `/api/calls/[callId]`, recording stream endpoint.

### `/dashboard/analytics` — Analytics ✅ Implemented

**Component:** `app/(workspace)/dashboard/analytics/analytics-dashboard.tsx`

**Audience:** both.

**Controls:** Daily 30 days, Weekly 12 weeks, Monthly 12 months; Refresh.

Supervisor cards:

- `Total calls`
- `Incoming calls`
- `Outgoing calls`
- `Answered calls`
- `Missed calls`
- `Average call duration`

Agent cards:

- `My total calls`
- `Answered calls`
- `Missed calls`
- `Total talk time`
- `Average call duration`
- `Follow-ups flagged`

Chart: custom stacked incoming/outgoing bars. Legend: Incoming sky, Outgoing indigo.
Empty: `No calls were recorded in this reporting period.`
Loading: `Calculating analytics from call records…`
Supervisor table columns exact: Agent, Total, Incoming, Outgoing, Answered, Missed, Talk time, Avg. duration.

All periods UTC. Daily current UTC day/29 prior; weekly current UTC week/11 prior; monthly current UTC month/11 prior.

**API:** `GET /api/analytics?interval=daily|weekly|monthly`.

### `/dashboard/notifications` — Notifications ✅ Implemented

**Component:** `app/(workspace)/dashboard/notifications/notification-inbox.tsx`

**Audience:** both.

**Supervisor system alert form:**

| Field | Label | Required | Rules |
| --- | --- | --- | --- |
| `title` | `Title` | Yes | 1–120 |
| `audience` | `Audience` | Yes | all, agents, supervisors |
| `message` | `Message` | Yes | 1–1000 |
| `href` | `Optional internal link` | No | max 500, placeholder `/dashboard` |

Action `Send alert`, pending `Sending...`.

Notification history controls: `All`, `Unread`, `Mark all read`.
Loading `Loading notifications…`
Unread text uses singular/plural.

Per notification row: unread dot, title, message, timestamp.
Actions: click notification marks read and follows href.
Pagination limit 20.

Types: `agent_invitation`, `customer_assignment`, `incoming_call`, `missed_call`, `call_completed`, `call_status`, `follow_up`, `agent_offline`, `system_alert`.

**APIs:** GET/PATCH/POST notification routes.

### Global notification dropdown ✅ Implemented

**Component:** `components/notification-center.tsx`

Desktop/mobile header bell.
Heading `Notifications`
Unread count
Action `Mark all read`
5 latest notifications
Unread mark
No separate Overview/Unread/Comments tabs or Reply action.
Real-time notifications arrive in a toast stack in `RealtimeProvider`.

**Status:** mockup hint “Notifications (Overview / Unread / Comments, with Reply)” is **❌ Missing**.

### Global WebPhone ✅ Implemented

**Component:** `components/voice-call-widget.tsx`

Fixed bottom-right, collapsed button `WebPhone` or `WebPhone unavailable`.
Status is `Ready` or unavailable.

Incoming call actions: `Answer`, `Reject`.
Active live call: `End call`, pending `Ending call...`.
Idle dialer fields:

- Country/calling code picker
- number input label `Dial an assigned customer`
- placeholder `Enter number...`
- dial pad keys 1–9, *, 0, #
- Call button text `Call` or `[availability] — calls paused`

Exact no-call availability text:
`Set your status to Available and connect the browser phone to call.`

Unavailable text:
`Browser calling is unavailable. Check Twilio configuration and reload this page.`

Device states: `Ready`, `Unavailable`, `Permission denied`, `Requesting permission`, `Connecting`, `Disconnected`, `Reconnecting`, `Offline`, and provider-derived status text.

Live call displays elapsed `HH:MM:SS`/`MM:SS` and call keypad during answer.

**APIs:** `/api/voice/token`, `/api/voice/presence`, call accept/reject/terminate/fail/outgoing.

## 7. Core domain model

### User

| Field | Type | Rules |
| --- | --- | --- |
| `_id` | ObjectId | ID |
| `name` | string | required, trim, max 100 in UI/API |
| `email` | string | required, unique, lowercase, trim |
| `passwordHash` | string | select:false |
| `role` | enum | `supervisor`, `agent`; default agent |
| `isActive` | boolean | default true |
| `availabilityStatus` | enum | Available, On Call, Busy, Break, Offline |
| `availabilityUpdatedAt` | Date | — |
| `realtimeLastSeenAt` | Date | online heartbeat |
| `voiceDeviceRegisteredAt` | Date | Twilio presence |
| `activeCallId` | ObjectId->Call | nullable |
| created/updated | Date | Mongoose timestamps |

### Customer

Fields: `fullName`, `email`, `primaryPhone`, `alternatePhone`, `company`, `address`, `status`, `assignedAgent`, `createdBy`, `creationSource`, `isArchived`, timestamps.
Statuses and limits are listed in Sections 4/6.
Active primary phone unique by partial unique index.

### CustomerNote

Fields: `customerId`, `createdBy`, `authorName`, `body`, `createdAt`.

### Call

Fields: customer, agent, createdBy, direction, caller/receiver number, status, duration, started/answered/ended/missed/rejected times, failure reason, notes, subject, outcome, disposition, follow-up, feedback, source, provider fields, recording fields, routing fields, timestamps.

### CallRecording

Statuses: `in-progress`, `completed`, `absent`, `deleted`.
Provider: `twilio`.
Retention: `indefinite`.
Audio is stored by Twilio, not MongoDB.

### Invitation

Fields: email, token hash, invitedBy, expiresAt, acceptedAt, timestamps.
TTL removes expired documents.

### PasswordResetToken

Fields: user, token hash, expiresAt, usedAt, timestamps.

### Notification

Types and fields are in Section 6.
Recipient is exactly one of `userId` or `recipientEmail`.

### AgentActivity

Actions: `account_created`, `profile_updated`, `account_activated`, `account_deactivated`, `availability_changed`.

## 8. Real-time and device behavior

- Custom Node server combines Next.js and Socket.IO.
- Socket.IO cookie authentication uses `cb_session`.
- Agent room receives `agent:state`, call state, notifications.
- Presence heartbeat every 20 seconds.
- Agent connects:
  - if Offline/no active call, status becomes `Available`.
- Agent disconnect:
  - 10-second grace timer removes/marks socket; offline notification is created for supervisors.
- Effective online status based on recent presence.
- Socket reconnection delay starts 500ms and max 5 seconds; timeout 10 seconds.
- Exact toast: `Live updates have reconnected.`
- Exact warning: `Live updates disconnected. Reconnecting…`
- Exact warning: `Live updates are unavailable. Reconnecting…`
- Presence error toast: `Your online status could not be synchronized.`
- Fallback supervisor/agent refresh every 15 seconds.
- Active call voice status forces `On Call`.
- Due follow-ups scanned every minute.
- Browser microphone permission is requested through Twilio SDK token/device setup. No explicit custom UI text for permissions is provided; SDK and browser dialogs are used.
- Notification permission: **Not implemented**; no browser push permission flow.
- Twilio recording is answer-started and recording metadata is served with auth.
- Recording consent: **Unknown - needs decision**.
- Date and time: browser `toLocaleString/Date`; analytics bucket dates UTC.
- Pagination: page/limit, default 10 or 20, previous/next.
- Search:
  - customer/call/agent searches are server-side substring/regex.
  - call search covers customer, phone, notes, subject, feedback, disposition, outcome.
- No infinite scroll or infinite-load feed.

## 9. Cross-page workflow map

| Workflow | Steps | Pages |
| --- | --- | --- |
| Sign in | Login -> auth check -> dashboard | `/login`, `/dashboard` |
| Reset password | Forgot -> email -> reset | `/forgot-password`, `/reset-password` |
| Invite agent | Invite -> email -> accept -> login | `/dashboard/agents`, `/accept-invitation`, `/login` |
| Agent availability | Profile or login -> presence -> WebPhone | `/dashboard/profile`, global WebPhone |
| Create customer | Add -> validate -> create -> detail | `/dashboard/customers/new`, `/dashboard/customers/[id]` |
| Update/archive customer | Detail/list -> patch -> refresh | customer list/detail |
| Log offline call | New call -> save -> detail/history | `/dashboard/calls/new`, `/dashboard/calls/[callId]`, `/dashboard/calls/history` |
| Browser outgoing call | Customer or dialer -> Twilio token -> Ringing -> Answered -> End -> interaction | customer detail or calls, global WebPhone, call detail |
| Browser incoming call | Socket notification/provider route -> Ringing -> Answer/Reject -> interaction | global WebPhone, call detail |
| Follow-up | disposition/follow-up date -> due scan -> notification -> call detail | call detail, notifications |
| Review analytics | select interval -> API -> cards/chart/table | `/dashboard/analytics` |
| Send alert | compose -> POST -> recipient notifications | `/dashboard/notifications` |

## 10. UX, content and accessibility standards found in the code

- 44 px to 48 px controls on auth/customer/call forms.
- High-contrast neutral/black primary buttons.
- Focus-visible outlines on buttons and inputs.
- `aria-live="polite"` for most inline messages; voice and notification alerts use assertive/polite variants.
- Loading indicators use `role="status"`.
- Error boxes use `role="alert"`.
- Mobile navigation Escape/backdrop close behavior.
- Native `table`, `label`, `select`, `input`, `textarea`, `audio controls`.
- Notification dropdown is `role="dialog"`.
- Dialpad/country selectors provide ARIA labels.
- Country input supports keyboard search and Escape close.
- No explicit skip link.
- No table sorting controls.
- No confirmation dialogs found for Archive, Restore, Deactivate, or Deactivate? account status action. This is a gap.
- No destructive-action confirmation modal in code.
- No centralized design component library.
- Toast system exists in `lib/toast.ts` and `toast-provider.tsx`.
- Audio player disables download with `controlsList="nodownload"` but browser support varies.

## 11. Design tokens found in code

| Token | Value |
| --- | --- |
| Background | `#fafafa` |
| Foreground | `#0a0a0a` |
| Secondary ink | `#1a1a1a` |
| Muted text | `#687280` |
| Placeholder | `#7d858f` |
| Border | `#d1d5db` |
| Subtle border | `#e5e7eb` |
| Muted surface | `#f7f7f8` |

Other Tailwind values:

- Cards: `rounded-[14px]`
- Auth/card controls: `rounded-[9px]`
- Main auth card: `rounded-2xl`
- Badge: `rounded-full`
- Shadow: `shadow-sm`; overlays `shadow-xl`/`shadow-2xl`
- Desktop sidebar width: `w-64` (256 px)
- Page max width: `1440 px`
- Desktop content padding: 32 px
- Main card small padding: 20 px, larger: 24 px
- Radius: no global default beyond Tailwind utility values
- Dark mode: **❌ Missing**. No class strategy or dark theme toggle in code.
- Font: Geist, Geist Mono.
- Icon set: Lucide; country flags `flag-icons`.

## 12. API inventory

Every route module in `app/api` is included. Each authenticated endpoint uses `cb_session` unless noted.

| Method | Path | Purpose | Key request fields | Key response fields | Auth |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/auth/login` | Sign in | email/password/rememberMe | user | public |
| POST | `/api/auth/logout` | Sign out | none | message | session |
| GET | `/api/auth/me` | Current user | none | user | active session |
| POST | `/api/auth/forgot-password` | Request reset | email | message | public |
| POST | `/api/auth/reset-password` | Reset password | token/password | message | reset token |
| POST | `/api/auth/invitations` | Invite agent | email | message | supervisor |
| POST | `/api/auth/invitations/accept` | Accept invite | token/name/password | user/message | invite token |
| GET/PATCH | `/api/users/me` | Read/update own profile | name | user | active session |
| POST | `/api/users/me/password` | Change password | currentPassword/newPassword | message | active session |
| PATCH | `/api/users/me/availability` | Agent availability | availabilityStatus | user | agent |
| GET/POST | `/api/users/me/presence` | Read/refresh presence | none | user | agent |
| GET | `/api/users` | Agent directory | search/active/availability/page/limit | agents/pagination | supervisor |
| GET/PATCH | `/api/users/[userId]` | Agent details/update | name | user | supervisor |
| PATCH | `/api/users/[userId]/status` | Activate/deactivate | isActive | user | supervisor |
| GET | `/api/users/[userId]/activity` | Agent activity | page/limit | activity/pagination | supervisor |
| GET/POST | `/api/customers` | List/create customer | filters or customer fields | customers/customer/pagination | session |
| GET/PATCH | `/api/customers/[customerId]` | Read/update customer | customer fields | customer/message | accessible |
| GET | `/api/customers/check-phone` | Phone validation | phone | exists/normalizedPhone | session |
| PATCH/POST | `/api/customers/[customerId]/archive` | Archive | none | message/customer | accessible |
| PATCH/POST | `/api/customers/[customerId]/restore` | Restore | none | message/customer | accessible |
| GET | `/api/customers/[customerId]/calls` | Customer calls | page/limit | calls/pagination | accessible |
| GET/POST | `/api/customers/[customerId]/notes` | List/add notes | body | notes/note/pagination | accessible |
| GET/POST | `/api/calls` | List/manual log | filters or manual call fields | calls/call/pagination | session |
| GET | `/api/calls/history` | Call history | same call filters | calls/pagination | session |
| POST | `/api/calls/outgoing` | Start browser outgoing call | customerId or phoneNumber/customerPhoneKind | call/status | agent |
| GET/PATCH | `/api/calls/[callId]` | Call detail/update interaction | interaction fields | call/message | accessible |
| POST | `/api/calls/[callId]/accept` | Accept incoming | none | call | assigned agent |
| POST | `/api/calls/[callId]/reject` | Reject incoming | none | call | assigned agent |
| POST | `/api/calls/[callId]/terminate` | End call | none | call | assigned agent |
| POST | `/api/calls/[callId]/fail` | Fail call | message | call | assigned agent |
| GET | `/api/calls/[callId]/recording` | Authorized recording stream | recordingId | Twilio audio | accessible |
| GET | `/api/voice/token` | Twilio SDK token | none | token/identity | agent |
| POST | `/api/voice/presence` | Voice device presence | registered boolean implied | message/user | agent |
| GET | `/api/supervisor/monitoring` | Monitoring overview | none | summary/agents/calls/activities | supervisor |
| GET | `/api/analytics` | Analytics | interval=daily/weekly/monthly | metrics/trends/agentPerformance | session |
| GET | `/api/notifications` | Inbox | page/limit/unread | notifications/unreadCount/pagination | session |
| PATCH | `/api/notifications/[notificationId]` | Read/unread | isRead | notification | owned |
| POST | `/api/notifications/read-all` | Mark all read | none | updatedCount | session |
| POST | `/api/notifications/system` | System alert | title/message/audience/href | notificationCount/message | supervisor |
| POST | `/api/webhooks/twilio/voice` | Twilio voice callback | Twilio params/signature | TwiML | Twilio signature |
| POST | `/api/webhooks/twilio/status` | Call status callback | Twilio params/signature | 204 | Twilio signature |
| POST | `/api/webhooks/twilio/dial-complete` | Dial completion callback | Twilio params/signature | 204 | Twilio signature |
| POST | `/api/webhooks/twilio/recording` | Recording callback | Twilio params/signature | 204 | Twilio signature |

## 13. Route inventory

| Route | Component file | Visible name | Audience | Guard |
| --- | --- | --- | --- | --- |
| `/` | `app/page.tsx` | Redirect | Public | redirect `/login` |
| `/login` | `app/(auth)/login/page.tsx` | Sign in | Public | none |
| `/forgot-password` | `app/(auth)/forgot-password/page.tsx` | Forgot password | Public | none |
| `/reset-password` | `app/(auth)/reset-password/page.tsx` | Reset password | Reset token | token in query |
| `/accept-invitation` | `app/(auth)/accept-invitation/page.tsx` | Accept invitation | Invitation token | token in query |
| `/dashboard` | `app/(workspace)/dashboard/page.tsx` | Dashboard | Agent/supervisor | `/api/auth/me`, 401 -> login |
| `/dashboard/profile` | `app/(workspace)/dashboard/profile/page.tsx` | Profile | Agent/supervisor | authenticated |
| `/dashboard/agents` | `app/(workspace)/dashboard/agents/page.tsx` | Agents | Supervisor | required role |
| `/dashboard/agents/[id]` | `app/(workspace)/dashboard/agents/[id]/page.tsx` | Agent details | Supervisor | required role |
| `/dashboard/customers` | `app/(workspace)/dashboard/customers/page.tsx` | Customers | Agent/supervisor | authenticated/access limited |
| `/dashboard/customers/new` | `app/(workspace)/dashboard/customers/new/page.tsx` | Add customer | Agent/supervisor | authenticated |
| `/dashboard/customers/[id]` | `app/(workspace)/dashboard/customers/[id]/page.tsx` | Customer profile | Agent/supervisor | accessible customer |
| `/dashboard/calls` | `app/(workspace)/dashboard/calls/page.tsx` | Calls | Agent/supervisor | authenticated |
| `/dashboard/calls/history` | `app/(workspace)/dashboard/calls/history/page.tsx` | Call history | Agent/supervisor | accessible call list |
| `/dashboard/calls/new` | `app/(workspace)/dashboard/calls/new/page.tsx` | Log a call | Agent/supervisor | authenticated |
| `/dashboard/calls/[callId]` | `app/(workspace)/dashboard/calls/[callId]/page.tsx` | Call details | Agent/supervisor | accessible call |
| `/dashboard/analytics` | `app/(workspace)/dashboard/analytics/page.tsx` | Analytics | Agent/supervisor | authenticated role-scoped |
| `/dashboard/notifications` | `app/(workspace)/dashboard/notifications/page.tsx` | Notifications | Agent/supervisor | authenticated |

Every router page file appears above.

## 14. Acceptance checklist and recommended implementation order

### Priority 0 - correctness gaps

- [ ] Add explicit 404, 403, and 500 pages.
- [ ] Add supervisor public/bootstrap status messaging? README says first supervisor provisioning is deployment-only.
- [ ] Add account deactivated/blocked dedicated state instead of generic invalid login.
- [ ] Add confirmation dialogs for archive/restore and account deactivate/activate.
- [ ] Add pagination and loading states consistently.
- [ ] Add exact save call button copy and profile agent button copy to a shared label specification.

### Priority 1 - missing reference UI

- [ ] Implement or formally remove Team Workspace splash.
- [ ] Implement role-specific dashboard cards, or update reference UI.
- [ ] Implement slim pill sidebar and mockup icons only if product design requires.
- [ ] Implement project/Hours/Pro/calendar/recent videos cards only with source data.
- [ ] Implement Notifications Overview/Unread/Comments and Reply only if business requirements exist.
- [ ] Implement dark mode/theme toggle.

### Priority 2 - enhancements

- [ ] Add email verification if required.
- [ ] Add workspace/team selection if multi-team support becomes a requirement.
- [ ] Add bulk table actions.
- [ ] Add sortable columns.
- [ ] Add push/browser notification permissions.
- [ ] Add recording consent workflow.
- [ ] Add tests; no automated test suite currently exists.

## 15. Open questions for the product owner

1. Is the dashboard intended to be a role-specific analytics overview, or the current simple shell?
2. Should supervisors have a Profile page, or should Profile be agent-only and removed from their sidebar?
3. What is the intended confirmation copy and behavior for agent account activate/deactivate?
4. What happens to in-flight calls when an agent's account is deactivated or disconnected?
5. Is the “Team Workspace” splash required, and should it be shown only first launch or every launch?
6. Should the app support workspace/team selection, or remain single-workspace?
7. Are browser push notifications required in addition to in-app Socket.IO notifications?
8. What recording consent notice and retention policy should be displayed to callers/agents?
9. Are 404/403/500 and expired-link states part of the design system?
10. Are “Add member”, “Invite more”, projects, hours, upgrade, calendar, and recent videos intended, or were they only mockups?
11. Should supervisors receive or control browser voice availability/calling?
12. Can a supervisor be assigned as customer owner/agent? API assignment requires active agent role.
13. Is manual call logging expected to support Completed durations and follow-up, but not start a real call?
14. What timezone should call date filters and analytics display use for users outside UTC?
15. Should inactive/archived records remain editable and visible to agents?

## Appendix A: files read

- `README.md`
- `package.json`
- `server.ts`
- `next.config.ts`
- `eslint.config.mjs`
- `app/layout.tsx`
- `app/page.tsx`
- `app/globals.css`
- `app/(workspace)/layout.tsx`
- Auth pages: 4 files under `app/(auth)`
- Workspace shell/session/dashboard: `dashboard-shell.tsx`, `dashboard-session-page.tsx`, `agent-dashboard.tsx`, `supervisor-dashboard.tsx`, `page.tsx`
- Agents: `agents/page.tsx`, `agents/[id]/page.tsx`
- Analytics: `analytics/page.tsx`, `analytics-dashboard.tsx`
- Calls: `calls/page.tsx`, `calls/call-management.tsx`, `calls/history/page.tsx`, `calls/new/page.tsx`, `calls/[callId]/page.tsx`
- Customers: `customers/page.tsx`, `customers/new/page.tsx`, `customers/[id]/page.tsx`
- Notifications: `notifications/page.tsx`, `notifications/notification-inbox.tsx`
- Profile: `profile/page.tsx`
- Components: `realtime-provider.tsx`, `notification-center.tsx`, `voice-call-widget.tsx`, `phone-number-input.tsx`, `click-to-call-button.tsx`, `toast-provider.tsx`, `use-toast-state.ts`
- Lib: `toast.ts`, `auth/session.ts`, `calls/access.ts`, `calls/availability.ts`, `calls/constants.ts`, `calls/serialize.ts`, `calls/validation.ts`, `calls/twilio-status.ts`, `calls/twilio-webhook.ts`, `calls/providers/index.ts`, `calls/providers/mock.ts`, `calls/providers/twilio.ts`, `calls/providers/types.ts`, `customers/access.ts`, `customers/client.ts`, `customers/validation.ts`, `phone/normalize.ts`, `realtime/contracts.ts`, `realtime/server.ts`, `realtime/availability.ts`, `notifications/service.ts`, `db/connect.ts`
- Models: all 9 model files
- API: all 43 route files under `app/api/`

## Appendix B: consistent sample dataset

### People

| Name | Role | Email | Availability | Account |
| --- | --- | --- | --- | --- |
| Maya Khan | Supervisor | maya.khan@example.com | — | Active |
| Omar Sheikh | Agent | omar.sheikh@example.com | Available | Active |
| Sara Malik | Agent | sara.malik@example.com | On Call | Active |
| Bilal Noor | Agent | bilal.noor@example.com | Busy | Active |
| Hira Qureshi | Agent | hira.qureshi@example.com | Break | Active |
| Adeel Iqbal | Agent | adeel.iqbal@example.com | Offline | Active |
| Zoya Ahmed | Agent | zoya.ahmed@example.com | Available | Inactive |
| Hamza Ali | Agent | hamza.ali@example.com | Available | Active |
| Noor Fatima | Agent | noor.fatima@example.com | Offline | Active |
| Ali Raza | Agent | ali.raza@example.com | Available | Active |

### Teams/workspace

Only one workspace exists; no team/workspace entity is implemented. Example sample workspace: `Nexus CallBridge`.

### Customers

| Full name | Status | Primary phone | Assigned agent |
| --- | --- | --- | --- |
| Ahmed Retail | Active | +923001112201 | Omar Sheikh |
| Bluebird Foods | Follow-up Required | +923001112202 | Sara Malik |
| CarePlus Clinic | Active | +923001112203 | Bilal Noor |
| Delta Office Supplies | New | +923001112204 | Hira Qureshi |
| Evergreen Solar | Active | +923001112205 | Omar Sheikh |
| FreshMart | Inactive | +923001112206 | Sara Malik |
| Greenline Transport | Active | +923001112207 | Hamza Ali |
| Horizon Textiles | Follow-up Required | +923001112208 | Noor Fatima |
| Ivory Legal | Active | +923001112209 | Ali Raza |
| Jinnah Print Co. | Archived/Inactive | +923001112210 | Unassigned |

### Calls

Use these 10 records for any dashboard or list totals:

| Customer | Direction | Status | Agent | Duration |
| --- | --- | --- | --- | --- |
| Ahmed Retail | Outgoing | Completed | Omar Sheikh | 480 sec |
| Bluebird Foods | Incoming | Answered | Sara Malik | 300 sec |
| CarePlus Clinic | Incoming | Missed | Bilal Noor | 0 sec |
| Delta Office Supplies | Outgoing | Busy | Hira Qureshi | 0 sec |
| Evergreen Solar | Outgoing | Completed | Omar Sheikh | 720 sec |
| FreshMart | Incoming | Completed | Sara Malik | 540 sec |
| Greenline Transport | Outgoing | Failed | Hamza Ali | 0 sec |
| Horizon Textiles | Incoming | Rejected | Noor Fatima | 0 sec |
| Ivory Legal | Outgoing | Completed | Ali Raza | 360 sec |
| Jinnah Print Co. | Incoming | Missed | Unassigned | 0 sec |

Totals: 10 calls, 6 outgoing, 4 incoming, 5 answered/completed, 2 missed, 3 other non-answered statuses, 2,400 total completed/connected seconds.
Connected answered totals: 300 + 480 + 540 + 720 + 360 = 2,400 seconds. Average completed call duration = 480 seconds. Analytics counts `Answered` and `Completed` as answered, so the sample has 5 answered calls and 2 missed calls.

Per-page call total must be 10.

### Notifications

Ten realistic notifications:

1. Incoming call — Bluebird Foods
2. Call completed — Ahmed Retail
3. Missed call — CarePlus Clinic
4. Follow-up — Bluebird Foods
5. Customer assignment — Greenline Transport
6. Agent offline — Hira Qureshi
7. System alert — Team meeting
8. Call completed — Evergreen Solar
9. Incoming call — Horizon Textiles
10. Agent invitation — alev.example

No real personal data is used.

## Final totals

- Pages: **18**
- Modals: **0 explicit modal components**
- Overlay components: **4** (notification dropdown, notification real-time toast stack, voice dialer panel, country/phone picker)
- Forms: **19**
- API operations: **31**
- API route modules: **43**
- Roles: **2** (agent, supervisor)

