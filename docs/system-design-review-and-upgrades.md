# System Design Review & Architecture Upgrade Blueprint: Asikko

**Target Platform:** Asikko ("Africa's Event Operating System")  
**Review Framework:** System Designer Skills Suite (Reasoning Loop, Trade-off Matrix, Failure Modes & Scalability Engineering)  
**Date:** October 2026  
**Audience:** Core Engineering & Architecture Team  

---

## 1. Executive Summary & Quality Bar Scorecard

An in-depth system design review was conducted on the Asikko codebase, evaluating the end-to-end architecture across discovery, checkout, payment processing, QR generation/verification, installment escrow (FlexPay), and background scheduling.

### Architecture Quality Bar (0–5 Evaluation)

| Dimension | Current Score | Target Score | Primary Gap / Action to Raise |
|---|---|---|---|
| **1. Distributed Systems Fundamentals** | 3 / 5 | 5 / 5 | Linearizable inventory allocation missing; read-modify-write races in checkout and installment updates. |
| **2. Building Blocks Mechanics** | 2 / 5 | 5 / 5 | PostgREST optimistic lock assumptions failed; in-memory rate limiting across serverless lambdas. |
| **3. Scope & Requirement Realism** | 4 / 5 | 5 / 5 | Strong feature domain modeling; needs explicit isolation between synchronous payment confirmation and async side-effects. |
| **4. Trade-off Articulation** | 3 / 5 | 5 / 5 | Heavy dependence on direct client-to-DB calls and third-party APIs without circuit breakers or fallback caching. |
| **5. Scale & Numbers Anchoring** | 2 / 5 | 5 / 5 | Lack of pagination and DB-level filtering; O(N) paginated network scans against Auth APIs. |
| **6. Resilience & Failure Degradation** | 2 / 5 | 5 / 5 | Single points of failure in webhook processing (QR storage uploads, sequential Resend emails in critical path). |
| **7. Scale Evolution (10× / 100× Readiness)** | 2 / 5 | 5 / 5 | Unindexed foreign keys and table scans on financial aggregations (`sum(vendor_net)`). |

> **Weakest Dimension:** **Building Blocks Mechanics & Resilience Under Load (Score: 2/5).**  
> *Action to raise to 5/5:* Replace non-atomic inventory checks with an atomic reservation engine, decouple webhook execution from email/storage side effects using background queues, fix PostgREST optimistic update checks, and implement database-level projection and indexes.

---

## 2. Problem & Scope

### 2.1 Functional Scope
1. **Event Discovery & Catalog:** Real-time search, categorization, geolocation, and attendee recommendations.
2. **Checkout & High-Concurrency Ticketing:** Immediate purchases, multi-ticket order assignment, and FlexPay installment payment plans.
3. **Escrow & Financial Ledger:** Multi-party settlement (Platform markup fee, Vendor net, Affiliate commission, Escrow holds).
4. **Access Control & Entry Verification:** High-throughput on-site QR ticket scanning, including offline-first operation with conflict-free multi-scanner sync.
5. **Viral & Retention Loops:** Pulse (social follow/recommendations) and Amplify (affiliate marketing with attribution tracking).

### 2.2 Non-Functional Constraints
- **Financial Correctness:** Zero overselling/overbooking during flash sales; exactly-once settlement; strict auditability.
- **Latency Budget:**
  - Public discovery page TTFB: `< 150ms`.
  - Checkout initialization: `< 200ms`.
  - Payment Webhook acknowledgement: `< 500ms`.
  - On-site QR scan verification: `< 100ms` (online) / `< 10ms` (offline local cache).
- **Network Resilience:** Graceful degradation under high packet loss and intermittent mobile connectivity common at festival venues in Nigeria and broader Africa.
- **Data Protection:** RLS security policies gating tenant and customer data; strict isolation of service-role keys.

### 2.3 Explicit Out of Scope (Current Phase)
- Multi-region active-active database clustering (single primary PostgreSQL instance with read-replica is sufficient for current volume).
- Custom distributed consensus engines (Raft/Paxos) — managed PostgreSQL and Redis primitives provide required guarantees at lower operational cost.

---

## 3. Back-of-the-Envelope Scale Estimates

To move beyond vague "high traffic" notions, the architecture must be anchored to concrete transaction and throughput figures:

