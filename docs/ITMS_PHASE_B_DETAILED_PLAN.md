# CYGNEX ITMS — Phase B Detailed Plan: Maharashtra & Revenue Differentiators

> **Implementation Sequence:** `#5` → `#15` → `#11` → `#7` → `#16` → `#18` → `#22` → `#6`  
> **Priority:** All 8 features are **P1 (Must Have)** · **Prerequisite:** Stage 0 & Phase A Complete  
> **Primary Benchmark Alignment:** `Document.docx` (§2.2, §3.5.2, §3.5.3, §3.5.4) · `ITMS_30_Feature_Plan.pdf` (Groups B, C, E, F) · MSRTC Mahila Sanman / Ganeshotsav / Wari · BEST/DTC ONDC Transit

---

## 1. Business Objective & Expected Outcome

Deliver the commercial, social-equity, commuter-safety, and mass-event capabilities that differentiate Cygnex in **Maharashtra (MSRTC / state & city STUs)** while protecting every rupee of farebox revenue:

- **Expected Outcome:**
  1. Every concession scheme (`Mahila Sanman Yojana` 50%, Senior Citizens 65–75 / 75+) calculates exact gross/discount/net fares on ETIM & `/passenger` and produces state reimbursement claims with misuse checks (`#5`).
  2. Tickets booked via ETIM, Cygnex App QR, or simulated **ONDC buyer apps** (`GPay`, `PhonePe`, `Paytm`, `WhatsApp`) unify onto one QR validator and single financial ledger (`#15`).
  3. Revenue inspectors receive deterministic APC-vs-ticket + concession anomaly targets on the map and log field raids (`#11`).
  4. Commuters use `/passenger` and PIS boards natively in **Marathi, Hindi, or English** (`#7`), activate **Safe Ride** live trip sharing & in-app SOS (`#16`), file **trip-linked complaints with SLA tracking** (`#18`), and receive unified **CCC disruption broadcasts** (`#22`).
  5. Control rooms manage massive festival surges (Ashadhi Wari, Ganeshotsav) cleanly on `/events` without starving regular depot routes or missing QR fraud (`#6`).

---

## 2. Features Included & Exact Scope (Prototype vs. Production)

