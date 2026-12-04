"""Seed data: Maharashtra (phase 1, full fleet) and pilot states across India (phase 2).

Coordinates are approximate city/bus-stand locations. Routes are drawn as straight
segments between intermediate stops, which is enough for a prototype map.
"""
from __future__ import annotations

STATES = [
    {"code": "MH", "name": "Maharashtra", "phase": 1, "status": "live", "center": [19.3, 75.8], "zoom": 6.1},
    {"code": "GA", "name": "Goa", "phase": 2, "status": "pilot", "center": [15.4, 73.95], "zoom": 9},
    {"code": "KA", "name": "Karnataka", "phase": 2, "status": "pilot", "center": [12.8, 77.1], "zoom": 8},
    {"code": "GJ", "name": "Gujarat", "phase": 2, "status": "pilot", "center": [22.8, 72.8], "zoom": 8},
    {"code": "DL", "name": "Delhi NCR", "phase": 2, "status": "pilot", "center": [28.58, 77.2], "zoom": 9.5},
    {"code": "TN", "name": "Tamil Nadu", "phase": 3, "status": "onboarding", "center": [12.5, 80.1], "zoom": 8},
    {"code": "UP", "name": "Uttar Pradesh", "phase": 3, "status": "onboarding", "center": [26.65, 80.6], "zoom": 9},
    {"code": "RJ", "name": "Rajasthan", "phase": 3, "status": "onboarding", "center": [26.7, 75.2], "zoom": 8.5},
    {"code": "TS", "name": "Telangana", "phase": 3, "status": "onboarding", "center": [17.7, 79.0], "zoom": 8.5},
    {"code": "WB", "name": "West Bengal", "phase": 3, "status": "onboarding", "center": [23.0, 87.8], "zoom": 8.5},
    {"code": "KL", "name": "Kerala", "phase": 3, "status": "onboarding", "center": [10.2, 76.25], "zoom": 9},
]

