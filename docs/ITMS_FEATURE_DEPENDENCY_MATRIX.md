# CYGNEX ITMS — Cross-Feature Dependency Matrix & Shared Data Model

> **Purpose:** Map every upstream/downstream dependency, shared database/simulation entity, WebSocket event channel, and anti-duplication boundary across **Stage 0 (Completed)** and **Features #1–#30 (Phases A–D)**.

---

## 1. End-to-End Integration Architecture Flow

```
                       ┌─────────────────────────────────────────────┐
                       │   Stage 0 Foundation (DONE: 0.1, 0.2, 0.3)  │
                       │ RLock · WS Sequence Fan-Out · IST · Theme/Role│
                       └──────────────────────┬──────────────────────┘
                                              ▼
                       ┌─────────────────────────────────────────────┐
                       │  #1 Scheduling & Dispatch Planner (PHASE A)  │
                       │  Canonical Timetables, Trips & Duty Blocks   │
                       └──────┬───────────────┬──────────────┬───────┘
                              │               │              │
              ┌───────────────▼──┐    ┌───────▼───────┐   ┌──▼──────────────────┐
              │ AVLS & Adherence │    │ AFCS & Stages │   │ Passenger & Crew    │
              │ #21, #24, #8, #4 │    │ #5, #15, #11  │   │ #2, #30, #7, #16-#20│
              └───────┬──────────┘    └───────┬───────┘   └──────────┬──────────┘
                      │                       │                      │
                      └───────────────┬───────┴──────────────────────┘
                                      ▼
                       ┌─────────────────────────────────────────────┐
                       │ Analytics, Depot Loops & Executive BI (C/D) │
                       │ #13 EV · #29/#9 Maint · #26/#27/#10/#28 Plan │
                       │ #23 Weather -> #22 Broadcast · #12/#14/#25 BI│
                       └─────────────────────────────────────────────┘
```

---

## 2. Complete 30-Feature Dependency Matrix