| Seq | Feature | Prototype Scope (Stage 2 Build) | Deferred Production / External Scope |
|---|---|---|---|
| **B.1** | **#5 Concession Engine & Claim Report** | Configurable `CONCESSION_SCHEMES` (`General`, `Mahila Sanman 50%`, `Senior 65–75 50%`, `Senior 75+ Free`, `Student Pass`); ETIM & `/passenger` scheme selector + card/ID verification field; `gross`, `discount`, `net` tracking on every `Ticket` without breaking `Pass=₹0` rules; monthly govt reimbursement claim generator w/ ticket drill-down & CSV export; fraud flags (same card frequency / high conductor concession %). | UIDAI Aadhaar eKYC, DigiLocker Senior ID verification, live bank NCMC BIN-range validation. |
| **B.2** | **#15 ONDC Ticketing & Unified QR Validation** | Ticket `channel` field (`ETIM`, `App QR`, `ONDC:Google Pay`, `ONDC:PhonePe`, `ONDC:Paytm`, `ONDC:WhatsApp`); simulated ONDC buyer-app booking flow & realistic background ONDC stream; unified `POST /api/tickets/validate` single-use QR scanner simulator (in `/ticketing` & `/crew`) preventing replay; channel revenue breakdown on `/ticketing`. | ONDC Beckn `search`/`select`/`init`/`confirm`/`status` protocol signing & NPCI TSP settlement files. |
| **B.3** | **#11 Revenue Protection & Inspectors** | Per-conductor and per-bus composite leakage risk score (combining `APC vs. tickets`, cash remittance variances, and concession anomalies from `#5`); Top-10 High-Risk Bus Map + deployment roster in `/ticketing`; inspector raid outcome entry (`Verified`, `Shortage Confirmed`, `Warning`, `Escalated`). | Offline inspector handheld SQLite sync & disciplinary HR integration. |
| **B.4** | **#7 Marathi, Hindi & English Support** | Bilingual/trilingual stop dictionary (`en`, `mr`, `hi`) across MH + major stops (`seed.py`); persisted language switcher (`EN / मराठी / हिंदी`) in `/passenger`; cycling 3-script Stop LED Display board (`MR → HI → EN`); browser Web Speech API bilingual announcement preview; accessible Devanagari typography fallback. | Hardware LED display RS-485/MQTT frame protocol & bus PA hardware MP3 synthesis. |
| **B.5** | **#16 Safe Ride for Women** | Per-bus live safety trust indicators (`CCTV Recording`, `Panic Tested`, `Woman Conductor`); 1-click `"Share My Trip"` generating public read-only tracking URL (`/track/[token]`) with live map/ETA until terminus/expiry; in-app `"Passenger SOS"` button raising a `critical` alert on CCC `/safety` + global Shell operator banner, linked to `#3` SOPs. | Live WhatsApp/SMS share delivery & automatic two-way VoIP call to CCC/112. |
| **B.6** | **#18 Complaints with SLA Tracking** | Commuter grievance submission (`/passenger` + standalone `/grievances` dashboard) with category, bus/ticket selector, optional attachment stub; automatic binding to active `#1` trip, driver, route, and `#3` event/clip reference; automatic depot routing, SLA countdown (`4h Urgent / 24h Standard`), escalation & commuter-visible resolution reply. | Exotel/IVR call-center ingestion, external photo S3 storage & CPGRAMS/state portal API bridge. |
| **B.7** | **#22 Disruption Broadcast** | Composer in `/safety` / Command Centre with quick disruption templates (`Traffic/Accident`, `Breakdown Diversion`, `Weather Delay`, `Festival Crowd`); select target routes/stops, channels (`App`, `Stop LED`, `Bus PIS`, `ETIM`), schedule window, live channel preview, and WebSocket push appearing immediately on `/passenger`, LED stop board, and `/crew`. | Physical wayside LED signboards & Firebase/APNs mobile push notifications. |
| **B.8** | **#6 Festival Operations Planner** | New `/events` workspace pre-seeded with **Ashadhi Wari (Pandharpur)** & **Ganeshotsav (Konkan)** operational plans + custom creator; per-depot extra bus & crew allocation linked to `#1` & `#2` showing shortfall warnings; group booking intake & seat inventory; live Event Mode map (special corridors, stand crowd levels, holding bays); duplicate QR resale fraud detection + post-event report. | Live drone/CCTV crowd density CV counting at ST stands & bulk SMS ticketing receipts. |

---

## 3. Functional Requirements from Original Client Proposal (`Document.docx`)

- **AFCS (§3.5.2):** Multi-mode fare collection (`Cash`, `NCMC`, `UPI`, `App QR`, `Passes`, student & senior concessions); central fare table push; conductor waybill accountability; revenue dashboards & leakage checks.
- **Women's Safety (§2.2, §3.5.3):** Dedicated objective to improve safety of women passengers through panic alerts, CCTV monitoring, and rapid CCC response (`≤ 10s`).
- **Complaints & Incidents (§3.5.4):** Passenger complaint logging routed to depots, linked directly to video clips and trip/driver records.
- **Multi-Language Commuter Delivery (§4.1, §8.1):** Operational messaging & commuter information in English and regional language.

---

## 4. Technical Requirements from the Technical Plan

- Implement `CONCESSION_SCHEMES` centrally inside `backend/sim.py` (`_ticket()`) so ETIM, App QR, and ONDC share exact gross/discount/net math without breaking `Pass = ₹0` totals fixed in Step 0.1.
- Preserve `QRCodeSVG` compatibility while upgrading QR payload format (`ITMS|...` / ONDC token) to support stateful single-use scan verification (`qr_status: active | used | expired | fraud_duplicate`).
- Extend `_ws_events` (`ws_frame`) with `broadcast` and `grievance` notifications so `/passenger` receives `#22` disruption banners seamlessly without subscribing to operator panic feeds.
- Add 2 new workspace routes (`/grievances`, `/events`) and extend `/ticketing` (`Concessions`, `Inspectors` tabs) + `/passenger` (`Language`, `Safe Ride`, `Complaints` drawer), updating `Shell.tsx` nav cleanly.

