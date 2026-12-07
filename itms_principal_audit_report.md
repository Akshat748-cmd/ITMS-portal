# Cygnex ITMS — Principal Architect Audit & 30-Feature Integration Report

> [!NOTE]
> **Audit Mode:** Strictly **READ-ONLY** — zero source files or configurations were modified.  
> **Inputs Audited:** `Document.docx` (Original Client Proposal) · `ITMS 30-Feature Plan — Technical Documentation.docx` · `ITMS_30_Feature_Plan.pdf` · Full `backend/` & `frontend/` Source Code.  
> **Independent Verification:** All findings were independently cross-checked against actual source files and line numbers.

---

## 1. Executive Reality Snapshot

| Dimension | Verified Current State in Codebase |
|---|---|
| **Backend Stack** | FastAPI + Pydantic + Uvicorn (`backend/requirements.txt`: `fastapi`, `uvicorn[standard]`, `pydantic` only) |
| **API Surface** | **19 REST endpoints** (`backend/main.py:48-219`) + **1 WebSocket** (`/ws/live`, `backend/main.py:222-238`) |
| **Simulated Network** | **207 buses**, **30 routes**, **21 depots**, **11 states** (`backend/seed.py:8-167`) |
| **Persistence & Auth** | **None.** Single in-memory `Sim` instance (`backend/main.py:15`); resets on restart; zero RBAC/auth; `CORS_ORIGINS=["*"]` |
| **Frontend Stack** | Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, MapLibre GL `6.20.0`, Recharts `3.11.3`, Tailwind v4 |
| **Frontend Routes (7)** | `/` (Overview), `/fleet`, `/india`, `/ticketing`, `/safety`, `/depot`, `/passenger` (Apple Glass light theme) |
| **30-Feature Plan Coverage** | **0** fully implemented · **8** partially implemented / thin stubs · **22** missing |

---

## 2. Original Client Requirements (`Document.docx`) Comparison Matrix

Every major capability required in `Document.docx` (§1–§13) compared against verified code in `backend/` and `frontend/src/`:

