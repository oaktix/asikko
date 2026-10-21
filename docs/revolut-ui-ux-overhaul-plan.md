# Asikko UI/UX Overhaul Blueprint: Revolut + GSAP + Lenis + React Bits

> **Document Status:** Active Master Plan & Task List (Public Pages + Dashboards + Motion Engine)  
> **Design Skill References:**  
> - Revolut System: `skills/awesome design-md/revolut/DESIGN.md`  
> - Motion & Timelines: `skills/gsap/SKILL.md`  
> - Smooth Inertia Scrolling: `skills/lenis/SKILL.md`  
> - Creative Micro-Interactions: `skills/react-bits/SKILL.md`  
> - Asikko Brand Identity: `docs/asikko-brand-identity.html` & `CLAUDE.md`  
>  
> **Goal:** Complete end-to-end UI/UX overhaul of the Asikko platform (public landing, discovery, event details, checkout, and all 5 dashboard workspaces) using Revolut's high-contrast editorial fintech design language, backed by silky Lenis smooth scroll, GSAP timeline choreography, and React Bits micro-interactions (Spotlight Cards, Shimmer Badges, Magnetic Buttons, and Rolling Financial Counters), while strictly preserving Asikko's distinctive brand identity (Flame Orange `#FF3D1F`, Panda Ivory `#F5F0E8`, Panda Black `#000000`, Bamboo Green `#3D6B4A`, Gold `#F0C040`).

---

## 1. Unified Design & Motion Stack

```mermaid
graph TD
    subgraph Revolut Visual Aesthetics
        A[Two-Mode Alternating Bands: Black & White]
        B[Display & Financial Typography: Tight lineHeight 1.0]
        C[Strictly Pill Controls: rounded-full on all buttons & chips]
        D[Zero Drop-Shadow Slop: Surface Luminance Shifts & 1px Hairlines]
    end

    subgraph Motion & Interaction Engine
        L[Lenis: 60fps Momentum Scroll & Modal Locking]
        G[GSAP: Ticker Sync, Staggered Reveals & Magnetic Buttons]
        R[React Bits: Spotlight Cards, Shimmer Badges & Rolling Numbers]
    end

    subgraph Asikko Application Surfaces
        P1[Public Landing: Editorial Hero Bands & Spotlight Event Cards]
        P2[Events Catalog: Lenis Smooth Rail & Shimmer Category Badges]
        D1[Dashboard Shell: 64px Pill Nav & Hairline Sidebar]
        D2[Organizer Financials: Rolling GMV Counters & #16181A Stat Cards]
        D3[Attendee Wallet: Digital Pass Cards with Spotlight Hover]
    end

    A & B & C & D --> P1 & P2 & D1 & D2 & D3
    L & G & R --> P1 & P2 & D1 & D2 & D3
```

---

## 2. Integrated Interaction Architecture

### A. Lenis Smooth Scroll (`skills/lenis`)
- Standardizes momentum and scroll inertia across desktop trackpads, mouse wheels, and mobile viewports.
- Integrates lockstep with the GSAP ticker (`lenis.on("scroll", ScrollTrigger.update)`).
- Protects sticky navigation headers and respects nested modal scrolling via `data-lenis-prevent`.

### B. GSAP Timelines & Micro-Interactions (`skills/gsap`)
- **`gsap.context()` in React:** Automatic cleanup preventing SSR memory leaks and duplicate animation instances.
- **Magnetic Pill Buttons:** Physics-driven magnetic cursor tracking on primary hero and checkout buttons (`MagneticButton`).
- **Animated Number Counter:** Eased count-up transitions for financial balances (`₦{amount}`) and ticket sales on dashboards (`power2.out`).
- **Editorial Headline Stagger:** Subtle 40ms stagger on letter/word entry for hero display headlines.

