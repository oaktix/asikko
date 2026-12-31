# Asikko — Project Guide for Claude

Asikko is a production event platform ("Africa's Event Operating System"): event discovery, ticketing, organizer & admin dashboards, a professionals marketplace, and Asikko FlexPay (installment payments). Treat it as **live** — changes affect real money and real users.

## Stack
- **Next.js (App Router)** + **React 19** + **TypeScript** (strict).
- **TailwindCSS v4** (utility classes only; no CSS modules).
- **Supabase** (Postgres + Auth + Storage) via `@supabase/ssr` and `@supabase/supabase-js`.
- **Resend** for email, **Bachs** payment gateway (bank transfer and OPay), **qrcode** for tickets.
- UI: `lucide-react` icons, `sonner` toasts, `framer-motion`, `vaul`, custom primitives in `src/components/ui/`.
- Validation: `zod`, `react-hook-form`.

## Commands
- `npm run dev` — local dev server. **Do not start long-running servers unless asked** (workspace memory is constrained).
- `npm run build` — production build (memory-heavy; prefer `node_modules/typescript/bin/tsc --noEmit` for a fast typecheck).
- `npm run lint` — ESLint. Note: `next build` does **not** gate on lint; pre-existing lint errors exist. Don't introduce new ones, but don't churn pre-existing files chasing them.

## Directory map
- `src/app/` — routes. Public pages render their own `<Navbar>`/`<Footer>` (the root layout does not). Dashboards live under `src/app/(dashboard)/{dashboard,organizer,admin,professional,scan}`.
- `src/app/api/` — route handlers (checkout, webhooks, cron, organizer, admin).
- `src/components/` — `ui/` (primitives), `events/`, `checkout/`, `dashboard/`, `organizer/`, `admin/`, `layout/`.
- `src/lib/` — `supabase/` clients, `email.ts`, `flexpay/` (payment engine).
- `supabase/migrations/` — SQL migrations. `supabase/schema.sql` is the base reference.

## Supabase access patterns (important)
- **Server components / actions:** `import { createClient } from "@/lib/supabase/server"` → `const supabase = await createClient()`. Respects the user's session + RLS.
- **Client components:** `import { createClient } from "@/lib/supabase/client"` (`"use client"` only).
- **Service role (bypasses RLS):** `import { adminSupabase } from "@/lib/supabase/admin"`, or inline `createClient(URL, SUPABASE_SECRET_KEY)`. Use **only** in trusted server contexts (webhooks, cron, admin/privileged routes). Never expose the service key to the client.
- Get the user: `const { data: { user } } = await supabase.auth.getUser()`.

## Auth & roles
- Roles live in `profiles.role` (`user | vendor | staff | admin | super_admin`). This is the **authoritative** source.
- **Never trust `user.user_metadata.role` for privilege decisions** — it can be client-set at signup. Gate on `profiles.role` (or the `public.is_admin()` SQL function in RLS).
- Organizers are `role = 'vendor'`.

## Database & migrations
- Naming: `supabase/migrations/YYYYMMDD_description.sql`.
- Make migrations **idempotent**: `create table if not exists`, `add column if not exists`, `create index if not exists`, `drop policy if exists` before `create policy`.
- **Enable RLS** on every new table. Owner policies use `auth.uid()`; admin policies use `public.is_admin()` (SECURITY DEFINER, reads `profiles.role`) — do **not** write new policies against `auth.jwt() -> user_metadata`.
- Money columns: `numeric(10,2)` (NGN). Timestamps: `timestamptz default now()`.

## Money & fees
- Platform fee config: `system_configurations` key `platform_markup` → `{ percentage, zero_fee_mode }` (default 5%).
- **All fee maths lives in `src/lib/fees.ts`** (server and displays). Bachs keeps 1.5% of the whole payment, capped at ₦2,000; `chargeFor()` grosses the price up so the 5% stays intact.
- `events.absorb_fees`: when true, both fees are deducted from the organizer payout; when false, they're added on top of the ticket price for the buyer.
- `transactions`: `amount`, `platform_fee`, `vendor_net` (organizer earnings), `status` (`pending|success|failed|refunded`). Also `processing_fee` and `provider`.
- **Organizer balance comes only from the `organizer_balance()` SQL function.** Bachs sales unlock when the event ends (or the trip departs), never earlier than the date at the time of sale (`funds_unlock_at`). Sales with no `provider` keep the old rule. Withdrawals are approved and sent by hand, with a transfer reference.

