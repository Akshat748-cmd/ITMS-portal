# CYGNEX ITMS — Phase C Detailed Plan: Depot & E-Bus Operations

> **Implementation Sequence:** `#13` → `#29` → `#9` → `#30`  
> **Priority:** `#13` (**P1**), `#29` (**P2**), `#9` (**P2**), `#30` (**P2**) · **Prerequisite:** Stage 0, Phase A (`#1`, `#2`, `#3`, `#8`), Phase B (`#15`, `#22`) Complete  
> **Primary Benchmark Alignment:** `Document.docx` (§3.5.4 Depot MS, §8.2 AMC/Spares) · `ITMS_30_Feature_Plan.pdf` (Groups C, D, G, H) · PM e-Bus Sewa (14,028 e-buses) · Maharashtra Off-Peak ToD Tariffs & `240 kW+` Charger / `10 MW` Depot Load Limits

---

## 1. Business Objective & Expected Outcome

Modernize daily ground operations inside depots and cabs by linking electric bus energy optimization, spares inventory, predictive health analytics, and crew mobile execution directly to the schedule (`#1`) and control room (`#3`, `#8`, `#22`):

- **Expected Outcome:**
  1. E-bus depots assign buses cleanly across `240 kW+` DC fast chargers, maximize cheap off-peak Time-of-Day electricity (`23:00–06:00`, saving up to `25%`), cap aggregate load under depot transformer limits (e.g., `10 MW` per 100-bus depot), and prevent range-shortfall dispatches (`#13`).
  2. Depot stores maintain real-time part SKUs, reorder thresholds, and issue parts directly against maintenance job cards so every breakdown or preventive task computes real cost-per-bus (`#29`).
  3. Telemetry-driven component health models (`brakes`, `tyres`, `battery`, `engine`, `ac`) catch failures 7 days early and auto-raise pre-stocked job cards to improve fleet MDBF (`#9`).
  4. Drivers and conductors get one mobile-first operational workspace (`/crew`, `#30`) uniting today's `#1` duty card, `#8` dispatch instructions, `#17` assistance pings, `#19` found items, leave requests (`#2`), breakdown reporting, and safety coaching scores — replacing manual registers and avoiding duplicated crew UIs.

*(Note per Roadmap Plan: `#13` Smart E-Bus Charging Scheduler is **P1** and may be pulled forward into Phase A/B if a pure e-bus PM e-Bus Sewa buyer leads the tender demo.)*

---

## 2. Features Included & Exact Scope (Prototype vs. Production)

| Seq | Feature | Prototype Scope (Stage 3 Build) | Deferred Production / External Scope |
|---|---|---|---|
| **C.1** | **#13 Smart E-Bus Charging Scheduler** | Extend `Fuel & Energy` tab in `/depot` for depots operating `E-bus` fleets (`MH-SWG`, `MH-KOP`, `MH-NGP`, `GA-PNJ`, `GJ-AHD`, `DL-ISB`); simulated `240 kW` dual-gun charger bay board (plugged bus, SoC %, estimated finish time); overnight ToD optimizer shifting charging into `23:00–06:00` off-peak tariff (`25%` cheaper) vs depot MW cap curve (`10 MW` threshold/alert); Duty-Range Checker comparing current/planned SoC vs `#1` scheduled km (`Range Shortfall` warning). | Live OCPP 1.6J / 2.0.1 CSMS WebSocket integration with Delta/ABB/Exicom chargers and DISCOM AMI smart-meter demand controller. |
| **C.2** | **#29 Spare-Parts Inventory** | New `Stores` tab in `/depot` with per-depot parts master (`Brake Pads`, `Leaf Springs`, `IGBT Cooling Fan`, `ETIM Battery`, `LED Strip`, `DMS Lens`, `Tyres`); stock quantity, unit cost, minimum reorder level alerts, and Purchase Request (PR) log; link `"Issue Parts"` directly onto any open `jobcard` updating repair parts list & bus maintenance cost ledger. | Tally/SAP ERP procurement approval workflows, GST vendor POs, and barcode/RFID warehouse handheld scanners. |
| **C.3** | **#9 Predictive Maintenance** | Deterministic component health engine inside `Sim` (`brakes`, `tyres`, `hv_battery`/`engine`, `hvac`) decaying with `today_km`, overspeed/collision/AI harsh-driving events (`#3`), charger thermal cycles (`#13`), and open device faults; 7-Day Failure Risk Rank List inside `/depot` `Maintenance` tab; 1-click `"Auto-Raise Predictive Job Card"` pre-attaching suggested SKUs from `#29`; before/after depot MDBF comparison trend. | Live J1939 CAN-bus / BMS OEM telematics ingestion and ML survival-regression training pipelines. |
| **C.4** | **#30 Driver & Conductor App** | Mobile-first responsive workspace at `/crew` (`375px` phone-optimized + desktop simulator switcher) tied to canonical `#2` crew + `#1` trip records: Today's Duty Card (assigned bus, `#1` trip blocks, stops, timings); live CCC inbox receiving `#8` Hold/Short-Turn instructions & `#22` disruption alerts; 1-tap Breakdown / Incident Report (photo upload preview stub + auto-creates `#3` alert + depot job card); Leave Application syncing live to `#2` Crew Planner; Driver Safety Score & personalized coaching tips from AI events. *(Single unified mobile crew surface that also absorbs `#17` accessibility pings & `#19` found-item ETIM log in Phase D.)* | Native Android/Kotlin APK wrapped with MDM kiosk lock, physical ETIM thermal SDK integration, and offline SQLite queue. |