| Proposal Module / Section | Client Requirement (`Document.docx`) | Code Status | Verified Evidence & Actual Gap |
|---|---|---|---|
| **AVLS + PIS (§3.5.1)** | AIS-140 VLT (GPS+NavIC, 4G/2G, IP65) ingestion & live fleet map | **Partial (Sim)** | Live map & WebSocket exist (`FleetMap.tsx`, `sim.py`), but movement is straight-line interpolation (`seed.py` + `haversine * 1.18`), no AIS-140/MQTT gateway. |
| **AVLS + PIS (§3.5.1)** | Schedule adherence (early/late, bunching, missed trips, skipped stops) | **Partial** | Early/late uses random-walk `delay` (`sim.py:273`). **No** bunching detection, missed-trip tracking, or skipped-stop logic. |
| **AVLS + PIS (§3.5.1)** | Geofences (depots/terminals/stops), route deviation & over-speed alerts | **Partial (Sim)** | `overspeed` (`speed > 80`) and random `route_deviation` alerts exist (`sim.py:339,356`); no actual polygon/radius geofences. |
| **AVLS + PIS (§3.5.1)** | Driver behaviour (harsh braking, harsh acceleration, idling) | **Missing** | Only `speed` random walk exists; no accelerometer/canbus harsh-driving or idling detection. |
| **AVLS + PIS (§3.5.1)** | ETA engine feeding stop LEDs, website, Android/iOS app, **GTFS & GTFS-RT** | **Partial / Claim** | `/api/eta/{stop_id}` feeds `/passenger` & LED preview (`passenger/page.tsx:222`), **but** has layover ETA bugs (`sim.py:669`) and **zero GTFS / GTFS-RT endpoints**. |
| **AVLS + PIS (§3.5.1)** | Trip playback & daily km/trip/punctuality reports | **Missing** | No telemetry history buffer for trip playback and no downloadable report exports. |
| **AFCS (§3.5.2)** | ETIM (Cash, NCMC/EMV, dynamic UPI QR, app QR, daily/monthly/concession passes) | **Partial (Sim)** | `POST /api/tickets` computes distance fare, mutates `Sim`, renders QR (`passenger/page.tsx:210`). **No** NCMC/EMV/UPI gateway, concessions, or smart-card management. |
| **AFCS (§3.5.2)** | Door validators & closed-loop smart cards (hot-list/blocklist/refund) | **Missing** | No validator device sync, card ledger, or hot-listing. |
| **AFCS (§3.5.2)** | Central fare master OTA push, conductor waybills, T+1 bank reconciliation | **Partial (Stub)** | `Sim.revenue()` builds waybills (`open/closed` by `status != depot`) and fabricates T+1 diffs with `random.Random(42)` (`sim.py:585-603`). No OTA fare push or bank file import. |
| **AFCS (§3.5.2)** | Revenue dashboards (route, trip, hour, stop pair, conductor, OD matrix) | **Partial** | Hourly area chart, route revenue/EPKM, and waybills exist; **modes pie chart fabricates splits** (`sim.py:563`); no OD matrix or trip/stop-pair drilldown. |
| **CCTV + Edge AI (§3.5.3)** | 4-camera + AI NVR + DMS live view, 12s clips, Wi-Fi offload, watermarked export w/ audit | **UI-Only** | `CamTile` (`BusDrawer.tsx:31`) & clips (`safety/page.tsx:110`) play `.cam-noise` CSS animation; `"Export evidence"` (`safety/page.tsx:122`) is a local toast with no file or audit log. |
| **CCTV + Edge AI (§3.5.3)** | 7 Edge AI uses (APC, leakage, fatigue/distraction, FCW/LDW, panic, overcrowding, camera health) | **Partial (Sim)** | Synthetic probabilities generate AI events/alerts & driver score deductions (`sim.py:340-375`). No real video/NVR integration. |
| **Depot MS (§3.5.4)** | 1. Schedule & timetable (masters, blocks, GTFS publish) | **Missing** | Static `ROUTES` (`scheduled_trips = n*4`); no timetable editor or blocks. |
| **Depot MS (§3.5.4)** | 2. Crew management (skills, rostering, leave, overtime, biometric, breath, expiry) | **Partial (Static)** | Crew table displays seeded `shift`, `attendance`, `breath`, `licence_expiry`, `overtime_h` (`depot/page.tsx:176-202`); no rostering, leave, medical expiry, or mutations. |
| **Depot MS (§3.5.4)** | 3. Dispatch & gate (morning allocation, RFID/ANPR gate, actual km) | **Partial (Stub)** | `gate_out` is deterministic RNG (`sim.py:634-637`), not RFID/ANPR or editable dispatch. |
| **Depot MS (§3.5.4)** | 4. Fleet maintenance (PM, breakdown/job cards, mobile checklist, warranty/tyres) | **Partial** | Interactive job-card CRUD (`POST`/`PATCH /api/jobcards`) works; **no** PM schedules, checklists, warranty/tyre tracking, or link back to bus/device health. |
| **Depot MS (§3.5.4)** | 5. Stores & spares (parts master, min-stock, PR, issue to job card) | **Missing** | Zero inventory/spares logic. |
| **Depot MS (§3.5.4)** | 6. Fuel / energy (diesel/CNG/e-bus log, km/L, kWh/km, theft alerts) | **Partial (Static)** | Seeded static `self.fuel` table with `< 3.8 km/l` anomaly flag (`sim.py:198-209`); no runtime logging or charger scheduling. |
| **Depot MS (§3.5.4)** | 7. Cash & revenue remittance vs ETIM waybill + bank deposit slip | **Partial (Stub)** | Shown only via `revenue()` RNG stub; no deposit slip workflow. |
| **Depot MS (§3.5.4)** | 8. Driver scorecard (monthly composite) & 9. Incidents/complaints | **Partial / Missing** | Driver `score` only decrements on AI events (`sim.py:373`, never recovers); no passenger complaints/accidents workflow. |
| **Depot MS (§3.5.4)** | 10. Reports & KPIs (availability, km, cost/km, EPKM, load, MDBF) | **Partial** | Computed live on `/depot`, though `cost_per_km` is RNG (`sim.py:646`) and `mdbf` uses synthetic `* 9` (`sim.py:647`). |
| **CCC & Hosting (§3.5.5)** | Unified CCC dashboard + alert workflow (`ack/assign/close/escalate`) + ERSS 112 | **Partial** | Alert lifecycle works in-memory; `escalate` is timeline-text only (no SMS/WhatsApp); ERSS 112 is a boolean flag (`sim.py:391`). |
| **Security & RBAC (§3.5.5, §5.1)** | 5 RBAC logins, TLS 1.2+, encryption at rest, PCI-DSS scope, audit logs, DR, MQTT | **Missing** | Zero auth (`CCC Operator 1` hardcoded in `Shell.tsx:91`), no audit logs, no DB/DR, no MQTT. |