---

## 5. Dependencies & Implementation Sequence

```
Phase A Complete (#1, #2, #3, #21, #24, #8, #4)
   └──▶ #5 Concession Engine (B.1)
           └──▶ #15 ONDC & Unified QR (B.2) ──▶ #11 Revenue Protection (B.3)
                                            └──▶ #6 Festival Ops Planner (B.8) ◀── (#1, #2)
   #7 Marathi/Hindi/English (B.4) ──▶ #22 Disruption Broadcast (B.7)
   #3 Incident SOPs ──▶ #16 Safe Ride for Women (B.5) ──▶ #18 Complaints w/ SLA (B.6)
```

---

## 6. Backend APIs & Services Required

| Feature | Endpoints | Request / Response Key Payloads & Services |
|---|---|---|
| **#5** | `GET /api/concessions?state=...`<br>`POST /api/concessions/schemes` | Returns configured rules, live gross/discount/net breakdown per scheme, misuse alert list, and downloadable claim table; `TicketIn` extended with optional `concession_id`, `beneficiary_card_id`. |
| **#15** | `POST /api/ondc/book`<br>`POST /api/tickets/validate`<br>`GET /api/revenue?state=...` *(extended)* | `ondc/book` simulates buyer-app orders (`ONDC:GPay` etc.) creating valid unified QR tickets; `validate` verifies signature, marks `used`, flags duplicate reuse (`#6`/`#15`); `/api/revenue` adds `channels[]` split alongside `modes[]`. |
| **#11** | `GET /api/inspectors/targets?state=...`<br>`POST /api/inspectors/logs` | Computes top-10 conductor/bus risk targets with itemized explanations (`+14% APC gap`, `high concession ratio`, `cash variance`) + depot/coordinates for map pins; logs inspection actions. |
| **#7** | `GET /api/stops?state=...&lang=...`<br>`GET /api/i18n/dictionary` | Extends `Stop` payloads with `name_mr` & `name_hi` (Devanagari UTF-8 strings) while keeping `name` backward-compatible. |
| **#16** | `POST /api/passenger/share-trip`<br>`GET /api/track/{token}`<br>`POST /api/passenger/sos` | Issues expiring share token (`trip_share`); public `GET /track/{token}` exposes only bus position, next stops & ETA (no internal alerts/crew phone); `sos` invokes `sim._raise(bus, "panic", ...)` with passenger coordinates & broadcasts immediately to operator WS. |
| **#18** | `GET /api/grievances?state=...&status=...`<br>`POST /api/grievances`<br>`PATCH /api/grievances/{id}` | Auto-links `bus_id` → active `trip_id`, `driver_id`, `depot`, and recent AI/clip ID; calculates `sla_due`; supports `Assign`, `Escalate`, `Resolve` with commuter reply. |
| **#22** | `GET /api/broadcasts?state=...&active_only=...`<br>`POST /api/broadcasts`<br>`DELETE /api/broadcasts/{id}` | Publishes targeted multi-channel alert (`channels[]`, `routes[]`, `stops[]`, `starts_at`, `ends_at`, `message_en/mr/hi`); emits WS `broadcast` delta to active subscribers. |
| **#6** | `GET /api/events?state=...`<br>`POST /api/events`<br>`POST /api/events/{id}/allocate`<br>`POST /api/events/{id}/bookings` | Manages festival templates (`Ashadhi Wari`, `Ganeshotsav`), depot bus/crew allocations checked against `#1`/`#2` availability, group reservations, stand crowd telemetry, and duplicate QR checks. |

---

## 7. Database Entities & Relationships

