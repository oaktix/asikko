# Asikko Progressive Web App (PWA) — Implementation Spec & Handoff

> **Status:** Not started (greenfield). This document is the implementation brief
> for the engineer/agent picking up the PWA work. It maps the product spec onto
> Asikko's **actual** codebase so the build integrates cleanly instead of bolting
> on a generic PWA.
>
> **Guiding principle:** *Offline First. Online Enhanced.* Every capability must
> answer: "How does this behave on slow, intermittent, or no internet?"
>
> **Stack (must use):** Next.js 15 App Router · React 19 · TypeScript (strict) ·
> Tailwind v4 · Supabase (Postgres + Auth + Storage, `@supabase/ssr`) · Service
> Workers · Web App Manifest · Push API + Web Push (VAPID) · Background Sync API
> (with fallback) · IndexedDB + WebCrypto.

---

## 0. Current architecture (what you are integrating with)

Read these before writing code — the PWA reuses them, it does not replace them.

| Area | Where | Notes |
|---|---|---|
| Auth | `src/lib/supabase/{server,client,admin}.ts`, `@supabase/ssr` cookie sessions | `createClient()` (server, RLS), client variant, `adminSupabase()` (service role, **throws** if `SUPABASE_SERVICE_ROLE_KEY` missing). Roles in `profiles.role` (`user|vendor|staff|admin|super_admin`); gate with `public.is_admin()` in RLS. |
| Orders / Tickets | `supabase/migrations/20260628_orders.sql`, `src/lib/orders/issue.ts` | `orders` (order_number `ASK-2026-…`), `tickets` (`unique_code` = QR payload, `ticket_ref` `ASK-TKT-…`, `holder_id/name/email`, `order_id`, `status` `active|used|refunded|cancelled`, `registration_status`, `scanned_at/by`). See `docs/asikko-orders.md`. |
| QR check-in | `src/app/api/tickets/verify/route.ts`, `src/app/(dashboard)/scan/page.tsx` + `scan/[eventId]/page.tsx`, `src/components/scanner/QRScannerClient.tsx` | QR payload = `JSON.stringify({ code: unique_code, event_id })`. Verify route authorizes organizer **or** a `scanners` row, rejects `status==='used'`, sets `status='used', scanned_at, scanned_by` via service role, returns `attendee` (holder-first, no payment data). **This is the offline-scan contract to mirror locally.** |
| FlexPay | `src/lib/flexpay/*`, `payment_plans`, `src/lib/flexpay/ticket-adapter.ts` | Installments; tickets issued only on full payment; escrow `settlement_status` held→released. |
| Pulse | `src/lib/pulse/*`, `docs/asikko-pulse.md` | Follows + organizer updates/notifications + auto-follow (`autoFollowOrganizer`). |
| Amplify | `supabase/migrations/20260806_amplify.sql`, `src/app/(dashboard)/{dashboard,organizer}/amplify` | Affiliate earnings dashboards. |
| Email | `src/lib/email.ts` (`sendEmail`, `registrationShell`), `src/lib/orders/emails.ts` | Reminder columns exist: `transactions.reminder_{2h,12h,24h}_sent_at`. Resend; degrades gracefully without `RESEND_API_KEY`. |
| Cron | `src/app/api/cron/*` (guarded by `CRON_SECRET`) | Reuse for reminder scheduling / push fan-out. |
| Dashboard shell | `src/components/dashboard/ResponsiveLayout.tsx`, `Sidebar.tsx`, `BottomTabBar.tsx` | Mobile bottom tab bar already exists (native-ish). Settings: `UserSettingsForm.tsx`, `OrganizerSettingsForm.tsx`. |
| Design system | `src/components/ui/*`, Tailwind v4, brand `#FF3D1F` | Reuse primitives + `sonner` toasts; currency `₦{n.toLocaleString()}`. |

**Conventions to follow:** idempotent migrations (`create … if not exists`, `drop policy if exists` then `create policy`), RLS on every new table (`auth.uid()` owner + `public.is_admin()` admin), money `numeric(10,2)`, timestamps `timestamptz default now()`, never commit secrets. Branch off `main`, PR, don't push to `main` unless asked.

---

## 1. Scope & phasing (build in this order; each phase ships independently)

Each phase must define **Online** and **Offline** behaviour and ship behind graceful fallbacks (feature-detect; never break unsupported browsers, esp. iOS Safari limitations).