---

## 3. Functional Requirements from Original Client Proposal (`Document.docx`)

- **Depot MS (§3.5.4):**
  - *Fleet Maintenance:* Preventive maintenance by km/days, breakdown & job cards, daily mobile vehicle checklist, warranty/tyre tracking, camera/ETIM health tickets.
  - *Stores & Spares:* Parts master, minimum stock alerts, purchase indents, issue against job card, maintenance cost per bus.
  - *Fuel / Energy:* Diesel/CNG dispensing and **e-bus charging log per bus**, km/L or kWh/km, anomaly alerts.
  - *Crew Self-Service & Scorecard:* Monthly composite driver score combining over-speed, harsh driving, fatigue alerts, punctuality, and complaints; overtime/leave integration.
- **O&M Spares (§8, §8.2):** Depots hold critical spare-parts inventory to replace faulty VLT/ETIM/NVR/mechanical parts before the next day's first trip.

---

## 4. Technical Requirements from the Technical Plan

- Integrate `#13`, `#29`, and `#9` cleanly inside existing `/depot` (`Maintenance`, `Energy`, and `Stores` tabs) without creating disconnected micro-apps.
- Ensure **zero duplicated crew or ticket logic**: `/crew` (`#30`) must read from canonical `Sim.crew`, `Sim.trips`, `Sim.jobcards`, and `Sim.bunching_actions`, acting as the consolidated crew interface.
- Keep ToD tariff window (`23:00–06:00 IST`) and depot MW cap calculations consistent with India `Asia/Kolkata` timezone helpers established in Stage 0.2.
- Support Theme Light/Dark CCC and clean mobile ergonomics (`min-h-11`, `375px`–`430px` layout fit) on `/crew` and `/depot`.

---

## 5. Dependencies & Implementation Sequence

```
Phase A (#1 Trips, #2 Crew Rules, #3 Alerts, #8 Dispatch Actions) + Phase B (#15 QR, #22 Broadcasts)
   ├──▶ #13 Smart E-Bus Charging Scheduler (C.1) ◀── (#1 Duty Km Requirements)
   ├──▶ #29 Spare-Parts Inventory (C.2) ◀── (Stage 0 Jobcards)
   │        └──▶ #9 Predictive Maintenance (C.3) ◀── (#13 Charger Cycles, AI Events)
   └──▶ #30 Driver & Conductor App (C.4) ◀── (#1, #2, #3, #8, #22)
```

---

## 6. Backend APIs & Services Required