---

## 3. Code, Database & API Audit Findings

### A. Verified Bugs & Concurrency Hazards (Must Fix Before Feature Work)
1. **WebSocket Drops REST-Triggered Events (`backend/main.py:23-25,228-236` vs `backend/sim.py:231`)**: `POST /api/buses/{id}/trigger` and `POST /api/tickets` append to `sim.new_alerts`/`sim.new_tickets`, **but `sim.tick()` resets both lists to `[]` at line 231 before setting `tick_event`**. Other connected clients never receive manual panic/fatigue triggers or booked tickets over `/ws/live`. Additionally, `/ws/live` skips `check_state()` and sends no initial frame on connect.
2. **Thread-Safety Race Between `ticker()` and Sync REST Handlers (`backend/main.py:19-25,48-219`)**: `sim.tick()` mutates `Sim` on the `asyncio` event loop while all 19 sync `def` REST endpoints run concurrently in AnyIO threadpool workers with **zero locking**—risking `RuntimeError: deque mutated during iteration` (`alerts`, `tickets`, `ai_events`) and RNG/dict races.
3. **`Pass` Fare=₹0 vs. Hardcoded 9% Revenue Split (`backend/sim.py:318-319,553-563`)**: `_ticket()` sets `Pass` fare to `0`, yet `revenue()` ignores actual `live_split` totals (`L607`) and fabricates digital mode splits (`UPI 56%`, `NCMC 27%`, `Pass 9%`, `App QR 8%`).
4. **`etas()` Terminus Layover Bug (`backend/sim.py:249,655-676`)**: `b["layover"]` (tick count) is added directly to `eta_min` minutes, and during layover `b["dir"]` has not flipped yet, so `ahead <= 0` causes `if ahead < 0.3: continue` (`L666`) to skip every terminus layover bus.
5. **Alert Truncation (`frontend/src/app/safety/page.tsx:48`, `app/page.tsx:16`)**: Requesting `/api/alerts?limit=150` (or `50`) without `status=open` pulls mixed open+closed records from the 500-item deque, hiding older open alerts while `kpis.open_alerts` counts all of them.
6. **Validation & State-Machine Gaps (`backend/main.py`)**: Unknown `Trigger.kind` raises `KeyError` -> HTTP 500 (`sim.py:379`); `AlertAction` `assign` silently re-opens `closed` alerts (`sim.py:425`); `book_ticket` allows backward stop pairs (`sim.py:476`); `JobIn.priority` and `issue` lack strict validation.
7. **`/fleet` Split-Brain & Map Snap Trap (`frontend/src/app/fleet/page.tsx:18-31,153,160`)**: `"Pause GPS"` stops REST polling for the sidebar/card, while `FleetMap` continues animating `liveBuses` from WebSocket; `focus` triggers `flyTo` every 3s poll, fighting user pan/zoom.
8. **Render `Date` / Timezone Drift & Stale Selection**: `ticketing/page.tsx:137`, `depot/page.tsx:49-50` (compares UTC `toISOString()` against IST `licence_expiry`), `AlertInbox.tsx:23`, and `api.ts:79` call `Date`/`Date.now()` during render. `Etim` and `DepotPage` retain stale `busId` across region/depot switches; `passenger/page.tsx` lacks a pre-payment fare preview and falls back from `ALL` to `MH`.

