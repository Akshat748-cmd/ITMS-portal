# CYGNEX ITMS — Phase A Detailed Plan: Tender Core

> **Implementation Sequence:** `#1` → `#2` → `#3` → `#21` → `#24` → `#8` → `#4`  
> **Priority:** All 7 features are **P1 (Must Have)** · **Prerequisite:** Stage 0 (`0.1`, `0.2`, `0.3`) Complete  
> **Primary Benchmark Alignment:** `Document.docx` (§3.5.1, §3.5.3, §3.5.4, §3.5.5, §8) · `ITMS_30_Feature_Plan.pdf` (Group A + F) · Ahmedabad (NEC), Surat RFP, Bhavnagar RFP, NCRTC PM e-Bus Sewa ITMS

---

## 1. Business Objective & Expected Outcome

Close every functional gap that government ITMS tender evaluators test first: transitioning the prototype from passive fleet telemetry to an active **plan → dispatch → monitor → respond → verify → settle** operational loop.

- **Expected Outcome:**
  1. Planners build timetables, generate vehicle duty blocks, compare planned vs. actual stringlines, and publish plans directly to AVLS, ETIMs, and `/passenger`.
  2. Depot managers automate rule-compliant crew allotment (`driving/rest hours`, `licences`, `medicals`, `breathalyzer`, `skills`) and fill sick gaps dynamically.
  3. CCC operators resolve critical panics and AI exceptions via enforceable SOP playbooks, nearest responder maps, and closed-loop PDF incident reports.
  4. Compliance officers audit AIS-140 VLT health, certificates, and ERSS 112 readiness per vehicle/depot, and review historical multi-bus fleet replays for accident/complaint inquiries.
  5. Dispatchers detect live route bunching/headway gaps and dispatch 1-click corrective holds, short-turns, or skip-stop instructions.
  6. Finance & contract teams generate auditable Gross Cost Contract (GCC) km bills with automated SLA penalty deductions directly from AVLS + AIS-140 data.

---

## 2. Features Included & Exact Scope (Prototype vs. Production)

| Seq | Feature | Prototype Scope (Stage 1 Build) | Deferred Production / External Scope |
|---|---|---|---|
| **A.1** | **#1 Scheduling & Dispatch Planner** | Per-route timetable editor (first/last bus, peak/off-peak headway); auto-generated daily `trips` & vehicle `duty_blocks` Gantt board; drag/reassign trip w/ overlap & depot conflict check; planned-vs-actual SVG/Canvas stringline chart; `"Publish Plan"` updating AVLS delay engine, ETIM routes & `/passenger` schedule; deterministic schedule-driven delay in `Sim.tick()`. | Multi-depot deadhead dead-km optimization solver; GTFS-static zip export validator against external Google Transit feeds; multi-day seasonal calendar exceptions. |
| **A.2** | **#2 Crew Management with Rules** | Extend `Sim.crew` with `skills` (`ebus`, `ghat`, route familiarity), `medical_expiry`, `rest_hours_since_last_duty`, `weekly_hours`, `leave_status`; rule-checked `"Auto-Allot Duty Blocks"` action rejecting/flagging breaches; ranked spare-crew suggestions by distance/hours; monthly depot overtime & compliance summary. | Hardware biometric terminal sync (SDK/serial) and physical breath-analyser interlock APIs (currently seeded flags + manual override). |
| **A.3** | **#3 Incident Command with SOPs** | Per-alert-type `SOP_PLAYBOOKS` (`panic`, `breakdown`, `overspeed`, `fatigue`, `collision_warning`, `camera_tamper`, `route_deviation`, `revenue_leakage`); step-by-step interactive checklist storing operator name & IST timestamp; SLA step timer & automatic escalation highlight; seeded `emergency_pois` (nearest police, hospital, depot, tow) on mini-map w/ haversine distance & phone; printable/downloadable HTML/PDF incident dossier. | Real ERSS 112 CAD webhook handoff, live Twilio/WhatsApp/SMS gateway dispatch, and signed S3 forensic clip retention. |
| **A.4** | **#21 AIS-140 Compliance Dashboard** | Per-bus VLT metadata (`imei`, `vlt_model`, `cert_valid_till`, `esim_provider`, `packet_rate_hz`, `last_packet_ts`, `erss_112_status`, `last_panic_test_ts`); depot & state compliance KPIs; interactive `"Run Panic Heartbeat Test"`; transport-department non-compliance CSV export. | Live AIS-140 TCP/UDP binary listener, IRNSS/NavIC satellite lock bit parsing, CDAC/state Vahan permit sync. |
| **A.5** | **#24 Historical Fleet Replay** | In-memory downsampled telemetry ring buffer (`snapshots` sampled every `N` ticks up to rolling window, plus seeded multi-hour backfill so replay works immediately on boot); timeline scrubber (`Play/Pause`, `1x/2x/4x/8x`, jump-to-incident markers); per-bus speed/adherence chart alongside synchronized historical map playback; downloadable JSON/CSV replay inquiry report. | 90–365 day TimescaleDB compressed telemetry queries across 10,000+ buses. |
| **A.6** | **#8 Bunching Control with Actions** | Live consecutive-bus headway computation along each route direction from `#1` scheduled headway + active GPS positions; severity classification (`Bunched < 40% target headway`, `Gap > 160%`); actionable recommendation engine (`Hold at stop X for N min`, `Express skip`, `Short-turn`); 1-click `"Approve & Send"` issuing driver console instruction & modifying bus delay/layover behavior; daily bunching log. | Two-way audio/CAN announcement or ruggedized Android MDT push confirmation over MQTT. |
| **A.7** | **#4 Contract & Operator Billing (GCC)** | Multi-operator GCC master contracts (`rate_per_km`, `assured_km_per_bus_day`, SLA threshold matrix: OTP %, breakdown rate, device uptime); automatic daily/monthly bill calculation aggregating AVLS `eligible_km` (excluding cancelled/dead/breakdown/non-AIS140 km); itemized SLA penalty calculator; `"Approve"` / `"Dispute"` billing workflow w/ comments & scorecard trend. | SAP/Tally ERP GST e-invoicing integration and verified tamper-proof CAN odometer cross-checks. |