| Feature | Endpoints | Request / Response Key Payloads & Services |
|---|---|---|
| **#13** | `GET /api/depots/{code}/charging`<br>`POST /api/depots/{code}/charging/optimize`<br>`POST /api/depots/{code}/chargers/{id}/assign` | Returns charger bays (`240 kW`), active vehicle `soc`, next `#1` duty required km/kWh, hourly depot MW curve vs ceiling (`10 MW` default), peak vs off-peak tariff bill & INR saved; `optimize()` schedules plugged buses into `23:00–06:00` slots without exceeding MW cap and flags range risks. |
| **#29** | `GET /api/depots/{code}/stores`<br>`POST /api/depots/{code}/stores/issue`<br>`POST /api/depots/{code}/stores/indent` | Lists depot parts SKU stock, reorder levels & low-stock flags; `issue` decrements inventory atomically inside `Sim._lock`, appends `{part_id, qty, unit_cost}` onto target `jobcard` & bus maintenance cost ledger (`409` if stock insufficient). |
| **#9** | `GET /api/depots/{code}/predictive`<br>`POST /api/depots/{code}/predictive/{bus_id}/jobcard` | Computes 0–100 health scores (`brakes`, `tyres`, `battery_or_engine`, `ac`) + 7-day failure probability (`High/Med/Low`) & recommended `#29` parts; creates job card tagged `source="Predictive AI"` and pre-links suggested parts. |
| **#30** | `GET /api/crew/{crew_id}/workspace`<br>`POST /api/crew/{crew_id}/breakdown`<br>`POST /api/crew/{crew_id}/leave`<br>`POST /api/crew/{crew_id}/instructions/{inst_id}/ack` | Returns consolidated duty card (`#1` trips), `#8` dispatch instructions, `#22` corridor broadcasts, `#30` coaching score & recent AI feedback; `breakdown` creates a critical/high alert (`#3`) + depot job card simultaneously; `leave` submits request into `#2` Crew Planner queue. |

---

## 7. Database Entities & Relationships

| Entity | Prototype Store (`Sim`) | Production PostgreSQL / TimescaleDB Target | Relationships |
|---|---|---|---|
| **`ebus_chargers` & `charge_slots`** | `sim.chargers[depot_code]` | `ebus_chargers (id, depot_code, rated_kw, status, current_bus_id)`, `charging_schedules (id, bus_id, charger_id, slot_start, slot_end, target_soc, est_kwh, tariff_band)` | FK `depot_code`, `bus_id`; linked to `#1` next trip km |
| **`spare_parts` & `jobcard_parts`** | `sim.parts[depot_code]`, `jc["parts"]` | `spare_parts (id, depot_code, sku, name, unit_cost, qty_on_hand, reorder_level)`, `jobcard_parts (jobcard_id, part_id, qty, issued_at, issued_by)` | FK `depot_code`, `jobcard_id → jobcards(id)` |
| **`component_health`** | `bus["health"]` | `vehicle_component_health (bus_id, brakes, tyres, powertrain, hvac, risk_7d_pct, updated_at)` | PK/FK `bus_id → buses(id)` |
| **`crew_requests` (Leave & Breakdowns)** | `sim.leave_requests`, `sim.alerts` / `sim.jobcards` | `crew_leave_requests (id, crew_id, depot_code, from_date, to_date, reason, status, reviewed_by)` | FK `crew_id → crew(id)`, `depot_code` |

---

## 8. Frontend Screens, Components & Workflows

1. **Extended `/depot` (`Energy` & `Fuel` tab, `#13`):**
   - E-Bus Charger Grid (`CHG-01`..`CHG-08`, `240 kW`, SoC progress rings, finish ETA).
   - ToD Load Curve Recharts area/bar graph (`24h` kW load vs red `Depot Limit MW` line) + `"Optimize Off-Peak Plan"` CTA displaying Peak Cost vs Scheduled Cost & Monthly Savings (₹).
   - Next-Duty Range Readiness alerts linking directly to `#1` blocks (`"Swap with Charged Bus"` hint).
2. **Extended `/depot` (`Stores` tab, `#29`):**
   - Stock table with red `Reorder Needed` indicators, `"Raise Purchase Indent"`, `"Issue Part to Job Card"` modal, and integrated `Maintenance` tab column showing issued parts cost (`₹`) per job card.
3. **Extended `/depot` (`Maintenance` tab, `#9`):**
   - `"Predictive Health Watchlist (Next 7 Days)"` cards above job cards showing failing subsystem bars, recommended `#29` spare parts availability badge, and 1-click `"Create Predictive Job Card"`.
