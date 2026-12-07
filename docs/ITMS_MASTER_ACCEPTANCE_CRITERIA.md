# CYGNEX ITMS — Master Acceptance Criteria & Verification Gates

> **Scope:** Authoritative verification criteria across **Stage 0 (Completed)** and **Phases A–D (Features #1–#30)**, distinguishing **Prototype Automated Verification** from **Production External Integration Sign-Off**.

---

## 1. Cross-Cutting Platform Release Gates (Mandatory Every Phase)

| Gate | Requirement | Verification Method |
|---|---|---|
| **G1. Backend Thread Safety & Validation** | Zero unlocked `Sim` state reads/writes; all endpoints enforce strict Pydantic schemas (`Literal`, min/max bounds, `HTTP 400/404/409` on invalid states). | Python `py_compile`, multi-threaded stress test (`tick()` + concurrent REST writes), API contract assertions. |
| **G2. Backward API Compatibility** | All 19 baseline `/api/*` endpoints and `/ws/live` schema remain intact without breaking existing frontend screens. | Automated smoke suite testing existing endpoints after every phase. |
| **G3. Frontend Static & Build Hygiene** | Zero TypeScript errors, zero ESLint errors/warnings (`react-hooks/set-state-in-effect`, `purity` clean), production Turbopack build green. | `npx tsc --noEmit && npx eslint src && npm run build` exits `0`. |
| **G4. Timezone & Theme Integrity** | All displayed clocks, dates, expiry checks, and charts use `Asia/Kolkata` (IST); every new chart, map layer, badge, and modal works legibly in both **Light Apple Glass** and **Dark CCC Wall** modes. | Code audit + headless visual/computed-style verification in both themes. |
| **G5. Mobile & Persona Isolation** | All screens render without horizontal overflow at `375px` width (`44px` tap targets on mobile forms); commuter views (`/passenger`, `/track/[token]`) never expose operator alerts, crew phones, or financial diffs. | Responsive inspection + payload inspection on commuter endpoints. |
| **G6. Demo vs. Production Honesty** | Every simulated gateway (ERSS 112, AIS-140 hardware listener, NPCI/UPI, ONDC Beckn, NVR video clip stream, OCPP charger controller, IMD weather) carries accurate prototype labeling without fake verification claims. | UI copy audit + compliance checklist review. |

---

## 2. Stage 0 Baseline Verification (Completed)

- [x] **Step 0.1:** `Sim._lock` (`RLock`), WS `_ws_events` sequence delivery, `check_state()`, `AlertAction` 409 transition guards, accurate `Sim.revenue()` (`Pass = ₹0`), and layover `etas()` fixed and verified.
- [x] **Step 0.2:** IST helper standardization (`api.ts`), `AbortController` polling cleanup, `/fleet` Pause GPS snapshot + explicit `pickBus` zoom, `status=open` alert queue queries, pre-payment `estimateFare()`, and `/passenger` `"ALL"` stops verified (`tsc`, `eslint`, `next build` exit `0`).
- [x] **Step 0.3:** Semantic `:root` + `html.dark` tokens (`globals.css`), Carto Voyager ↔ Dark Matter basemap switch (`FleetMap.tsx`), `Shell.tsx` grouped navigation + Role Switcher + operator-only global critical alert banner with `/fleet?bus=<id>&drawer=1` handoff verified (`tsc`, `eslint`, `next build` exit `0`).

---

## 3. Feature-by-Feature Acceptance Criteria (Features #1–#30)

### Phase A — Tender Core

| # | Feature | Pass / Fail Acceptance Criteria |
|---|---|---|
| **#1** | Scheduling & Dispatch Planner | 1. Generating a timetable creates ordered trips and non-overlapping duty blocks.<br>2. Dragging/reassigning a trip to a conflicting bus returns HTTP `409` with conflict message.<br>3. Publishing updates `Sim` active adherence, ETIM route stops, and `/passenger` next-departure schedules immediately.<br>4. Stringline chart plots planned vs. actual lines cleanly per bus. |
| **#2** | Crew Management with Rules | 1. `"Auto-Allot"` skips crew with expired licence, expired medical, failed breath test, rest breach (`< 10h`), or missing route/e-bus skill, logging exact reason.<br>2. Ranked spare suggestions sort eligible reserve staff cleanly.<br>3. Monthly hours & overtime table totals match allotted duty hours per depot. |
| **#3** | Incident Command with SOPs | 1. Every alert type opens its specific ordered checklist.<br>2. Checking a step records `{operator, ts_ist}` and updates alert timeline; uncompleted SLA steps highlight overdue escalation.<br>3. Nearest responders (police, hospital, depot, tow) render on mini-map with distance & contact.<br>4. Printable/PDF closure dossier includes full timeline, operator remarks, and clip reference. |
| **#21** | AIS-140 Compliance Dashboard | 1. Displays per-bus IMEI, certificate expiry, packet rate, last packet age, and ERSS 112 status.<br>2. `"Panic Heartbeat Test"` records verified timestamp and passes status.<br>3. Transport-department non-compliance CSV exports exact filtered rows. |
| **#24** | Historical Fleet Replay | 1. Replay timeline slider scrubs smoothly across `1x–8x` speeds showing historical positions, speeds, and alert pins.<br>2. Switching to Replay never corrupts live WebSocket fleet state.<br>3. Selected bus renders historical speed profile + exports incident replay report. |
| **#8** | Bunching Control with Actions | 1. Live headway engine flags bunched pairs (`< 40%` scheduled headway) and big gaps (`> 160%`).<br>2. Approving `"Hold N min"` / `"Short-Turn"` updates bus state cleanly, persists logged intervention, and transmits to crew console. |
| **#4** | Contract & Operator Billing (GCC) | 1. Eligible km excludes deadhead/cancelled/breakdown and non-AIS140 windows.<br>2. Bill arithmetic satisfies `net_payable = (billable_km * rate) - total_penalties` exactly.<br>3. `"Approve"` / `"Dispute"` workflow transitions status and logs immutable audit record. |

### Phase B — Maharashtra & Revenue Differentiators

| # | Feature | Pass / Fail Acceptance Criteria |
|---|---|---|
| **#5** | Concession Engine & Claim Report | 1. `Mahila Sanman (50%)`, `Senior 65–75 (50%)`, `Senior 75+ (Free)` compute exact `gross`, `discount`, and `net` amounts (`net == gross - discount`).<br>2. Monthly claim CSV reconciles to exact sum of issued concession discounts.<br>3. Misuse heuristics flag repeated card ID usage and outlier conductor concession shares. |
| **#15** | ONDC Ticketing & Unified QR | 1. Simulated ONDC orders increment `ONDC:*` channel totals inside `/api/revenue` alongside `ETIM` and `App QR`.<br>2. Validating a QR code once succeeds and sets `qr_status = "used"`; second scan rejects duplicate usage across all channels. |
| **#11** | Revenue Protection & Inspectors | 1. Top-10 High-Risk targets rank deterministically from `APC delta + cash diff + concession anomalies` with human-readable reasons.<br>2. Map highlights top targets; logging an inspection records outcome and updates follow-up state. |
| **#7** | Marathi, Hindi & English Support | 1. Toggling `EN / मराठी / हिंदी` switches stop names, passenger labels, and PIS LED board immediately without text truncation or layout break.<br>2. Stop LED display cycles through all three scripts smoothly. |
| **#16** | Safe Ride for Women | 1. `"Share My Trip"` creates a working public `/track/[token]` view displaying live bus location/ETA cleanly without operator UI leakage.<br>2. In-app `"SOS"` creates a `critical` alert broadcast live to CCC operators within `≤ 2` ticks.<br>3. Bus safety badges (`CCTV`, `Panic Tested`, `Woman Conductor`) render accurately on arrival cards. |
| **#18** | Complaints with SLA Tracking | 1. Submitting complaint auto-links active trip, bus, driver, and recent clip reference.<br>2. Depot assignment sets SLA timer; resolving updates commuter status tracker cleanly. |
| **#22** | Disruption Broadcast | 1. Publishing broadcast sends WS event updating `/passenger` alert strip, Stop LED preview, and `/crew` banner simultaneously in configured languages. |
| **#6** | Festival Operations Planner | 1. Event allocation deducts available depot buses/crew against `#1`/`#2` and raises shortfall warnings before over-allocation.<br>2. Crowd hotspots & group bookings update live; duplicate festival QR triggers fraud alert. |

### Phase C — Depot & E-Bus Operations

| # | Feature | Pass / Fail Acceptance Criteria |
|---|---|---|
| **#13** | Smart E-Bus Charging Scheduler | 1. Optimized schedule places charging in `23:00–06:00` off-peak window while keeping aggregate depot MW strictly `<= max_mw_limit`.<br>2. Peak vs Off-Peak savings (₹) calculate accurately; under-charged buses covering long `#1` duties raise Range Shortfall warnings. |
| **#29** | Spare-Parts Inventory | 1. Issuing spares to a job card atomically decrements depot stock (`409` on zero stock) and updates repair cost per bus.<br>2. Stock dropping below `reorder_level` raises low-stock alert & enables PR logging. |
| **#9** | Predictive Maintenance | 1. Component health decays realistically with km, AI harsh-driving alerts & charger cycles.<br>2. `"Auto-Raise Job Card"` pre-fills suggested `#29` parts; closing job card restores component score. |
| **#30** | Driver & Conductor App | 1. Displays live `#1` duty card, `#8` instructions (acknowledgable), and personal driver scorecard on `375px` mobile layout.<br>2. Breakdown submission creates both `#3` safety alert & depot job card; leave request syncs with `#2` depot planner. |

### Phase D — Insight, Planning & Commuter Polish

| # | Feature | Pass / Fail Acceptance Criteria |
|---|---|---|
| **#26** | Route Profitability & Rationalization | 1. Route P&L balances against net AFCS revenue minus operational cost/km (`#4/#13/#29`).<br>2. Demand-vs-Profit quadrant renders all routes with deterministic rationalization suggestions. |
| **#27** | Bus-Stop Demand Heatmap | 1. MapLibre heatmap intensity & Top OD corridor table update cleanly across time-band & ticket-mode filters. |
| **#10** | Demand Forecasting & Extra Trips | 1. Hourly chart highlights demand > seat-capacity windows.<br>2. 1-click `"Add Extra Trip"` inserts real trips into `#1` timetable and reduces forecasted crowding gap. |
| **#28** | What-If Simulator | 1. Changing buses, headway, or fare computes before/after KPIs without altering live `Sim` fleet.<br>2. Explicit `"Apply Scenario"` commits approved changes cleanly to `#1`. |
| **#23** | Weather & Road Alerts | 1. Toggling hazard zone displays polygon on `FleetMap`, lists intersecting routes/buses accurately, and pre-fills `#22` broadcast modal. |
| **#17** | Accessibility for Disabled Riders | 1. Accessible filter hides non-low-floor buses cleanly.<br>2. Requesting boarding assistance pushes live notification to target bus in `/crew`; high-contrast & large-text modes pass contrast checks. |
| **#19** | Lost & Found | 1. Logging lost claim + conductor found item on overlapping route/window triggers automatic match status and depot register entry. |
| **#20** | Passes & NCMC Wallet | 1. Demo UPI top-up updates wallet balance ledger immediately.<br>2. Hot-listing a card blocks subsequent ticket discounts/redemptions for that card ID across ETIM & `/passenger`. |
| **#12** | Daily Operations Briefing | 1. Briefing figures match live `/api/overview`, `/api/revenue`, `/api/planning`, and `/api/safety` endpoints verbatim and export cleanly. |
| **#14** | Carbon & ESG Dashboard | 1. CO₂ avoided, diesel litres saved, and kWh metrics derive deterministically from fleet e-bus km vs diesel baseline and export to CSV. |
| **#25** | Management Summary & Reports | 1. Executive KPI scorecard summarizes all operational domains.<br>2. All report types (`Ops`, `GCC`, `Concessions`, `AIS-140`, `Leakage`, `ESG`) download valid CSVs and clean printable PDFs. |

---

## 4. Production Readiness Sign-Off Criteria (Post-Prototype Transition)

Before production field deployment beyond the prototype, complete all external hardware & regulatory integrations deferred per Sections 9 of Phases A–D:
1. PostgreSQL + PostGIS + TimescaleDB + Redis persistence replacing volatile in-memory `Sim`.
2. OAuth2/JWT Authentication with audited RBAC across all 6 operator/staff/commuter roles.
3. Official ERSS 112 CAD endpoint, AIS-140 VLT packet gateway certification, NPCI/NCMC Acquirer Bank UAT, ONDC Seller NP keys, and OCPP EVSE field commissioning.
4. Load testing (`>= 5,000` concurrent buses telemetry @ 5–10s intervals, `< 10s` end-to-end panic alert latency per `Document.docx §8`).
