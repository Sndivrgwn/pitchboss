# PitchBoss — UEFA Expansion & Full World Mode Master Blueprint

> **Status:** Approved Design Blueprint  
> **Scope:** Full World Mode (47 AFC + 55 UEFA Member Associations)  
> **Target Gameplay Loop:** 15–30 minutes/season, 60fps main thread, save-safe backward compatibility with existing AFC saves.

---

## 1. World Architecture & Performance (Full World Mode)

- **Single Unified World:** All **47 AFC** and **55 UEFA** associations coexist inside one save file, enabling cross-continent transfers, global scouting, Global Club Power Rankings, cross-continent manager career offers, and the FIFA Intercontinental Cup.
- **Tiered Simulation (Active vs Lightweight Continent):**
  - **User's Domestic Country:** Full detailed simulation (player match deltas, stats, cards, injuries, stamina, morale, form, full multi-tier promotion/relegation & domestic cups).
  - **Active Continent (other leagues in user's confederation):** Score-only fast Web Worker simulation for leagues involved in continental competitions or top tiers, keeping tables & coefficients live at 60fps.
  - **Non-Active Continent:** Super-lightweight simulation / seasonal resolution without heavy per-player matchday deltas, preserving realistic champions, European/Asian continental qualifiers, and transfer activity with minimal CPU & RAM overhead.
- **Population & Storage Scaling:**
  - Raise `GLOBAL_PLAYER_POPULATION_CAP` from `25,000` to `60,000`.
  - Maintain strict backward compatibility (`schemaVersion` + safe defaults) in IndexedDB (`lib/db/dexie.ts`) so existing AFC saves load cleanly without crashes.

---

## 2. Realistic Calendar & Midweek Matchdays (August – May)

- Replace the fixed `1..38` weekly Saturday assumption in `lib/utils/calendar.ts` with a **date-aware August–May season calendar** supporting leagues ranging from **18 to 46 matchdays**.
- **Automatic Midweek League Matchdays:** Leagues with 42–46 matchdays (e.g., England Tiers 2–6 with 24 clubs = 46 matchdays) automatically distribute ~8–10 extra rounds onto realistic Tuesday/Wednesday midweek slots across August–May.
- Synchronized with Domestic Cups, UEFA Qualifying Rounds (July–August), League Phase / Group Stages (Sept–Jan), and Knockout / Playoff rounds (Feb–May).

---

## 3. Dynamic N-Tier Pyramid & 100% Realistic Playoffs

Refactor `CountryConfig` from hardcoded `hasTier2` / `tier1LeagueId` / `tier2LeagueId` to a data-driven `tiers: LeagueTierConfig[]` model supporting `1..N` tiers, regional divisions, reserve/B-team promotion eligibility (`isReserveTeam`, `parentClubId`), and country-specific playoff formats:

### UEFA Pyramid Scope (55 Associations)
1. **England (6 Tiers):**
   - Tier 1: **Premier League** (20 clubs, 3 relegated)
   - Tier 2: **EFL Championship** (24 clubs, 2 auto + 4-team playoff #3–#6, 3 relegated)
   - Tier 3: **EFL League One** (24 clubs, 2 auto + 4-team playoff #3–#6, 4 relegated)
   - Tier 4: **EFL League Two** (24 clubs, 3 auto + 4-team playoff #4–#7, 2 relegated)
   - Tier 5: **National League** (24 clubs, 1 auto + 6-team playoff #2–#7, 4 relegated)
   - Tier 6: **National League North** (24) & **National League South** (24) — parallel divisions (each: 1 auto + 6-team playoff #2–#7 → 4 promoted total; 4 relegated each to non-league pool)
2. **Spain (3 Tiers):**
   - La Liga (20) → Segunda División (22, 4-team playoff) → Primera Federación (2 groups × 20 = 40 clubs, B-team rules)
3. **Italy (3 Tiers):**
   - Serie A (20) → Serie B (20, playoff #3–#8) → Serie C (3 groups × 20 = 60 clubs, full 28-team playoff system)
4. **Germany (3 Tiers):**
   - Bundesliga (18, 2-leg relegation playoff #16 vs #3) → 2. Bundesliga (18, 2-leg relegation playoff #16 vs #3) → 3. Liga (20, II-team rules)
5. **France (3 Tiers):**
   - Ligue 1 (18, relegation playoff #16 vs L2 playoff winner) → Ligue 2 (18) → National 1 (18)
6. **Netherlands (2 Tiers):**
   - Eredivisie (18, relegation playoff) → Eerste Divisie (20, Period Titles + Jong reserve team promotion locks)
7. **Remaining 48 UEFA Nations (Tier 1):**
   - All remaining UEFA domestic top divisions, including **Russia** active in UEFA from Season 1.
   - **Liechtenstein:** Represented via FC Vaduz (playing in the Swiss pyramid) + Liechtenstein Cup awarding Liechtenstein's UECL slot.

---

## 4. Domestic Cups, Super Cups & Continental Competitions

### Domestic Cups
- **England (5 Competitions):**
  - **FA Cup:** All 6 tiers with realistic *staggered entry* (T6 Qualifying → T5 4Q → T3/T4 R1 → T1/T2 R3 → Wembley Final; no replays from R1 onward).
  - **EFL Cup (Carabao Cup):** Tiers 1–4 (staggered entry: T2–T4 R1, non-UEFA PL R2, UEFA PL R3, 2-leg SF, Wembley Final).
  - **EFL Trophy:** 48 clubs from League One & League Two + 16 dynamically synthesized Premier League U21 squads.
  - **FA Trophy:** Tiers 5–6 (National League, North, South).
  - **FA Community Shield:** Premier League Winner vs FA Cup Winner (pre-season).
- **Top 6 Europe (Spain, Italy, Germany, France, Netherlands):** Official Domestic Cup + Super Cup (Supercopa, Supercoppa, DFL-Supercup, Trophée des Champions, Johan Cruyff Shield).
- **All Other UEFA Nations:** 1 official Domestic Cup.

### UEFA Continental & Global
- **UCL, UEL, UECL (2024/25+ Official Format):**
  - Full **Qualifying Rounds (Q1 → Q2 → Q3 → Play-off)** with Champions/League Paths and drop-down (UCL → UEL → UECL).
  - **36-team League Phase** (8 matches UCL/UEL, 6 matches UECL, strict country protection).
  - **Knockout Play-off (#9–#24, 2 legs) → R16 → QF → SF → Final**.
  - **UEFA Super Cup** (UCL Winner vs UEL Winner).
  - **UEFA Coefficient Engine** (5-year rolling coefficient, dynamic slot allocation + 2 European Performance Spots).
- **Global Bridge:**
  - **Cross-Continent Manager Career:** Manager reputation unlocks job offers across AFC & UEFA.
  - **FIFA Intercontinental Cup:** Annual clash between UCL Champion & ACLE Champion at season end.

---

## 5. Global OVR, Youth Rating, Hybrid Soft-Cap & Player Ambition

### Youth Rating & Global OVR Hierarchy
- Every country carries a **Youth Rating (`1..100`)** governing regen & youth intake potential distribution:
  - **Top Europe (ENG/ESP/FRA/GER/ITA/POR/NED):** Primary source of 85–95 potential superstars.
  - **Mid Europe:** Strong 76–86 talents; 88+ rare.
  - **Top Asia (JPN/KOR/IRN/AUS):** Domestic 66–76; European-level Asian stars 78–84; 85+ generational & very rare.
  - **Developing Asia / ASEAN (IDN/THA/etc.):** Domestic 52–68; top wonderkids 74–80; once-in-a-generation ~0.1–0.3% up to 81–84.
  - **England Lower Tiers (T4–T6):** ~48–64 OVR, naturally overlapping with Asian leagues.
- **Hybrid League Development Soft-Cap:**
  - Talented players staying in low-reputation leagues experience slowed growth once approaching the league's development ceiling, encouraging realistic transfers to stronger leagues (e.g., Asia → Europe).
  - **Dynasty Override:** Clubs with **Training Facility Lv.15+** competing regularly in **ACLE or UCL** can break through the domestic soft-cap, rewarding long-term club building.

### Player Ambition, Drama & Strike System
- When a significantly higher-reputation club (e.g. European club bidding for an Asian wonderkid, or PL club bidding for a Championship star) submits a fair bid and the manager rejects it:
  1. **Stage 1 — Unsettled:** Sharp morale drop, inbox alert, formal Transfer Request, reluctance to renew contract.
  2. **Stage 2 — Strike / Protest:** Repeated rejection or broken promise triggers a **2–4 week strike** (player unavailable for selection + form drop).
  3. **Manager Counterplay (Player Agency):**
     - **Release & Profit + Sell-On Clause (`10%–25%`):** Earn future windfall when the player is later sold to an elite club.
     - **Agreed Asking Price / End-of-Season Release Promise:** Keep the player focused for the rest of the season by promising to accept a fair offer next window.
     - **Hold Firm:** Risk strike, morale decay, or losing the player on a free when the contract expires.

---

## 6. Economy, FFP/PSR, Squad Registration & Transfer Windows

- **Realistic Per-Country & Per-Tier Economy (No Parachute Payments):**
  - TV Rights & Domestic Merit scaled per league tier & coefficient (Premier League €100M–€175M, Top 5 €25M–€120M, Championship €12M–€20M, National League €200K–€800K).
  - Country/tier-scaled ticket prices (PL €45–€80, UCL €70–€120, National League €15–€25, AFC €6–€20).
  - European sponsor pools alongside Asian pools.
  - Official-scale UEFA prize money (UCL winner €100M–€150M+ cumulative).
- **Re-calibrated Facility Curve (Lv.1–20):** Gentler entry at Lv.1–5 (~€120K–€200K) for lower-tier clubs, steeper elite progression at Lv.15–20 (~€60M–€80M) for European giants.
- **FFP / PSR (Readable & Fair):** Tracks 3-season net deficit & squad cost ratio against league/UEFA thresholds with clear escalation: **Warning → Fine / Transfer Embargo → Points Deduction (-4 to -10 pts)**.
- **Squad Registration Rules:**
  - **England:** Homegrown quota (min 8 locally trained in 25-man squad; U21 exempt).
  - **Spain / Italy / France:** Non-EU limit using `isEu` flag (EU players unlimited).
  - **Germany / Netherlands:** Open foreign registration (minimum local squad rule).
  - **UEFA Competitions:** List A 25-man registration.
- **Transfer Windows & Willingness:**
  - Pro leagues: Summer (Jul–Aug) & Winter (Jan) windows.
  - Tier 5–6 (National League / N/S): Open Free Agent & Loan market most of the season.
  - Cross-continent & cross-tier **Player Willingness** driven by club reputation, tier gap, and wage multiplier (e.g., Saudi clubs can lure European stars with 2–3× wage premiums).

---

## 7. 4-Phase Delivery Roadmap

1. **Phase 1 — Global Engine Foundation:** Dynamic N-tier `CountryConfig`, `isReserveTeam`/`isEu`/ambition/strike/sell-on types, Aug–May midweek calendar, Full World Mode tiered sim, Youth Rating & Hybrid Soft-Cap, EU economy scaling + FFP/PSR + Homegrown/Non-EU registration, save-safe migration, and automated tests.
2. **Phase 2 — Top 6 European Pyramids & Cups:** Build data packs from Transfermarkt cache + logos for England (6 tiers + 5 cups incl. EFL Trophy U21), Spain/Italy/Germany/France (3 tiers + Super Cups), Netherlands (2 tiers + Period Titles & Jong), plus all realistic playoff engines.
3. **Phase 3 — Remaining 48 UEFA Nations & UEFA Continental Engine:** Build 48 Tier-1 packs + Liechtenstein Cup, implement `uefaContinentalEngine.ts` (Q1–PO + drop-down + 36-team League Phase + Knockout + UEFA Super Cup) & `uefaCoefficientEngine.ts`.
4. **Phase 4 — Global Endgame & Polish:** Cross-continent manager job market, FIFA Intercontinental Cup, Global Club Power Rankings integration, and full multi-season playtesting.