- **Phase 1 — Installable shell & app chrome.** Manifest, icons, service worker (app-shell + static caching), offline fallback page, install flows (smart prompt + permanent option), update prompt, network-status service + indicator. No data caching yet.
- **Phase 2 — Offline read (Local First).** IndexedDB cache layer + `LocalCacheManager`; cache tickets/QR, event details, saved/upcoming events, last-synced orders/FlexPay/Pulse/Amplify; offline indicator when serving cache. Read-local-then-network everywhere.
- **Phase 3 — Push notifications.** VAPID + Web Push, `push_subscriptions` + `notification_preferences` (categories + quiet hours), permission prompt gating, server fan-out wired to existing events (purchase/transfer/reminders/Pulse/FlexPay/Amplify/admin), email parity.
- **Phase 4 — Offline QR scanning (Organizer Mode).** Encrypted dataset download, offline validation engine, local check-in queue, multi-scanner, background sync, **conflict detection + audit log**, downloaded-events manager.
- **Phase 5 — Sync, conflict & polish.** Generic `SyncQueue` + `BackgroundSync` for all queued mutations (check-ins, transfers, acks), calendar integration, performance pass (lazy-load, image caching), update-manager refinements.

> Treat the **core services** below as the foundation. Future features consume them rather than re-implementing offline logic.

---

## 2. Core mobile services (`src/lib/mobile/`)

Reusable, framework-light TS modules. Each is feature-detected and has a no-op/fallback path.

| Service | File | Responsibility |
|---|---|---|
| Network Status | `network-status.ts` | Detect `online \| slow \| offline \| syncing \| waiting`. Uses `navigator.onLine` + `navigator.connection` (effectiveType/downlink) + heartbeat ping to a lightweight `/api/health`. Exposes a subscribe API + React hook `useNetworkStatus()`. |
| Offline Storage | `storage/db.ts` | IndexedDB wrapper (use `idb`). Stores: `tickets`, `events`, `orders`, `flexpay`, `pulse`, `prefs`, `scan_datasets`, `sync_queue`, `conflicts`. Versioned schema + migrations. |
| Local Cache Manager | `cache/local-cache.ts` | Read-through cache: `getCached(key)` → return local immediately, revalidate in background (stale-while-revalidate), write-back on fetch. TTL + `lastSynced` per record. |
| Crypto | `security/crypto.ts` | WebCrypto AES-GCM. Per-device key derived from a server-issued, per-user secret (see §7) stored in IndexedDB (non-extractable `CryptoKey`). `encryptJSON/decryptJSON`. |
| Sync Queue | `sync/queue.ts` | Durable queue of offline mutations `{ id, type, payload, createdAt, attempts, status, idempotencyKey }`. Append while offline; drain on reconnect. |
| Background Sync | `sync/background-sync.ts` | Registers SW Background Sync tag; falls back to `online` event + interval when unsupported (iOS). Drains the queue idempotently. |
| Conflict Resolution | `sync/conflicts.ts` | Detect server-vs-local divergence on sync; never discard; write to `conflicts` store + server audit log; surface to UI. |
| QR Validation Engine | `scan/validate.ts` | Pure, offline ticket validation against an encrypted local dataset (see §6). Deterministic, instant, no network. |
| Download Manager | `scan/download-manager.ts` | Download/refresh/delete encrypted event datasets; track size, lastSync, expiry. |
| Push Service | `push/push-client.ts` | Subscribe/unsubscribe, send subscription to server, manage permission UX. |
| Update Manager | `pwa/update-manager.ts` | Detect new SW (`updatefound`/`waiting`), prompt, `skipWaiting` on accept; defer during active check-in sessions. |

React glue in `src/components/mobile/` (providers + hooks): `MobileProvider`, `useNetworkStatus`, `useSyncStatus`, `useInstallPrompt`, `useOfflineData`.

---

## 3. Phase 1 — Installable shell