| # | Feature | Phase | Seq | Direct Upstream Dependencies | Direct Downstream Dependents | Shared Core Entities Read / Mutated |
|---|---|---|---|---|---|---|
| **1** | Scheduling & dispatch planner | A | A.1 | Stage 0 (`0.1–0.3`) | `#2, #4, #6, #8, #10, #13, #18, #26, #27, #28, #30` | **Writes:** `timetables`, `trips`, `duty_blocks` · **Drives:** `Sim.adherence`, `etas()` |
| **2** | Crew management with rules | A | A.2 | Stage 0, `#1` | `#6, #30` | **Reads/Writes:** `crew`, `duty_blocks`, `trips`, `leave_requests` |
| **3** | Incident command with SOPs | A | A.3 | Stage 0 | `#16, #18` | **Reads/Writes:** `alerts`, `alert_sop_steps`, `emergency_pois`, `audit_logs` |
| **21** | AIS-140 compliance dashboard | A | A.4 | Stage 0 | `#4, #25` | **Reads/Writes:** `bus_devices` (`vlt`), `alerts` (panic test), `audit_logs` |
| **24** | Historical fleet replay | A | A.5 | Stage 0, `#3` (alert markers) | `#18` (dispute playback), `#25` | **Reads:** `replay_ring` / `telemetry_packets`, `alerts` |
| **8** | Bunching control with actions | A | A.6 | `#1` (target headway) | `#30` (crew instruction inbox), `#25` | **Reads:** `trips`, `buses` · **Writes:** `dispatch_interventions` (`hold`/`skip`/`short_turn`) |
| **4** | Contract & operator billing (GCC) | A | A.7 | `#1` (scheduled vs dead/cancelled km), `#21` (device uptime) | `#26` (route cost), `#25` | **Reads:** `trips`, `buses`, `bus_devices` · **Writes:** `gcc_contracts`, `gcc_bills`, `audit_logs` |
| **5** | Concession engine & claim report | B | B.1 | Stage 0 (`0.1` revenue math) | `#15, #11, #20, #26, #25` | **Reads/Writes:** `concession_schemes`, `tickets` (`gross`/`discount`/`net`), `hotlisted_cards` |
| **15** | ONDC ticketing & unified QR | B | B.2 | Stage 0, `#5` | `#11, #6, #19, #20, #27` | **Writes:** `tickets` (`channel`, `qr_token`, `qr_status`) · **Updates:** `revenue` |
| **11** | Revenue protection & inspectors | B | B.3 | `#5, #15` | `#6` (festival ticket checks), `#12, #25` | **Reads:** `buses` (`trip_apc`, `today_pax`), `tickets`, `concessions` · **Writes:** `inspection_logs` |
| **7** | Marathi, Hindi and English support | B | B.4 | Stage 0 (`seed.py`) | `#22, #17` | **Reads:** `stops` (`name_mr`, `name_hi`), `i18n_dictionary` |
| **16** | Safe Ride for women | B | B.5 | Stage 0 (`0.3` banner), `#3` | `#30` (woman-conductor flag) | **Reads:** `buses`, `devices` · **Writes:** `trip_shares`, `alerts` (`panic` SOS) |
| **18** | Complaints with SLA tracking | B | B.6 | `#1` (trip lookup), `#3` (video clip link) | `#25` | **Reads:** `trips`, `buses`, `alerts` · **Writes:** `grievances` |
| **22** | Disruption broadcast | B | B.7 | `#7` (trilingual templates), `#15` (ETIM channel) | `#23` (weather handoff), `#30` | **Writes:** `disruption_broadcasts`, WS `broadcast` frame |
| **6** | Festival operations planner | B | B.8 | `#1, #2, #11, #15` | `#25` | **Reads/Writes:** `special_events`, `event_allocations`, `trips`, `crew`, `tickets` |
| **13** | Smart e-bus charging scheduler | C | C.1 | `#1` (next duty distance) | `#9` (battery thermal cycles), `#26, #14, #12` | **Reads:** `buses` (`soc`), `trips` · **Writes:** `ebus_chargers`, `charging_schedules` |
| **29** | Spare-parts inventory | C | C.2 | Stage 0 (`jobcards`) | `#9, #26` (maintenance cost), `#25` | **Reads/Writes:** `spare_parts`, `jobcard_parts`, `jobcards` |
| **9** | Predictive maintenance | C | C.3 | `#29` (suggested SKUs), `#13`, Stage 0 (`ai_events`) | `#25` | **Reads:** `buses`, `ai_events` · **Writes:** `component_health`, `jobcards` (`Predictive AI`) |
| **30** | Driver & conductor app | C | C.4 | `#1, #2, #3, #8, #15, #16, #22` | `#17` (assist ping), `#19` (found item) | **Reads:** `trips`, `crew`, `dispatch_interventions`, `broadcasts` · **Writes:** `leave_requests`, `alerts`, `jobcards` |
| **26** | Route profitability & rationalization | D | D.1 | `#1, #4, #5, #13, #29` | `#10, #28, #25` | **Reads:** `routes`, `tickets`, `gcc_bills`, `fuel`, `jobcard_parts` |
| **27** | Bus-stop demand heatmap | D | D.2 | `#1, #5, #15` | `#10, #25` | **Reads:** `stops`, `tickets` (`from_stop`, `to_stop`), `buses` (`trip_apc`) |
| **10** | Demand forecasting & extra trips | D | D.3 | `#1, #26, #27` | `#28`, writes back to `#1` | **Reads:** `tickets`, `trips` · **Writes (via #1):** extra `trips` |
| **28** | What-if simulator | D | D.4 | `#1, #26, #10` | Commits back to `#1` on user confirmation | **Reads:** `routes`, `trips`, `buses` (stateless until Commit) |
| **23** | Weather & road alerts | D | D.5 | `#22`, Stage 0 (`FleetMap`) | `#22` (1-click disruption push) | **Reads:** `routes`, `buses` · **Writes:** `weather_hazards` |
| **17** | Accessibility for disabled riders | D | D.6 | `#7, #30` | — | **Reads:** `buses` (`accessible`), `etas()` · **Writes:** `accessibility_pings` (to `/crew`) |
| **19** | Lost & found | D | D.7 | `#15` (ticket history), `#30` (ETIM/crew log) | — | **Reads:** `tickets`, `trips` · **Writes:** `lost_found_items` |
| **20** | Passes & NCMC wallet | D | D.8 | `#5, #15` | Enforcement checked in `_ticket()` (`#5/#15`) | **Reads/Writes:** `wallets`, `hotlisted_cards`, `tickets` |
| **12** | Daily operations briefing | D | D.9 | `#1–#5, #11, #13` | `#25` | **Reads (read-only aggregator):** `kpis`, `planning`, `revenue`, `safety`, `charging` |
| **14** | Carbon & ESG dashboard | D | D.10 | `#13` (e-bus kWh), fleet km | `#25` | **Reads (read-only aggregator):** `buses` (`fuel`, `today_km`), `charging_schedules` |
| **25** | Management summary & reports | D | D.11 | All Phases (A–D) | Executive Sign-Off | **Reads:** all domain summaries · **Writes:** `scheduled_reports`, CSV/PDF exports |

---

## 3. Critical Path & Anti-Duplication Rules

1. **Critical Path Order:** Stage 0 (`DONE`) → `#1 Scheduling Hub` → `#2 Crew Rules` / `#8 Bunching` / `#4 GCC Billing` → `#5 Concessions` → `#15 ONDC/QR` → `#11 Inspectors` / `#6 Festivals` → `#13 Charging` / `#30 Crew App` → `#26 Profitability` → `#10 Forecast` → `#25 Reports`.
2. **No Duplicate State Engines Allowed:**
   - Do **not** build a separate delay simulator inside `#8` or `#4` — read `#1` active trips.
   - Do **not** build separate ticket totals inside `#5`, `#15`, `#11`, or `#26` — all read canonical `Sim.tickets` & `bus["mode_totals"]`.
   - Do **not** build separate crew rosters in `#2`, `#6`, and `#30` — all mutate canonical `Sim.crew` & `Sim.duty_blocks`.
3. **WebSocket Event Bus Extension (`/ws/live`):** Keep sequential `_ws_events` (`seq > since_seq`) delivering compact deltas (`alert`, `ticket`, `trip`, `headway`, `broadcast`, `jobcard`, `grievance`, `crew_ping`). Commuter `/passenger` remains decoupled from operator incident feeds, polling public broadcasts/ETAs cleanly.
