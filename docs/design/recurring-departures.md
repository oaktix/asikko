# PRD: Recurring Departures (transport routes) and Annual Website Plan

Status: In build. Owner: Product + Engineering. Last updated: 2026-12-30.
Progress tracker: `docs/progress/recurring-departures.md`.

## 1. Summary

Asikko sells tickets for scheduled services as well as one-off events. A **route**
is an event listing (`events` row) with `has_departures = true`. Each scheduled
trip on that route is a **departure** (`event_departures` row) with its own date,
fares, seat capacity and sales cutoff. Buyers pick a departure and a fare on the
buyer-facing page, then pay or claim a free seat as they do today.

Organizers who run recurring services can buy a **recurring website plan**
(NGN 150,000 per year) so their route website stays online for a year, instead of
the existing 60-day event website (NGN 30,000).

## 2. Problem

- Transport operators (daily coaches, shuttles, ferries) want to sell seats on
  a timetable through their own website. Today every ticket is tied to a single
  event date, so one daily route would need hundreds of separate events and
  would share one capacity counter across all days.
- The door check does not check dates. A ticket for Monday verifies on Tuesday.
- Website access ends 60 days after the event, which is too short for a route
  that runs all year.

## 3. Users

- **Organizer (route operator):** creates departures, sets fares, capacity,
  sales cutoff and cancellation rules, confirms cancellations and refunds.
- **Buyer (passenger):** picks a departure and fare, pays, gets a ticket, may
  request a cancellation if the organizer allows it.
- **Scanner (staff):** checks passengers in on the departure's day.
- **Embed / website visitors:** buy through the organizer's site.

## 4. Scope

### In scope
1. `event_departures` table; departure-level inventory, pricing and cutoff.
2. Organizer settings per route: sales cutoff (minutes), cancellation policy
   (`none` | `allowed`), cancellation deadline (minutes before departure).
3. Departure generation from a date range and times; manual edit of fares and
   capacity; cancel a whole departure (organizer confirms).
4. Buyer-initiated cancellation request (only if the route allows it and before
   the deadline). Organizer approves or declines; approval marks the ticket refunded.
5. Checkout enforces the departure, its cutoff, its status and its capacity.
6. Scanner rejects tickets for a different departure or outside the boarding
   window.
7. Website plans: `event` (NGN 30,000, existing rule) and `recurring`
   (NGN 150,000, 365 days from payment, renewable, renewal reminder 14 days ahead).
8. Immersive transport theme on buyer-facing route and departure pages only.

### Out of scope (this release)
- Seat maps and seat selection. Buyers choose a quantity per departure.
- FlexPay (installments) on departures. Departure tiers never offer FlexPay.
- Automatic money movement to buyers. Refunds are recorded and approved
  by the organizer; the transfer itself is done outside the platform, as with
  existing refunds.
- Per-departure sales cutoff and cancellation rules. These are set per route.
- Admin UI for editing the NGN 150,000 price (it is stored in
  `system_configurations` and can be changed in the database).
- Embedded forms: they stay free and live after a website expires.
- Scanner UI for choosing a departure. The server checks the ticket's own
  departure; offline scanning uses the same rule (see Risks).

## 5. Requirements and acceptance criteria

### R1. Departures
- AC1.1 Organizer enables departures on a route only after setting a sales cutoff
  (minutes, >= 0), a cancellation policy, and route origin and destination.
- AC1.2 Generating departures for a date range creates one departure per
  date and time, in Africa/Lagos time. Existing departures at the same time are
  skipped, not duplicated (unique on `event_id, departs_at`).
- AC1.3 Route `start_date` and `end_date` are set to the first and last scheduled
  departure, so existing listing and expiry rules keep working.
- AC1.4 Each departure's tiers are copied from the route's fare list at
  generation. Later edits to a departure do not change other departures.

### R2. Checkout
- AC2.1 A departure event rejects checkout without a `departure_id`.
- AC2.2 The server rejects a departure that is cancelled, already departed, or
  inside the organizer's sales cutoff (`departs_at - sales_cutoff_minutes <= now`).
- AC2.3 Price comes from the departure's tier on the server. The client's price
  is never used.