---

## 3. Functional Requirements from Original Client Proposal (`Document.docx`)

- **AVLS + PIS (§3.5.1):** Schedule adherence (early/late, bunching, missed trips, skipped stops); geofences for depots/terminals; trip playback and daily km/trip/punctuality KPIs feeding Depot MS; GTFS-aligned timetable data.
- **CCTV + Edge AI (§3.5.3):** Panic alert opening CCC response workflow within `≤ 10s`; forensic evidence reference + watermarked export with audit trail linked to incidents.
- **Depot MS (§3.5.4):**
  - *Schedule & Timetable:* Route master, stops, stages, trip timetable, vehicle blocks published downstream.
  - *Crew Management:* Licence & medical expiry alerts, duty rostering, leave, overtime, biometric/breath checks before duty.
  - *Reports & KPIs:* Fleet availability, km operated vs. scheduled, EPKM, MDBF.
- **CCC & SLAs (§3.5.5, §8):** Assigned/acknowledged/closed alert workflow with remarks, escalation timers, AIS-140 VLT & ERSS 112 compliance, device availability target (`98%` of fleet-days), service credits capped at a % of monthly fee (`#4` SLA penalty engine foundation).

---

## 4. Technical Requirements from the Technical Plan

- Build **Feature #1** as the platform hub before dependent modules so schedule data feeds AVLS adherence, ETIM stages, and `/passenger`.
- Replace random-walk `b["delay"]` (`sim.py`) with schedule-derived deviation against active trip milestones.
- Add 3 new navigation routes cleanly within `Shell.tsx`'s Stage 0.3 groups: `/planning` (Control/Planning), `/compliance` (Control Room), and `/contracts` (Operations & Commercial), plus extend `/depot`, `/safety`, and `/fleet` tabs without breaking existing workflows.
- Preserve all 19 existing `/api/*` endpoints and `/ws/live` payload compatibility; expose structured endpoints under `/api/planning/*`, `/api/crew/*`, `/api/compliance/*`, `/api/replay/*`, `/api/bunching/*`, and `/api/contracts/*` guarded by `Sim._lock` (`RLock`).
- Keep Light Apple Glass and Dark CCC Wall theme compliance (`CHART_TIP`, `var(--...)`, MapLibre light/dark compatibility) across all charts, Gantt boards, timelines, and tables.

---

## 5. Dependencies & Implementation Sequence

