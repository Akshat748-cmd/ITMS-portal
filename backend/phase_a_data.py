"""Static reference masters for Phase A (Tender Core: SOP playbooks, responders, AIS-140, GCC)."""
from __future__ import annotations

SOP_PLAYBOOKS = {
    "panic": {
        "name": "Critical Emergency & Women's Safety Panic SOP",
        "steps": [
            {"id": "video", "order": 1, "label": "Open live NVR saloon & DMS video feed", "sla_sec": 15},
            {"id": "voice", "order": 2, "label": "Attempt two-way call to driver / conductor cab", "sla_sec": 30},
            {"id": "erss", "order": 3, "label": "Confirm ERSS 112 CAD packet & alert local police", "sla_sec": 60},
            {"id": "intercept", "order": 4, "label": "Dispatch nearest depot supervisor / highway patrol unit", "sla_sec": 120},
            {"id": "verify_safe", "order": 5, "label": "Verify passenger safety & close with incident dossier", "sla_sec": 300},
        ],
    },
    "breakdown": {
        "name": "On-Route Breakdown & Passenger Transfer SOP",
        "steps": [
            {"id": "locate", "order": 1, "label": "Confirm hazard lights, safe shoulder stop & GPS lock", "sla_sec": 60},
            {"id": "tow_van", "order": 2, "label": "Dispatch depot recovery / maintenance van & spare bus", "sla_sec": 180},
            {"id": "transfer", "order": 3, "label": "Confirm onboard commuters transferred cleanly", "sla_sec": 600},
            {"id": "jobcard", "order": 4, "label": "Log depot breakdown job card & close incident", "sla_sec": 900},
        ],
    },
    "fatigue": {
        "name": "DMS Driver Fatigue / Distraction Intervention SOP",
        "steps": [
            {"id": "review_clip", "order": 1, "label": "Review 12-sec edge NVR DMS clip & in-cab buzzer confirmation", "sla_sec": 60},
            {"id": "call_driver", "order": 2, "label": "Call cab to enforce immediate 10-min safety halt if severe", "sla_sec": 120},
            {"id": "coach", "order": 3, "label": "Log safety coaching flag onto depot driver scorecard", "sla_sec": 300},
        ],
    },
    "collision_warning": {
        "name": "ADAS Forward Collision Warning SOP",
        "steps": [
            {"id": "review_clip", "order": 1, "label": "Inspect road-facing NVR clip & vehicle speed profile", "sla_sec": 60},
            {"id": "caution", "order": 2, "label": "Issue safe following-distance advisory to driver", "sla_sec": 180},
            {"id": "close", "order": 3, "label": "Update driver ADAS log & close", "sla_sec": 300},
        ],
    },
    "camera_tamper": {
        "name": "NVR / Camera Tamper Verification SOP",
        "steps": [
            {"id": "diag", "order": 1, "label": "Run remote NVR diagnostic check & capture snapshot", "sla_sec": 120},
            {"id": "notify_crew", "order": 2, "label": "Alert conductor & depot technician to clear lens / cable", "sla_sec": 300},
            {"id": "ticket", "order": 3, "label": "Raise depot camera job card before next shift", "sla_sec": 600},
        ],
    },
    "overspeed": {
        "name": "Corridor Speed Violation SOP",
        "steps": [
            {"id": "check_spd", "order": 1, "label": "Verify telemetry speed spike vs corridor limit (80 km/h)", "sla_sec": 120},
            {"id": "warn", "order": 2, "label": "Send speed caution alert to driver cab console", "sla_sec": 240},
        ],
    },
    "default": {
        "name": "Standard Operational Exception SOP",
        "steps": [
            {"id": "triage", "order": 1, "label": "Verify telemetry context & contact bus crew", "sla_sec": 180},
            {"id": "assign", "order": 2, "label": "Assign depot / traffic responder if unresolved", "sla_sec": 420},
            {"id": "resolve", "order": 3, "label": "Record corrective action & close alert", "sla_sec": 900},
        ],
    },
}

