# Asikko Pulse — Build Guide

> **For any agent/developer picking this up later.** This is a self-contained brief: the
> product spec, the implementation plan, and the codebase context you need. You should
> NOT need to be re-prompted with the original spec — it's all here. Status as of this
> writing: **planned, not started.** FlexPay (a sibling feature) is already shipped to
> `main` and is a good reference for conventions (see `docs`/migrations and `src/lib/flexpay/*`).

Tracking issue: **oaktix/asikko #7**. Tagline: **«Never Miss the Moments That Matter.»**

---

## 0. How to use this doc
1. Read §1 (what Pulse is) and §2 (the full spec).
2. Read §3 (architecture) and §4 (surfaces/build order).
3. Read §5 (codebase conventions) before writing code — reuse existing helpers; don't reinvent.
4. Confirm the §6 open decisions with the product owner if still unset (defaults are stated).
5. Follow §4 build order; verify per §7.

---

## 1. What Pulse is
Asikko's audience-engagement + recommendation engine. It connects attendees with
organizers/events they'll love and helps organizers build a loyal, repeat audience.
Today the platform has **no follow system**, no recommendations, no recently-viewed,
and "trending" is just newest events. Pulse adds all of it, on a **channel-agnostic
notification engine** (email now; push/SMS/WhatsApp later) and **reusable, non-ticket-
specific DB models** (so it can later power vendors, venues, etc.).

---

## 2. Product spec (authoritative requirements)

### Following organizers
- Every organizer profile gets a prominent **「🔔 Never Miss」** button (not a generic "Follow").
  Meaning: "Notify me immediately whenever this organizer publishes a new event or posts an
  important update." Requires a logged-in account.

### Auto-follow during checkout
- Checkout shows **☑ "Keep me updated about future events from this organizer."**, **checked by
  default**, user may uncheck. If checked, the attendee follows that organizer after a
  successful purchase.

### Organizer pages (enhance)
- Cover image, logo, bio, verification badge (future), follower count, events hosted, tickets
  sold, average rating (future), upcoming events, past events, **updates timeline**, Never Miss
  button. Social proof e.g. "5,243 people follow this organizer."

### Organizer Updates
- Extend the existing updates feature so every published update **emails followers** and appears
  on the organizer's **public profile timeline**. Update kinds: New Event, Venue Change, Special
  Guest, Event Reminder, Ticket Price Increase, Last Tickets Remaining, Sold Out.

### Smart audience emails (on new event published)
- Email immediately (no batching/digest; each event = its own email):
  - **Followers** of the organizer.
  - **Previous buyers** OR users who **attempted checkout but didn't complete** →
    "You previously showed interest in this organizer. They've just published a new event."
  - **Category match**: users who previously bought in the same category →
    "You attended a Comedy event before. We think you'll enjoy this one."

### Saved-event notifications (extend saved events)
- Notify (email) when a saved event: drops in price, is almost sold out, is tomorrow, has a venue
  change, or has a major organizer update.

### Discovery Score engine
- Internal per-user score for every (candidate) event. Factors: organizer followed, previous
  purchases, attempted purchases, saved events, event category, event city, ticket-price
  similarity, popularity, trending status, recently viewed. Powers recommendations everywhere.