| Entity | Prototype Store (`Sim`) | Production PostgreSQL Target | Relationships |
|---|---|---|---|
| **`concession_schemes`** | `sim.concessions` | `concession_schemes (id, code, name, discount_pct, min_age, max_age, requires_ncmc, active)` | Referenced by `tickets(concession_id)` |
| **`tickets` (extended)** | `sim.tickets` | `tickets (..., channel, concession_id, beneficiary_card_id, gross_amount, discount_amount, net_amount, qr_token, qr_status, validated_at)` | FK `bus_id`, `trip_id`, `concession_id`; unique index `(qr_token)` |
| **`inspection_logs`** | `sim.inspections` | `inspection_logs (id, bus_id, conductor_id, risk_score, reason_tags_jsonb, inspector_name, finding, recorded_at)` | FK `bus_id`, `conductor_id` |
| **`stops` (i18n)** | `sim.stops` | `stops (..., name_mr, name_hi)` | Used by `/passenger`, PIS, `#22` |
| **`trip_shares`** | `sim.trip_shares` | `trip_shares (token, bus_id, route_code, from_stop, to_stop, expires_at, created_at)` | Token indexed PK |
| **`grievances`** | `sim.grievances` | `grievances (id, state, depot_code, category, bus_id, trip_id, driver_id, ticket_id, clip_ref, description, status, sla_due, reply, created_at)` | FK `bus_id`, `trip_id`, `depot_code` |
| **`broadcasts`** | `sim.broadcasts` | `disruption_broadcasts (id, state, route_codes, stop_ids, channels, msg_en, msg_mr, msg_hi, starts_at, ends_at, created_by)` | Indexed `(state, ends_at)` |
| **`festival_events`** | `sim.events` | `special_events`, `event_allocations (event_id, depot_code, buses_assigned, crew_assigned, shortfall)`, `event_group_bookings` | FK `event_id`, `depot_code` |

---

## 8. Frontend Screens, Components & Workflows

1. **Extended `/ticketing` (`Concessions`, `Inspectors`, `QR Validator` + Channel Charts):**
   - ETIM Simulator & Ledger gains **Concession Category** + NCMC Card field showing live gross/discount/net receipt preview.
   - `Concessions` tab: Scheme rules editor, Forgone Revenue KPIs, Monthly Govt Claim Generator (CSV/Print), Misuse anomaly table.
   - `Inspectors` tab: Top-10 target buses plotted on `FleetMap` + risk reasoning + quick Raid Result form.
   - Channel Breakdown Chart (`ETIM`, `App QR`, `ONDC Apps`) + live QR Verification Modal.
2. **Extended `/passenger` + Public `/track/[token]` (`#7`, `#15`, `#16`, `#18`, `#22`):**
   - Header `EN / मर / हिं` language pill updating UI strings, stop names, and cycling LED board (`MR → HI → EN` with voice announcement button).
   - Active `#22` Disruption Banner at top of stop arrivals when route/stop matches.
   - Bus Safety Trust Badges + Concession selector + ONDC simulated channel badge in ticket checkout.
   - Active Ticket view includes **"Share My Trip"** (`/track/[token]`), **"SOS Emergency"**, and **"Report Issue"** (pre-filled trip/bus complaint form `#18`).
3. **New Route `/grievances` (`#18`):**
   - Grievance KPIs (`Open`, `SLA Breaching < 1h`, `Resolved Today`, `Top Category`), filterable queue linked directly to Bus/Driver/Clip playback, assignment & reply workflow.
4. **New Route `/events` (`#6`):**
   - Festival Event Selector (`Ashadhi Wari`, `Ganeshotsav`), Corridor & Stand Crowd Map, Depot Resource Allocation Matrix w/ shortfall alerts, Group Booking & QR Fraud Verification table, Post-Event Summary export.
5. **Extended `/safety` or Command Hub (`#22`):**
   - `"Broadcast Disruption"` modal/panel accessible directly from `/safety` and `/` with live multi-channel preview (`Phone`, `Stop LED`, `Onboard PIS`, `ETIM`).

