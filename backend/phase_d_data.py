"""Static reference masters for Phase D (Insight, Planning & Commuter Polish)."""
from __future__ import annotations

WEATHER_ZONES = [
    {
        "id": "WZ-LNV",
        "name": "Lonavala–Khandala Ghat (NH-48)",
        "state": "MH",
        "severity": "High",
        "kind": "Heavy Rain & Landslide Risk",
        "routes": ["MH-01", "MH-04"],
        "diversion": "Hold heavy coaches at Khopoli / Khalapur; allow speed max 35 km/h on Bhor Ghat.",
        "active": True,
        "coords": [[18.70, 73.28], [18.82, 73.28], [18.82, 73.48], [18.70, 73.48], [18.70, 73.28]],
    },
    {
        "id": "WZ-KSR",
        "name": "Kasara & Igatpuri Ghat (NH-160)",
        "state": "MH",
        "severity": "Medium",
        "kind": "Dense Fog & Wet Pavement",
        "routes": ["MH-02", "MH-13"],
        "diversion": "Enable fog beacons; stagger departures by +5 min from Thane & Nashik CBS.",
        "active": False,
        "coords": [[19.60, 73.42], [19.75, 73.42], [19.75, 73.65], [19.60, 73.65], [19.60, 73.42]],
    },
    {
        "id": "WZ-KNK",
        "name": "Konkan Chiplun–Ratnagiri Coastal",
        "state": "MH",
        "severity": "High",
        "kind": "Monsoon Flooding Advisory",
        "routes": ["MH-09"],
        "diversion": "Reroute via Karad–Anuskura Ghat if Vashishti bridge water crosses mark.",
        "active": False,
        "coords": [[16.95, 73.25], [17.65, 73.25], [17.65, 73.65], [16.95, 73.65], [16.95, 73.25]],
    },
    {
        "id": "WZ-WAI",
        "name": "Wai–Mahabaleshwar Pasarni Ghat",
        "state": "MH",
        "severity": "Medium",
        "kind": "Landslide Precaution",
        "routes": ["MH-12"],
        "diversion": "Deploy ghat-certified drivers only; avoid night turnaround above Panchgani.",
        "active": False,
        "coords": [[17.88, 73.62], [18.00, 73.62], [18.00, 73.95], [17.88, 73.95], [17.88, 73.62]],
    },
]

PASS_CATALOG = [
    {"id": "PASS-DAY", "name": "Daily All-Route Pass", "price": 70, "days": 1},
    {"id": "PASS-WK", "name": "Weekly Commuter Pass", "price": 350, "days": 7},
    {"id": "PASS-MO", "name": "Monthly Unlimited Pass", "price": 1250, "days": 30},
]

ESG_CONSTANTS = {
    "diesel_km_per_l": 4.2,
    "diesel_kg_co2_per_l": 2.68,
    "ebus_kwh_per_km": 1.15,
    "grid_kg_co2_per_kwh": 0.71,  # Simulated India CEA grid intensity
    "kg_co2_per_tree_yr": 22.0,
}
