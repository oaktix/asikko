# Progress: Recurring Departures and Annual Website Plan

PRD: `docs/design/recurring-departures.md`

Legend: `[ ]` not started, `[~]` in progress, `[x]` done, `[!]` blocked.
Update this file as each item changes. To resume, pick the first `[~]`, `[!]` or `[ ]` item.

Last updated: 2026-12-30.

## Status at a glance
- Code: complete for all items in the PRD scope. `tsc --noEmit` passes.
- Not yet run: against a database, in a browser, or on a device. Nothing has been deployed.
- Blocking before a live route: items marked `[!]` below.

## 1. Schema
- [x] `supabase/migrations/20270101_recurring_departures.sql`: events route columns; `event_departures` (RLS); departure_id on tickets, transactions, ticket_reservations; `ticket_refund_requests` (RLS); event_sites plan, entitlement_until, last_payment_reference; recurring price key; 6-argument `reserve_ticket_inventory`. Idempotent. Not yet applied to any database.

## 2. Inventory
- [x] `reserve_ticket_inventory` takes `p_departure_id`: per-departure lock and count. Event-level behaviour unchanged when null.
- [ ] Concurrency test: parallel holds on one departure must not oversell. Needs a database.

## 3. Shared rules
- [x] `src/lib/transport/departures.ts`: Lagos time conversion, sales cutoff, cancellation deadline, boarding window (12h before to 2h after), fare helper. Pure, used by server and client.
- [x] `src/lib/transport/service.ts`: fare snapshot, route dates, refund sweep, buyer notices.

## 4. Checkout
- [x] `src/lib/checkout/quote.ts`: departure loaded and checked server-side (status, not left, sales cut-off); departure tiers; per-departure sold count; per-departure holds. Events refuse a departure id, and routes refuse none.
- [x] `src/app/api/checkout/initialize/route.ts`: departure to quote, hold, transaction and payment metadata.
- [x] `src/app/api/checkout/free/route.ts`: departure to quote, hold, per-departure capacity, tickets; email shows departure time.
- [x] `src/components/checkout/TransactpayButton.tsx`: forwards `departure_id`.
- [x] `src/components/events/TicketSelectionModal.tsx`: departure prop; sends `departure_id` on free and paid paths; shows departure; FlexPay off for departures.
- [x] `src/app/api/checkout/flexpay/initialize/route.ts`: refuses route events.
- [x] `src/app/api/group-orders/route.ts`: refuses route events.
- [x] Sponsorships: refused through quote (no departure id).

## 5. Webhook and fulfilment
- [x] `src/app/api/webhooks/transactpay/route.ts`: tickets carry `departure_id`; confirmation email shows departure time.
- [x] `src/lib/sites/fulfil.ts`: purchase sets plan and entitlement (+365 days for route); renewal extends once per payment reference.

## 6. Website plans and expiry
- [x] `src/lib/sites/price.ts`: recurring price helper (default NGN 150,000).
- [x] `src/lib/sites/slots.ts`: `siteExpiresAt`, `siteIsExpired` by plan.
- [x] `src/app/api/organizer/sites/route.ts`: plan chosen by the server from the event; publish gate by plan.
- [x] `src/app/api/organizer/sites/renew/route.ts`: renewal payment (new).
- [x] `src/app/api/cron/site-expiry/route.ts`: event rule unchanged; route rule uses `entitlement_until`, warns 14 days ahead.
- [x] `src/app/(dashboard)/organizer/events/[id]/website/page.tsx` and `src/components/sites/RouteWebsiteStatus.tsx`: paid-until date and renew button.
- [x] `src/components/sites/SiteEditor.tsx`: offline copy works for both plans.
- [x] `src/app/sites/[subdomain]/page.tsx`: refuses an expired route website.
- [x] Embedded forms: never expire (unchanged).

