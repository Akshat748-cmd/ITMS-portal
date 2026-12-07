# CYGNEX ITMS — Phase D Detailed Plan: Insight, Planning & Commuter Polish

> **Implementation Sequence:** `#26` → `#27` → `#10` → `#28` → `#23` → `#17` → `#19` → `#20` → `#12` → `#14` → `#25`  
> **Priority:** `8` P2 (Should Have) + `3` P3 (Nice to Have: `#28, #14, #19`) · **Prerequisite:** Stage 0, Phases A–C Complete  
> **Primary Benchmark Alignment:** `Document.docx` (§3.5.1, §3.5.2, §3.5.4) · `ITMS_30_Feature_Plan.pdf` (Groups C, D, E, F, G) · Optibus/Swiftly Analytics · PM E-Drive Carbon Reporting · AIS-052 & MoRTH Accessibility

---

## 1. Business Objective & Expected Outcome

Transform the operational platform into an intelligent strategic planning suite, executive decision engine, and inclusive commuter portal — closing the analytics feedback loop (`#10` & `#28` back into `#1`) and packaging tender-ready MIS exports (`#25`, `#14`, `#12`):

- **Expected Outcome:**
  1. Planners analyze true route profitability (`EPKM - cost/km`), inspect boarding/OD demand heatmaps, forecast hourly shortfalls, and run risk-free What-If simulations that push approved trips straight back into `#1` live schedules (`#26, #27, #10, #28`).
  2. CCC operators overlay simulated monsoon/ghat landslide polygons onto `FleetMap` with 1-click `#22` disruption broadcasts (`#23`).
  3. Disabled commuters access AIS-052 bus filtering, boarding assistance alerts wired to `/crew` (`#30`), and large-text / voice mode (`#17`); all riders recover lost items via conductor matching (`#19`) and self-manage NCMC wallets/passes (`#20`).
  4. Senior management receives automated plain-language daily briefings (`#12`), PM E-Drive Carbon/ESG scores (`#14`), and a unified MD Report Library (`#25`).

---

## 2. Features Included & Exact Scope (Prototype vs. Production)

| Seq | Feature | Priority | Prototype Scope (Stage 4 Build) | Deferred Production / External Scope |
|---|---|---|---|---|
| **D.1** | **#26 Route Profitability & Rationalization** | P2 | Compute per-route P&L using AFCS/concession net revenue (`#5`, `#15`) minus operational cost (`fuel/kWh #13 + GCC rate #4 + crew/spares #29`); Demand-vs-Profit quadrant scatter plot in `/planning`; auto recommendations (`Add Peak Buses`, `Trim Off-Peak`, `Merge Corridor`). | Audited ERP accrual cost-center accounting & fixed overhead allocations. |
| **D.2** | **#27 Bus-Stop Demand Heatmap** | P2 | Aggregate ticket `(from_stop, to_stop)` pairs + APC load telemetry; MapLibre `heatmap` layer in `/planning` sized by boardings + top Origin–Destination corridor table filtered by time band & concession/channel type. | TimescaleDB multi-year OD continuous aggregates across 10M+ trips. |
| **D.3** | **#10 Demand Forecasting & Extra Trips** | P2 | Hourly predicted ridership vs `#1` scheduled seat capacity curves per route; peak-hour overcrowding alerts (`"Add 2 extra trips 17:00–19:00"`); 1-click `"Insert Into Schedule"` button appending new trips directly into `#1` timetables & duty blocks. | External ML pipeline (Prophet/XGBoost) incorporating holidays, weather & school calendars. |
| **D.4** | **#28 What-If Simulator** | P3 | Stateless scenario engine in `/planning` (`delta_buses`, `headway_min`, `fare_pct`, `class_mix`); side-by-side comparison of current vs predicted OTP %, average load %, fleet km, and route profit; explicit `"Apply Scenario to Live Plan (#1)"` commit hook. | Agent-based transit microsimulation over road traffic graphs. |
| **D.5** | **#23 Weather & Road Alerts** | P2 | Simulated IMD monsoon rainfall & Konkan/Malshej/Kasara ghat landslide hazard polygons rendered as MapLibre GeoJSON fill/outline layers; automatic spatial intersection listing affected routes & active buses; suggested diversion path & 1-click handoff pre-filling `#22` Disruption Broadcast composer. | Live IMD weather radar API, NHAI/state highway closure feeds & dynamic routing engines. |
| **D.6** | **#17 Accessibility for Disabled Riders** | P2 | Add `accessible` (`low_floor`, `wheelchair_ramp`, `audio_pis`) attributes to `ROUTES`/`buses` (`seed.py`); toggle filter `"Accessible buses only"` in `/passenger`; `"Request Ramp / Priority Assistance"` button sending live alert to conductor's `/crew` (`#30`) workspace; persistent **Large Text + High-Contrast + Audio Announcement** accessibility toggle. | On-bus ramp limit-switch sensor telemetry & certified NVDA/TalkBack screen-reader accessibility audit. |
| **D.7** | **#19 Lost & Found** | P3 | `"Report Lost Item"` modal on commuter ticket/history in `/passenger`; conductor `"Log Found Item"` action in `/crew` (`#30`); automatic route + timestamp matching linking items to depot Lost & Found custody register in `/depot`; notification badge on commuter ticket tracker when a potential match is logged. | Warehouse barcode tagging, photo comparison CV, & ID-verified OTP collection desk software. |
| **D.8** | **#20 Passes & NCMC Wallet** | P2 | Commuter virtual wallet & pass manager tab on `/passenger`: view linked NCMC/closed-loop card balance, active Daily/Monthly/Student passes, transaction ledger, simulated UPI Top-Up, and instant `"Hot-List Lost Card"` syncing live to ETIM/`#5` blocklist checks. | NPCI RuPay/NCMC offline balance balance-update script (L2 terminal cap) & issuing bank KYC API. |
| **D.9** | **#12 Daily Operations Briefing** | P2 | Deterministic natural-language Morning Briefing card/drawer on `/` Overview summarizing prior shift & today's status across `#1` punctuality, `#5`/`#15` revenue, `#3` critical incidents, `#11` highest leakage route, and `#13` e-bus readiness — with clickable deep-links and Markdown/print-PDF export. | LLM-assisted narrative generation & scheduled 07:00 IST SMTP dispatch. |
| **D.10** | **#14 Carbon & ESG Dashboard** | P3 | Dedicated `ESG & Carbon` tab inside `/reports`: calculates CO₂ avoided (`kg` & `tonnes`), diesel litres displaced, grid kWh intensity (`kg CO₂/kWh`), trees-equivalent, and emissions per passenger-km across e-buses vs diesel fleet; depot/route leaderboard + CSV export. | Verified BEE / CEA regional grid emission factor certification & PM E-Drive compliance filing API. |
| **D.11** | **#25 Management Summary & Reports** | P2 | New `/reports` screen: MD Executive Scorecard (`8–10` KPIs + state/trend sparklines), unified filterable **Report Library** consolidating all phase outputs (`Daily Ops`, `GCC Billing`, `Concession Claim`, `AIS-140`, `Leakage Audit`, `ESG`), instant CSV download & clean print-to-PDF formatter, plus simulated `"Schedule Email Digest"` configuration. | Async background Excel (`.xlsx`) / PDF job queue with S3 archival & SMTP relay. |