### B. Target Production Data & API Architecture
To graduate beyond single-worker volatility (`--workers 1` constraint, midnight non-rollover, capped 400/500 deques) without breaking the prototype:
* **PostgreSQL + PostGIS**: Master network geometry (`states`, `depots`, `stops` with `en/mr/hi` i18n, `routes`), `buses`, `bus_devices` (AIS-140), `timetables`/`trips`/`duty_blocks`, `tickets` (with `channel`, `concession_scheme_id`, `idempotency_key`), `alerts`/`alert_sop_checks`/`emergency_pois`, `video_clips`, `grievances`, `gcc_contracts`, `jobcards`/`spare_parts`, `ebus_chargers`, `users` & immutable `audit_logs`.
* **TimescaleDB**: Compressed hypertables for `telemetry_packets` (powers `#24` Replay, `#8` Bunching, `#4` GCC km, `#21` packet rates) and `ai_events`, plus continuous aggregates (`hourly_revenue_cagg`, `stop_demand_cagg`, `route_epkm_cagg`).
* **Redis**: Hot `GEOADD` / `bus:live:{bus_id}` hashes for sub-second `/ws/live` & `/api/eta`, plus Pub/Sub fan-out (`ws:ticks`, `ws:alerts`, `ws:tickets`, `ws:jobcards`) across workers.
* **API Contract**: Keep all 19 `/api/*` endpoints & `/ws/live` backward-compatible; introduce new 30-feature routes under `/api/v1/*`, OAuth2/JWT Bearer RBAC, `async def` handlers, and outbox clients for ERSS 112, NPCI/ONDC, S3/WebRTC video, and GTFS-RT.

---

## 4. Consolidated 30-Feature Plan Audit (Technical & Non-Technical Plans)

**Summary:** **0** Implemented · **8** Partial / Thin Stub (`#2, #3, #11, #13, #15, #16, #21, #26`) · **22** Missing.