## 7. Scanner
- [x] `src/app/api/tickets/verify/route.ts`: wrong departure, cancelled departure, outside boarding window.
- [x] `src/app/api/scan/dataset/[eventId]/route.ts`: per-ticket departure fields; `expires_at` keeps route data until the last boarding window closes.
- [x] `src/app/api/scan/_authorize.ts`: selects `has_departures`.
- [x] `src/lib/mobile/scan/validate.ts`: offline window and cancelled checks.
- [x] `src/lib/mobile/scan/dataset-client.ts`: stores `expires_at` for purging.
- [x] `src/components/scanner/OrganizerScanClient.tsx`: messages for the new reasons.
- [ ] Known gap: offline check-ins are accepted at sync time based on the device clock. Server sync does not re-check the window.

## 8. Organizer tools
- [x] `src/app/api/organizer/departures/route.ts`: PATCH route settings; POST generates departures in Lagos time, skips duplicates and past times, copies fares, sets route dates.
- [x] `src/app/api/organizer/departures/[id]/route.ts`: PATCH fares, seats (min 1 or blank), closed flag; seats can't drop below sold.
- [x] `src/app/api/organizer/departures/[id]/cancel/route.ts`: POST with `confirm: true`; cancels, refunds active tickets, records refunds, emails buyers; safe to re-run.
- [x] `src/app/api/tickets/[id]/cancel-request/route.ts`: buyer request, only if allowed and before the deadline; emails organizer.
- [x] `src/app/api/organizer/refunds/[id]/route.ts`: approve (marks refunded) or decline; emails buyer.
- [x] `src/app/(dashboard)/organizer/events/[id]/departures/page.tsx` and `src/components/organizer/DeparturesManager.tsx`: route settings, add departures, fares and seats, cancel with explicit confirmation, cancellation queue.
- [x] `src/app/(dashboard)/organizer/events/page.tsx`: Departures link on each event.

## 9. Buyer-facing immersive transport theme
- [x] `src/components/transport/RouteLine.tsx`: origin to destination line.
- [x] `src/components/transport/DepartureBoard.tsx`: departure board with status chips, fares, seats left; expands per trip.
- [x] `src/components/events/EventDetailsClient.tsx`: board replaces ticket cards for routes.
- [x] `src/app/events/[slug]/page.tsx`: loads upcoming departures with per-departure sold counts; route header; sticky bar; cancellation note.
- [x] `src/components/checkout/TicketForm.tsx` and `src/lib/checkout/public-form.ts`: departure picker for embeds and route websites.
- [x] `src/components/dashboard/TicketCard.tsx`, `src/components/dashboard/tickets/OfflineTicketsHydrator.tsx`, `src/app/(dashboard)/dashboard/tickets/page.tsx`: departure time, route line, cancellation request and status.
- [ ] Immersive styling on the ticket card is limited to the route line and departure time. A full boarding-pass layout is not built.

## 10. Verification
- [x] `node node_modules/typescript/bin/tsc --noEmit`: passes.
- [x] ESLint on new and changed files: no new errors. Remaining errors were already in the committed files (e.g. `any` types on the event page, effects in TicketSelectionModal).
- [x] Migration reviewed for idempotency (IF NOT EXISTS, DROP POLICY IF EXISTS, constraint guards, drop of the 5-argument function before the 6-argument one).
- [ ] Apply the migration to staging. Confirm it runs cleanly twice.
- [ ] Concurrency test for departure holds (parallel reservations on one departure).
- [ ] Manual staging run: create route, set settings, generate departures, buy (paid and free), cancel request, approve, cancel a departure, scan in and out of the boarding window, renew a route website, expire a route website.
- [ ] Browser check of the event page board, the departure picker in the embed form, and the organizer departures page on mobile widths.

## Blocking before a live route (`[!]`)
- [!] Refund money and organizer balance. Approved refunds are recorded in `ticket_refund_requests`, but the organizer's available balance is still `sum(vendor_net where status = 'success')`. A refunded ticket's money stays in the balance and can be withdrawn. Decide whether to deduct approved refunds from available balance (recommended), then implement it in the balance calculation and the withdrawals route. Until then, finance must reconcile refunds by hand.
- [!] Confirm who pays out approved refunds (organizer or Asikko). The buyer emails avoid promising a timeline.