---

## 3. Functional Requirements from Original Client Proposal (`Document.docx`)

- **AVLS + AFCS Analytics (§3.5.1, §3.5.2):** Origin–Destination (OD) matrix, hourly/route/stop-pair revenue analytics, closed-loop smart card hot-listing/blocklist enforcement & refunds, daily/monthly punctuality & profitability MIS reports.
- **Depot KPIs (§3.5.4):** Verified cost/km vs EPKM, load factor, and MDBF consolidated cleanly for senior management.
- **Governance & Reporting (§4.1, §8):** Monthly SLA reporting & automated daily MIS delivery (`e.g. daily by 10:00` in §8 SLA table).

---

## 4. Technical Requirements from the Technical Plan

- Ensure **closed-loop feedback**: `#10` Extra Trips & `#28` What-If Simulator write ONLY to `#1` Planning endpoints rather than duplicating scheduling code; `#23` Weather hands off directly to `#22` Broadcast.
- Use MapLibre GL native `heatmap` layer cleanly inside `FleetMap.tsx` (supporting both Light Voyager & Dark Matter basemaps without losing heatmap source on `style.load`).
- Consolidate `/reports` as the single executive analytics hub alongside `/planning` tabs so `Shell.tsx` stays within the 14-screen ceiling cleanly organized by persona.

---

## 5. Dependencies & Implementation Sequence

```
Phases A, B & C Complete
   ├──▶ #26 Route Profitability ──┐
   ├──▶ #27 Demand Heatmap ───────┼──▶ #10 Demand Forecasting ──▶ #28 What-If Simulator (writes to #1)
   ├──▶ #23 Weather & Road Alerts (links #22 Broadcast)
   ├──▶ #17 Accessibility (links #7 & #30 Crew)
   ├──▶ #19 Lost & Found (links #15 & #30 Crew)
   ├──▶ #20 Passes & NCMC Wallet (links #5 & #15 Blocklist)
   ├──▶ #12 Daily Ops Briefing (summarizes #1-#5, #11, #13)
   ├──▶ #14 Carbon & ESG (reads #13 & fleet km)
   └──▶ #25 Management Summary & Reports (consolidates all phase reports)
```

---

## 6. Backend APIs & Services Required