- **Manifest** `public/manifest.webmanifest` (or `app/manifest.ts`): name "Asikko", short_name, `display: standalone`, `theme_color #0D0D0D`/`background_color #F5F0E8`, scope `/`, `start_url /?source=pwa`, full icon set (192/512 + maskable), `shortcuts` (My Tickets, Scan, Browse). App-touch icons + iOS `apple-touch-icon` + splash via `<link>` tags in `app/layout.tsx` head.
- **Service worker**: prefer `@serwist/next` (or `next-pwa`) for App-Router-friendly SW generation; or a hand-written SW at `public/sw.js` registered from a client `ServiceWorkerRegister` component. Strategy: precache app shell + static assets; runtime caching — `NetworkFirst` for HTML/navigation with offline fallback `app/offline/page.tsx`; `StaleWhileRevalidate` for Next static/images; **never cache** authenticated API/mutation responses or Supabase auth endpoints. Respect `Cache-Control`.
- **Install flows:**
  - *Smart prompt* — capture `beforeinstallprompt`, stash the event, and show a branded install card only after an engagement threshold (multi-page visit, signed-in, purchased a ticket, or created an event). Persist "engagement score" + "dismissed/installed" in `localStorage`. iOS: show an "Add to Home Screen" instructions sheet (no `beforeinstallprompt`).
  - *Permanent option* — an "Install Asikko" item in `UserSettingsForm`, the profile menu, and the Organizer Dashboard. When `display-mode: standalone` (or installed), render **"Asikko Installed"** (disabled/checkmark).
- **Update prompt**: `UpdateManager` shows "A new version of Asikko is available — Update Now / Later". Suppress while a check-in session is active; apply critical updates ASAP.

---

## 4. Phase 2 — Offline read (Local First)

Read-local-first for all attendee surfaces. On every data load: return cached immediately (if present), revalidate from Supabase in the background, write back, and show an **offline indicator** badge when the data shown is cache-only.

Cache these (per the spec):
- **Attendee:** purchased tickets + QR images (cache the `qr_code_url` bytes too), event details, saved events, upcoming events, last-synced order history, last-synced FlexPay dashboard, last-viewed organizer pages.
- Wire into existing pages: `src/app/(dashboard)/dashboard/tickets/page.tsx`, `dashboard/orders/*`, the FlexPay widget, Pulse feed, Amplify dashboards — add a thin client layer that hydrates from IndexedDB and reconciles. Keep server components for first paint; add a client `useOfflineData(key, fetcher)` for revalidation + offline state.

**Offline/online per feature (mandatory):**
- *Orders* — online: create immediately; offline: read last-synced; creation requires connectivity (payment), so show a clear "needs internet to pay" state (do **not** fake a paid order).
- *FlexPay* — online: real-time; offline: previously-synced plans readable; payment attempts resume on reconnect.
- *Pulse* — online: new updates; offline: browse previously-synced organizers/events/notifications.
- *Amplify* — online: live earnings; offline: last-synced dashboard with an offline indicator.
- *Tickets/QR* — always available offline from cache.

---

## 5. Phase 3 — Push notifications

**DB (new idempotent migration `supabase/migrations/<date>_pwa_push.sql`):**
- `push_subscriptions(id, user_id→profiles, endpoint unique, p256dh, auth, user_agent, platform, created_at, last_seen_at)` — RLS: owner + admin.
- `notification_preferences(user_id pk→profiles, categories jsonb, quiet_hours jsonb default '{"start":"22:00","end":"07:00","tz":null}', critical_bypass bool default false, channels jsonb /* push,email */, updated_at)` — RLS: owner + admin. Default quiet hours **10pm–7am local**; critical event notifications may bypass only if the user enabled it.
- `notification_log(id, user_id, category, title, body, data jsonb, channel, status, sent_at)` — audit + dedupe.

**Server:** `web-push` with VAPID keys in env (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). A dispatcher `src/lib/notifications/dispatch.ts` (`notify(userId, category, payload)`) that checks prefs + quiet hours, fans out to push (all subscriptions) + email, logs, and prunes dead endpoints (410/404). Reuse the existing email layer for parity.

**Wire to existing events** (call `notify(...)` where these already happen):
- Attendee: ticket purchase (webhook `transactpay/route.ts`), transfer initiated/received (`api/tickets/transfer/*`), event reminders 7d/24h/2h/start (cron, reuse `reminder_*_sent_at`), Pulse organizer update / new event from followed organizer (`src/lib/pulse/*`), recommended events, price drops, almost-sold-out, FlexPay reminder/completion (`flexpay` engine/adapter), refund updates.
- Organizer: new sale, FlexPay started/completed, affiliate sale (Amplify `recordConversionAndNotify`), withdrawal approved, nearly sold out, new follower, event published.
- Admin: withdrawal/refund requests, fraud alerts, failed payment, platform errors.