---

## 9. External Integrations & Hardware Dependencies

| Dependency | Prototype Handling | Production Interface Required (Confirm with Client) |
|---|---|---|
| **ONDC Network** | Simulated buyer-app webhook orders (`GPay`, `PhonePe`, `Paytm`, `WhatsApp`). | ONDC Seller NP (National Open Digital Commerce) Gateway integration & signature keys. |
| **NCMC / Concession Verification** | Format/hot-list rule checks in `Sim`; local ID/card input. | Bank NCMC Acquirer BIN tables + state beneficiary validation (pending client confirmation on 1 Jan 2027 mandate). |
| **PIS Hardware & Voice PA** | Cycling web LED marquee + browser `speechSynthesis`. | RS-485/MQTT on-bus sign controller & wayside terminal LED APIs. |
| **SMS / WhatsApp & Push Notifications** | Simulated token links & confirmation toasts. | Government SMS gateway (DLT registered templates), WhatsApp Business API, FCM/APNs. |
| **ERSS 112 (Passenger SOS)** | Raises CCC critical alert in `/safety` & operator banner with bus geo + passenger note. | ERSS 112 CAD API / Geo-location relay. |

---

## 10. Security, Permissions & Audit Requirements

- **Strict Isolation of `/passenger` & `/track/[token]`:** Never expose operator alerts, driver phone numbers, internal CCTV feeds, or financial reconciliation data on commuter endpoints. Share-trip tokens must expire cleanly after trip completion (`2–4h` TTL).
- **Concession & Financial Fraud Guardrails:** Log every concession scheme modification, claim export, manual inspector audit result, and disruption broadcast in `audit_logs` with actor identity & IST timestamp.
- **QR Anti-Replay:** Validate QR tokens atomically inside `Sim._lock` (Redis `SETNX` / atomic `UPDATE ... WHERE status='active'` in production) so simultaneous scans never redeem twice.

---

## 11. Testing & Acceptance Criteria

- Verify `Sim.revenue()` and Concession Claims reconcile cleanly (`gross - discount == net` across `Cash`, `UPI`, `NCMC`, `App QR`, `ONDC`, `Pass`).
- Verify single-use QR validation (`POST /api/tickets/validate`) succeeds once and rejects second scan across ETIM, App QR, and ONDC tickets.
- Verify Marathi/Hindi Devanagari fonts render without clipping or overflow on desktop and mobile `375px` `/passenger` views.
- Verify Passenger SOS (`#16`) propagates over `/ws/live` within 1 tick to `Shell.tsx` operator critical banner while remaining invisible on `/passenger`.
- Run backend concurrency/API tests + frontend `npx tsc --noEmit && npx eslint src && npm run build` cleanly.

---

## 12. Phase B Completion Conditions

1. All 8 Phase B features (`#5, #15, #11, #7, #16, #18, #22, #6`) live in codebase and integrated cleanly with Phase A (`#1` trips, `#2` crew, `#3` SOPs).
2. No regression to financial sums in `/api/overview`, `/api/revenue`, or Phase A GCC billing (`#4`).
3. Trilingual stop dictionary complete for active Maharashtra pilot corridors and default national stops.

---

## 13. Risks, Assumptions & Client Decisions Required

- **Client Decision 1 (Mandatory before bidding `#5`):** Confirm exact **MSRTC / State Mahila Sanman NCMC enforcement date** (1 Jan 2027 reported in media requires written circular verification) and senior-citizen discount slabs (`65–75` vs `75+`).
- **Client Decision 2 (`#7`):** Confirm whether operator screens (`/`, `/fleet`, `/depot`) also need Marathi localization or only `/passenger`, `/crew`, and PIS displays.
- **Client Decision 3 (`#15`):** Confirm ONDC Seller NP responsibility (Cygnex vs. client's appointed bank/AFCS partner).
- **Client Decision 4 (`#6`):** Confirm priority festival corridors and reserve pool rules for Ashadhi Wari / Ganeshotsav demos.