| Feature | Endpoints | Key Payloads & Services |
|---|---|---|
| **#26** | `GET /api/planning/profitability?state=...` | Per-route `revenue_net`, `est_cost`, `profit`, `margin_pct`, `epkm`, `cost_per_km`, `quadrant`, and rule-based `recommendation`. |
| **#27** | `GET /api/planning/demand-heatmap?state=...&band=...&mode=...` | Stop weights `[lat, lng, boardings]`, top `25` `(from, to)` OD corridor pairs, filterable by time band & ticket mode/concession. |
| **#10** | `GET /api/planning/forecast?route=...`<br>`POST /api/planning/forecast/apply` | Hourly `[predicted_demand, scheduled_seats, utilization_pct, shortfall]`; `apply` invokes `#1` schedule helper cleanly to insert suggested trips. |
| **#28** | `POST /api/planning/simulate` | Pure/stateless read of route baseline applying `{extra_buses, headway_min, fare_delta_pct}`; returns `{before, after}` metrics; optional `"Apply"` posts to `#1`. |
| **#23** | `GET /api/weather?state=...`<br>`POST /api/weather/{zone_id}/toggle` | Hazard GeoJSON polygons (`Konkan`, `Malshej Ghat`, `Kasara Ghat`, urban flood zones), affected route IDs, diversion advisories & broadcast template payload (`#22`). |
| **#17** | `POST /api/passenger/assist`<br>`GET /api/eta/{stop_id}?accessible_only=true` | Flags `bus["accessible"]` metadata; `assist` appends boarding notification `{stop_id, bus_id, need}` to `/crew` workspace & emits `crew_ping` WS frame. |
| **#19** | `GET /api/lost-found?state=...`<br>`POST /api/lost-found/lost`<br>`POST /api/lost-found/found`<br>`PATCH /api/lost-found/{id}` | Stores lost claims & conductor found reports; auto-matches on `(route, stop_corridor, time_window)` and updates status `Open → Matched → Returned`. |
| **#20** | `GET /api/wallet/{card_id}`<br>`POST /api/wallet/{card_id}/topup`<br>`POST /api/wallet/{card_id}/hotlist` | Returns balance, active passes & ledger; `hotlist` inserts `card_id` into `sim.hotlisted_cards`, immediately checked by `_ticket()` (`#5`, `#15`, `/passenger`). |
| **#12** | `GET /api/briefing?state=...` | Deterministic aggregator formatting top highlights, risk warnings, and direct drill-down hrefs across Overview, Safety, Ticketing, Planning & Depot. |
| **#14** | `GET /api/reports/esg?state=...` | Computes `diesel_avoided_l`, `co2_saved_kg`, `trees_eq`, `co2_per_pax_km`, by depot & corridor. |
| **#25** | `GET /api/reports/summary?state=...`<br>`GET /api/reports/export?kind=...&format=csv` | Executive KPI bundle + streaming CSV generator supporting all report types (`ops`, `gcc`, `concession`, `ais140`, `leakage`, `esg`) + scheduled digest preferences store. |

---

## 7. Database Entities & Relationships

| Entity | Prototype Store (`Sim`) | Production PostgreSQL / TimescaleDB Target | Relationships |
|---|---|---|---|
| **`demand_aggregates`** | Computed from `sim.tickets` + seeded corridor profile | TimescaleDB cagg `stop_demand_hourly (bucket, route_code, from_stop, to_stop, pax, revenue)` | Indexed `(route_code, bucket)` |
| **`weather_zones`** | `sim.weather_zones` | `weather_hazards (id, name, state, severity, polygon Geometry(Polygon,4326), diversion_note, active)` | PostGIS spatial overlap query |
| **`assist_requests`** | `sim.assist_pings` | `accessibility_pings (id, bus_id, stop_id, kind, status, created_at)` | FK `bus_id`, `stop_id` |
| **`lost_found_items`** | `sim.lost_found` | `lost_found_items (id, kind, route_code, depot_code, ticket_id, item_desc, matched_id, status, ts)` | FK `route_code`, `depot_code` |
| **`ncmc_cards` & `passes`** | `sim.wallets` & `sim.hotlisted_cards` | `transit_cards (card_id, balance_inr, active_pass_jsonb, status, hotlisted_at)`, `card_txns` | Checked on `tickets` write |
| **`report_schedules`** | `sim.report_schedules` | `scheduled_reports (id, report_kind, cron_expr, recipients, state, last_sent_at)` | Audited by role |

---

## 8. Frontend Screens, Components & Workflows

