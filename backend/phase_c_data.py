"""Static reference masters for Phase C (Depot & E-Bus Operations)."""
from __future__ import annotations

SPARE_PARTS_CATALOG = [
    {"sku": "SP-BRK", "name": "Heavy Duty Brake Pad Set", "component": "brakes", "unit_cost": 4200, "reorder": 6},
    {"sku": "SP-TYR", "name": "Radial Tubeless Tyre 295/80R22.5", "component": "tyres", "unit_cost": 18500, "reorder": 4},
    {"sku": "SP-EVF", "name": "HV BMS / Traction Cooling Fan", "component": "powertrain", "unit_cost": 6800, "reorder": 3},
    {"sku": "SP-HVC", "name": "Saloon HVAC Compressor Belt", "component": "hvac", "unit_cost": 3900, "reorder": 5},
    {"sku": "SP-ETM", "name": "ETIM Thermal Printer & Battery Pack", "component": "devices", "unit_cost": 2900, "reorder": 4},
    {"sku": "SP-DMS", "name": "DMS IR Lens & Sensor Cable", "component": "devices", "unit_cost": 7400, "reorder": 2},
    {"sku": "SP-DOR", "name": "Pneumatic Door Actuator Kit", "component": "brakes", "unit_cost": 5100, "reorder": 3},
    {"sku": "SP-PIS", "name": "Front LED PIS Controller Strip", "component": "devices", "unit_cost": 3600, "reorder": 3},
]

# Maharashtra ToD tariff bands (INR per kWh): Off-peak 23:00-06:00 is ~25%+ cheaper
def tod_rate_inr(hour: int) -> tuple[str, float]:
    if hour >= 23 or hour < 6:
        return ("Off-Peak", 6.40)
    if 18 <= hour < 23:
        return ("Peak", 10.20)
    return ("Normal", 8.55)