```
Stage 0 (Complete)
   ├──▶ #1 Scheduling & Dispatch Planner (A.1) ──┬──▶ #2 Crew Management with Rules (A.2)
   │                                             ├──▶ #8 Bunching Control (A.6)
   │                                             └──▶ #4 Contract & Operator Billing (A.7)
   ├──▶ #3 Incident Command with SOPs (A.3)
   ├──▶ #21 AIS-140 Compliance Dashboard (A.4) ───────▶ #4 Contract & Operator Billing (A.7)
   └──▶ #24 Historical Fleet Replay (A.5) ◀── (reads telemetry + #3 alert timestamps)
```

---

## 6. Backend APIs & Services Required

*(All endpoints protected by `Sim._lock` `RLock`; mutation endpoints trigger `notify_ws()` cleanly.)*

| Feature | Endpoints | Request / Response Key Payloads & Services |
|---|---|---|
| **#1** | `GET /api/planning?state=...&route=...`<br>`POST /api/planning/timetables`<br>`POST /api/planning/trips/generate`<br>`PATCH /api/planning/trips/{trip_id}`<br>`POST /api/planning/publish` | Timetable bands (`start`, `end`, `headway_min`); duty blocks `{block_id, bus_id, route, trips[]}`; trip reassignment w/ time-overlap validator (`HTTP 409` on bus conflict); stringline `planned_pts` vs `actual_pts`; `publish()` updates active AVLS adherence targets & `/api/eta`. |
| **#2** | `GET /api/crew?depot=...`<br>`POST /api/crew/allot`<br>`PATCH /api/crew/{crew_id}`<br>`GET /api/crew/{depot}/spares?trip_id=...` | Rule evaluator checks `rest_hours >= 10`, `weekly_hours <= 48`, `licence_expiry > today`, `medical_expiry > today`, `breath == "Pass"`, `skills` match (`E-bus` / ghat route); returns compliance violations + ranked eligible replacements. |
| **#3** | `GET /api/alerts/{id}/sop`<br>`POST /api/alerts/{id}/sop/{step_id}`<br>`GET /api/alerts/{id}/report` | Returns playbook steps + 4 nearest responders (`police`, `hospital`, `depot`, `tow`) computed from seeded `EMERGENCY_POIS`; step completion logs `{operator, ts, note}` and syncs alert status; `report` returns structured JSON / HTML dossier for closure print-to-PDF. |
| **#21** | `GET /api/compliance?state=...&depot=...`<br>`POST /api/compliance/{bus_id}/panic-test`<br>`GET /api/compliance/export?state=...` | Aggregates `bus_devices` VLT certificate expiry, packet interval health, ERSS 112 connectivity, and panic button test results; CSV download stream for RTO/transport commissioner audit. |
| **#24** | `GET /api/replay/window?state=...`<br>`GET /api/replay/frame?state=...&ts=...`<br>`GET /api/replay/bus/{bus_id}?from=...&to=...` | Telemetry sampler inside `Sim.tick()` records compact snapshots every 2 ticks into fixed-capacity ring buffer (plus deterministic pre-seeded history back to shift start); interpolates smoothly on timestamp query; includes incident markers in range. |
| **#8** | `GET /api/bunching?state=...&route=...`<br>`POST /api/bunching/{rec_id}/action` | Computes inter-bus corridor distance/time gap vs route's scheduled headway (`#1`); emits recommendations (`HOLD`, `SKIP_STOP`, `SHORT_TURN`); executing action logs instruction onto the target bus & adjusts simulation hold/speed cleanly + pushes `headway` WS event. |
| **#4** | `GET /api/contracts?state=...`<br>`POST /api/contracts/{id}/bills/generate`<br>`PATCH /api/contracts/bills/{bill_id}` | Computes GCC operator billable km (`active_km - dead_km - non_ais140_km`), compares vs `assured_km`, applies itemized SLA penalties (missed trips `#1`, breakdowns, device downtime `#21`, OTP shortfall), transitions `Draft → Approved / Disputed`. |

---

## 7. Database Entities & Relationships