| # | Feature | Prio | Effort | Phase | Verified Code Status | Integration Target & Dependencies |
|---|---|---|---|---|---|---|
| **1** | Scheduling & dispatch planner | P1 | L | A | **Missing** | Hub! Add timetables/trips/duty blocks in `sim.py` + `/api/planning/*` + `/planning`. Replace random-walk `delay`. |
| **2** | Crew management with rules | P1 | M | A | **Partial** | Extend `self.crew` (`skills`, `medical_expiry`, `rest_hours`), rule-check `/allot` & spare suggestions in `depot/page.tsx`. |
| **3** | Incident command with SOPs | P1 | M | A | **Partial** | Add `SOP_PLAYBOOKS`, checklists, `emergency_pois` mini-map & closure PDF in `AlertInbox.tsx` / `/safety`. |
| **4** | Contract & operator billing (GCC) | P1 | M | A | **Missing** | Add `operators`/`contracts`/penalties & multi-day km ledger + `/contracts` screen. Depends on `#1`, `#21`. |
| **5** | Concession engine & claim report | P1 | M | B | **Missing** | Extend `TicketIn` & `_ticket()` with `CONCESSION_SCHEMES` (`gross`/`discount`/`net`), claims report in `/ticketing`. |
| **6** | Festival operations planner | P1 | M | B | **Missing** | Add event templates (Wari/Ganeshotsav), bus/crew shortfalls & group holds + `/events`. Depends on `#1`, `#2`, `#11`. |
| **7** | Marathi, Hindi & English (PIS/App) | P1 | S | B | **Missing** | Add `name_mr`/`name_hi` in `seed.py`, i18n context, Devanagari font, cycling LED board in `/passenger`. |
| **8** | Bunching control w/ actions | P1 | M | A | **Missing** | Compute live headway spacing in `sim.py`, 1-click hold/skip/short-turn actions in `/fleet` & `/planning`. Depends on `#1`. |
| **9** | Predictive maintenance | P2 | M | C | **Missing** | Component health scores degrading by km/faults, auto job-cards (`Predictive AI`) in `/depot`. Links `#29`. |
| **10** | Demand forecasting & extra trips | P2 | M | D | **Missing** | Hourly demand vs scheduled capacity + 1-click trip insertion back into `#1` in `/planning`. |
| **11** | Revenue protection & inspectors | P1 | S | B | **Partial** | Extend `trip_apc` leakage with conductor risk scores, top-10 bus map & inspection log in `/ticketing`. |
| **12** | Daily operations briefing | P2 | S | D | **Missing** | Synthesize morning summary endpoint `/api/briefing` + card/export on `/` Overview. |
| **13** | Smart e-bus charging scheduler | P1 | M | C | **Partial (Thin)** | Currently only `soc` drain/boost. Add 240 kW chargers, off-peak ToD plan, 10 MW load curve & range alerts in `/depot`. |
| **14** | Carbon & ESG dashboard | P3 | S | D | **Missing** | Derive CO₂ & diesel avoided from E-bus km/kWh; render & export in `/reports`. Links `#13`. |
| **15** | ONDC ticketing & unified QR | P1 | M | B | **Partial (Thin)** | `QRCodeSVG` exists; add `channel` (`ONDC:*`), `/api/ondc/book`, & `/api/tickets/validate` in `/ticketing` & `/passenger`. |
| **16** | Safe Ride for women | P1 | S | B | **Partial / UI-Only** | CCC panic exists; `/passenger` notice is static. Add trip-share token, passenger SOS, safety badges. |
| **17** | Accessibility for disabled riders | P2 | S | D | **Missing** | Add `accessible` flag, low-floor filter, assistance ping to ETIM/crew, voice/large-text mode in `/passenger`. |
| **18** | Complaints with SLA tracking | P1 | M | B | **Missing** | Grievance CRUD linked to trip/driver/clip + SLA timers in `/grievances` & `/passenger`. |
| **19** | Lost & found | P3 | S | D | **Missing** | Passenger lost report + ETIM found log + auto route/time matching in `/passenger`, `/ticketing`, `/depot`. |
| **20** | Passes & NCMC card wallet | P2 | S | D | **Missing** | Add `ncmc_cards` balance, UPI recharge (demo), hot-list check in `_ticket()` & `/passenger`. |
| **21** | AIS-140 compliance dashboard | P1 | S | A | **Partial (Thin)** | Add IMEI, cert expiry, packet rate, last panic test per bus + `/compliance` screen & dept export. |
| **22** | Disruption broadcast | P1 | S | B | **Missing** | Multi-channel composer (`/api/broadcasts` + WS push) updating `/passenger` app, LED board & ETIM. |
| **23** | Weather & road alerts | P2 | S | D | **Missing** | Simulated monsoon/ghat landslide polygons in `FleetMap.tsx`, affected routes, 1-click handoff to `#22`. |
| **24** | Replay any past moment | P1 | M | A | **Missing** | Add downsampled ring-buffered telemetry snapshots + timeline scrubber & speed graph in `/fleet`. |
| **25** | Management summary & reports | P2 | S | D | **Missing** | MD executive KPI view, filterable report library (PDF/CSV/Excel), scheduled email stub in `/reports`. |
| **26** | Route profitability & rationalization | P2 | S | D | **Partial** | Route `epkm` exists; add route `cost_km`, P&L, demand-vs-profit quadrant & recommendations in `/planning`. |
| **27** | Bus-stop demand heatmap | P2 | S | D | **Missing** | Aggregate `(from_id, to_id)` ticket OD matrix + MapLibre `heatmap` layer in `/planning`. |
| **28** | What-if simulator | P3 | M | D | **Missing** | Stateless elasticity simulator (`POST /api/planning/simulate`) + save-to-schedule hook (`#1`) in `/planning`. |
| **29** | Spare-parts inventory | P2 | S | C | **Missing** | Depot parts master, min-stock alerts, part issuance linked to `jobcards` (`Stores` tab in `/depot`). |
| **30** | Driver & conductor app | P2 | M | C | **Missing** | Mobile-first `/crew` view: duty card, breakdown report w/ photo, leave requests, safety score & `#8`/`#17` pings. |

---

## 5. Plan Discrepancies, Architectural Conflicts & Risks