**Permission UX:** never on first visit. Request only after login + meaningful engagement. Preferences UI in settings: per-category toggles + quiet hours + critical-bypass.

**Calendar integration:** after purchase, offer Add to Google/Apple/Outlook — generate an `.ics` (`src/lib/calendar/ics.ts`) + Google/Outlook template URLs containing event name, venue, date/time, `ticket_ref`, organizer, event URL. Surface on the order confirmation + ticket detail.

---

## 6. Phase 4 — Offline QR scanning (Organizer Mode)

The flagship offline feature. **Organizer Mode** = a speed-optimized, large-touch-target check-in UI (extend `scan/[eventId]`).

**Dataset download (encrypted):** new endpoint `GET /api/scan/dataset/[eventId]` — authorize organizer **or** a `scanners` row (mirror `tickets/verify`), return the event's ticket validation set: `ticket_id`, `unique_code` (or a salted hash of it for validation), `ticket_ref`, holder name, `status`, check-in status, transfer status, cancellation/refund status, a dataset `version`/`generated_at`, and event window. Client encrypts with AES-GCM (§7) and stores in IndexedDB `scan_datasets`. Each device downloads its **own** dataset and operates independently.

**Offline validation (`scan/validate.ts`)** — instant, no network. Validates: ticket exists, correct event, not cancelled, not refunded, not already checked-in *within the local dataset*, valid status. Returns holder info (never purchaser/payment).

**Local check-in + queue:** a successful offline scan marks the ticket used locally and appends a `check_in` mutation to the sync queue with an idempotency key (`device_id + ticket_id`), status **Pending Synchronization**.

**Multiple scanners + conflict resolution:** allow the local scan even if another device may have scanned the same ticket. On sync, the server (new `POST /api/scan/sync`) applies check-ins idempotently and **detects duplicates** (same ticket checked in by 2 devices / already `used`). Record every conflict in a **`check_in_conflicts` / scan audit** table (`ticket_id, event_id, device_id, scanned_at, resolution, …`) and surface a **duplicate-scan review** view to organizers + admins. Never silently discard.

**Downloaded events manager:** list datasets with event name, download date, last sync, ticket count, storage size; actions Refresh / Delete / Force Sync; auto-expire (purge) after the event ends.

**DB (migration):** `scanners` (if not already present — verify), `check_in_audit(ticket_id, event_id, scanned_by_device, scanned_at, source 'online'|'offline', sync_status, server_received_at)`, `check_in_conflicts(...)`. RLS: event organizer + scanner + admin.

---

## 7. Phase 5 — Sync, conflict, security, performance

- **Generic sync** for all queued mutations: check-ins, manual check-ins, attendance counts, ticket transfers, notification acks, FlexPay/order refreshes. Drain idempotently (server uses idempotency keys; e.g. transfers reuse the existing token/pending guards). Background Sync API when available; `online`-event + interval fallback (iOS).
- **Sync status UI** (global): `Synced | Syncing | Waiting for Internet | Offline Mode` — small persistent indicator + a detail sheet listing pending items.
- **Security:** encrypt **all** locally stored event/attendee/scan data with AES-GCM. Key management: per-user secret minted server-side on login (short-lived, rotated), wrapped into a non-extractable `CryptoKey` in IndexedDB; never store plaintext attendee/ticket/validation data. Clear local datasets on logout and on dataset expiry. Don't cache auth tokens in the SW. Validate `start_url`/scope; set `Cache-Control` appropriately.
- **Performance:** near-instant launch (precached shell), offline-first interactions, route-level lazy loading, optimized image caching (SWR for `qr_code_url` + event images), background asset updates.

---

## 8. New files (representative map)