## FlexPay (installments) — `src/lib/flexpay/`
- **Engine is product-agnostic** (`engine.ts`): plans/installments/money only. Keep ticket-specific logic in `ticket-adapter.ts` (keyed off `subject_type='event_ticket'`). Future subjects (vendor bookings, venues, sponsorships, merch) reuse the engine.
- **Escrow:** installment `transactions` carry `settlement_status='held'` and are **excluded** from organizer withdrawable balance until released (`released`). Release happens on full payment OR event start; held funds surface as "Pending Installments". Normal purchases use `settlement_status='immediate'`.
- **Idempotency:** webhooks may redeliver. Installments are unique on `reference`; first-payment plan creation is unique on `payment_plans.origin_reference`. The webhook FlexPay branch must `return` (never fall through to full-payment ticket issuance).
- QR tickets are issued **only** when a plan is fully paid (`ticket_issued`). At the event start, incomplete plans expire (cancelled, money forfeited → released to organizer).

## Checkout, embeds, sponsorships, websites
- **Price only in `src/lib/checkout/quote.ts`**, and hold stock with `reserveInventory`. Never trust a client amount or `user_id`.
- **Paying:** routes save a pending transaction with `provider: "bachs"`; `/api/checkout/session` opens the Bachs checkout for any reference; `openCheckout()` shows it.
- **Webhook** (`/api/webhooks/bachs`, signed, logged in `payment_webhook_events`): return 5xx only when a retry can help, otherwise `needs_review`. A `failed` transaction can still be paid by a slow transfer. `claim_transaction_fulfillment` lets one worker fulfil a payment and lets a retry resume it. Every branch must be safe to run twice. Payment kinds are told apart by metadata (`is_flexpay`, `is_group_payment`, `is_sponsorship`, `is_site_purchase`).
- **`/pay/[reference]`** is the hosted payment page for embeds, sponsorships and websites.
- **Embeds:** `public/embed/v1.js` frames `/embed/[id]`. Middleware sets `frame-ancestors` from `event_embeds.origins`.
- **Websites:** `<name>.asikko.com` is rewritten to `/sites/<name>` in middleware. `event_sites.paid_at` is the entitlement and only the server may set it. Each published site uses one Vercel domain (Hobby allows 50; `VERCEL_DOMAIN_LIMIT=0` means no limit). `api/cron/site-expiry` takes sites offline 60 days after the event, or after `entitlement_until` when renewed.
- Pages with `data-bare-page` hide the app's tab bar and prompts.

## Email — `src/lib/email.ts`
- Send via `sendEmail(to, subject, html)`; compose layout with `registrationShell({ emoji, tagline, title, bodyHtml })`. KKo mascot footer is built in.
- **Brand voice:** warm, encouraging, premium. Never debt-collection. Wordmark: `ASI`(cream)`KK`(orange `#FF3D1F`)`O`(cream).
- Emails degrade gracefully when `RESEND_API_KEY` is absent (no throw).

## Conventions
- Server components fetch data + gate auth; client components are marked `"use client"`.
- Prefer existing `src/components/ui/` primitives. Currency: `₦{n.toLocaleString()}`.
- Use `ast-grep` for structural code search; `grep` for text.

## Secrets & safety
- All keys live in `.env.local` (gitignored). **Never commit secrets** or `run-migrations.mjs`. `.env*` is gitignored — keep it that way.
- Required env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `BACHS_SECRET_KEY`, `BACHS_WEBHOOK_SECRET`, `BACHS_API_BASE`, `CRON_SECRET`, `OTP_SECRET`, `MOBILE_KEY_SECRET`.
- Feature env: `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL` (flyer import); `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`, `NEXT_PUBLIC_SITES_ROOT_DOMAIN` (event websites).
- Web Push (PWA Phase 3, optional — everything degrades gracefully when absent): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (e.g. `mailto:hello@asikko.com`), and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (same value as `VAPID_PUBLIC_KEY`, exposed to the client for subscription). Generate a keypair with `npx web-push generate-vapid-keys`.
- Process management: never `pkill`/`killall`. Never touch ports 65534/65535/7878.

## Git
- Branch off `main`; open PRs (don't push straight to `main` unless asked).
- Commit trailer: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