- AC2.4 Capacity is counted per `departure_id` and tier. Parallel holds on one
  departure cannot oversell (advisory lock per departure).
- AC2.5 A webhook retry or a repeated free-claim does not create a second
  order or extra tickets (existing idempotency rules apply).
- AC2.6 FlexPay and sponsored tickets are refused for departure routes.

### R3. Cancellation
- AC3.1 Organizer cancels a whole departure only after an explicit confirmation step
  in the UI and `confirm: true` on the API. The cancellation marks each active
  ticket `refunded`, records an approved refund for each, and emails the buyers.
- AC3.2 Buyer requests cancel of one ticket only when the route's policy is
  `allowed` and now is before `departs_at - cancel_until_minutes`. Only one open
  request per ticket.
- AC3.3 Organizer approves or declines a buyer request. Approval marks the ticket
  `refunded`. Nothing is refunded automatically.
- AC3.4 Refunded tickets fail scanning and offline validation.

### R4. Scanning
- AC4.1 A ticket with a departure is valid only from 12 hours before
  `departs_at` until 2 hours after it.
- AC4.2 A cancelled departure's tickets are never valid.
- AC4.3 Scanning a ticket for another departure is refused and names the right date.

### R5. Website plans
- AC5.1 A route with departures can buy the recurring plan. Its price is
  `event_site_recurring_price` (default NGN 150,000). The plan is chosen by the
  server from the event, never by the client.
- AC5.2 Payment sets `paid_at`, `plan = 'recurring'`, and
  `entitlement_until = paid_at + 365 days`.
- AC5.3 A renewal adds 365 days to the later of now or the current
  `entitlement_until`. The same payment reference never extends twice.
- AC5.4 A recurring website goes offline when `entitlement_until` passes. The
  organizer is emailed 14 days before and the expiry releases the domain
  (existing cron, same safety rules).
- AC5.5 Event-plan websites keep the existing 60-day rule and price, unchanged.
- AC5.6 Embedded forms are not affected by website expiry.

### R6. Buyer-facing theme
- AC6.1 Route pages show the route as an origin to destination line and a
  departure board of upcoming departures, with status chips (Boarding soon,
  Last seats, Sold out, Closed, Cancelled).
- AC6.2 Theme is limited to buyer-facing route and departure pages.
  Organizer, scanner and admin pages keep the current design.
- AC6.3 Theme meets WCAG AA contrast for text and works on small screens.

## 6. Success metrics
- Share of route orders completed without support contact.
- Oversell incidents: target zero.
- Recurring website renewals within 14 days of expiry.

## 7. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Oversell from the new capacity key | Advisory lock per departure; concurrency test with parallel holds. |
| Wrong timezone shifts a departure | All times are Africa/Lagos (UTC+1, no DST), converted in one helper. |
| Money paid on a cancelled departure | Cancellation runs in one transaction-like sequence; refunds are records the organizer settles. Reconciliation is a manual step (see Open questions). |
| Refund amounts not reflected in organizer balance | Balance logic is unchanged. Approved refunds need finance reconciliation before the first route goes live. |
| Offline scanner accepts a ticket for another day | The dataset carries each ticket's departure window and the device checks it. Server check is authoritative. |
| Website renewal paid twice | `last_payment_reference` guard on the site row; claim lock in the webhook. |
| Cron throughput (limit 100) | Recurring and event sites use two queries, each limited; large backlogs drain over days. Revisit if sites exceed 100 per day. |

## 8. Open questions
1. Buyer refunds: confirm the finance process for paying out an approved refund
   (organizer or Asikko). The system records the decision, not the transfer.
2. Should a route allow a per-departure cancellation deadline in future?
3. Should the recurring plan be sold to event organizers too, or only routes?

## 9. Decisions log
- Website only: the year-long window applies to the paid website, not embeds.
- Quantity per departure, no seats.
- Departures under one route listing.
- Renewal price equals the first purchase price (NGN 150,000).
- Organizer sets the sales cutoff and cancellation rules.
- Cancellations need organizer confirmation; no automatic refunds.
- Embedded forms are not expired.