### C. React Bits Lighting & Glass Physics (`skills/react-bits`)
- **Spotlight Cards (`SpotlightCard`):** Subtle dynamic radial gradient tracking cursor/touch (`spotlightColor: "rgba(255, 61, 31, 0.12)"` on dark cards; `"rgba(0, 0, 0, 0.04)"` on light cards).
- **Shimmer Badges (`ShimmerBadge`):** Soft traveling metallic lightbeam for Early Bird tickets, FlexPay "30% Upfront" chips, and Live event indicators.
- **Rolling Number (`RollingNumber`):** Tabular numeral ticker for live ticket counts and order totals.

---

## 3. Active Master Task List

> **For any agent picking up this work:**  
> Update this checklist immediately upon completing any item. Every task includes exact target files and acceptance criteria.

### Phase 1: Foundation, Motion Engine & Primitives
- [x] **1.1 Design Tokens & Tailwind Keyframes:**  
  Updated [`tailwind.config.mjs`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/tailwind.config.mjs) and [`src/app/globals.css`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/globals.css) with:
  - Revolut radii (`rounded-[20px]`, `rounded-[28px]`, `rounded-full`).
  - Display line-heights (`1.0`, `1.05`), negative tracking (`-0.035em`), and surface elevation (`#16181A`).
  - React Bits keyframes: `shimmer`, `gradient`, `spotlight`.
- [x] **1.2 Lenis Smooth Scroll Provider:**  
  Created [`src/components/providers/SmoothScrollProvider.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/providers/SmoothScrollProvider.tsx) with requestAnimationFrame ticker, modal pause/resume API, and `data-lenis-prevent` rules; mounted in root [`layout.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/layout.tsx).
- [x] **1.3 GSAP Ticker & Hook Library:**  
  Created [`src/lib/motion/gsap.ts`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/lib/motion/gsap.ts) with `useGsapContext()`, magnetic physics helpers (`applyMagneticPull`, `resetMagneticPull`), and motion reduction checks.
- [x] **1.4 Revolut Pill Button with Magnetic Hover:**  
  Overhauled [`src/components/ui/Button.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/ui/Button.tsx) to strictly enforce Revolut pill geometry (`rounded-full`), tactile press physics (`active:scale-[0.98]`), and optional GSAP magnetic cursor pull (`magnetic={true}`).
- [x] **1.5 React Bits Spotlight Card:**  
  Created [`src/components/ui/SpotlightCard.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/ui/SpotlightCard.tsx) implementing cursor-following radial spotlight for event cards, tier cards, and dashboard tiles.
- [x] **1.6 React Bits Shimmer Badge & Rolling Number:**  
  Created [`src/components/ui/ShimmerBadge.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/ui/ShimmerBadge.tsx) and [`src/components/ui/RollingNumber.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/ui/RollingNumber.tsx) for live counters, early bird tags, and FlexPay callouts.