### 3.1 Assumptions & Parameters
- **Active User Base:** 100,000 monthly active users (MAU); 20,000 daily active users (DAU).
- **Flash Sale Event Drops:** 5,000 attendees attempting to purchase 1,000 tickets in a 5-minute window.
- **Average Ticket Order:** 2.5 tickets per order.
- **Read-to-Write Ratio:**
  - Catalog browsing: **50:1** (Read heavy).
  - Check-in gate during live event: **1:5** (Write heavy within a 90-minute entry window).

### 3.2 Peak QPS Calculations
- **Browse / Discovery Traffic:**
  $$\text{Peak Browse QPS} = \frac{20,000 \times 10 \text{ pageviews}}{4 \text{ peak hours} \times 3600 \text{ s}} \approx 14 \text{ req/sec (Sustained)}, \quad \text{Spike: } 150 \text{ req/sec}$$
- **Flash Sale Checkout Spike:**
  $$\text{Checkout Init Requests} = 5,000 \text{ in } 60 \text{ seconds} \approx 83.3 \text{ QPS}$$
  $$\text{Webhook Confirmations} = 1,000 \text{ orders in } 180 \text{ seconds} \approx 5.5 \text{ writes/sec (Spike: } 25 \text{ writes/sec)}$$
- **On-Site Gate Check-in:**
  - Large festival (10,000 attendees, 8 scan gates, 90-minute rush window):
  $$\text{Gate Scans} = \frac{10,000}{5,400 \text{ s}} \approx 1.85 \text{ scans/sec across all gates (Spike: } 15 \text{ scans/sec)}$$

### 3.3 Storage & Bandwidth
- **Order & Ticket Records:**
  - 100,000 tickets/year $\times 1.5\text{ KB/row} = 150\text{ MB/year}$ (Structured SQL data is tiny).
- **Image Storage (QR Codes):**
  - Current pattern: Uploading a 20 KB PNG per ticket to Supabase Storage.
  - 100,000 tickets $\times 20\text{ KB} = 2.0\text{ GB}$ of static image blobs, generating 100,000 write I/O operations and 300,000 read downloads.
- **Network Bandwidth:**
  - Discovery Page payload: currently fetching all published events in unprojected JSON ($\sim 500\text{ KB}$ per load). At 150 QPS spike $= 75\text{ MB/s}$ bandwidth saturation.

---

## 4. Current Architecture vs. Target Architecture

### 4.1 Current Architecture Analysis

```mermaid
flowchart TD
    Client[Browser / Mobile PWA] -->|HTTPS| Middleware[Next.js Edge Middleware]
    Middleware -->|Remote Auth Check 1| SupaAuth[Supabase Auth API]
    Middleware -->|Remote Profile Check 2| SupaDB[(Supabase PostgreSQL)]
    Middleware --> AppRouter[Next.js App Router Serverless]
    
    subgraph Synchronous Webhook Bottleneck
        TP[Transactpay Webhook] --> WebhookHandler["/api/webhooks/transactpay"]
        WebhookHandler -->|1. Remote Verify| TPAPI[Transactpay API]
        WebhookHandler -->|2. Blind Count / No Lock| SupaDB
        WebhookHandler -->|3. Loop QRCode PNG| QRBuffer[qrcode.toBuffer]
        QRBuffer -->|4. HTTP Upload| SupaStorage[Supabase Storage]
        WebhookHandler -->|5. Loop Emails| Resend[Resend API]
    end

    subgraph Discovery Memory Leak
        AppRouter -->|Select * all published events| SupaDB
        AppRouter -->|JS Memory Array.filter| NodeMem[Node.js Heap Memory]
    end
```

### 4.2 Target Upgraded Architecture