## Other follow-ups
- [ ] Admin UI to change the NGN 150,000 renewal price (`system_configurations` key `event_site_recurring_price`). Editable in the database for now.
- [ ] Departure-level sales cut-off and cancellation rules (PRD says route-level only for now).
- [ ] Route cancellation email uses the departure's Lagos time; confirm the copy with the operator.

## 11. Ticketing OS repositioning, SEO and boarding pass (second pass)
- [x] Copy: root metadata, manifest, homepage hero and metadata, footer, about page titles, email footers and two transactional footers now say "The ticketing OS for Africa" (was "Event Operating System" / "Event Marketplace").
- [x] Homepage: new "Built for every kind of ticket" band (events, transport routes, own website).
- [x] `src/app/features/transport-routes/page.tsx`: new explainer page (linked from the homepage band and the sitemap; not in the navbar).
- [x] SEO: `src/app/robots.ts` (disallows account, checkout and internal paths; trailing slashes keep /organizers and /professionals crawlable); `src/app/sitemap.ts` (static public pages and published events, hourly revalidation); canonical URL and Organization + WebSite (SearchAction) JSON-LD on the homepage; Event JSON-LD on event and route pages; `noindex` for the auth pages via `src/app/(auth)/layout.tsx`.
- [x] Boarding pass: `src/components/transport/BoardingPass.tsx` (route header, departure time, boards time, fare, passenger, booking ref, QR stub, perforation, status stamp). Used for route tickets in `TicketCard.tsx`. Event tickets keep the standard card.
- [x] Motion (GSAP): boarding pass rise, route line draw, field stagger, stamp landing, QR settle; pointer tilt and cursor spotlight (mouse only). Departure board rows stagger in; route line draws and the bus rolls in. All use `useGsapContext`, which skips when reduced motion is on.
- [x] Lenis: mobile "Get Tickets" button on event and route pages glides to the tickets section via `src/components/transport/SmoothAnchor.tsx`, with native scroll as fallback.
- [x] `tsc --noEmit` passes. Lint on new files shows no new errors; remaining errors were already in the committed files.
- [ ] Visual check of the boarding pass, tilt and departure board in a browser, on mobile and desktop widths, with reduced motion on and off. Not done: the dev server was not started.
- [ ] Check Open Graph and Twitter cards on a real preview (the images are the existing logo).
- [ ] Event-level JSON-LD `offers` uses the listed tier prices, not the fee-inclusive price a buyer pays (fees are added at checkout unless the organizer absorbs them). Confirm the Google rich-results test accepts the output and decide whether to publish fee-inclusive prices.
- [ ] The review form for a past trip now sits in the boarding pass footer. Check it on a concluded trip.

## 12. Transport copy and explainer pages (third pass)
- [x] Event websites explainer (src/app/features/event-websites/page.tsx): intro mentions routes; new "Also on ASIKKO" transport teaser leading to the transport page.
- [x] Transport explainer (src/app/features/transport-routes/page.tsx): full transport theme section (route line, departure board, boarding pass) via src/components/transport/TransportTheme.tsx. Sample data only, not live departures.
- [x] Homepage: hero, bands, category rail, "On sale now", "Explore all listings", empty state, Amplify copy, organizer band and archive heading now cover events and routes. Transport added to the features list.
- [x] Navbar features list: Transport Routes added. Footer: Transport Routes added. Navbar CTA renamed to "Start Selling".
- [x] Pricing, about page (narrative, pillars, closing CTA), events listing metadata, signup role blurb, ticket recovery intro.
- [ ] Not yet reviewed: organizer-only pages (intentionally left event-centric), email bodies that say "your event" (generic fallback, fine), and the homepage Event Professionals section.
- [ ] Browser review of the transport theme on both explainer pages at mobile and desktop widths.