1. **Plan Document Inaccuracies Found During Verification**:
   * Both 30-feature plans claim critical alerts *"only show in Safety centre"*—in actual code, the critical `role="alert"` banner is **only on `/` Overview** (`app/page.tsx:59-69`), not on `/safety`.
   * Both plans state the prototype shows *"the five modules"* while listing **7 screens**; the Technical `.docx` says *"four modules missing or thin"* above a 7-row table.
   * Both overstate several prototype capabilities as "working" when they are static/RNG stubs (`gate_out`, `cost_per_km`, `recon`, `.cam-noise` feeds, toast-only `Export evidence`).
   * Unverified external regulatory facts flagged in plans (1 Jan 2027 NCMC women's rule, state AIS-140 112 spec) require client confirmation before hard-coding policy rules.
2. **Apple Glass Light Theme vs. Sec. 5 Dark CCC Wall Theme**: Light Tailwind utilities (`bg-white/*`, `text-slate-900`, `voyager-gl-style` map) are hardcoded across components. Adding a dark CCC mode requires semantic CSS variables first so charts, popups, and maps switch cleanly without broken contrast.
3. **Global Critical Banner vs. Simplified `/` & Public `/passenger`**: Promoting the critical banner into `Shell.tsx` naively would leak internal CCC panic details and `"Open live video"` actions onto `/passenger` (and `/crew`). It must be **role/route-scoped** to operator routes (`/`, `/fleet`, `/india`, `/ticketing`, `/safety`, `/depot`, `/planning`, `/contracts`, `/events`, `/grievances`, `/compliance`, `/reports`).
4. **Navigation Bloat (`7` → `14` Screens) & WS Payload Coupling**: Putting 14 flat links in `Shell.tsx` crowds the sidebar and mixes 8+ incompatible personas. Group navigation by workspace (`Control Room`, `Planning & Commercial`, `Depot & Crew`, `Commuter Portal`) and add a prototype **Role Switcher** (`CCC Operator`, `Depot Manager`, `Planner`, `Accounts/MD`, `Crew`, `Passenger`) while avoiding `/ws/live` overhead on commuter/static views.
5. **Duplicated Crew/Ticketing Surfaces (`Etim` vs. `#30` Crew App)**: Consolidate ETIM ticketing, `#8` dispatch instructions, `#17` accessibility pings, `#19` found items, and `#30` duty/breakdown reporting onto one shared crew/trip state model.
6. **Naive-Implementation Regressions**: Building `#1`/`#4`/`#8` without replacing random-walk `delay`, building `#5`/`#15` without fixing hardcoded `modes`, or building `#4`/`#5`/`#24` on uncapped in-memory state without multi-day ledgers/downsampling will cause contradictory KPIs and memory leaks.

---

## 6. Prioritized Step-by-Step Implementation Roadmap

### Stage 0 — Pre-Requisite Stability & Architecture Foundation (Before New Features)
1. **Step 0.1 (Backend Safety, WS Broadcast & API Fixes)**: Add `threading.RLock()` around `Sim` state; fix `new_alerts`/`new_tickets` WS wipe with per-client queues + `check_state()` + initial frame; validate `Trigger.kind` & `AlertAction` transitions; fix `Sim.revenue()` `modes` vs `Pass=0`; fix `etas()` layover & backward-stop `book_ticket` guards.
2. **Step 0.2 (Frontend Bugs, Timezone & UX Fixes)**: Fix `Date`/`Date.now()` render calls & enforce IST formatting (`ticketing`, `depot`, `AlertInbox`, `api.ts`); fix `/fleet` Pause GPS & 3s `flyTo` trap; fix `SafetyPage`/`Overview` alert truncation (`status=open`); clear stale bus/depot selections on switch; add pre-payment fare preview in `/passenger` & surface API errors cleanly.
3. **Step 0.3 (Theme Tokens, Role-Aware Shell & Operator Critical Banner)**: Add Light/Dark CCC theme toggle (`globals.css`, `FleetMap.tsx` Voyager/Dark-Matter, Recharts tooltips); organize `Shell.tsx` grouped navigation + prototype Role Switcher; promote critical alert banner across **operator routes only**.

### Stage 1 — Phase A: Tender Core (Highest Bid Impact)
* **#1** Scheduling & dispatch planner (`/planning` hub; replaces random-walk `delay`) → **#2** Crew management with rules → **#3** Incident command with SOPs → **#21** AIS-140 compliance dashboard (`/compliance`) → **#24** Replay any past moment (`/fleet` ring buffer) → **#8** Bunching control → **#4** Contract & operator billing (`/contracts` + multi-day km ledger).

### Stage 2 — Phase B: Maharashtra & Revenue Differentiators
* **#5** Concession engine & claim report → **#15** ONDC ticketing & unified QR validation → **#11** Revenue protection & inspectors → **#7** Trilingual MR/HI/EN (PIS & `/passenger`) → **#16** Safe Ride for women → **#18** Complaints with SLA (`/grievances`) → **#22** Disruption broadcast → **#6** Festival operations planner (`/events`).

### Stage 3 — Phase C: Depot & E-Bus Operations
* **#13** Smart e-bus charging scheduler *(P1 — can be pulled earlier if e-bus demo is prioritized)* → **#29** Spare-parts inventory → **#9** Predictive maintenance → **#30** Driver & conductor app (`/crew`).

### Stage 4 — Phase D: Insight, Planning & Commuter Polish
* **#26** Route profitability & **#27** Bus-stop demand heatmap → **#10** Demand forecasting & extra trips → **#28** What-if simulator → **#23** Weather & road alerts → **#17** Accessibility, **#19** Lost & found, **#20** Passes & NCMC wallet → **#12** Daily operations briefing, **#14** Carbon & ESG, **#25** Management summary & reports (`/reports`).

---

## 7. Ready for Your Approval: First Implementation Step (`Step 0.1`)

> [!IMPORTANT]
> **Awaiting Your Explicit Approval** — No code has been modified. Approve **Step 0.1** below (or tell me if you want to start with a different feature from the roadmap).

### Proposed Feature #1: **Step 0.1 — Backend Concurrency Lock, WebSocket Event Fix & Core API/Revenue Corrections**
* **Why first:** Every subsequent feature (`#1` Scheduling, `#3` SOPs, `#5` Concessions, `#8` Bunching, `#15` ONDC, `#16` SOS, `#22` Broadcasts, `#30` Crew) depends on thread-safe mutations, reliable WebSocket delivery, accurate payment mode splits, and accurate layover/stop-direction calculations.
* **Proposed Changes:**
  1. Add a `threading.RLock()` inside `Sim` guarding `tick()` and all state-reading/mutating methods in `backend/sim.py`.
  2. Replace `sim.new_alerts` / `sim.new_tickets` tick-wipe with per-connection subscriber event queues (plus `check_state()` and an immediate initial state frame on `/ws/live` connect) so REST-triggered panics, tickets, and actions broadcast live to every client.
  3. Validate `Trigger.kind` (`Literal` against `ALERT_META`), `JobIn.priority` (`High|Medium|Low`), and `AlertAction` state transitions (preventing `assign` from silently reopening `closed` alerts).
  4. Fix `Sim.revenue()` so `modes` reflects actual collected mode totals (fixing `Pass=₹0` contributing 9% falsely), and fix `etas()` layover projection & `book_ticket()` backward-stop validation.
* **Affected Files:** `backend/sim.py`, `backend/main.py` (no breaking API contract changes to existing endpoints or frontend).
* **Implementation Prompt (executed only after your approval):**
  > *"Implement Step 0.1 in `backend/sim.py` and `backend/main.py`: add `RLock` thread safety across `Sim`, replace tick-cleared `new_alerts`/`new_tickets` with fan-out WebSocket event queues + initial connect frame + `check_state()`, enforce Pydantic validation on `Trigger.kind`/`JobIn` and alert transition guards, compute `Sim.revenue()` `modes` accurately without fabricating `Pass` revenue, and fix `etas()` layover + `book_ticket()` stop-direction checks; verify with Python unit/smoke checks and live API tests."*
