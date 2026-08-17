# Asikko Orders — Multi-Ticket Orders, Ticket Ownership & Order Management — Build Guide

> **For any agent/developer picking this up later.** Self-contained brief: product spec +
> architecture + codebase blast-radius + recommended approach. Status: **planned, not started.**
> This reshapes the CORE purchase model on a LIVE payment app — treat with care and prefer a
> phased rollout. Reference siblings already shipped: **FlexPay** (`src/lib/flexpay/*`,
> `docs/asikko-pulse.md` conventions) and the brand doc `docs/asikko-brand-identity.html`.

Tracking issue: **oaktix/asikko #8**.

---

## 0. How to use this doc
1. Read §1 (intent) + §2 (spec). 2. Read §3 (architecture) + §4 (blast radius) + §5 (conventions).
3. Confirm §6 open decisions with the owner (defaults stated). 4. Build per §7 order; verify per §8.

---

## 1. Intent
Today every purchase ≈ one ticket: a `transactions` row + one-or-more `tickets` rows keyed by
`buyer_id`. Introduce an **Order** (the financial transaction; one purchaser) that contains
one-or-many **individually-managed Tickets** (each with its own holder + QR + check-in +
registration + transfer history). Order becomes the permanent foundation for ALL purchases, fully
compatible with FlexPay (already shipped) and future Pulse/Amplify. **Never assume one purchase =
one attendee.**

---

## 2. Product spec (authoritative)

### Core architecture — two entities
- **Order** = the financial transaction. Fields: purchaser, order number, payment method, payment
  status, FlexPay status (if any), total ticket amount, platform fees, number of tickets, order
  status, purchase date, settlement status. One Order → many Tickets.
- **Ticket** = belongs to exactly one Order. Fields: ticket ID, ticket holder, ticket status, QR
  code, check-in status, registration info, transfer history, seat assignment (future). Tickets are
  managed individually even though payment is at the Order level.

### Identification
- Unique **Order Number** per purchase, e.g. `ASK-2026-000123`. Primary reference for support,
  payments, refunds, FlexPay, organizer/admin reports, settlement, analytics.
- Unique **Ticket ID** per ticket, e.g. `ASK-TKT-8F3X91`. Unique to the attendee.
- Purchasers primarily reference their Order Number; attendees their Ticket ID. Both searchable by
  admins/organizers.

### Event settings
- Organizer-configurable **Minimum** and **Maximum tickets per order** (event create + edit).

### Checkout — per-ticket assignment
- After choosing quantity, the purchaser assigns EACH ticket: **Assign to Me** (purchaser details)
  OR **Assign to Someone Else** (collect Full Name + Email). Each ticket assigned independently.

### Purchaser vs Ticket Holder (separate concepts)
- **Purchaser** owns the Order: payment, FlexPay, order history/tracking, refund requests.
- **Ticket Holder** owns the Ticket: attending, QR, reminders, transfer, registration info.
- They may be different people.

### Guest ticket holders
- If an assigned email has no Asikko account: reuse the EXISTING guest-checkout flow — create
  account, generate secure temp password, send login credentials, attach assigned tickets to that
  account. Behave exactly like existing guest checkout.

### Email behaviour
- **Purchaser** receives: payment receipt, invoice, order summary, order number, FlexPay updates.
  **No QR tickets.**
- **Ticket holders**: each email address receives ONE email with all tickets for that address —
  Ticket ID(s), QR(s), event info, reminder, login creds (if a guest account was created).
  **Never include payment info or prices.**

### FlexPay compatibility (operates at the ORDER level)
- If an Order uses FlexPay: no ticket issued until the order is fully paid; QR unavailable; ALL
  tickets activate simultaneously on completion.

### Ticket transfers
- Holders may transfer their own ticket. Purchasers cannot transfer unless they are also the holder.
- Flow: Holder → Transfer Ticket → enter recipient email → recipient gets invitation → Accept →
  ownership changes → QR updates if required. **Store complete transfer history.**