# stop id -> (name, lat, lng, state)
STOPS = {
    # Maharashtra
    "MUM": ("Mumbai Central", 18.9690, 72.8205, "MH"),
    "THN": ("Thane", 19.1860, 72.9750, "MH"),
    "PNV": ("Panvel", 18.9894, 73.1175, "MH"),
    "LNV": ("Lonavala", 18.7546, 73.4062, "MH"),
    "SWG": ("Pune Swargate", 18.5018, 73.8636, "MH"),
    "SVN": ("Pune Shivajinagar", 18.5308, 73.8475, "MH"),
    "NSK": ("Nashik CBS", 19.9975, 73.7898, "MH"),
    "KSR": ("Kasara", 19.6460, 73.4766, "MH"),
    "IGT": ("Igatpuri", 19.6950, 73.5626, "MH"),
    "NRG": ("Narayangaon", 19.1167, 73.9667, "MH"),
    "SGM": ("Sangamner", 19.5678, 74.2115, "MH"),
    "ANR": ("Ahmednagar", 19.0948, 74.7480, "MH"),
    "CSN": ("Chh. Sambhajinagar", 19.8762, 75.3433, "MH"),
    "STR": ("Satara", 17.6805, 74.0183, "MH"),
    "KRD": ("Karad", 17.2890, 74.1816, "MH"),
    "KOP": ("Kolhapur", 16.7050, 74.2433, "MH"),
    "IDP": ("Indapur", 18.1167, 75.0167, "MH"),
    "SLP": ("Solapur", 17.6599, 75.9064, "MH"),
    "NGP": ("Nagpur", 21.1458, 79.0882, "MH"),
    "KRJ": ("Karanja (Ghadge)", 21.1700, 78.4100, "MH"),
    "AMR": ("Amravati", 20.9374, 77.7796, "MH"),
    "AKL": ("Akola", 20.7002, 77.0082, "MH"),
    "BTB": ("Butibori", 20.9400, 79.0000, "MH"),
    "WRR": ("Warora", 20.2300, 79.0000, "MH"),
    "CHD": ("Chandrapur", 19.9615, 79.2961, "MH"),
    "MHD": ("Mahad", 18.0833, 73.4167, "MH"),
    "CPL": ("Chiplun", 17.5319, 73.5150, "MH"),
    "RTN": ("Ratnagiri", 16.9902, 73.3120, "MH"),
    "YEO": ("Yeola", 20.0400, 74.4900, "MH"),
    "VJP": ("Vaijapur", 19.9200, 74.7300, "MH"),
    "JLN": ("Jalna", 19.8410, 75.8864, "MH"),
    "PBN": ("Parbhani", 19.2704, 76.7600, "MH"),
    "NND": ("Nanded", 19.1383, 77.3210, "MH"),
    "WAI": ("Wai", 17.9524, 73.8916, "MH"),
    "MBL": ("Mahabaleshwar", 17.9237, 73.6586, "MH"),
    "SNR": ("Sinnar", 19.8500, 74.0000, "MH"),
    "SRD": ("Shirdi", 19.7645, 74.4762, "MH"),
    "MRJ": ("Miraj", 16.8222, 74.6450, "MH"),
    "SNG": ("Sangli", 16.8524, 74.5815, "MH"),
    "JLG": ("Jalgaon", 21.0077, 75.5626, "MH"),
    "DHL": ("Dhule", 20.9042, 74.7749, "MH"),
    "MLG": ("Malegaon", 20.5537, 74.5288, "MH"),
    # Goa
    "PNJ": ("Panaji Kadamba", 15.4909, 73.8278, "GA"),
    "VRN": ("Verna", 15.3600, 73.9300, "GA"),
    "MRG": ("Margao", 15.2832, 73.9862, "GA"),
    "MPS": ("Mapusa", 15.5937, 73.8142, "GA"),
    # Karnataka
    "BLR": ("Bengaluru Majestic", 12.9767, 77.5713, "KA"),
    "MDY": ("Mandya", 12.5223, 76.8970, "KA"),
    "MYS": ("Mysuru", 12.2958, 76.6394, "KA"),
    "TMK": ("Tumakuru", 13.3379, 77.1173, "KA"),
    # Gujarat
    "AHD": ("Ahmedabad Geeta Mandir", 23.0225, 72.5714, "GJ"),
    "NDD": ("Nadiad", 22.6916, 72.8634, "GJ"),
    "VDR": ("Vadodara", 22.3072, 73.1812, "GJ"),
    "GNR": ("Gandhinagar", 23.2156, 72.6369, "GJ"),
    # Delhi NCR
    "ISB": ("Kashmere Gate ISBT", 28.6670, 77.2280, "DL"),
    "GGN": ("Gurugram", 28.4595, 77.0266, "DL"),
    "NOI": ("Noida", 28.5355, 77.3910, "DL"),
    # Tamil Nadu
    "CHN": ("Chennai Koyambedu", 13.0694, 80.1948, "TN"),
    "MBP": ("Mahabalipuram", 12.6208, 80.1945, "TN"),
    "PDY": ("Puducherry", 11.9416, 79.8083, "TN"),
    # Uttar Pradesh
    "LKO": ("Lucknow Alambagh", 26.8150, 80.9020, "UP"),
    "KNP": ("Kanpur", 26.4499, 80.3319, "UP"),
    # Rajasthan
    "JPR": ("Jaipur Sindhi Camp", 26.9220, 75.8000, "RJ"),
    "KSG": ("Kishangarh", 26.5900, 74.8600, "RJ"),
    "AJM": ("Ajmer", 26.4499, 74.6399, "RJ"),
    # Telangana
    "HYD": ("Hyderabad MGBS", 17.3780, 78.4840, "TS"),
    "JNG": ("Jangaon", 17.7270, 79.1520, "TS"),
    "WGL": ("Warangal", 17.9689, 79.5941, "TS"),
    # West Bengal
    "KOL": ("Kolkata Esplanade", 22.5640, 88.3510, "WB"),
    "BDN": ("Bardhaman", 23.2324, 87.8615, "WB"),
    "DGP": ("Durgapur", 23.5204, 87.3119, "WB"),
    # Kerala
    "KCH": ("Kochi Vyttila", 9.9680, 76.3180, "KL"),
    "TSR": ("Thrissur", 10.5276, 76.2144, "KL"),
}

DEPOTS = [
    # code, name, state, division, stop id (location)
    ("MH-MUM", "Mumbai Central Depot", "MH", "Mumbai", "MUM"),
    ("MH-THN", "Thane Depot", "MH", "Thane", "THN"),
    ("MH-SWG", "Swargate Depot", "MH", "Pune", "SWG"),
    ("MH-SVN", "Shivajinagar Depot", "MH", "Pune", "SVN"),
    ("MH-NSK", "Nashik CBS Depot", "MH", "Nashik", "NSK"),
    ("MH-CSN", "Chh. Sambhajinagar Depot", "MH", "Chh. Sambhajinagar", "CSN"),
    ("MH-KOP", "Kolhapur Depot", "MH", "Kolhapur", "KOP"),
    ("MH-SLP", "Solapur Depot", "MH", "Solapur", "SLP"),
    ("MH-NGP", "Nagpur Depot", "MH", "Nagpur", "NGP"),
    ("MH-RTN", "Ratnagiri Depot", "MH", "Ratnagiri", "RTN"),
    ("MH-JLG", "Jalgaon Depot", "MH", "Jalgaon", "JLG"),
    ("GA-PNJ", "Panaji Depot", "GA", "North Goa", "PNJ"),
    ("KA-BLR", "Bengaluru Central Depot", "KA", "Bengaluru", "BLR"),
    ("GJ-AHD", "Ahmedabad Depot", "GJ", "Ahmedabad", "AHD"),
    ("DL-ISB", "Kashmere Gate Depot", "DL", "Delhi", "ISB"),
    ("TN-CHN", "Koyambedu Depot", "TN", "Chennai", "CHN"),
    ("UP-LKO", "Alambagh Depot", "UP", "Lucknow", "LKO"),
    ("RJ-JPR", "Sindhi Camp Depot", "RJ", "Jaipur", "JPR"),
    ("TS-HYD", "MGBS Depot", "TS", "Hyderabad", "HYD"),
    ("WB-KOL", "Esplanade Depot", "WB", "Kolkata", "KOL"),
    ("KL-KCH", "Vyttila Depot", "KL", "Kochi", "KCH"),
]