### Homepage personalization (dynamic)
- Sections: **Recommended For You** (Discovery Score), **From Organizers You Follow**, **Because
  You Attended…** (collaborative — "people who attended X also attended Y"), **Trending Near You**
  (user's city), **Recently Viewed**, **Saved For Later**.

### Immediate recommendations (post-purchase)
- Right after purchase, a modal: "Thanks for your purchase! You may also like…" showing Similar
  Events / Same Category / Same Organizer / Similar Audience, with immediate navigation.

### Email recommendation engine (recurring)
- Periodic intelligent recommendations ("You loved this event…", "Your favourite organizer just
  announced something new", "People who attended this event also attended…"). Asikko brand voice.

### Organizer analytics (expand dashboards)
- **Audience**: followers, email subscribers, new followers, returning buyers, repeat purchase rate.
- **Campaign performance**: email sends, opens, click rate, ticket conversions, revenue generated.
- **Audience insights**: top cities, most popular categories, returning customers, highest-
  performing events, most-saved events.
- **Event performance**: discovery impressions, recommendation clicks, recommendation purchases,
  organic purchases, direct purchases.

### Public social proof
- "2,300 people follow this organizer.", "Most followed this week.", "Trending Organizer.",
  "Fastest Growing Organizer."

### Email preferences
- User-managed toggles: new events from followed organizers · organizer updates · similar-event
  recommendations · saved-event reminders · category recommendations.

### Future notification architecture
- Email first, but build the engine so future channels (PWA push, mobile push, SMS, WhatsApp) are
  **configurable without rewriting business logic**.

### Database architecture
- Scalable models: followers, email subscriptions, saved events, recommendation history, discovery
  scores, recommendation impressions, recommendation clicks, notification history. **Avoid hard-
  coding ticket-specific logic** so Pulse can later support vendors/venues/other products.

### Tech
- Next.js App Router, TypeScript, Tailwind, ShadCN, Supabase, Postgres, RLS, existing auth,
  existing organizer pages, existing categories, existing email service. Production-ready, secure,
  performant, mobile-first, on-brand.

---

## 3. Architecture (recommended)

### Channel-agnostic notification engine — new `src/lib/pulse/`
- `channels.ts` — `NotificationChannel = 'email'|'push'|'sms'|'whatsapp'`; adapter interface
  `{ send(payload): Promise<boolean> }`. Implement `emailChannel` (wraps `sendEmail`); the other
  three are log-only stubs. Adding a channel = add an adapter + a prefs row; no business-logic change.
- `notify.ts` — `dispatchNotification({ userId, type, subjectType, subjectId, data })`: resolve
  prefs → write a `notification_history` row → route to each enabled channel. `notifyMany()` for
  fan-out with a concurrency cap and per-user dedupe.
- `types.ts` — notification type → { prefKey, template, channels } map.
- `discovery.ts` — `scoreEventsForUser(userId, candidateEvents)`: pure, weighted scoring from the
  user's signals; returns ranked events. Keep testable.
- `emails.ts` — Pulse email builders, reusing `registrationShell` from `src/lib/email.ts`.

### DB models — migration `supabase/migrations/20260731_pulse.sql`
Generic where possible (carry `subject_type`/`subject_id`, not ticket FKs):
- `organizer_follows(follower_id, organizer_id, source 'manual'|'checkout', created_at, unique(follower_id,organizer_id))`
- `organizer_updates(organizer_id, event_id?, type, title, body, created_at)` — public timeline
- `recently_viewed_events(user_id, event_id, viewed_at, unique upsert)`
- `event_metrics(event_id pk, views, saves, purchases, updated_at)` — popularity/trending (RPC-maintained)
- `recommendation_impressions(user_id?, event_id, surface, created_at)` + `recommendation_clicks(...)`
- `notification_history(user_id, type, channel, subject_type, subject_id, status, metadata, sent_at)`
- `notification_channel_prefs(user_id, type, channel, enabled)` — forward-looking multi-channel config
- `discovery_scores(user_id, event_id, score, factors jsonb, computed_at, unique)` — optional cache
- Extend `profiles.email_notifications` jsonb with: `followed_organizers, organizer_updates,
  recommendations, saved_reminders, category_recommendations` (backfill true).
- **RLS** (mirror `supabase/migrations/20260628_*` `public.is_admin()` pattern): users own their
  rows; expose follower counts via a `SECURITY DEFINER` function `pulse_follower_count(organizer_id)`;
  organizers read their own followers + manage own updates; `organizer_updates`/`event_metrics`
  publicly readable; privileged writes via the service-role client.

---

## 4. Surfaces & build order

| # | Area | Key files | Notes |
|---|---|---|---|
| 1 | DB migration | `supabase/migrations/20260731_pulse.sql` | tables + RLS + RPCs + jsonb extension; apply + verify before code |
| 2 | Notification engine + emails | `src/lib/pulse/{channels,notify,types,discovery,emails}.ts` | reuse `sendEmail`/`registrationShell` |
| 3 | Follow + profile + social proof + checkout auto-follow | `src/components/pulse/NeverMissButton.tsx`, `src/app/api/pulse/follow/route.ts`, `src/app/organizers/[id]/page.tsx`, `src/app/vendors/page.tsx`, `TicketSelectionModal.tsx`, `/api/webhooks/transactpay`, `/api/checkout/free` | login-gated optimistic button; default-checked checkbox → metadata flag → upsert follow (source `checkout`) on success |
| 4 | Updates + new-event fan-out | `src/app/(dashboard)/organizer/updates/*`, `src/app/api/organizer/updates/route.ts`, `src/lib/pulse/fanout.ts` | update → email followers + public timeline; publish hook → email followers + previous buyers + abandoned-checkout + same-category buyers (deduped, immediate) |
| 5 | Recently-viewed + Discovery + homepage + post-purchase modal | `src/app/api/pulse/view/route.ts`, `src/components/events/EventDetailsClient.tsx`, `src/components/pulse/PulseHomeSections.tsx` in `src/app/page.tsx`, `src/components/pulse/PostPurchaseRecsModal.tsx`, `/api/pulse/recommendations` | logged-out → popular/trending fallback |
| 6 | Crons | `src/app/api/cron/pulse-saved-alerts/route.ts`, `src/app/api/cron/pulse-recommendations/route.ts` (+ `vercel.json`) | saved alerts (tomorrow, almost-sold-out) + weekly reco digest; price-drop/venue-change are event-edit-triggered |
| 7 | Prefs + organizer analytics + nav | `src/components/dashboard/UserSettingsForm.tsx`, `src/app/(dashboard)/organizer/pulse/page.tsx`, `src/components/dashboard/Sidebar.tsx` | persist the 5 toggles; analytics from follows + `email_campaign_events` + `notification_history` + `recommendation_*` |
| 8 | Verify + commit | — | typecheck, code review, commit |

**New-event publish hook**: find the draft→published transition. Events are saved via the organizer
event create/edit path (`EventCreationWizard.tsx` → direct Supabase upsert and/or
`/api/admin/events/upsert`); call `fanOutNewEvent(eventId)` fire-and-forget after a successful
publish. Also insert a `new_event` `organizer_updates` row.

---

## 5. Codebase conventions (reuse these)

- **Supabase clients**: server `createClient()` in `src/lib/supabase/server.ts`; browser
  `createClient()` in `src/lib/supabase/client.ts`; **service-role** `adminSupabase()` in
  `src/lib/supabase/admin.ts` (RLS-bypass; webhook/cron/admin only). Get user:
  `const { data:{ user } } = await supabase.auth.getUser()`.
- **RLS admin gate**: `public.is_admin()` (SECURITY DEFINER, reads `profiles.role`). In API routes,
  check **`profiles.role`** only — never trust `user_metadata.role` (client-settable).
- **Email**: `sendEmail(to, subject, html)` in `src/lib/email.ts`; layout via private
  `registrationShell({emoji, tagline, title, bodyHtml})`; mascot footer uses `KKO_WAVE_URL`. Brand
  voice = warm, premium, never spammy. `RESEND_API_KEY` may be unset in dev → `sendEmail` returns
  false safely (no throw), so fan-outs are no-ops until configured.
- **Email open/click tracking** already exists: `email_campaigns` + `email_campaign_events` tables
  (migration `20260622_email_campaign_analytics.sql`) and `GET /api/email-tracking/open?t=…` pixel.
  Reuse for campaign analytics; add click tracking similarly if needed.
- **Categories**: free-text `events.category`; defaults in `EventCreationWizard.tsx`
  (`DEFAULT_CATEGORIES`). **City**: `events.venue_details.city` (jsonb, often null → fall back to
  global trending).
- **Saved events**: `saved_events(user_id,event_id)` (migration `20240605_saved_events.sql`);
  toggle in `src/components/events/EventLikeShare.tsx` (direct Supabase, no API).
- **Abandoned/attempted checkout**: pending `transactions` rows with email in `payment_channel`
  JSON; see `src/app/api/cron/abandoned-checkout/route.ts` for the pattern (cron auth via
  `Authorization: Bearer ${CRON_SECRET}`, wide time windows for daily cron).
- **Cron registration**: add to `vercel.json` `crons` (Vercel Hobby = daily granularity; enforce
  time-sensitive logic lazily on read too).
- **Migrations are applied via the Supabase Management API** (no direct DB URL needed). Helper used
  for FlexPay: `run-migrations.mjs` (gitignored) posts SQL to
  `https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/database/query` with
  `Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}`. Both vars live in `.env.local` (gitignored).
  Verify objects with `select … from information_schema` probes.
- **Build/verify**: `node_modules/typescript/bin/tsc --noEmit` for typecheck. Do **NOT** run
  `next build` or `next dev` — the workspace is memory-constrained (it crashes). ESLint: the repo
  ships with pre-existing `react-hooks/*` lint errors and Next 16 doesn't gate the build on them,
  but keep new code clean (avoid `Date.now()` in render — use `new Date().getTime()`; avoid
  set-state-in-effect where practical).
- **Modals**: render via `createPortal(…, document.body)` to escape `sticky`/`transform`
  (`data-reveal`) stacking contexts — see the FlexPay fix in `TicketSelectionModal.tsx`.
- **Reusable-engine reference**: `src/lib/flexpay/engine.ts` shows the product-agnostic engine +
  adapter split (engine knows only money/plans; `ticket-adapter.ts` knows tickets). Mirror that
  separation for Pulse (engine knows notifications/subjects; adapters/callers know events/tickets).
- **Design system**: cream `#F5F0E8`, surfaces white + border `#E0DAD0`, accent gradient
  `#FF3D1F→#E62F12`, `glass-card` utility (note: it's `dark:bg-zinc-950/40` — for must-be-opaque
  surfaces use solid `bg-white`). `Sidebar.tsx` holds role-based nav (`user`/`vendor`/`admin`/…).

---

## 6. Open decisions (defaults assumed; confirm with owner)
- **Scope**: Full build in one PR (vs. phased). Default: full build.
- **Discovery Score**: computed **on-the-fly** per request over candidate upcoming events (optional
  `discovery_scores` cache). Full per-user×event precompute is infeasible — keep candidate-limited.
- **New-event emails**: **immediate** synchronous fan-out on publish (spec says no digest), routed
  through the engine, prefs-respected, fire-and-forget so it never blocks publish.
- **"Because You Attended"**: simple **co-purchase** query (buyers of X who also bought Y).

---

## 7. Verification
- Apply the migration via the Management API; confirm tables/RLS/RPCs with `information_schema`
  probes (as done for FlexPay).
- `node_modules/typescript/bin/tsc --noEmit` must pass.
- DB-level sanity: insert a follow + an `organizer_updates` row; confirm `pulse_follower_count` and
  the public timeline read correctly under RLS; verify `scoreEventsForUser` ranks a followed-
  organizer event above a random one for a seeded user.
- Live email needs `RESEND_API_KEY`; until then sends are safe no-ops — verify fan-out logic
  (audience selection, dedupe, prefs, no PII leaks) by reasoning + code review.

## 8. Risks
- **Fan-out volume** — cap + dedupe per user; write `notification_history` for idempotency; never
  block the publish response.
- **Homepage N+1** — batch signal queries; limit candidates to upcoming published events; consider
  the `discovery_scores` cache.
- **Privacy** — expose follower data publicly only as aggregate counts; raw follower lists only to
  the organizer/admin via RLS.
- **Sparse city data** — `venue_details.city` often null → "Trending Near You" falls back to global.