1. **Extended `/planning` (`Profitability`, `Demand Map`, `Forecast`, `Simulator` tabs):**
   - `Profitability`: Recharts Quadrant Scatter Chart + P&L table w/ rationalization badges.
   - `Demand Map`: MapLibre Heatmap view + Top OD pairs matrix w/ corridor filters.
   - `Forecast`: Hourly capacity vs demand chart + 1-click `"Add Suggested Trips"` toast confirming live insertion into `Timetable` tab (`#1`).
   - `Simulator`: Interactive sliders (`Extra Buses`, `Headway`, `Fare %`), Live vs Predicted delta cards, `"Apply to Live Plan"`.
2. **Extended `/fleet` & `/` (`#23`, `#12`):**
   - `#23` Weather Toggle pill on `FleetMap` showing Monsoon/Ghat polygons & `"Broadcast Affected Routes"` button linking straight to `#22` composer.
   - `#12` Morning Ops Briefing collapsible card/drawer on `/` Overview with `"Download Brief"`.
3. **Extended `/passenger` + `/crew` + `/depot` (`#17`, `#19`, `#20`):**
   - `/passenger`: Accessibility Filter + High-Contrast/Large-Text/Voice mode + `"Need Ramp / Assistance"` button; Lost & Found report form; `"NCMC & Passes"` wallet drawer (`Recharge` demo, `Hot-List Card`).
   - `/crew`: Live Ramp Assistance Alert Toast (`#17`) + 1-tap `"Log Found Item"` (`#19`).
   - `/depot`: Lost & Found Depot Custody Register section.
4. **New Route `/reports` (`#14`, `#25`):**
   - MD Executive 10-KPI Scorecard (`Ops`, `Finance`, `Safety`, `EV`), `ESG & Carbon` tab (`#14`), and unified Report Library (`Download CSV` / `Print PDF` / `Schedule Digest`).

---

## 9. External Integrations & Hardware Dependencies

| Dependency | Prototype Handling | Production Interface Required |
|---|---|---|
| **IMD / NHAI Hazards** | Simulated ghat/monsoon GeoJSON polygons in `Sim`. | IMD weather warnings API + NHAI traffic/closure webhooks. |
| **Voice TTS & Accessibility** | Browser `window.speechSynthesis` + WCAG large-text CSS classes. | Multi-language neural TTS audio clips on bus PA + certified screen-reader WCAG 2.1 AA audit. |
| **NCMC Offline Card Balance** | Simulated backend wallet + hotlist flag check. | NPCI NCMC bank acquirer & RuPay SAM offline terminal key injection. |
| **Scheduled Report Email/PDF** | Client CSV blob download + browser print PDF + config store. | Background Celery/Temporal worker + SES/SMTP + S3 report archive. |

---

## 10. Security, Permissions & Audit Requirements

- **Role Gating:**
  - `/reports` (`#14`, `#25`) restricted to `operator`, `planner`, `depot` (executive summary/downloads).
  - `/passenger` Wallet (`#20`) masks card PAN digits (shows last 4 digits only) and forbids commuter lookup of arbitrary other card IDs without session ownership.
  - What-If Scenario commits (`#28`), NCMC card hot-listing (`#20`), and Lost-Item handover closures (`#19`) log immutable `audit_logs`.

---

## 11. Testing & Acceptance Criteria

- **Profitability & Heatmap Reconciliation:** Verify sum of route revenues in `/api/planning/profitability` matches `/api/revenue` total; verify OD heatmap boardings reflect newly booked `/api/tickets`.
- **Feedback Loops Verified:** Adding extra trips in `#10` and applying What-If in `#28` both increase scheduled trip counts in `#1` `/api/planning`; toggling `#23` Weather alert pre-populates `#22` Broadcast targets.
- **Hot-List Enforcement (`#20`):** Hot-listing a card blocks concession/wallet ticket creation for that card on both ETIM (`/ticketing`) and `/passenger`.
- **Accessibility & Multi-Channel (`#17`, `#19`):** Assistance ping triggers inside `/crew`; matching lost/found item updates commuter status; `tsc`, `eslint`, and `next build` pass cleanly.

---

## 12. Phase D Completion Conditions

1. All 11 Phase D features (`#26, #27, #10, #28, #23, #17, #19, #20, #12, #14, #25`) complete and cross-linked across all 14 unified application screens.
2. Zero unverified claims in reports (`#12`, `#14`, `#25`) — simulated inputs (weather polygons, What-If elasticities, grid emission defaults) remain clearly labeled.

---

## 13. Risks, Assumptions & Client Decisions Required

- **Client Decision 1 (`#14`):** Confirm exact CEA grid emission factor (`kg CO₂ / kWh`) and baseline diesel mileage (`km/L`) approved for client ESG / PM E-Drive filings.
- **Client Decision 2 (`#26`, `#28`):** Confirm internal depot/crew overhead cost assumptions used in route P&L and fare elasticity sensitivity (`#28`).
- **Client Decision 3 (`#25`):** Confirm exact MIS report templates & recipient hierarchy required by the client's transport department.