| Entity | Prototype Store (`Sim`) | Production PostgreSQL / TimescaleDB Target | Key Foreign Keys & Indexes |
|---|---|---|---|
| **`timetables`** | `sim.timetables[route_code]` | `timetables (id, route_code, band_type, first_dep, last_dep, peak_headway_min, offpeak_headway_min, published_at)` | FK `route_code → routes(code)` |
| **`duty_blocks` / `trips`** | `sim.trips[trip_id]`, `sim.duty_blocks[block_id]` | `duty_blocks (id, depot_code, bus_id, shift)`, `trips (id, block_id, route_code, dir, sched_dep, sched_arr, act_dep, act_arr, bus_id, driver_id, conductor_id, status, delay_min)` | FK `route_code`, `bus_id`, `driver_id`, `conductor_id`; idx `(route_code, sched_dep)` |
| **`crew_profiles`** | Extended `sim.crew[depot_code]` | `crew (id, depot_code, role, licence_expiry, medical_expiry, skills_jsonb, rest_until, weekly_hours, leave_status)` | FK `depot_code → depots(code)` |
| **`sop_executions`** | `alert["sop"]` | `alert_sop_steps (id, alert_id, step_order, label, completed_by, completed_at, sla_sec, note)` | FK `alert_id → alerts(id)` |
| **`emergency_pois`** | `seed.EMERGENCY_POIS` | `emergency_pois (id, kind, name, phone, geom Geography(Point,4326), state)` | PostGIS `GIST(geom)` |
| **`vlt_devices`** | `bus["vlt"]` | `bus_devices (bus_id, imei, cert_expiry, packet_hz, last_packet_at, erss_112_ok, last_panic_test_at)` | PK/FK `bus_id → buses(id)` |
| **`telemetry_history`** | `sim.replay_ring` (`deque`) | TimescaleDB hypertable `telemetry_packets (ts, bus_id, lat, lng, speed, heading, route_code, adh, occ)` | Chunked by `ts`, idx `(bus_id, ts DESC)` |
| **`headway_actions`** | `sim.bunching_actions` | `dispatch_interventions (id, bus_id, route_code, kind, stop_id, duration_min, approved_by, issued_at, status)` | FK `bus_id`, `route_code`, `stop_id` |
| **`gcc_contracts` & `bills`** | `sim.contracts`, `sim.gcc_bills` | `operators`, `gcc_contracts (id, operator_id, state, rate_km, assured_km_day, sla_targets_jsonb)`, `gcc_bills (id, contract_id, period, eligible_km, penalties_jsonb, net_payable, status)` | FK `operator_id`, `contract_id` |

---

## 8. Frontend Screens, Components & Workflows

1. **New Route `/planning` (`#1`, later `#10/#26/#27/#28` tabs):**
   - Route selector, Timetable Band Editor, `"Generate Blocks"` & `"Publish to Live Fleet"` header CTAs.
   - Interactive Duty-Block Board (bus rows × shift timeline blocks, click/select reassignment with instant conflict banner).
   - Planned vs. Actual SVG Stringline Chart (`distance vs IST time`) + Headway/Bunching Summary (`#8`).
2. **Extended `/depot` (`Crew Planner` tab, `#2`):**
   - Compliance Alert Strip (`Expired Licence/Medical`, `Rest Breach`, `Breath Retest`).
   - `"Auto-Allot Crew to Duty Blocks"` action + Spare Crew Matcher modal showing distance & remaining weekly hours.
3. **Extended `/safety` & `AlertInbox.tsx` (`#3`):**
   - Interactive SOP Playbook Stepper inside incident detail panel + Escalation SLA Countdown bar + Nearest Responders Map/Table + `"Export Incident Dossier (PDF/Print)"`.
4. **New Route `/compliance` (`#21`):**
   - Fleet AIS-140 KPIs (`Certified %`, `Live Telemetry %`, `ERSS 112 Linked %`), Depot compliance comparison bar, filterable Bus VLT Audit Table w/ `"Trigger Panic Test"` and `"Export RTO CSV"`.
5. **Extended `/fleet` (`Replay` & `Bunching` controls, `#24`, `#8`):**
   - `"Live | Replay"` mode toggle isolating timeline scrubber (`Play/Pause/Speed`), per-bus speed & event sparkline, and incident pins cleanly without disrupting live WS reception.
   - Live Headway Alert cards (`"Hold Bus"`, `"Short-Turn"`, `"Approve & Dispatch"`) syncing immediately to the selected bus.