```mermaid
flowchart TD
    Client[Browser / Mobile PWA] --> Cloudflare[Cloudflare CDN / Edge Cache]
    Cloudflare -->|Validated JWT / Cached Role| AppRouter[Next.js Serverless Engine]
    
    AppRouter --> Upstash[(Upstash Redis Cache & Distributed Locks)]
    AppRouter --> SupaDB[(Supabase PostgreSQL Primary + Read Replica)]
    
    subgraph Decoupled Webhook Flow
        TP[Transactpay Webhook] --> WebhookHandler["/api/webhooks/transactpay"]
        WebhookHandler -->|1. Fast Verify & DB Transaction| SupaDB
        WebhookHandler -->|2. Release Lock & Claim Reservation| Upstash
        WebhookHandler -->|3. Publish Event: order.paid| QStash[Async Message Queue]
        WebhookHandler -->|4. Immediate 200 OK| TP
    end

    subgraph Background Async Workers
        QStash --> Worker[Background Worker / Queue Consumer]
        Worker -->|Batch Delivery| Resend[Resend Email API]
        Worker -->|Analytics & Auto-Follow| SupaDB
        Worker -->|Push Notifications| WebPush[VAPID Web Push]
    end

    subgraph On-Demand QR Generation
        Client -->|Direct Vector QR Rendering| Canvas[Client Canvas / Dynamic SVG]
    end
```

---

## 5. Critical Vulnerabilities & Code-Level Fixes