### Ticket information immutability
- After checkout, holder names/emails CANNOT be edited; no manual reassignment. Ownership changes
  ONLY via Ticket Transfer.

### Organizer registration fields (configurable)
- Phone, company, job title, t-shirt size, meal preference, emergency contact, table number, custom
  questions. Each holder completes their own registration. Responses appear in organizer exports +
  attendee management.

### QR check-in
- Each ticket has its own QR. Scanning shows: holder name, holder email, ticket ID, event, ticket
  type, check-in status. **Never display purchaser info at check-in.**

### Refund rules
- **Standard orders**: follow the organizer's refund policy; Asikko does not process standard
  refunds. **FlexPay orders**: follow existing FlexPay refund rules; refunds apply to the ENTIRE
  order; individual tickets in a FlexPay order can't be refunded independently. (Note: FlexPay refund
  requests now also collect the attendee's bank details — see the refund flow already in the repo.)

### Dashboards
- **Organizer attendee management**: purchaser, order number, ticket holder, ticket ID, registration
  info, guest accounts created, ticket status, transfer history, check-in status. Export all.
- **Purchaser → Orders**: order number, event, #tickets, payment status, FlexPay status, payment
  history, assigned tickets, total paid, remaining balance (FlexPay).
- **Ticket holder → Tickets**: their tickets, ticket IDs, QR codes, event details, registration,
  transfer ticket.

### Search & admin
- Admins search by order number, ticket ID, purchaser name, holder name, email, payment reference.
  Support can locate any purchase by order number OR ticket ID.

### Future compatibility
- Reserved seating, VIP packages, family passes, group bookings, corporate purchases, student
  registrations, event badges, multi-day events, membership tickets.

### Tech
- Next.js App Router, TS, Tailwind, ShadCN, Supabase + Postgres + RLS; reuse existing auth, guest
  checkout, QR check-in, FlexPay. Secure, scalable, production-ready, mobile-first, on-brand.

---

## 3. Recommended architecture

### New tables (migration `supabase/migrations/<date>_orders.sql`)
- **orders**: `id`, `order_number` text unique (`ASK-YYYY-000123`), `purchaser_id`→profiles,
  `event_id`→events, `payment_method` (`full`|`flexpay`|`free`), `payment_status`
  (`pending`|`paid`|`failed`|`refunded`), `flexpay_plan_id`→payment_plans (nullable), `subtotal`,
  `platform_fee`, `total_amount`, `ticket_count`, `status` (`pending`|`active`|`cancelled`|`refunded`),
  `settlement_status`, `payment_reference` (gateway ref), `currency`, `metadata` jsonb (holds the
  per-ticket **assignment list** until fulfillment), `created_at`, `updated_at`.
- **tickets** (extend existing): add `order_id`→orders, `holder_id`→profiles, `holder_name`,
  `holder_email` (immutable snapshot), `ticket_ref` text unique (`ASK-TKT-XXXXXX`), `registration_data`
  jsonb. Keep `buyer_id` (=purchaser), `unique_code` (QR payload — DO NOT change), `qr_code_url`,
  `status`, `registration_status`, `scanned_at/by`, `payment_plan_id`.
- **ticket_transfers**: `id`, `ticket_id`→tickets, `from_holder_id`, `from_email`, `to_email`,
  `to_holder_id` (on accept), `status` (`pending`|`accepted`|`cancelled`|`expired`), `token`,
  `created_at`, `accepted_at`. = transfer history + invitations.
- **events** (extend): `min_tickets_per_order` int default 1, `max_tickets_per_order` int nullable,
  `registration_fields` jsonb default `[]` (`[{key,label,type,required,options?}]`).
- **Order number**: `order_counters(year int pk, last_value bigint)` + SECURITY DEFINER RPC
  `next_order_number()` → atomic increment, returns `ASK-${year}-${pad6}`. **Ticket ID**:
  `ASK-TKT-${base32(6)}`, uniqueness-checked.