6. **New Route `/contracts` (`#4`):**
   - Operator Scorecard KPIs, Contract SLA rules panel, Monthly/Period Bill Builder (showing gross km, dead/invalid km deductions, SLA penalties, net payable), `"Approve"` / `"Dispute"` modal with immutable history log.

---

## 9. External Integrations & Hardware Dependencies

| Dependency | Prototype Handling | Production Interface Required (Confirm with Client) |
|---|---|---|
| AIS-140 VLT & Panic Button | Simulated packet metrics & test state inside `Sim`. | AIS-140 TCP/UDP / MQTT ingestion gateway, VLT IMEI/SIM ICCID provisioning registry. |
| State ERSS 112 Backend | Boolean flag `erss: true` + simulated acknowledgement status. | State Home Dept / ERSS 112 REST/SOAP alert endpoint + mutual-TLS cert. |
| Gate RFID/ANPR & Biometric/Breath | Seeded crew attendance/breath state + manual status edits. | Depot turnstile biometric webhook & ANPR/RFID gate API at depot edge server. |
| Emergency Responders Directory | Seeded realistic `EMERGENCY_POIS` near MH & pilot hubs. | State police / 108 ambulance directory geo-feed or verified depot static POI import. |
| PDF Incident & GCC Billing Docs | Browser clean print-stylesheet PDF + downloadable CSV/HTML reports. | Server-side PDF renderer (WeasyPrint/Playwright) + signed archive (S3) for formal billing. |

---

## 10. Security, Permissions & Audit Requirements

- **Role Gating (`Shell.tsx` / Production RBAC):**
  - `/planning`: `planner`, `depot`, `operator`.
  - `/compliance`: `operator`, `depot`, `planner`.
  - `/contracts`: `operator`, `planner` (plus finance/accounts review).
  - `/passenger` & `commuter` role: strictly excluded from `/planning`, `/compliance`, `/contracts`, `/safety`, crew PII, and GCC financial terms.
- **Audit Log Entries Required:** Every timetable publish (`#1`), crew rule override (`#2`), SOP step & incident closure (`#3`), ERSS/panic test (`#21`), bunching intervention (`#8`), and GCC bill approval/dispute (`#4`) must record `{actor, role, ts_ist, entity_id, action, summary}`.

---

## 11. Testing & Acceptance Criteria

- **Backend:** Unit tests verifying `Sim._lock` safety across all new endpoints, timetable trip-conflict rejection (`409`), crew rule enforcement (blocking expired licence / failed breath / rest breach), schedule-derived delay monotonicity, headway calculation accuracy, replay non-mutation of live buses, and GCC penalty arithmetic.
- **Frontend:** `npx tsc --noEmit`, `npx eslint src`, and `npm run build` exit `0`; verified Dark CCC & Light Glass legibility on `/planning`, `/compliance`, `/contracts`, `/fleet` Replay, and `/safety` SOP drawer; zero mobile horizontal overflow at `375px` viewport.

---

## 12. Phase A Completion Conditions

Phase A is complete **only when**:
1. All 7 features (`#1, #2, #3, #21, #24, #8, #4`) are implemented, wired end-to-end across backend + frontend, and verified with automated smoke tests + production build.
2. Synthetic random-walk bus delay is replaced by `#1` schedule adherence, and `/passenger` ETAs + ETIM read from the published plan.
3. No Stage 0 regression occurs across existing `/`, `/fleet`, `/india`, `/ticketing`, `/safety`, `/depot`, `/passenger` screens.

---

## 13. Risks, Assumptions & Client Decisions Required

- **Risk — Memory Growth in Replay (`#24`):** Fixed-size `deque(maxlen=...)` bounds RAM strictly so 24×7 prototype execution never leaks memory.
- **Risk — Rule Strictness vs. Demo Flow (`#2`):** Auto-allotment must support an audited `"Emergency Override (with Reason)"` or spare suggestions when seeded fleets hit deliberate shortages during demos.
- **Client Decision Required:**
  1. Confirm GCC SLA penalty thresholds (`rate_per_km`, `assured_km`, late-start grace minutes, device-uptime penalty slabs) for **Feature #4**.
  2. Confirm whether **Feature #13** (Smart E-Bus Charging Scheduler) should remain in Phase C or move up for an e-bus-heavy client demo.
  3. Provide official state AIS-140 & ERSS 112 compliance fields required for RTO reports (`#21`).