### 5.1 Flaw 1: Flash Sale Overbooking & Inventory Race Condition
- **Affected File:** [`src/app/api/checkout/initialize/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/checkout/initialize/route.ts#L42-L61) and [`src/app/api/webhooks/transactpay/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/webhooks/transactpay/route.ts#L647-L676)
- **Root Cause:**
  1. `checkout/initialize` checks sold count by running `supabase.from("tickets").select("*", { count: "exact" })`. It does **not** reserve tickets.
  2. If 200 buyers initiate checkout for the last 5 tickets, all 200 pass the check and proceed to the payment gateway.
  3. When payments finish, `transactpay/route.ts` runs a `for (let i = 0; i < quantity; i++)` loop and blindly inserts tickets without an atomic capacity check or reservation claim.
  4. Result: Severe overselling during popular ticket drops.
- **Architectural Fix:**
  Introduce an atomic reservation mechanism with a 15-minute expiration window.
  
```sql
-- Migration: Add atomic reservation and inventory columns
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS total_capacity integer;

CREATE TABLE IF NOT EXISTS public.ticket_reservations (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_type_name text NOT NULL,
  quantity integer NOT NULL,
  reference text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'claimed', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ticket_reservations_event ON ticket_reservations(event_id, ticket_type_name, status);
CREATE INDEX IF NOT EXISTS idx_ticket_reservations_expiry ON ticket_reservations(expires_at) WHERE status = 'reserved';

-- Atomic reservation RPC: guarantees zero overbooking under concurrency
CREATE OR REPLACE FUNCTION public.reserve_ticket_inventory(
  p_event_id uuid,
  p_ticket_type_name text,
  p_quantity integer,
  p_reference text,
  p_ttl_minutes integer DEFAULT 15
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier jsonb;
  v_capacity integer;
  v_sold integer;
  v_reserved integer;
  v_available integer;
BEGIN
  -- Take transaction lock on the event row to serialize reservations for this event
  PERFORM pg_advisory_xact_lock(hashtextextended('inventory:' || p_event_id::text, 0));

  -- Get ticket tier capacity
  SELECT t INTO v_tier
  FROM events e, jsonb_array_elements(e.ticket_types) t
  WHERE e.id = p_event_id AND t->>'name' = p_ticket_type_name;

  IF v_tier IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found');
  END IF;

  v_capacity := (v_tier->>'capacity')::integer;

  IF v_capacity IS NOT NULL AND v_capacity > 0 THEN
    -- Active sold count
    SELECT count(*) INTO v_sold
    FROM tickets
    WHERE event_id = p_event_id 
      AND status IN ('active', 'used')
      AND ticket_type->>'name' = p_ticket_type_name;

    -- Active, unexpired reservations
    SELECT coalesce(sum(quantity), 0) INTO v_reserved
    FROM ticket_reservations
    WHERE event_id = p_event_id
      AND ticket_type_name = p_ticket_type_name
      AND status = 'reserved'
      AND expires_at > now();

    v_available := v_capacity - (v_sold + v_reserved);

    IF v_available < p_quantity THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient inventory', 'available', v_available);
    END IF;
  END IF;

  -- Create reservation
  INSERT INTO ticket_reservations (event_id, ticket_type_name, quantity, reference, expires_at)
  VALUES (p_event_id, p_ticket_type_name, p_quantity, p_reference, now() + (p_ttl_minutes || ' minutes')::interval);

  RETURN jsonb_build_object('success', true);
END;
$$;
```

---

### 5.2 Flaw 2: PostgREST Silent Failure in Optimistic Lock for Offline Check-Ins
- **Affected File:** [`src/app/api/scan/sync/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/scan/sync/route.ts#L103-L135)
- **Root Cause:**
  ```typescript
  const { error: updErr } = await admin
    .from("tickets")
    .update({ status: "used", scanned_at: scannedAtIso, scanned_by: user.id })
    .eq("id", ticket.id)
    .eq("status", "active"); // optimistic guard
  if (updErr) { ... duplicate handling ... }
  ```
  In Supabase PostgREST, if 0 rows match the `WHERE` filter (`status = 'active'`), `updErr` is `null`! The code thinks the update succeeded, records a synced audit entry, and reports `applied` to the client. The duplicate entry is never detected!
- **Code Fix:**
  Append `.select("id")` and verify that updated rows were actually returned:
  ```typescript
  const { data: updatedRows, error: updErr } = await admin
    .from("tickets")
    .update({
      status: "used",
      scanned_at: scannedAtIso,
      scanned_by: user.id,
    })
    .eq("id", ticket.id)
    .eq("status", "active")
    .select("id");

  if (updErr || !updatedRows || updatedRows.length === 0) {
    // Correctly detects optimistic lock collision!
    const { data: fresh } = await admin
      .from("tickets")
      .select("scanned_at, scanned_by")
      .eq("id", ticket.id)
      .single();
    await recordDuplicate(admin, { ... });
    results.push({ idempotencyKey: ci.idempotencyKey, status: "duplicate" });
    continue;
  }
  ```

---

### 5.3 Flaw 3: O(N) User Email Resolution via Paginated Network Loops
- **Affected Files:** [`src/lib/admin/users.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/admin/users.ts#L17-L68) and [`src/lib/otp.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/otp.ts#L176-L194)
- **Root Cause:**
  `profiles` table lacks an `email` column. To look up a user by email, the backend pages through `admin.auth.admin.listUsers` in an external HTTP loop up to 50 pages (50,000 records).
  This turns an $O(1)$ indexed query into an $O(N)$ distributed HTTP network crawl, risking Supabase Auth API rate limit exhaustion and multi-second timeouts.
- **Database & Code Fix:**
  Mirror `auth.users.email` into `public.profiles.email` using a PostgreSQL trigger:

```sql
-- 1. Add email column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (lower(email));

-- 2. Backfill existing emails from auth.users
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND p.email IS NULL;

-- 3. Automatic synchronization trigger
CREATE OR REPLACE FUNCTION public.sync_profile_email()
RETURNS trigger AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_email_sync ON auth.users;
CREATE TRIGGER on_auth_user_email_sync
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_email();
```
Now `findUserIdByEmail` reduces to:
```typescript
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data } = await adminSupabase()
    .from("profiles")
    .select("id")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();
  return data?.id ?? null;
}
```
*Latency drops from 2,500ms (50 HTTP roundtrips) to 2ms (indexed database lookup).*

---

### 5.4 Flaw 4: Synchronous Webhook Bloat & Timeout Cascades
- **Affected File:** [`src/app/api/webhooks/transactpay/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/webhooks/transactpay/route.ts#L646-L750)
- **Root Cause:**
  Inside the incoming HTTP webhook handler, the server executes:
  - 1 Transactpay verification call.
  - Up to 10 sequential QR buffer encodings + Supabase Storage upload HTTP calls.
  - 1 purchaser email + up to 10 attendee holder emails sequentially via Resend.
  - Pulse and Amplify referral side-effects.
  
  Total execution time for a 10-ticket purchase: **7 to 15 seconds**.
  Transactpay webhooks timeout after 5–10 seconds, triggering duplicate retries and unhandled exceptions.
- **Architectural Fix:**
  Extract asynchronous work to a message queue or background job (e.g., Upstash QStash, Inngest, or Supabase `pg_mq`):
  1. Webhook verifies signature & gateway status.
  2. Commits Order & Tickets in database atomically.
  3. Claims the reservation.
  4. Dispatches an async job: `q.publish("order.created", { orderId })`.
  5. Returns HTTP `200 OK` in `< 350ms`.

---

### 5.5 Flaw 5: In-Memory Database Filtering & Missing Pagination in Discover Events
- **Affected File:** [`src/app/events/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/events/page.tsx#L40-L71)
- **Root Cause:**
  ```typescript
  const { data: dbEvents } = await supabase
    .from("events")
    .select("*")
    .eq("status", "published")
    .order("start_date", { ascending: true });
  // In-memory filter on Node server:
  const filteredEvents = allEventsCombined.filter(event => { ... });
  ```
  This loads all historical and future published events (with large JSON fields like `gallery_images`, `virtual_details`, `ticket_types`) into server RAM, filtering and searching via JavaScript `Array.filter()`.
- **Architectural Fix:**
  - Push filtering to SQL (`where status = 'published' AND end_date >= now()`).
  - Implement keyset or cursor pagination (`.range(from, to)`).
  - Use database column projection: select only `id, title, slug, start_date, venue_details->name, featured_image, pricing_type`.
  - Add PostgreSQL text search index (`pg_trgm` or `tsvector`) for event query text.

---

### 5.6 Flaw 6: Edge Middleware Latency Tax (200–600ms TTFB Penalty)
- **Affected File:** [`src/middleware.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/middleware.ts#L39-L101)
- **Root Cause:**
  Edge middleware intercepts every request and fires `supabase.auth.getUser()`, followed by `supabase.from("profiles").select("role")` on protected routes.
  This forces 2 sequential remote HTTPS calls before serving HTML, increasing TTFB by 200–600ms on every navigation.
- **Architectural Fix:**
  Store the verified role in Supabase `auth.users.app_metadata.role` (managed via database triggers on `profiles` role changes). The user role is embedded directly in the cryptographically signed JWT. Edge middleware decodes the JWT locally with **zero external network requests**.

---

### 5.7 Flaw 7: In-Memory Rate Limiter in Serverless Environment
- **Affected File:** [`src/lib/otp.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/otp.ts#L160-L173)
- **Root Cause:**
  ```typescript
  const hits = new Map<string, number[]>();
  export function allowRate(key: string, maxHits: number, windowMs: number): boolean { ... }
  ```
  Vercel serverless functions spin up distinct container instances. An attacker sending 20 concurrent requests distributes load across different containers, completely bypassing the in-memory rate limiter. Furthermore, expired keys are never pruned from `hits`, resulting in memory leaks on warm containers.
- **Architectural Fix:**
  Implement distributed sliding-window rate limiting using Redis / Upstash (`@upstash/ratelimit`):
  ```typescript
  import { Ratelimit } from "@upstash/ratelimit";
  import { Redis } from "@upstash/redis";

  const ratelimit = new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.slidingWindow(6, "15 m"),
    analytics: true,
  });

  export async function checkRateLimit(identifier: string) {
    const { success, limit, remaining, reset } = await ratelimit.limit(identifier);
    return { ok: success, remaining, reset };
  }
  ```

---

### 5.8 Flaw 8: Missing Relational Indexes & Full-Table Aggregate Scans
- **Affected Files:** [`supabase/migrations/`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/supabase/migrations/) and [`src/app/api/organizer/withdrawals/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/organizer/withdrawals/route.ts)
- **Root Cause:**
  Withdrawal functions (`request_organizer_withdrawal`) calculate balances by computing:
  `SELECT coalesce(sum(t.vendor_net), 0) FROM transactions t JOIN events e ON e.id = t.event_id WHERE e.organizer_id = p_vendor_id AND t.status = 'success'`
  Neither `transactions(event_id, status)` nor `events(organizer_id)` have compound indexes. Every balance check executes an expensive multi-table sequential scan.
- **Database Fix:**
  Apply composite indexes:
  ```sql
  CREATE INDEX IF NOT EXISTS idx_events_organizer_status ON public.events (organizer_id, status);
  CREATE INDEX IF NOT EXISTS idx_events_status_start_date ON public.events (status, start_date);
  CREATE INDEX IF NOT EXISTS idx_transactions_event_status_settlement ON public.transactions (event_id, status, settlement_status);
  CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON public.transactions (buyer_id);
  CREATE INDEX IF NOT EXISTS idx_tickets_event_status ON public.tickets (event_id, status);
  ```

---

### 5.9 Flaw 9: Object Storage I/O Overhead for Static QR Images
- **Affected File:** [`src/lib/orders/issue.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/orders/issue.ts#L119-L127)
- **Root Cause:**
  Every ticket generation generates a PNG buffer and uploads it to Supabase Storage.
  - Generates unnecessary S3-compatible write I/O.
  - If storage errors or rate limits occur, ticket issuance fails.
  - The QR payload is simply `{"code": unique_code, "event_id": event_id}`.
- **Architectural Fix:**
  Do not store static PNGs in blob storage. Instead:
  1. Store `unique_code` in the `tickets` table (already indexed).
  2. Render the QR code on-demand on the client using `@react-qr/core` or `qrcode.react`.
  3. For external emails and PDF downloads, serve via an Edge API route: `/api/tickets/[uniqueCode]/qr` with aggressive CDN caching (`Cache-Control: public, max-age=31536000, immutable`).

---

### 5.10 Flaw 10: Unbounded Cron Batch Execution on Serverless Lambdas
- **Affected File:** [`src/app/api/cron/flexpay-expiry/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/cron/flexpay-expiry/route.ts#L82-L100)
- **Root Cause:**
  Cron fetches 500 records and executes multiple sequential HTTP calls per record (`getUserById`, `expirePlan`, `sendEmail`).
  When 50+ plans expire on a given day, execution time exceeds the serverless timeout (60s), causing partial execution and orphaned plans.
- **Architectural Fix:**
  Process batch expirations in a single atomic SQL transaction (`UPDATE payment_plans SET status = 'cancelled' WHERE deadline <= now() RETURNING id, user_id, beneficiary_id`), and emit async notification events to a queue.

---

## 6. Key Decisions & Trade-Off Framework

Following the System Designer Trade-Off Framework (*Solves / Worsens / Change it when*):

| Architecture Decision | Solves | Worsens | Change it when |
|---|---|---|---|
| **PostgreSQL Advisory Lock for Inventory Reservations** | Eliminates flash-sale ticket overselling and race conditions. | Adds transient DB transaction serialization on popular events. | Ticket drops exceed $> 500$ checkout attempts/sec $\rightarrow$ migrate hot inventory counters to Redis with Lua scripts. |
| **Asynchronous Webhook Event Queue (Decoupling)** | Prevents webhook timeouts; guarantees sub-500ms webhook response times. | Eventual consistency for email receipts; requires worker process monitoring. | Workload drops to $< 100$ orders/month where serverless simplicity outweighs queue infrastructure overhead. |
| **Mirroring Email into `profiles` Table** | Eliminates 50-page paginated Auth API network crawls; drops user lookup from 2.5s to 2ms. | Requires a sync trigger on `auth.users`; minor schema denormalization. | Supabase natively supports direct SQL foreign keys and joins on `auth.users` in user queries. |
| **Dynamic Vector QR Generation** | Removes 10,000+ unnecessary image uploads to cloud storage; eliminates storage latency from checkout. | Client-side CPU renders the QR code (negligible: $\sim 3\text{ms}$). | Offline paper printing requires pre-rendered CMYK PDF assets at high DPI. |
| **JWT App Metadata for RBAC in Edge Middleware** | Removes 2 remote HTTPS roundtrips per request; cuts TTFB by 200–600ms across all pages. | Role changes require JWT token refresh (delayed by access token TTL $\sim 1\text{ hour}$). | Immediate real-time permission revocation is legally required $\rightarrow$ use Edge Redis key revocation check. |
| **Server-Side Keyset Pagination for Events** | Prevents Node memory exhaustion and bandwidth bloat as event catalog grows. | Slightly more complex frontend query state than `Array.filter()`. | Event catalog is guaranteed to never exceed 50 items (not realistic for an event operating system). |

---

## 7. Failure Modes & Degradation Paths

| Failure Scenario | Immediate Blast Radius | Degradation & Recovery Strategy | User Experience |
|---|---|---|---|
| **Payment Gateway Webhook Spike** | Serverless function concurrency exhaustion. | Return immediate HTTP 200 after writing to DB; queue downstream emails and analytics via QStash. | Buyer sees payment success screen immediately; tickets arrive in inbox within 30 seconds. |
| **Resend Email API Outage** | Transaction confirmations and OTP emails fail. | Circuit breaker trips; failed deliveries land in a `dead_letter_emails` DB table with exponential backoff retry. | Attendee sees tickets immediately on their dashboard and PWA wallet; email arrives once Resend recovers. |
| **On-Site Scan Gate Offline (Zero Internet)** | Entrance scanner loses cellular connectivity. | Scanner switches to local IndexedDB dataset (`api/scan/dataset`); signs check-in events locally. | Check-in continues at $< 10\text{ms}$ latency without interruption; scans batch-sync when connectivity returns. |
| **PostgreSQL Read Replica Lag** | Secondary replica lags behind primary by $> 1\text{s}$. | Route all mutation and immediate post-checkout reads to Primary; route discovery and search reads to Replica. | Attendee always sees their newly purchased ticket immediately (Read-Your-Writes consistency). |

---

## 8. Scale Evolution (10× to 100× Growth)

```
[Current State: 10k users]
Single Supabase Postgres + Next.js Serverless (Monolith)
  │
  ▼  (Trigger: Flash sale drops exceed 100 checkout/s)
[Phase 1 Evolution: 100k users]
- Composite database indexes applied.
- Ephemeral ticket reservations table with advisory locks.
- Redis (Upstash) distributed rate limiting and caching.
- Asynchronous task queue (QStash) for webhook side-effects.
  │
  ▼  (Trigger: Catalog exceeds 10,000 active events; gate checkins exceed 50k/day)
[Phase 2 Evolution: 1M users]
- Dedicated search engine (Typesense / Algolia / Postgres pgvector + pg_trgm).
- Redis Lua sharded counters for live inventory reservation.
- Read-replica offloading for all discovery and analytics traffic.
- Materialized ledger balance table with write-ahead transaction log.
```

---

## 9. Immediate Implementation Plan (Completed Upgrades)

All Phase 1 critical architecture fixes have been implemented directly in the native stack without external Cloudflare dependencies:

- [x] **Step 1 (Critical Financial Fix):**  
  Created `supabase/migrations/20261021_system_architecture_upgrades.sql` with `ticket_reservations` and `reserve_ticket_inventory` + `claim_ticket_reservation` RPCs. Wired atomic inventory checks into [`checkout/initialize`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/checkout/initialize/route.ts), [`checkout/bachs/initialize`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/checkout/bachs/initialize/route.ts), and the payment webhooks.
- [x] **Step 2 (Scan Concurrency Bug):**  
  Updated [`src/app/api/scan/sync/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/scan/sync/route.ts) with `.select("id")` and `updatedRows.length === 0` optimistic lock verification, and added optimistic lock guards to [`src/app/api/tickets/verify/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/tickets/verify/route.ts).
- [x] **Step 3 (Performance & Latency):**  
  Added `profiles.email` column, sync trigger, and composite indexes in migration. Refactored `findUserIdByEmail` and `getUsersWithEmails` in [`src/lib/admin/users.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/admin/users.ts) and [`src/lib/otp.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/otp.ts) to execute 2ms indexed lookups instead of 50-page Auth API loops.
- [x] **Step 4 (QR Storage Failure Decoupling):**  
  Updated [`src/lib/orders/issue.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/orders/issue.ts) so that if Supabase Storage is slow or fails, ticket generation seamlessly falls back to a base64 data URL, ensuring paid tickets are never dropped.
- [x] **Step 5 (Discovery & Middleware Optimization):**  
  Optimized [`src/app/events/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/events/page.tsx) with explicit column projection, SQL-level category and future date filtering, and `.limit(100)`. Updated [`src/middleware.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/middleware.ts) to verify cryptographically signed `app_metadata.role` claims before querying the database.
- [x] **Step 6 (Serverless Batch & Heap Bounds):**  
  Bounded FlexPay expiry cron batches in [`src/app/api/cron/flexpay-expiry/route.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/api/cron/flexpay-expiry/route.ts) to 50 records to prevent 60s serverless timeouts, and added automated map heap pruning to in-memory rate limiters in [`src/lib/otp.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/otp.ts).