- RLS (mirror FlexPay `is_admin()` patterns): purchaser sees own orders; holder sees own tickets;
  organizer sees orders/tickets for their events; admins all; writes via service role.

### Shared engine `src/lib/orders/`
- `createOrder({...assignments})` — insert order + `next_order_number()`; stash assignment list in
  `order.metadata`. Used by all checkout paths.
- `fulfillOrder(orderId)` — materialize tickets from assignments: resolve/create holder accounts
  (reuse guest flow), generate QR + `ticket_ref`, insert tickets (holder snapshot + order_id), set
  order `active`/`paid`, send purchaser receipt + per-holder ticket emails. Called by the Transactpay
  webhook (full), `/api/checkout/free`, and FlexPay completion (`ticket-adapter.onPlanComplete`).
- Keep it product-agnostic where practical; ticket specifics stay in an adapter, mirroring FlexPay's
  engine/adapter split (`src/lib/flexpay/engine.ts` + `ticket-adapter.ts`).

### FlexPay integration
- A FlexPay order links `flexpay_plan_id`; add `order_id` to `payment_plans`. On plan completion the
  adapter calls `fulfillOrder(order)` instead of issuing a single ticket. Reuse existing escrow/hold.

### Emails (`src/lib/email.ts`, reuse `registrationShell`)
- `sendOrderReceiptEmail` (purchaser; no QR/prices-to-holders). `sendTicketHolderEmail` (per holder
  email, all their QRs + creds if guest account created, NO prices).

---

## 4. Blast radius (every `.from("tickets")` — verify before editing)
READS: dashboard/page, dashboard/tickets/page, organizer/page, organizer/analytics, organizer/attendees,
checkout/{free,initialize,flexpay/initialize} (capacity), organizer/emails/send, organizer/registrations/_shared,
tickets/verify (scanner), events/[slug]/page, flexpay/ticket-adapter.
WRITES: checkout/free, checkout/initialize, webhooks/transactpay, flexpay/ticket-adapter,
organizer/registrations/{approve,reject,waitlist}, tickets/verify (mark scanned).

Key surfaces to change:
- **Scanner**: `src/app/api/tickets/verify/route.ts` (+ `src/components/scanner/QRScannerClient.tsx`,
  `src/app/(dashboard)/scan/[eventId]/page.tsx`) — display HOLDER (holder_name/email/ticket_ref),
  never purchaser. Lookup still by `unique_code`+`event_id`; mark `status='used'`,`scanned_at`,`scanned_by`.
- **Attendees**: `src/app/(dashboard)/organizer/attendees/page.tsx` + `src/components/organizer/AttendeeTable.tsx`
  — add order#, holder, ticket id, registration, transfers, check-in; expand CSV export headers.
- **Admin search**: `src/app/(dashboard)/admin/transactions/page.tsx` + `src/components/admin/TransactionManagementList.tsx`
  — search by order#, ticket id, purchaser/holder name, email, payment reference.
- **Checkout UI**: `src/components/events/TicketSelectionModal.tsx` — add the per-ticket assignment
  step (Assign to Me / Someone Else) after quantity; enforce min/max per order; carry assignments to
  the initialize routes; reuse `FlexPayPanel` for the FlexPay path.
- **My Tickets** (`dashboard/tickets/page.tsx`): query by `holder_id` (not `buyer_id`) — after
  backfill sets holder_id, existing tickets still appear.

---

## 5. Codebase conventions (reuse)
- Supabase clients: `src/lib/supabase/{server,client,admin}.ts` (`adminSupabase()` = service role).
- RLS admin gate `public.is_admin()`; in API routes check `profiles.role` only (never `user_metadata.role`).
- Guest account creation pattern: see `src/app/api/webhooks/transactpay/route.ts` (auth.admin.createUser
  + temp password + profile insert + OTP) and `src/app/api/checkout/guest/route.ts`. Reuse for holders.