# route code, depot, bus class, stops, number of buses
ROUTES = [
    ("MH-01", "MH-MUM", "AC Seater", ["MUM", "PNV", "LNV", "SWG"], 14),
    ("MH-02", "MH-MUM", "Semi-luxury", ["MUM", "THN", "KSR", "IGT", "NSK"], 10),
    ("MH-03", "MH-SVN", "Ordinary", ["SVN", "NRG", "SGM", "NSK"], 9),
    ("MH-04", "MH-SWG", "Semi-luxury", ["SWG", "STR", "KRD", "KOP"], 11),
    ("MH-05", "MH-SLP", "Ordinary", ["SWG", "IDP", "SLP"], 9),
    ("MH-06", "MH-SVN", "AC Seater", ["SVN", "ANR", "CSN"], 10),
    ("MH-07", "MH-NGP", "Ordinary", ["NGP", "KRJ", "AMR"], 8),
    ("MH-08", "MH-NGP", "E-bus", ["NGP", "BTB", "WRR", "CHD"], 7),
    ("MH-09", "MH-RTN", "Ordinary", ["MUM", "PNV", "MHD", "CPL", "RTN"], 9),
    ("MH-10", "MH-NSK", "Ordinary", ["NSK", "YEO", "VJP", "CSN"], 7),
    ("MH-11", "MH-CSN", "Ordinary", ["CSN", "JLN", "PBN", "NND"], 8),
    ("MH-12", "MH-SWG", "E-bus", ["SWG", "WAI", "MBL"], 6),
    ("MH-13", "MH-THN", "Semi-luxury", ["THN", "KSR", "IGT", "SNR", "SRD"], 8),
    ("MH-14", "MH-KOP", "E-bus", ["KOP", "MRJ", "SNG"], 5),
    ("MH-15", "MH-NGP", "Semi-luxury", ["NGP", "KRJ", "AMR", "AKL"], 7),
    ("MH-16", "MH-JLG", "Ordinary", ["JLG", "DHL", "MLG", "NSK"], 8),
    ("GA-01", "GA-PNJ", "E-bus", ["PNJ", "VRN", "MRG"], 6),
    ("GA-02", "GA-PNJ", "Ordinary", ["PNJ", "MPS"], 4),
    ("KA-01", "KA-BLR", "AC Seater", ["BLR", "MDY", "MYS"], 7),
    ("KA-02", "KA-BLR", "Ordinary", ["BLR", "TMK"], 4),
    ("GJ-01", "GJ-AHD", "Semi-luxury", ["AHD", "NDD", "VDR"], 6),
    ("GJ-02", "GJ-AHD", "E-bus", ["AHD", "GNR"], 4),
    ("DL-01", "DL-ISB", "E-bus", ["ISB", "GGN"], 6),
    ("DL-02", "DL-ISB", "E-bus", ["ISB", "NOI"], 5),
    ("TN-01", "TN-CHN", "Semi-luxury", ["CHN", "MBP", "PDY"], 5),
    ("UP-01", "UP-LKO", "Ordinary", ["LKO", "KNP"], 5),
    ("RJ-01", "RJ-JPR", "Semi-luxury", ["JPR", "KSG", "AJM"], 5),
    ("TS-01", "TS-HYD", "AC Seater", ["HYD", "JNG", "WGL"], 5),
    ("WB-01", "WB-KOL", "Ordinary", ["KOL", "BDN", "DGP"], 5),
    ("KL-01", "KL-KCH", "Ordinary", ["KCH", "TSR"], 4),
]

# fare per km (INR) and base fare by bus class
FARES = {
    "Ordinary": (1.45, 10),
    "Semi-luxury": (1.95, 15),
    "AC Seater": (2.60, 25),
    "E-bus": (2.20, 20),
}

CAPACITY = {"Ordinary": 44, "Semi-luxury": 41, "AC Seater": 45, "E-bus": 40}

FIRST = ["Sanjay", "Rahul", "Amol", "Prakash", "Vikas", "Sachin", "Ganesh", "Nitin", "Sunil", "Mahesh",
         "Ravi", "Anil", "Deepak", "Santosh", "Vijay", "Ajay", "Manoj", "Suresh", "Kiran", "Yogesh",
         "Pooja", "Sunita", "Asha", "Kavita", "Meena", "Priya", "Rekha", "Shital", "Swati", "Anita"]
LAST = ["Patil", "Jadhav", "Shinde", "Pawar", "Kale", "More", "Gaikwad", "Deshmukh", "Kulkarni", "Chavan",
        "Sawant", "Bhosale", "Salunkhe", "Wagh", "Mane", "Kadam", "Thorat", "Naik", "Joshi", "Rao",
        "Reddy", "Sharma", "Iyer", "Das", "Nair", "Gowda", "Desai", "Yadav", "Singh", "Menon"]