# Seeded emergency responder POIs across states (police, hospital, tow)
EMERGENCY_POIS = [
    {"id": "POI-MUM-P", "kind": "police", "name": "Nagpada Police Control", "phone": "112 / 022-23078109", "lat": 18.9675, "lng": 72.8260, "state": "MH"},
    {"id": "POI-MUM-H", "kind": "hospital", "name": "JJ Govt Hospital Trauma", "phone": "108 / 022-23735555", "lat": 18.9628, "lng": 72.8335, "state": "MH"},
    {"id": "POI-LNV-P", "kind": "police", "name": "Lonavala Highway Police", "phone": "112 / 02114-273033", "lat": 18.7580, "lng": 73.4120, "state": "MH"},
    {"id": "POI-LNV-T", "kind": "tow", "name": "Expressway Heavy Tow Unit", "phone": "98220-44112", "lat": 18.7490, "lng": 73.3950, "state": "MH"},
    {"id": "POI-SWG-P", "kind": "police", "name": "Swargate Police Station", "phone": "112 / 020-24441999", "lat": 18.5042, "lng": 73.8602, "state": "MH"},
    {"id": "POI-SWG-H", "kind": "hospital", "name": "Sassoon General Trauma", "phone": "108 / 020-26128000", "lat": 18.5256, "lng": 73.8716, "state": "MH"},
    {"id": "POI-NSK-P", "kind": "police", "name": "Nashik CBS Police Chowki", "phone": "112 / 0253-2305233", "lat": 19.9950, "lng": 73.7920, "state": "MH"},
    {"id": "POI-CSN-H", "kind": "hospital", "name": "GMCH Chh. Sambhajinagar", "phone": "108 / 0240-2402412", "lat": 19.8820, "lng": 75.3390, "state": "MH"},
    {"id": "POI-NGP-P", "kind": "police", "name": "Sitabuldi Traffic Control", "phone": "112 / 0712-2561222", "lat": 21.1430, "lng": 79.0820, "state": "MH"},
    {"id": "POI-KOP-T", "kind": "tow", "name": "NH-48 Kolhapur Recovery", "phone": "98231-11808", "lat": 16.7120, "lng": 74.2480, "state": "MH"},
    {"id": "POI-GA-P", "kind": "police", "name": "Panaji Traffic & ERSS", "phone": "112 / 0832-2428123", "lat": 15.4930, "lng": 73.8290, "state": "GA"},
    {"id": "POI-KA-H", "kind": "hospital", "name": "Victoria Hospital Bengaluru", "phone": "108 / 080-26701150", "lat": 12.9635, "lng": 77.5738, "state": "KA"},
    {"id": "POI-GJ-P", "kind": "police", "name": "Ahmedabad Central PCR", "phone": "112 / 079-25630100", "lat": 23.0250, "lng": 72.5780, "state": "GJ"},
    {"id": "POI-DL-P", "kind": "police", "name": "Kashmere Gate ISBT Police", "phone": "112 / 011-23862000", "lat": 28.6685, "lng": 77.2295, "state": "DL"},
    {"id": "POI-TN-H", "kind": "hospital", "name": "KMC Hospital Chennai", "phone": "108 / 044-28364951", "lat": 13.0785, "lng": 80.2420, "state": "TN"},
    {"id": "POI-UP-P", "kind": "police", "name": "Alambagh Traffic HQ", "phone": "112 / 0522-2450100", "lat": 26.8180, "lng": 80.9050, "state": "UP"},
    {"id": "POI-RJ-P", "kind": "police", "name": "Sindhi Camp PCR Jaipur", "phone": "112 / 0141-2209100", "lat": 26.9240, "lng": 75.7980, "state": "RJ"},
    {"id": "POI-TS-H", "kind": "hospital", "name": "Osmania General Hospital", "phone": "108 / 040-24600146", "lat": 17.3755, "lng": 78.4748, "state": "TS"},
    {"id": "POI-WB-P", "kind": "police", "name": "Lalbazar Traffic Control", "phone": "112 / 033-22143230", "lat": 22.5715, "lng": 88.3520, "state": "WB"},
    {"id": "POI-KL-T", "kind": "tow", "name": "Ernakulam Transit Recovery", "phone": "94471-88900", "lat": 9.9720, "lng": 76.3190, "state": "KL"},
]

VLT_MODELS = [
    "Rosmerta AIS-140 Pro",
    "Trimble TrackOne 4G",
    "KPIT OnRoute-VLT",
    "Accolade BSVI-140",
]

CREW_SKILLS = [
    "Expressway NH-48",
    "E-bus certified",
    "Ghat-road certified",
    "Long-haul night",
]

# GCC & O&M contract templates mapped by bus class / operator
GCC_OPERATORS = [
    {"id": "OP-EVMH", "name": "Olectra e-Mobility MH", "state": "MH", "cls_match": ["E-bus"],
     "rate_km": 68.5, "assured_km_day": 195, "min_otp": 90.0, "min_vlt": 98.0, "max_credit_cap_pct": 10.0},
    {"id": "OP-PMIPN", "name": "PMI Electro Pune", "state": "MH", "cls_match": ["AC Seater", "Semi-luxury"],
     "rate_km": 61.0, "assured_km_day": 220, "min_otp": 88.0, "min_vlt": 98.0, "max_credit_cap_pct": 10.0},
    {"id": "OP-SHIV", "name": "Sahyadri Transit O&M", "state": "MH", "cls_match": ["Ordinary"],
     "rate_km": 52.5, "assured_km_day": 210, "min_otp": 85.0, "min_vlt": 96.0, "max_credit_cap_pct": 8.0},
    {"id": "OP-EVGOA", "name": "KTCL Green Fleet SPV", "state": "GA", "cls_match": ["E-bus", "Ordinary"],
     "rate_km": 64.0, "assured_km_day": 185, "min_otp": 90.0, "min_vlt": 98.0, "max_credit_cap_pct": 10.0},
    {"id": "OP-EVKAGJ", "name": "Switch West-South SPV", "state": "KA", "cls_match": ["AC Seater", "Ordinary"],
     "rate_km": 63.0, "assured_km_day": 200, "min_otp": 88.0, "min_vlt": 97.5, "max_credit_cap_pct": 10.0},
    {"id": "OP-GUDL", "name": "JBM EcoLife Metro SPV", "state": "DL", "cls_match": ["E-bus", "Semi-luxury"],
     "rate_km": 69.0, "assured_km_day": 190, "min_otp": 91.0, "min_vlt": 98.5, "max_credit_cap_pct": 10.0},
]