- QR: `qrcode` lib → upload to public `qr-codes` storage bucket → public URL. See `ticket-adapter.ts`.
- Emails: `sendEmail` + `registrationShell` in `src/lib/email.ts`; `RESEND_API_KEY` may be unset (no-op).
- Migrations applied via Supabase Management API (`run-migrations.mjs`, gitignored; uses
  `SUPABASE_ACCESS_TOKEN`+`SUPABASE_PROJECT_REF` from `.env.local`). Data backfills: use direct
  REST (`/rest/v1/*`) + Storage REST with the service-role key — supabase-js fails on Node 20
  (no native WebSocket). See how the FlexPay ticket backfill was done.
- Build/verify: `node_modules/typescript/bin/tsc --noEmit`. **Do NOT run `next build`/`next dev`**
  (memory-constrained — crashes the workspace).
- Modals: render via `createPortal(document.body)` to escape sticky/transformed ancestors.
- next/image: storage host must be allowed in `next.config.ts` (now derives from
  `NEXT_PUBLIC_SUPABASE_URL` + `*.supabase.co`).
- Design system: brand doc `docs/asikko-brand-identity.html`; name always full-caps **ASIKKO**;
  accent `#FF3D1F`; glass-card is `dark:bg-zinc-950/40` (use solid `bg-white` for must-be-opaque modals).

---

## 6. Open decisions (defaults assumed; confirm with owner)
- **Scope**: PHASED recommended. Phase 1 = orders schema + numbers/IDs + backfill + wire all checkout
  paths (purchaser=holder) + purchaser Orders dashboard + admin/organizer search + scanner-shows-holder.
  Phase 2 = per-ticket assignment UI + guest holder accounts + split emails + transfers + registration
  fields. (Owner leaned "full build" for prior features — confirm given live-money risk.)
- **Backfill**: YES — wrap each existing purchase in a single-ticket order, holder=purchaser,
  generate order numbers + ticket IDs, link FlexPay plans. Required so existing tickets keep working.
- **Ticket ID**: ADD `ticket_ref` (`ASK-TKT-…`) for display/search; KEEP existing QR `unique_code`
  so already-issued tickets keep scanning. (Don't reformat live QRs.)

---

## 7. Build order (phased)
1. Migration: orders, ticket cols, ticket_transfers, event cols, order_counters + RPCs, RLS. Apply + verify.
2. `src/lib/orders/` engine (`createOrder`, `fulfillOrder`) + emails; refactor webhook/free/flexpay to use it (purchaser=holder initially).
3. Backfill existing tickets/transactions/FlexPay plans into orders (REST script).
4. Purchaser Orders dashboard + My Tickets by holder_id; scanner shows holder; admin + organizer search by order#/ticket id.
5. (Phase 2) Per-ticket assignment UI + min/max per order + guest holder accounts + split emails.
6. (Phase 2) Ticket transfers (invite + accept + history) + registration fields config + holder registration + organizer export.
7. tsc, code review (RLS, money paths, capacity, idempotency, no PII leaks at check-in), commit.

## 8. Verification
- Apply migration via Management API; confirm tables/RLS/RPCs with `information_schema` probes.
- `tsc --noEmit` must pass (no next build/dev).
- DB-level: create an order with N assignments → fulfill → assert N tickets with distinct ticket_ref +
  holder snapshots + order_id; FlexPay order issues tickets only at 100%; scanner shows holder not
  purchaser; transfer changes holder_id + writes history; capacity counts pending orders.
- Live email needs `RESEND_API_KEY`; otherwise reason + code-review the purchaser/holder split (no
  prices in holder emails, no QR in purchaser email).

## 9. Risks
- **Backward compatibility on live data** — backfill must be idempotent; existing QR `unique_code`
  untouched; My Tickets switches to holder_id only after holder_id is backfilled.
- **Capacity** — count active tickets + pending orders + reserved FlexPay plans (avoid double count).
- **PII at check-in** — never surface purchaser identity to scanners.
- **Idempotency** — order fulfillment keyed on order/payment reference (mirror FlexPay webhook).