4. **New Route `/crew` (`#30`):**
   - Phone-sized responsive frame (full-bleed on mobile `375px`, centered device preview / split companion on desktop) with crew switcher (`Driver` / `Conductor`).
   - Sections: Live Duty Card (`#1`), Active Dispatch Instructions (`Acknowledge` button for `#8`), Breakdown / Camera Check Form (photo stub preview), Leave Request submission & approval badge, Safety Scorecard + Coach Tips.
   - *(Includes clean tab switcher to ETIM Quick Issue / QR Validate from `#15` so conductors operate in one place.)*

---

## 9. External Integrations & Hardware Dependencies

| Dependency | Prototype Handling | Production Interface Required (Confirm with Client) |
|---|---|---|
| **EVSE Chargers & DISCOM Meter** | Simulated `240 kW` bays, SoC charge curves, and ToD tariff slabs (`23:00–06:00`). | OCPP 1.6J / 2.0.1 CSMS server + DISCOM ToD tariff table & feeder meter telemetry. |
| **Vehicle CAN-Bus / BMS** | Synthetic degradation driven by `today_km`, speed, AI alerts & charging cycles. | SAE J1939 CAN-bus / EV BMS OEM telemetry adapter over AIS-140 / edge gateway. |
| **ERP Stores / Procurement** | In-memory depot SKUs + Purchase Request (PR) log. | Client ERP (SAP/Tally) REST/SFTP PO & GRN sync. |
| **Crew Mobile Auth & Photo Upload** | Prototype crew persona switcher + local image filename/thumbnail preview stub. | Crew employee OTP/Aadhaar/SSO login + S3 presigned media upload for breakdown photos. |

---

## 10. Security, Permissions & Audit Requirements

- **Role Scoping (`Shell.tsx` / RBAC):**
  - Adding `crew` role alongside `operator`, `depot`, `planner`, `commuter`: Crew role sees `/crew` (and own duty/safety only), never fleet-wide GCC contracts, depot financial reconciliation, or other drivers' disciplinary PII.
  - Parts issuance (`#29`), charger cap overrides (`#13`), and predictive job card triggers (`#9`) log `{actor, role, depot_code, ts_ist, delta}` in `audit_logs`.

---

## 11. Testing & Acceptance Criteria

- **#13 Optimizer Math:** Verify no scheduled 15-min/1-hour slot exceeds depot transformer `max_mw` cap, peak-to-off-peak tariff shift yields strictly lower simulated energy bill, and any e-bus whose SoC cannot reach `#1` block km triggers a Range Alert.
- **#29 Atomic Stores Check:** Verify issuing `N` units of a spare part reduces `qty_on_hand` by `N`, rejects `N > qty_on_hand` (`409 Conflict`), and displays cumulative spare cost on the job card.
- **#9 Health Link:** Verify closing a Predictive AI job card restores the affected component's health above failure risk threshold.
- **#30 End-to-End Crew Loop:** Verify approving a `#8` hold instruction in `/fleet` shows immediately in `/crew`, submitting a breakdown in `/crew` creates both an alert in `/safety` and a job card in `/depot`, and requesting leave appears in `#2` `/depot` Crew Planner.
- Run backend checks + frontend `npx tsc --noEmit && npx eslint src && npm run build` cleanly.

---

## 12. Phase C Completion Conditions

1. All 4 Phase C features (`#13, #29, #9, #30`) operational in `Sim` / API / UI and coupled to Phase A (`#1, #2, #3, #8`).
2. Depot Energy, Stores, Predictive Maintenance, and Crew views work seamlessly in both Light Glass & Dark CCC themes and on mobile `375px` viewports.

---

## 13. Risks, Assumptions & Client Decisions Required

- **Client Decision 1 (`#13`):** Confirm depot transformer sanctioned load limits (`MW`), actual charger ratings (`180 kW` vs `240 kW`), battery pack kWh per bus model, and exact state DISCOM ToD peak/off-peak windows & unit rates.
- **Client Decision 2 (`#30`):** Confirm whether conductors will use Cygnex `/crew` on Android ETIM POS hardware or separate personal smartphones (MDM & data-pack implication).
- **Client Decision 3 (`#29`):** Confirm if spare parts master & warranty tracking require integration with existing MSRTC / client ERP systems.