- [x] **1.7 Stat Card Primitive:**  
  Created [`src/components/ui/StatCard.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/ui/StatCard.tsx) following Revolut financial card specs (surface `#16181A` on dark, hairline border, GSAP count-up number).

### Phase 2: Global Shell (Header & Footer)
- [x] **2.1 Global Navbar:**  
  Refactored [`src/components/layout/Navbar.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/layout/Navbar.tsx) into a sleek 64px floating/sticky pill bar with hairline border (`border-white/10` / `border-black/0.08`), Inter 600 typography, and white-pill primary CTA on dark canvas.
- [x] **2.2 Global Footer:**  
  Refactored [`src/components/layout/Footer.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/layout/Footer.tsx) to a stark black full-bleed band (`#000000`) with multi-column editorial link directory, subtle hairline divider, and Asikko wordmark stamp.

### Phase 3: Public Landing Page Transformation
- [x] **3.1 Band 1 (Stark Black Hero):**  
  [`src/app/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/page.tsx) with 88px–120px padding, GSAP/React Bits ShimmerBadge, flagship display headline ("Live events, elevated." with flame `#FF3D1F` accent), floating translucent search dock, and crisp white-pill CTA (`bg-white text-black rounded-full`).
- [x] **3.2 Band 2 (Panda Ivory Catalogue):**  
  Panda Ivory canvas (`#F5F0E8`) with hairline cards (`border-black/[0.08] rounded-[20px]`), FlexPay installment banner, curated category rail, and trending events carousel.
- [x] **3.3 Band 3 (Dark Elevated Storytelling - FlexPay & Amplify):**  
  `#000000` band with `#16181A` elevated `SpotlightCard` grid for Group Orders, Ticket Transfers, and FlexPay Chip-In, plus Asikko Amplify affiliate campaign grid with pill buttons.
- [x] **3.4 Band 4 (Cream Marketplace Band):**  
  Verified event professionals showcase and organizer value proposition with financial stat metric blocks (`0% Setup fees`, `24h Payout velocity`, `QR check-in`).
- [x] **3.5 Band 5 (High-Impact Community Closing Band):**  
  Past events archive with monochrome-to-color hover transition and full integration with Revolut stark black footer.

### Phase 4: Event Cards & Discovery Page
- [x] **4.1 Event Cards & Carousel:**  
  Overhauled [`src/components/events/LatestEventsCarousel.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/events/LatestEventsCarousel.tsx) with Revolut `rounded-[20px]` card geometry, 1px hairlines (`border-black/[0.08]`), zero muddy shadows, and rounded-full pill buttons.
- [x] **4.2 Discover Events Page:**  
  Overhauled [`src/app/events/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/events/page.tsx) with Revolut pitch-black `#000000` canvas, pill-dock filter bar, scrollable category rail, and high-contrast 3-up `SpotlightCard` grid with FlexPay badges.
- [x] **4.3 Event Details Page:**  
  Overhauled [`src/app/events/[slug]/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/events/[slug]/page.tsx) and [`src/components/events/EventDetailsClient.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/events/EventDetailsClient.tsx) with stark dark canvas, elevated `#16181A` ticket tier cards, pill action buttons, sticky event log sidebar, and `data-lenis-prevent` on modal dialogs.

### Phase 5: Dashboard Shell Architecture
- [x] **5.1 Responsive Dashboard Shell:**  
  Overhauled [`src/components/dashboard/ResponsiveLayout.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/ResponsiveLayout.tsx) — stripped ambient radial glow spheres, enforced crisp `#000000` canvas, added `data-lenis-prevent` to scroll container, and implemented 1px hairline boundaries.
- [x] **5.2 Dashboard Sidebar:**  
  Redesigned [`src/components/dashboard/Sidebar.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/Sidebar.tsx) — active nav pill indicators (`rounded-full`), clean financial typography, role-based sub-headings ("Organizer", "Personal", "Marketplace"), and sleek sign-out action.
- [x] **5.3 Mobile Bottom Tab Bar:**  
  Updated [`src/components/dashboard/BottomTabBar.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/BottomTabBar.tsx) to match Revolut dark mobile banking nav with pill active states and backdrop blur.

### Phase 6: Attendee / User Dashboard (`/dashboard`)
- [x] **6.1 User Overview Page:**  
  Overhauled [`src/app/(dashboard)/dashboard/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/dashboard/page.tsx) with elevated `#16181A` banner card, financial stat metric tiles (`SpotlightCard`), clean summary chips, and quick-action pill buttons.
- [x] **6.2 My Tickets & Digital Pass:**  
  Redesigned [`src/app/(dashboard)/dashboard/tickets/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/dashboard/tickets/page.tsx), [`src/components/dashboard/TicketCard.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/TicketCard.tsx), and [`src/components/dashboard/tickets/OfflineTicketsHydrator.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/tickets/OfflineTicketsHydrator.tsx) with Revolut `rounded-[20px]` digital pass cards, offline QR cache rendering, and pill transfer actions.
- [x] **6.3 Orders & FlexPay Portal:**  
  Updated [`src/app/(dashboard)/dashboard/orders/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/dashboard/orders/page.tsx), [`src/components/dashboard/orders/OfflineOrdersHydrator.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/orders/OfflineOrdersHydrator.tsx), and [`src/components/dashboard/FlexPayDashboard.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/dashboard/FlexPayDashboard.tsx) with high-contrast `#16181A` installment cards, pill category rails, and `data-lenis-prevent` on payment modals.

### Phase 7: Organizer / Vendor Dashboard (`/organizer`)
- [x] **7.1 Organizer Overview:**  
  Overhauled [`src/app/(dashboard)/organizer/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/organizer/page.tsx) — replaced `glass-card` with Revolut `#16181A` elevated `SpotlightCard`s, live rolling numerals (`RollingNumber`), and pill action buttons ("Create New Event").
- [x] **7.2 Events Management List:**  
  Redesigned [`src/app/(dashboard)/organizer/events/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/organizer/events/page.tsx) into high-density editorial event rows with status pill badges and quick-action dots.
- [x] **7.3 Financials & Escrow Balance:**  
  Overhauled [`src/app/(dashboard)/organizer/finances/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/organizer/finances/page.tsx) — Revolut fintech balance breakdown (Available vs Held Escrow), clean withdrawal flow, and transaction ledger table with 1px hairlines.
- [x] **7.4 Attendees & Check-in Management:**  
  Redesigned [`src/app/(dashboard)/organizer/attendees/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/organizer/attendees/page.tsx) and [`src/components/organizer/AttendeeTable.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/organizer/AttendeeTable.tsx) with search pill input, status filter pills, `#16181A` table container with 1px hairlines, and CSV export pill CTA.

### Phase 8: Admin, Professional & Scan Workspaces
- [x] **8.1 Admin Dashboard:**  
  Overhauled [`src/app/(dashboard)/admin/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/admin/page.tsx), [`src/components/admin/AdminHealthCard.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/admin/AdminHealthCard.tsx), and [`src/components/admin/SystemSettingsForm.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/admin/SystemSettingsForm.tsx) with Revolut `#16181A` elevated cards, live telemetry metric spotlight cards with `RollingNumber`, pill toggles, and Assign Roles CTA.
- [x] **8.2 Event Professionals Workspace:**  
  Overhauled [`src/app/(dashboard)/professional/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/professional/page.tsx) with Revolut `#16181A` service profile cards, status badge pills, numeric metric tiles, and clean pill action controls.
- [x] **8.3 Staff Gate Scanner Interface:**  
  Overhauled [`src/app/(dashboard)/scan/page.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/app/(dashboard)/scan/page.tsx) and [`src/components/scanner/OrganizerScanClient.tsx`](file:///c:/Users/Baale%20Cruise/Documents/Asikko/src/components/scanner/OrganizerScanClient.tsx) into an ultra-high-contrast, dark-mode gate tool with `rounded-[24px]` camera viewport, instant scan feedback states (`#3D6B4A` valid, `#F0C040` already-scanned, `#FF3D1F` invalid), white pill buttons, and `#16181A` check-in log stream.

---

## 4. Progress Log

| Date / Step | Agent Action | Status / Outcome |
|---|---|---|
| Oct 21, 2026 | Completed Phase 1 (Tailwind tokens, Lenis provider, GSAP motion helpers, Revolut Button with magnetic hover, SpotlightCard, ShimmerBadge, RollingNumber, StatCard) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 2 (Global Shell - 64px Floating Pill Navbar & Stark Black Multi-Column Footer with brand identity) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 3 (Public Landing Page Transformation - Stark Black Hero, Panda Ivory Catalogue, Dark Elevated FlexPay/Amplify Band, Marketplace Organizers, and Archive) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 4 (Event Cards, Discover Events Page, and Event Details Page Overhaul with Revolut #16181A cards and pill actions) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 5 (Dashboard Shell Architecture - Responsive Layout, Revolut Sidebar, and Mobile Tab Bar) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 6 (Attendee / User Dashboard - Overview, Digital Ticket Pass Cards, and Orders/FlexPay Portals) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 7 (Organizer / Vendor Dashboard - Financial Telemetry, Events List, Ledger, and Attendees) | ✅ Complete |
| Oct 21, 2026 | Completed Phase 8 (Admin Infrastructure Telemetry, Verified Professionals Workspace & Staff Gate Scanner) | ✅ Complete |
| Oct 21, 2026 | Master Verification (All 8 Phases fully implemented, strict type-checking passing with 0 errors) | 🏆 Master Complete |