```
public/manifest.webmanifest, public/icons/*, public/sw.js (or @serwist output)
app/offline/page.tsx
src/components/mobile/{MobileProvider,ServiceWorkerRegister,InstallPrompt,NetworkBadge,SyncStatusBadge,UpdatePrompt}.tsx
src/components/mobile/hooks/{useNetworkStatus,useSyncStatus,useInstallPrompt,useOfflineData}.ts
src/lib/mobile/network-status.ts
src/lib/mobile/storage/db.ts
src/lib/mobile/cache/local-cache.ts
src/lib/mobile/security/crypto.ts
src/lib/mobile/sync/{queue,background-sync,conflicts}.ts
src/lib/mobile/scan/{validate,download-manager}.ts
src/lib/mobile/push/push-client.ts
src/lib/mobile/pwa/update-manager.ts
src/lib/notifications/dispatch.ts
src/lib/calendar/ics.ts
src/app/api/health/route.ts
src/app/api/push/{subscribe,unsubscribe}/route.ts
src/app/api/notifications/preferences/route.ts
src/app/api/scan/dataset/[eventId]/route.ts
src/app/api/scan/sync/route.ts
src/app/(dashboard)/organizer/scan/* (Organizer Mode), downloaded-events manager
supabase/migrations/<date>_pwa_push.sql
supabase/migrations/<date>_offline_scan.sql
```

**Edit (integration points):** `app/layout.tsx` (manifest/SW/meta), `transactpay/route.ts` + `tickets/transfer/*` + flexpay + pulse + amplify dispatch calls, `UserSettingsForm.tsx`/`OrganizerSettingsForm.tsx` (install + notification prefs), `scan/[eventId]` (Organizer Mode + offline), `dashboard/tickets` + `orders` + amplify pages (offline read).

---

## 9. Graceful fallbacks (must-haves)

- **iOS Safari:** no `beforeinstallprompt` → A2HS instructions; limited/again-gated push (iOS 16.4+ standalone only) → feature-detect, hide push UI when unavailable, keep email reminders; no Background Sync → use `online`-event + interval drain; storage quotas → cap dataset size + warn.
- Any unsupported capability degrades to **online-only** behaviour for that feature; the app never breaks.

---

## 10. Acceptance criteria / verification

A module is **not complete** until both its online and offline behaviours are implemented and tested.

- **Install:** Lighthouse PWA pass; installable on Android Chrome; A2HS works on iOS; "Asikko Installed" shows when standalone.
- **Offline read:** with network throttled to offline (DevTools / Playwright `context.setOffline(true)`), tickets+QR, event details, saved/upcoming, last-synced orders/FlexPay/Pulse/Amplify all render with an offline indicator.
- **Push:** subscribe after login+engagement; a test purchase fires a push + email; quiet hours suppress non-critical; per-category toggles respected; dead endpoints pruned.
- **Offline scan:** download dataset (encrypted at rest — verify IndexedDB holds ciphertext, not plaintext); airplane-mode scans validate instantly (exists/event/cancelled/refunded/dup/status); local check-ins queue; on reconnect they sync idempotently; a duplicate scan from a 2nd device is allowed, detected on sync, and appears in the conflict audit for organizer+admin.
- **Sync status:** indicator reflects Synced/Syncing/Waiting/Offline accurately across transitions.
- **Updates:** deploying a new build shows the update prompt; not shown mid-check-in.
- **Security:** no plaintext attendee/ticket/validation data in IndexedDB/localStorage; local data cleared on logout/expiry.
- **Regression:** existing online checkout, webhook ticket issuance, `tickets/verify`, FlexPay, transfers, dashboards all unchanged when online.

Test with: `npm run dev` + Chrome DevTools (Application/Service Workers/offline), Playwright (`browser` MCP) for install/offline/scan E2E, and `tsc --noEmit` (use `--skipLibCheck` + `NODE_OPTIONS=--max-old-space-size=3584` — full typecheck is memory-heavy). Apply DB migrations to a branch/preview DB first; backfill `notification_preferences` defaults for existing users.

---

## 11. Non-negotiables (carry forward to every future feature)

1. Every new module defines **Online** *and* **Offline** behaviour before it's "done".
2. Read local first; revalidate in background; show offline indicators.
3. Offline actions enter the **sync queue** — never discarded.
4. Conflicts are **detected, logged to an audit, and surfaced** — never silently dropped.
5. All local sensitive data is **encrypted**; cleared on logout/expiry.
6. Feature-detect + graceful fallback; never break unsupported browsers.
7. Reuse the **core mobile services** in `src/lib/mobile/` — don't re-implement offline logic per page.
8. Keep data contracts identical across PWA / future native (Android/iOS/desktop/scanner) clients — the sync model + APIs are the shared foundation.
