#!/usr/bin/env python3
"""
PitchBoss UEFA Top 6 Pyramid Pack Builder (Phase 2)
---------------------------------------------------
Builds 6 complete European country data packs directly from cached Transfermarkt datasets
(scripts/.cache/player_profiles.csv + player_latest_market_value.csv):
  - England (eng.json): 6 Tiers / 7 Divisions / 164 Clubs (PL, Championship, L1, L2, NL, NL North, NL South)
  - Spain   (esp.json): 3 Tiers / 82 Clubs (La Liga, Segunda, Primera Federación 2 Groups)
  - Italy   (ita.json): 3 Tiers / 100 Clubs (Serie A, Serie B, Serie C 3 Groups)
  - Germany (ger.json): 3 Tiers / 56 Clubs (Bundesliga, 2. Bundesliga, 3. Liga)
  - France  (fra.json): 3 Tiers / 54 Clubs (Ligue 1, Ligue 2, Championnat National)
  - Netherlands (ned.json): 2 Tiers / 38 Clubs (Eredivisie, Eerste Divisie w/ Jong reserve teams)

Total: 494 clubs, ~11,500+ players with real ages, real Market Values, Global OVR,
EU/Homegrown flags, and reserve/B-team parent links.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import random
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / ".cache"
PACKS_DIR = ROOT / "public" / "data" / "packs"
SEASON_REF_YEAR = 2025

EU_FIFA = {
    "AUT", "BEL", "BUL", "CRO", "CYP", "CZE", "DEN", "EST", "FIN", "FRA",
    "GER", "GRE", "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NED",
    "POL", "POR", "ROU", "SVK", "SVN", "ESP", "SWE", "ISL", "LIE", "NOR", "SUI",
}

COUNTRY_NAME_TO_FIFA: dict[str, str] = {
    "england": "ENG", "spain": "ESP", "italy": "ITA", "germany": "GER",
    "france": "FRA", "netherlands": "NED", "portugal": "POR", "belgium": "BEL",
    "brazil": "BRA", "argentina": "ARG", "uruguay": "URU", "colombia": "COL",
    "scotland": "SCO", "wales": "WAL", "northern ireland": "NIR", "ireland": "IRL",
    "denmark": "DEN", "sweden": "SWE", "norway": "NOR", "switzerland": "SUI",
    "austria": "AUT", "poland": "POL", "croatia": "CRO", "serbia": "SRB",
    "czech republic": "CZE", "czechia": "CZE", "turkey": "TUR", "turkiye": "TUR",
    "greece": "GRE", "ukraine": "UKR", "russia": "RUS", "romania": "ROU",
    "hungary": "HUN", "slovakia": "SVK", "slovenia": "SVN", "bulgaria": "BUL",
    "finland": "FIN", "iceland": "ISL", "albania": "ALB", "bosnia-herzegovina": "BIH",
    "north macedonia": "MKD", "georgia": "GEO", "morocco": "MAR", "senegal": "SEN",
    "nigeria": "NGA", "ghana": "GHA", "cote d'ivoire": "CIV", "ivory coast": "CIV",
    "cameroon": "CMR", "egypt": "EGY", "algeria": "ALG", "tunisia": "TUN",
    "mali": "MLI", "united states": "USA", "canada": "CAN", "mexico": "MEX",
    "japan": "JPN", "korea, south": "KOR", "south korea": "KOR", "australia": "AUS",
    "indonesia": "IDN", "iran": "IRN", "ecuador": "ECU", "chile": "CHI",
    "paraguay": "PAR", "peru": "PER", "venezuela": "VEN", "jamaica": "JAM",
}

TM_POS_MAP: dict[str, str] = {
    "goalkeeper": "GK",
    "centre-back": "CB",
    "left-back": "LB",
    "right-back": "RB",
    "defensive midfield": "CDM",
    "central midfield": "CM",
    "attacking midfield": "CAM",
    "left midfield": "LM",
    "right midfield": "RM",
    "left winger": "LW",
    "right winger": "RW",
    "second striker": "CF",
    "centre-forward": "ST",
}

SECONDARY_POOLS: dict[str, list[str]] = {
    "GK": [],
    "CB": ["CDM", "LB", "RB"],
    "LB": ["LM", "CB", "RB"],
    "RB": ["RM", "CB", "LB"],
    "CDM": ["CM", "CB"],
    "CM": ["CDM", "CAM", "LM", "RM"],
    "CAM": ["CM", "CF", "LW", "RW"],
    "LM": ["LW", "LB", "CM"],
    "RM": ["RW", "RB", "CM"],
    "LW": ["RW", "LM", "ST"],
    "RW": ["LW", "RM", "ST"],
    "CF": ["ST", "CAM", "LW"],
    "ST": ["CF", "LW", "RW"],
}

TARGET_POSITIONS = [
    "GK", "GK",
    "CB", "CB", "CB", "CB", "LB", "LB", "RB", "RB",
    "CDM", "CDM", "CM", "CM", "CAM", "LM", "RM",
    "LW", "RW", "CF", "ST", "ST",
]

FORMATION_433_SLOTS = [
    ("GK", "GK"), ("LB", "LB"), ("CB1", "CB"), ("CB2", "CB"), ("RB", "RB"),
    ("CDM", "CDM"), ("CM1", "CM"), ("CM2", "CM"), ("LW", "LW"), ("ST", "ST"), ("RW", "RW"),
]

LOCAL_NAMES: dict[str, tuple[list[str], list[str]]] = {
    "ENG": (
        ["Harry", "Jack", "Oliver", "George", "Charlie", "Callum", "Liam", "Ben", "Sam", "Luke", "Josh", "Tom", "Alfie", "Max", "Ryan", "Connor", "Ethan", "Joe", "Dan", "Jamie"],
        ["Smith", "Taylor", "Brown", "Wilson", "Evans", "Thomas", "Roberts", "Walker", "Wright", "Thompson", "White", "Hughes", "Edwards", "Green", "Hall", "Clarke", "Ward", "Turner", "Carter", "Bennett"],
    ),
    "ESP": (
        ["Alejandro", "Daniel", "Pablo", "Álvaro", "Carlos", "Javier", "Miguel", "Sergio", "Adrián", "David", "Hugo", "Diego", "Mario", "Marcos", "Iker", "Raúl", "Rubén", "Iván", "Jorge", "Unai"],
        ["García", "Martínez", "López", "Sánchez", "González", "Rodríguez", "Fernández", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno", "Álvarez", "Muñoz", "Romero", "Alonso", "Navarro"],
    ),
    "ITA": (
        ["Lorenzo", "Matteo", "Alessandro", "Andrea", "Marco", "Luca", "Davide", "Federico", "Simone", "Riccardo", "Filippo", "Tommaso", "Giacomo", "Niccolò", "Edoardo", "Francesco", "Gabriele", "Samuele", "Stefano", "Pietro"],
        ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti", "De Luca", "Mancini", "Costa", "Giordano", "Rizzo", "Lombardi", "Moretti"],
    ),
    "GER": (
        ["Lukas", "Jonas", "Maximilian", "Felix", "Leon", "Tim", "Niklas", "Julian", "Jan", "Philipp", "Moritz", "Florian", "Fabian", "Tobias", "Timo", "Kevin", "Robin", "Marco", "Marcel", "Patrick"],
        ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Schäfer", "Koch", "Bauer", "Richter", "Klein", "Wolf", "Schröder", "Neumann", "Schwarz", "Zimmermann"],
    ),
    "FRA": (
        ["Lucas", "Théo", "Hugo", "Enzo", "Nathan", "Léo", "Antoine", "Julien", "Maxime", "Romain", "Alexandre", "Baptiste", "Clément", "Adrien", "Quentin", "Kilian", "Mathis", "Yanis", "Sacha", "Florian"],
        ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel", "Garcia", "David", "Bertrand", "Roux", "Vincent", "Fournier"],
    ),
    "NED": (
        ["Daan", "Sem", "Lucas", "Milan", "Bram", "Luuk", "Finn", "Thijs", "Jesse", "Stijn", "Lars", "Niels", "Sander", "Jeroen", "Koen", "Bas", "Rick", "Timo", "Joost", "Ruben"],
        ["de Jong", "Jansen", "de Vries", "van den Berg", "van Dijk", "Bakker", "Janssen", "Visser", "Smit", "Meijer", "de Boer", "Mulder", "de Groot", "Bos", "Vos", "Peters", "Hendriks", "van Leeuwen", "Dekker", "Brouwer"],
    ),
}

COLOR_PALETTES = [
    ("#C8102E", "#FFFFFF"), ("#034694", "#FFFFFF"), ("#0057B8", "#FFFFFF"),
    ("#132257", "#FFFFFF"), ("#EF0107", "#FFFFFF"), ("#6CABDD", "#FFFFFF"),
    ("#000000", "#FFFFFF"), ("#FDE100", "#000000"), ("#008000", "#FFFFFF"),
    ("#7A263A", "#95BFE5"), ("#FDB913", "#231F20"), ("#670E36", "#95BFE5"),
    ("#003090", "#FDBE11"), ("#DA291C", "#FBE122"), ("#004D98", "#A50044"),
    ("#FF6600", "#FFFFFF"), ("#241F20", "#FFFFFF"), ("#1B458F", "#C4122E"),
]


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def make_short_code(name: str) -> str:
    words = [w for w in re.sub(r"[^A-Za-z0-9 ]+", "", name).split() if w.upper() not in ("FC", "AFC", "CF", "SC", "SV", "AS", "US", "SS", "AC", "RC", "CD", "UD", "SD", "REAL", "CLUB", "DE", "LA", "EL")]
    if not words:
        words = name.split()
    if len(words) == 1:
        return words[0][:3].upper().ljust(3, "X")
    if len(words) == 2:
        return (words[0][:2] + words[1][:1]).upper()
    return (words[0][0] + words[1][0] + words[2][0]).upper()


def det_rng(seed: str) -> random.Random:
    return random.Random(int(hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16], 16))


def age_mult(age: int) -> float:
    if age <= 20: return 1.35
    if age <= 23: return 1.25
    if age <= 27: return 1.10
    if age <= 29: return 0.95
    if age <= 31: return 0.72
    if age <= 33: return 0.50
    if age <= 35: return 0.34
    if age <= 37: return 0.22
    return 0.15


def pos_mult(pos: str) -> float:
    if pos == "GK": return 0.78
    if pos in ("CB", "LB", "RB"): return 0.88
    if pos in ("CDM", "CM"): return 0.95
    return 1.05


def mv_to_ovr(mv: int, age: int, pos: str) -> int:
    """Exact inverse of PitchBoss computeGlobalMarketValue()."""
    eff = max(25_000.0, mv / max(0.15, age_mult(age) * pos_mult(pos)))
    if eff <= 5_700_000:
        ovr = 51.0 + 10.6 * math.log10(eff / 25_000.0)
    else:
        ovr = 76.0 + math.log(eff / 5_700_000.0) / math.log(1.2)
    return max(46, min(93, int(round(ovr))))


def ovr_to_mv(ovr: int, age: int, pos: str) -> int:
    base90 = 5_700_000 * (1.2 ** 14)
    if ovr <= 76:
        bp = 25_000 * (10 ** ((ovr - 51) / 10.6))
    elif ovr <= 90:
        bp = 5_700_000 * (1.2 ** (ovr - 76))
    else:
        bp = base90 * (1.15 ** (ovr - 90))
    raw = min(250_000_000, bp * age_mult(age) * pos_mult(pos))
    return max(25_000, int(round(raw / 5_000.0) * 5_000))


def ovr_to_weekly_wage(ovr: int, age: int = 25, pos: str = "CM", seed: str = "") -> int:
    anchors = [
        (45, 150), (50, 220), (55, 450), (60, 1_000), (65, 2_600), (68, 4_800),
        (70, 8_500), (74, 22_000), (75, 28_000), (79, 62_000), (80, 82_000),
        (85, 200_000), (90, 420_000), (93, 580_000), (96, 760_000), (99, 1_000_000),
    ]
    base = anchors[0][1]
    if ovr >= anchors[-1][0]:
        base = anchors[-1][1]
    else:
        for i in range(len(anchors) - 1):
            o1, w1 = anchors[i]
            o2, w2 = anchors[i + 1]
            if o1 <= ovr <= o2:
                t = (ovr - o1) / max(1, o2 - o1)
                base = w1 + t * (w2 - w1)
                break
    # Realistic age, position & individual contract variation so stars at the same OVR have distinct wages
    age_f = 0.72 if age <= 19 else (0.86 if age <= 22 else (1.08 if 25 <= age <= 30 else (0.94 if age <= 33 else 0.78)))
    pos_f = 1.07 if pos in ("ST", "CF", "LW", "RW", "CAM") else (0.88 if pos == "GK" else 1.0)
    var_f = 1.0
    if seed:
        u = (int(hashlib.md5(seed.encode("utf-8")).hexdigest()[:6], 16) % 1000) / 1000.0
        var_f = 0.84 + u * 0.34  # 0.84x .. 1.18x
    raw = min(1_000_000.0, base * age_f * pos_f * var_f)
    step = 1_000.0 if raw >= 50_000 else (500.0 if raw >= 5_000 else 50.0)
    return max(150, int(round(raw / step) * step))


def make_stats(pos: str, ovr: int, rng: random.Random) -> dict[str, int]:
    c = lambda v: max(18, min(97, int(round(v))))
    if pos == "GK":
        return {"atk": c(22 + rng.randint(-3, 3)), "mid": c(34 + rng.randint(-4, 4)), "def": c(38 + rng.randint(-4, 4)), "gk": c(ovr + 2)}
    if pos in ("CB", "LB", "RB"):
        return {"atk": c(ovr - 15 + rng.randint(-3, 3)), "mid": c(ovr - 7 + rng.randint(-3, 3)), "def": c(ovr + 2), "gk": 16}
    if pos in ("CDM", "CM", "CAM", "LM", "RM"):
        return {"atk": c(ovr - 5 + rng.randint(-3, 3)), "mid": c(ovr + 2), "def": c(ovr - 7 + rng.randint(-3, 3)), "gk": 16}
    return {"atk": c(ovr + 3), "mid": c(ovr - 7 + rng.randint(-3, 3)), "def": c(ovr - 20 + rng.randint(-4, 4)), "gk": 16}


def build_best_xi(players: list[dict[str, Any]]) -> tuple[dict[str, str], list[str]]:
    used: set[str] = set()
    lineup: dict[str, str] = {}
    for slot_key, wanted_pos in FORMATION_433_SLOTS:
        best_p = None
        best_score = -999
        for p in players:
            if p["id"] in used:
                continue
            fit = 20 if p["position"] == wanted_pos else (10 if wanted_pos in p["secondaryPositions"] else (-40 if (wanted_pos == "GK") != (p["position"] == "GK") else 0))
            sc = p["overall"] + fit
            if sc > best_score:
                best_score = sc
                best_p = p
        if best_p:
            lineup[slot_key] = best_p["id"]
            used.add(best_p["id"])
    bench = [p["id"] for p in sorted(players, key=lambda x: -x["overall"]) if p["id"] not in used][:9]
    return lineup, bench


def load_tm_clubs() -> dict[str, list[dict[str, Any]]]:
    mv_map: dict[str, int] = {}
    with open(CACHE_DIR / "player_latest_market_value.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            try:
                v = float(row["value"])
                if v > 0:
                    mv_map[row["player_id"]] = int(round(v))
            except Exception:
                pass

    by_club: dict[str, list[dict[str, Any]]] = {}
    with open(CACHE_DIR / "player_profiles.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            club_raw = (row.get("current_club_name") or "").strip()
            if not club_raw or club_raw.lower() in ("retired", "without club", "unknown"):
                continue
            cn = norm(club_raw)
            if not cn:
                continue
            clean_name = re.sub(r"\s*\(\d+\)\s*$", "", row.get("player_name", "")).strip()
            if not clean_name:
                continue
            dob = row.get("date_of_birth") or ""
            age = 24
            if len(dob) >= 4 and dob[:4].isdigit():
                age = max(16, min(42, SEASON_REF_YEAR - int(dob[:4])))
            pos_raw = (row.get("position") or "").lower()
            pos = "CM"
            for k, v in TM_POS_MAP.items():
                if k in pos_raw:
                    pos = v
                    break
            cit_raw = re.split(r",|\s{2,}", (row.get("citizenship") or "").strip())[0].strip().lower()
            nat = COUNTRY_NAME_TO_FIFA.get(cit_raw, "")
            is_eu_raw = (row.get("is_eu") or "").strip().lower()
            is_eu = is_eu_raw in ("true", "1", "yes") or (nat in EU_FIFA)
            mv = mv_map.get(row["player_id"], 0)
            by_club.setdefault(cn, []).append({
                "name": clean_name,
                "age": age,
                "pos": pos,
                "nat": nat,
                "is_eu": is_eu,
                "mv": mv,
            })
    return by_club


def find_tm_players(club_name: str, tm_by_club: dict[str, list[dict[str, Any]]], aliases: list[str] | None = None) -> list[dict[str, Any]]:
    candidates = [club_name] + (aliases or [])
    for cand in candidates:
        k = norm(cand)
        if k in tm_by_club:
            return tm_by_club[k]
        # Strip FC/AFC/CF/SC suffixes
        k2 = re.sub(r"\b(fc|afc|cf|sc|sv|ac|as|us|ss|rc|cd|ud|sd|united|city|town|athletic)\b", "", k).strip()
        k2 = re.sub(r"\s+", " ", k2)
        if len(k2) >= 4:
            for tk, plist in tm_by_club.items():
                if k in tk or (len(k) >= 5 and tk in k):
                    return plist
    return []


# =============================================================================
# AUTHENTIC 2025/26 CLUB LISTS FOR TOP 6 EUROPEAN PYRAMIDS (494 CLUBS TOTAL)
# =============================================================================

ENG_T1 = [
    "Arsenal", "Aston Villa", "AFC Bournemouth", "Brentford", "Brighton & Hove Albion",
    "Burnley", "Chelsea", "Crystal Palace", "Everton", "Fulham",
    "Leeds United", "Liverpool", "Manchester City", "Manchester United", "Newcastle United",
    "Nottingham Forest", "Sunderland", "Tottenham Hotspur", "West Ham United", "Wolverhampton Wanderers",
]
ENG_T2 = [
    "Birmingham City", "Blackburn Rovers", "Bristol City", "Charlton Athletic", "Coventry City",
    "Derby County", "Hull City", "Ipswich Town", "Leicester City", "Middlesbrough",
    "Millwall", "Norwich City", "Oxford United", "Portsmouth", "Preston North End",
    "Queens Park Rangers", "Sheffield United", "Sheffield Wednesday", "Southampton", "Stoke City",
    "Swansea City", "Watford", "West Bromwich Albion", "Wrexham",
]
ENG_T3 = [
    "AFC Wimbledon", "Barnsley", "Blackpool", "Bolton Wanderers", "Bradford City",
    "Burton Albion", "Cardiff City", "Doncaster Rovers", "Exeter City", "Huddersfield Town",
    "Leyton Orient", "Lincoln City", "Luton Town", "Mansfield Town", "Northampton Town",
    "Peterborough United", "Plymouth Argyle", "Port Vale", "Reading", "Rotherham United",
    "Stevenage", "Stockport County", "Wigan Athletic", "Wycombe Wanderers",
]
ENG_T4 = [
    "Accrington Stanley", "Barnet", "Barrow", "Bristol Rovers", "Bromley",
    "Cambridge United", "Cheltenham Town", "Chesterfield", "Colchester United", "Crawley Town",
    "Crewe Alexandra", "Fleetwood Town", "Gillingham", "Grimsby Town", "Harrogate Town",
    "Milton Keynes Dons", "Newport County", "Notts County", "Oldham Athletic", "Salford City",
    "Shrewsbury Town", "Swindon Town", "Tranmere Rovers", "Walsall",
]
ENG_T5 = [
    "Aldershot Town", "Altrincham", "Boreham Wood", "Boston United", "Brackley Town",
    "Braintree Town", "Carlisle United", "Eastleigh", "FC Halifax Town", "Forest Green Rovers",
    "Gateshead", "Hartlepool United", "Morecambe", "Rochdale", "Scunthorpe United",
    "Solihull Moors", "Southend United", "Sutton United", "Tamworth", "Truro City",
    "Wealdstone", "Woking", "Yeovil Town", "York City",
]
ENG_T6_NORTH = [
    "AFC Fylde", "AFC Telford United", "Alfreton Town", "Bedford Town", "Buxton",
    "Chester", "Chorley", "Curzon Ashton", "Darlington", "Hereford",
    "Kidderminster Harriers", "King's Lynn Town", "Leamington", "Macclesfield", "Marine",
    "Merthyr Town", "Oxford City", "Peterborough Sports", "Radcliffe", "Scarborough Athletic",
    "South Shields", "Southport", "Spennymoor Town", "Worksop Town",
]
ENG_T6_SOUTH = [
    "AFC Totton", "Bath City", "Chelmsford City", "Chesham United", "Chippenham Town",
    "Dagenham & Redbridge", "Dorking Wanderers", "Dover Athletic", "Eastbourne Borough", "Ebbsfleet United",
    "Enfield Town", "Farnborough", "Hampton & Richmond Borough", "Hemel Hempstead Town", "Hornchurch",
    "Horsham", "Maidenhead United", "Maidstone United", "Salisbury", "Slough Town",
    "Tonbridge Angels", "Torquay United", "Weston-super-Mare", "Worthing",
]

ESP_T1 = [
    "Athletic Bilbao", "Atlético Madrid", "CA Osasuna", "Celta Vigo", "Deportivo Alavés",
    "Elche CF", "FC Barcelona", "Getafe CF", "Girona FC", "Levante UD",
    "Rayo Vallecano", "RCD Espanyol", "RCD Mallorca", "Real Betis", "Real Madrid",
    "Real Oviedo", "Real Sociedad", "Sevilla FC", "Valencia CF", "Villarreal CF",
]
ESP_T2 = [
    "AD Ceuta FC", "Albacete Balompié", "Burgos CF", "Cádiz CF", "CD Castellón",
    "CD Leganés", "CD Mirandés", "Córdoba CF", "Cultural Leonesa", "Deportivo La Coruña",
    "FC Andorra", "Granada CF", "Málaga CF", "Racing Santander", "Real Sociedad B",
    "Real Sporting Gijón", "Real Valladolid", "Real Zaragoza", "SD Eibar", "SD Huesca",
    "UD Almería", "UD Las Palmas",
]
ESP_T3_G1 = [
    "Arenteiro", "Athletic Bilbao B", "Barakaldo CF", "Cacereño", "CD Guadalajara",
    "CD Lugo", "CD Tenerife", "Celta Vigo Fortuna", "CF Talavera", "Mérida AD",
    "Osasuna B", "Ourense CF", "Pontevedra CF", "Racing Ferrol", "Real Avilés",
    "Real Madrid Castilla", "SD Ponferradina", "Unionistas de Salamanca", "Zamora CF", "Arenas Club",
]
ESP_T3_G2 = [
    "AD Alcorcón", "Algeciras CF", "Antequera CF", "Atlético Madrileño", "Atlético Sanluqueño",
    "Betis Deportivo", "Cartagena", "CD Eldense", "CD Teruel", "CE Europa",
    "CE Sabadell", "Gimnàstic Tarragona", "Hércules CF", "Juventud Torremolinos", "Marbella FC",
    "Real Murcia", "Sevilla Atlético", "SD Tarazona", "UD Ibiza", "Villarreal CF B",
]

ITA_T1 = [
    "AC Milan", "ACF Fiorentina", "AS Roma", "Atalanta BC", "Bologna FC",
    "Cagliari Calcio", "Como 1907", "Genoa CFC", "Hellas Verona", "Inter Milan",
    "Juventus FC", "Parma Calcio", "Pisa SC", "SS Lazio", "Torino FC",
    "Udinese Calcio", "US Cremonese", "US Lecce", "US Sassuolo", "SSC Napoli",
]
ITA_T2 = [
    "AC Monza", "AC Reggiana", "AS Bari", "Avellino", "Carrarese",
    "Catanzaro", "Cesena FC", "Empoli FC", "Frosinone Calcio", "Juve Stabia",
    "Mantova", "Modena FC", "Padova", "Palermo FC", "Pescara",
    "Sampdoria", "Spezia Calcio", "Südtirol", "Venezia FC", "Virtus Entella",
]
ITA_T3_A = [
    "AlbinoLeffe", "Alcione Milano", "Arzignano Valchiampo", "Cittadella", "Dolomiti Bellunesi",
    "Feralpisalò", "Giana Erminio", "Inter U23", "Lecco", "Lumezzane",
    "Novara", "Ospitaletto", "Pergolettese", "Pro Patria", "Pro Vercelli",
    "Renate", "Trento", "Triestina", "Union Clodiense", "Vicenza",
]
ITA_T3_B = [
    "Arezzo", "Ascoli", "Bra", "Campobasso", "Carpi",
    "Forlì", "Gubbio", "Guidonia Montecelio", "Juventus Next Gen", "Livorno",
    "Perugia", "Pianese", "Pineto", "Pontedera", "Ravenna",
    "Rimini", "Sambenedettese", "Ternana", "Torres", "Vis Pesaro",
]
ITA_T3_C = [
    "Atalanta U23", "Audace Cerignola", "AZ Picerno", "Benevento", "Casarano",
    "Casertana", "Catania", "Cavese", "Cosenza", "Crotone",
    "Foggia", "Giugliano", "Latina", "Monopoli", "Potenza",
    "Salernitana", "Siracusa", "Sorrento", "Team Altamura", "Trapani",
]

GER_T1 = [
    "1. FC Heidenheim", "1. FC Köln", "1. FC Union Berlin", "1. FSV Mainz 05", "Bayer 04 Leverkusen",
    "Bayern Munich", "Borussia Dortmund", "Borussia Mönchengladbach", "Eintracht Frankfurt", "FC Augsburg",
    "FC St. Pauli", "Hamburger SV", "RB Leipzig", "SC Freiburg", "TSG Hoffenheim",
    "VfB Stuttgart", "VfL Wolfsburg", "SV Werder Bremen",
]
GER_T2 = [
    "1. FC Kaiserslautern", "1. FC Magdeburg", "1. FC Nürnberg", "Arminia Bielefeld", "Dynamo Dresden",
    "Eintracht Braunschweig", "FC Schalke 04", "Fortuna Düsseldorf", "Greuther Fürth", "Hannover 96",
    "Hertha BSC", "Holstein Kiel", "Karlsruher SC", "Preußen Münster", "SC Paderborn 07",
    "SV Darmstadt 98", "SV Elversberg", "VfL Bochum",
]
GER_T3 = [
    "1. FC Saarbrücken", "1. FC Schweinfurt 05", "Alemannia Aachen", "Energie Cottbus", "Erzgebirge Aue",
    "FC Hansa Rostock", "FC Ingolstadt 04", "FC Viktoria Köln", "Jahn Regensburg", "MSV Duisburg",
    "Rot-Weiss Essen", "SC Verl", "SSV Ulm 1846", "SV Waldhof Mannheim", "SV Wehen Wiesbaden",
    "TSG Hoffenheim II", "TSV 1860 Munich", "TSV Havelse", "VfB Stuttgart II", "VfL Osnabrück",
]

FRA_T1 = [
    "AJ Auxerre", "Angers SCO", "AS Monaco", "FC Lorient", "FC Metz",
    "FC Nantes", "Le Havre AC", "Lille OSC", "OGC Nice", "Olympique Lyonnais",
    "Olympique de Marseille", "Paris FC", "Paris Saint-Germain", "RC Lens", "RC Strasbourg",
    "Stade Brestois 29", "Stade Rennais", "Toulouse FC",
]
FRA_T2 = [
    "Amiens SC", "AS Nancy-Lorraine", "AS Saint-Étienne", "Clermont Foot", "EA Guingamp",
    "ES Troyes AC", "FC Annecy", "Grenoble Foot 38", "Le Mans FC", "Montpellier HSC",
    "Pau FC", "Red Star FC", "Rodez AF", "SC Bastia", "Stade Lavallois",
    "Stade de Reims", "US Boulogne", "USL Dunkerque",
]
FRA_T3 = [
    "AC Ajaccio", "Bourg-en-Bresse Péronnas", "Dijon FCO", "FC Fleury 91", "FC Rouen",
    "FC Sochaux-Montbéliard", "FC Versailles 78", "FC Villefranche Beaujolais", "LB Châteauroux", "Nîmes Olympique",
    "Paris 13 Atletico", "Quevilly-Rouen", "SM Caen", "Stade Briochin", "US Concarneau",
    "US Orléans", "Valenciennes FC", "Aubagne FC",
]

NED_T1 = [
    "AFC Ajax", "AZ Alkmaar", "Excelsior Rotterdam", "FC Groningen", "FC Twente",
    "FC Utrecht", "FC Volendam", "Feyenoord", "Fortuna Sittard", "Go Ahead Eagles",
    "Heracles Almelo", "NAC Breda", "NEC Nijmegen", "PEC Zwolle", "PSV Eindhoven",
    "SC Heerenveen", "Sparta Rotterdam", "Telstar",
]
NED_T2 = [
    "ADO Den Haag", "Almere City FC", "De Graafschap", "FC Den Bosch", "FC Dordrecht",
    "FC Eindhoven", "FC Emmen", "Helmond Sport", "Jong Ajax", "Jong AZ",
    "Jong PSV", "Jong FC Utrecht", "MVV Maastricht", "RKC Waalwijk", "Roda JC Kerkrade",
    "SC Cambuur", "TOP Oss", "Vitesse", "VVV-Venlo", "Willem II",
]

# Explicit reserve / B-team -> parent club ID mapping
RESERVE_PARENTS: dict[str, str] = {
    "real-sociedad-b": "real-sociedad",
    "athletic-bilbao-b": "athletic-bilbao",
    "celta-vigo-fortuna": "celta-vigo",
    "osasuna-b": "ca-osasuna",
    "real-madrid-castilla": "real-madrid",
    "atletico-madrileno": "atletico-madrid",
    "betis-deportivo": "real-betis",
    "sevilla-atletico": "sevilla-fc",
    "villarreal-cf-b": "villarreal-cf",
    "inter-u23": "inter-milan",
    "juventus-next-gen": "juventus-fc",
    "atalanta-u23": "atalanta-bc",
    "tsg-hoffenheim-ii": "tsg-hoffenheim",
    "vfb-stuttgart-ii": "vfb-stuttgart",
    "jong-ajax": "afc-ajax",
    "jong-az": "az-alkmaar",
    "jong-psv": "psv-eindhoven",
    "jong-fc-utrecht": "fc-utrecht",
}

# Fallback OVR range (min, max) per country+tier when a club has few/no TM matches
TIER_OVR_FALLBACK: dict[tuple[str, int], tuple[int, int]] = {
    ("eng", 1): (73, 84), ("eng", 2): (66, 74), ("eng", 3): (60, 68),
    ("eng", 4): (56, 63), ("eng", 5): (52, 59), ("eng", 6): (48, 56),
    ("esp", 1): (72, 84), ("esp", 2): (65, 73), ("esp", 3): (58, 66),
    ("ita", 1): (72, 84), ("ita", 2): (64, 72), ("ita", 3): (57, 65),
    ("ger", 1): (72, 84), ("ger", 2): (65, 73), ("ger", 3): (58, 66),
    ("fra", 1): (71, 83), ("fra", 2): (63, 71), ("fra", 3): (57, 64),
    ("ned", 1): (67, 78), ("ned", 2): (59, 67),
}


def build_club_and_squad(
    country_code: str,
    fifa_code: str,
    league_id: str,
    tier: int,
    club_name: str,
    group_id: str | None,
    tm_by_club: dict[str, list[dict[str, Any]]],
    used_club_ids: set[str],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    base_id = slugify(club_name)
    cid = base_id if base_id not in used_club_ids else f"{country_code}-{base_id}"
    used_club_ids.add(cid)
    rng = det_rng(f"{country_code}:{league_id}:{cid}")

    tm_players = find_tm_players(club_name, tm_by_club)
    # Deduplicate by name and prefer highest MV
    seen_names: set[str] = set()
    real_filtered: list[dict[str, Any]] = []
    for tp in sorted(tm_players, key=lambda x: -x["mv"]):
        nk = norm(tp["name"])
        if nk in seen_names:
            continue
        seen_names.add(nk)
        real_filtered.append(tp)
        if len(real_filtered) >= 24:
            break

    ovr_min, ovr_max = TIER_OVR_FALLBACK.get((country_code, tier), (58, 68))
    players: list[dict[str, Any]] = []
    idx = 1

    # Add real Transfermarkt players
    for tp in real_filtered:
        pos = tp["pos"]
        age = tp["age"]
        mv = tp["mv"]
        if mv > 0:
            mv = max(25_000, int(round(mv / 5_000.0) * 5_000))
            ovr = mv_to_ovr(mv, age, pos)
            # Clamp extreme outliers for lower tiers so U21/retired noise doesn't break balance
            if tier >= 5:
                ovr = min(64, max(46, ovr))
            elif tier == 4:
                ovr = min(69, max(48, ovr))
            elif tier == 3:
                ovr = min(74, max(50, ovr))
        else:
            ovr = rng.randint(ovr_min, ovr_max)
            mv = ovr_to_mv(ovr, age, pos)

        pot_bonus = rng.randint(3, 10) if age <= 21 else (rng.randint(1, 5) if age <= 24 else 0)
        pot = min(94, max(ovr, ovr + pot_bonus))
        nat = tp["nat"] or fifa_code
        is_eu = tp["is_eu"] or (nat in EU_FIFA)
        is_hg = (nat == fifa_code) or (country_code == "eng" and nat in ("ENG", "WAL", "SCO", "NIR"))
        wage = ovr_to_weekly_wage(ovr, age, pos, f"{cid}:{tp['name']}")
        sec_pool = SECONDARY_POOLS.get(pos, [])
        sec = sec_pool[: rng.randint(0, min(2, len(sec_pool)))]

        players.append({
            "id": f"{cid}-p{idx:02d}",
            "clubId": cid,
            "name": tp["name"],
            "age": age,
            "nationality": nat,
            "isEu": is_eu,
            "isHomegrown": is_hg,
            "position": pos,
            "secondaryPositions": sec,
            "adaptability": rng.randint(58, 88),
            "stats": make_stats(pos, ovr, rng),
            "overall": ovr,
            "potential": pot,
            "basePotential": pot,
            "growthRate": "FAST" if age <= 21 and pot - ovr >= 6 else ("SLOW" if age >= 28 else "STANDARD"),
            "stamina": rng.randint(86, 100),
            "morale": rng.randint(68, 86),
            "form": rng.randint(64, 80),
            "marketValue": mv,
            "wage": wage,
            "contractYears": rng.randint(1, 4),
            "injuryWeeks": 0,
            "yellowCards": 0,
            "redCards": 0,
            "suspendedMatches": 0,
            "seasonStats": {"appearances": 0, "goals": 0, "assists": 0, "cleanSheets": 0, "avgRating": 0},
        })
        idx += 1

    # Ensure minimum 22 balanced players (including at least 2 GKs)
    gk_count = sum(1 for p in players if p["position"] == "GK")
    first_pool, last_pool = LOCAL_NAMES.get(fifa_code, LOCAL_NAMES["ENG"])
    pos_cursor = 0
    while len(players) < 22 or gk_count < 2:
        if gk_count < 2:
            pos = "GK"
            gk_count += 1
        else:
            pos = TARGET_POSITIONS[pos_cursor % len(TARGET_POSITIONS)]
            pos_cursor += 1
        age = rng.randint(18, 32)
        ovr = rng.randint(ovr_min, ovr_max)
        pot = min(90, ovr + (rng.randint(3, 9) if age <= 21 else rng.randint(0, 3)))
        mv = ovr_to_mv(ovr, age, pos)
        fname = f"{rng.choice(first_pool)} {rng.choice(last_pool)}"
        wage = ovr_to_weekly_wage(ovr, age, pos, f"{cid}:{fname}:{idx}")
        sec_pool = SECONDARY_POOLS.get(pos, [])
        players.append({
            "id": f"{cid}-p{idx:02d}",
            "clubId": cid,
            "name": fname,
            "age": age,
            "nationality": fifa_code,
            "isEu": fifa_code in EU_FIFA,
            "isHomegrown": True,
            "position": pos,
            "secondaryPositions": sec_pool[: rng.randint(0, min(2, len(sec_pool)))],
            "adaptability": rng.randint(56, 85),
            "stats": make_stats(pos, ovr, rng),
            "overall": ovr,
            "potential": pot,
            "basePotential": pot,
            "growthRate": "FAST" if age <= 20 else "STANDARD",
            "stamina": rng.randint(86, 100),
            "morale": rng.randint(68, 84),
            "form": rng.randint(62, 78),
            "marketValue": mv,
            "wage": wage,
            "contractYears": rng.randint(1, 3),
            "injuryWeeks": 0,
            "yellowCards": 0,
            "redCards": 0,
            "suspendedMatches": 0,
            "seasonStats": {"appearances": 0, "goals": 0, "assists": 0, "cleanSheets": 0, "avgRating": 0},
        })
        idx += 1

    # Derive club reputation, budget, wageBudget & facilities from top 11 OVR + tier
    top11 = sorted(players, key=lambda x: -x["overall"])[:11]
    avg_xi = sum(p["overall"] for p in top11) / max(1, len(top11))
    reputation = max(42, min(96, int(round(avg_xi + (4 if tier == 1 and avg_xi >= 78 else 0)))))
    total_wages = sum(p["wage"] for p in players)
    wage_budget = max(5_000, int(round((total_wages * 1.25) / 1_000.0) * 1_000))

    # Realistic starting transfer/cash budget scaled by tier & squad value
    squad_mv = sum(p["marketValue"] for p in players)
    budget_ratio = 0.22 if tier == 1 else (0.16 if tier == 2 else (0.12 if tier <= 4 else 0.08))
    min_budget = 10_000_000 if (country_code == "eng" and tier == 1) else (2_000_000 if tier == 1 else (400_000 if tier == 2 else (120_000 if tier <= 4 else 45_000)))
    budget = max(min_budget, int(round((squad_mv * budget_ratio) / 10_000.0) * 10_000))

    # Stadium capacity & facility levels
    cap_base = {1: 38000, 2: 22000, 3: 13500, 4: 8500, 5: 5500, 6: 3200}.get(tier, 8000)
    cap_bonus = max(0, int((reputation - 72) * 1800))
    capacity = min(85000, max(1800, int(round((cap_base + cap_bonus + rng.randint(-2000, 4000)) / 500.0) * 500)))
    fac_base = max(1, min(16, int(round((reputation - 42) / 3.4))))

    primary, secondary = COLOR_PALETTES[int(hashlib.md5(cid.encode()).hexdigest()[:8], 16) % len(COLOR_PALETTES)]
    lineup, bench = build_best_xi(players)

    club_obj: dict[str, Any] = {
        "id": cid,
        "name": club_name,
        "shortCode": make_short_code(club_name),
        "leagueId": league_id,
        "city": club_name.split()[0],
        "stadiumName": f"{club_name} Stadium",
        "stadiumCapacity": capacity,
        "primaryColor": primary,
        "secondaryColor": secondary,
        "reputation": reputation,
        "budget": budget,
        "wageBudget": wage_budget,
        "facilities": {
            "stadium": max(1, min(18, fac_base)),
            "training": max(1, min(18, fac_base)),
            "academy": max(1, min(18, fac_base)),
            "commercial": max(1, min(18, fac_base)),
        },
        "tactics": {
            "formation": "4-3-3",
            "mentality": "BAL",
            "lineup": lineup,
            "bench": bench,
        },
    }
    if group_id:
        club_obj["groupId"] = group_id
    if cid in RESERVE_PARENTS:
        club_obj["isReserveTeam"] = True
        club_obj["parentClubId"] = RESERVE_PARENTS[cid]

    return club_obj, players


def build_pack(
    code: str,
    country_name: str,
    fifa_code: str,
    league_specs: list[dict[str, Any]],
    tm_by_club: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    leagues_out: list[dict[str, Any]] = []
    clubs_out: list[dict[str, Any]] = []
    players_out: list[dict[str, Any]] = []
    used_club_ids: set[str] = set()

    for spec in league_specs:
        lid = spec["id"]
        tier = spec["tier"]
        league_obj: dict[str, Any] = {
            "id": lid,
            "name": spec["name"],
            "country": country_name,
            "confederation": "UEFA",
            "tier": tier,
            "format": spec.get("format", "ROUND_ROBIN"),
            "promotionSpots": spec["promotionSpots"],
            "relegationSpots": spec["relegationSpots"],
            "playoffFormat": spec.get("playoffFormat", "NONE"),
        }
        if spec.get("promotionPlayoffSpots"):
            league_obj["promotionPlayoffSpots"] = spec["promotionPlayoffSpots"]
        if spec.get("relegationPlayoffSpots"):
            league_obj["relegationPlayoffSpots"] = spec["relegationPlayoffSpots"]
        if spec.get("parentTierLeagueId"):
            league_obj["parentTierLeagueId"] = spec["parentTierLeagueId"]

        if "groups" in spec:
            groups_out = []
            for g in spec["groups"]:
                g_club_ids = []
                for cname in g["clubs"]:
                    cobj, plist = build_club_and_squad(
                        code, fifa_code, lid, tier, cname, g["id"], tm_by_club, used_club_ids
                    )
                    clubs_out.append(cobj)
                    players_out.extend(plist)
                    g_club_ids.append(cobj["id"])
                groups_out.append({"id": g["id"], "name": g["name"], "clubIds": g_club_ids})
            league_obj["groups"] = groups_out
        else:
            for cname in spec["clubs"]:
                cobj, plist = build_club_and_squad(
                    code, fifa_code, lid, tier, cname, None, tm_by_club, used_club_ids
                )
                clubs_out.append(cobj)
                players_out.extend(plist)

        leagues_out.append(league_obj)

    pack = {
        "code": code,
        "country": country_name,
        "confederation": "UEFA",
        "leagues": leagues_out,
        "clubs": clubs_out,
        "players": players_out,
    }
    out_path = PACKS_DIR / f"{code}.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(pack, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[OK] {code}.json: {len(leagues_out)} leagues | {len(clubs_out)} clubs | {len(players_out)} players")
    return {
        "code": code,
        "country": country_name,
        "confederation": "UEFA",
        "file": f"/data/packs/{code}.json",
        "leagues": len(leagues_out),
        "clubs": len(clubs_out),
        "players": len(players_out),
    }


def main() -> None:
    print("Loading Transfermarkt cache...")
    tm_by_club = load_tm_clubs()
    print(f"Indexed {len(tm_by_club)} unique clubs from Transfermarkt CSV.")

    specs = [
        ("eng", "Inggris", "ENG", [
            {"id": "eng-liga-1", "name": "Premier League", "tier": 1, "promotionSpots": 0, "relegationSpots": 3, "playoffFormat": "NONE", "clubs": ENG_T1},
            {"id": "eng-liga-2", "name": "EFL Championship", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 4, "relegationSpots": 3, "playoffFormat": "EFL_4", "clubs": ENG_T2},
            {"id": "eng-liga-3", "name": "EFL League One", "tier": 3, "promotionSpots": 2, "promotionPlayoffSpots": 4, "relegationSpots": 4, "playoffFormat": "EFL_4", "clubs": ENG_T3},
            {"id": "eng-liga-4", "name": "EFL League Two", "tier": 4, "promotionSpots": 3, "promotionPlayoffSpots": 4, "relegationSpots": 2, "playoffFormat": "EFL_4", "clubs": ENG_T4},
            {"id": "eng-liga-5", "name": "National League", "tier": 5, "promotionSpots": 1, "promotionPlayoffSpots": 6, "relegationSpots": 4, "playoffFormat": "NL_6", "clubs": ENG_T5},
            {"id": "eng-liga-6-north", "name": "National League North", "tier": 6, "promotionSpots": 1, "promotionPlayoffSpots": 6, "relegationSpots": 4, "playoffFormat": "NL_6", "parentTierLeagueId": "eng-liga-5", "clubs": ENG_T6_NORTH},
            {"id": "eng-liga-6-south", "name": "National League South", "tier": 6, "promotionSpots": 1, "promotionPlayoffSpots": 6, "relegationSpots": 4, "playoffFormat": "NL_6", "parentTierLeagueId": "eng-liga-5", "clubs": ENG_T6_SOUTH},
        ]),
        ("esp", "Spanyol", "ESP", [
            {"id": "esp-liga-1", "name": "La Liga", "tier": 1, "promotionSpots": 0, "relegationSpots": 3, "playoffFormat": "NONE", "clubs": ESP_T1},
            {"id": "esp-liga-2", "name": "Segunda División", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 4, "relegationSpots": 4, "playoffFormat": "EFL_4", "clubs": ESP_T2},
            {"id": "esp-liga-3", "name": "Primera Federación", "tier": 3, "format": "REGIONAL_GROUPS_PLAYOFF", "promotionSpots": 2, "promotionPlayoffSpots": 8, "relegationSpots": 10, "playoffFormat": "EFL_4", "groups": [
                {"id": "esp-liga-3-g1", "name": "Grupo 1", "clubs": ESP_T3_G1},
                {"id": "esp-liga-3-g2", "name": "Grupo 2", "clubs": ESP_T3_G2},
            ]},
        ]),
        ("ita", "Italia", "ITA", [
            {"id": "ita-liga-1", "name": "Serie A", "tier": 1, "promotionSpots": 0, "relegationSpots": 3, "playoffFormat": "NONE", "clubs": ITA_T1},
            {"id": "ita-liga-2", "name": "Serie B", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 6, "relegationSpots": 4, "playoffFormat": "SERIE_B_6", "clubs": ITA_T2},
            {"id": "ita-liga-3", "name": "Serie C", "tier": 3, "format": "REGIONAL_GROUPS_PLAYOFF", "promotionSpots": 3, "promotionPlayoffSpots": 28, "relegationSpots": 9, "playoffFormat": "SERIE_C_28", "groups": [
                {"id": "ita-liga-3-a", "name": "Girone A", "clubs": ITA_T3_A},
                {"id": "ita-liga-3-b", "name": "Girone B", "clubs": ITA_T3_B},
                {"id": "ita-liga-3-c", "name": "Girone C", "clubs": ITA_T3_C},
            ]},
        ]),
        ("ger", "Jerman", "GER", [
            {"id": "ger-liga-1", "name": "Bundesliga", "tier": 1, "promotionSpots": 0, "relegationSpots": 2, "relegationPlayoffSpots": 1, "playoffFormat": "RELEGATION_2LEG", "clubs": GER_T1},
            {"id": "ger-liga-2", "name": "2. Bundesliga", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 1, "relegationSpots": 2, "relegationPlayoffSpots": 1, "playoffFormat": "RELEGATION_2LEG", "clubs": GER_T2},
            {"id": "ger-liga-3", "name": "3. Liga", "tier": 3, "promotionSpots": 2, "promotionPlayoffSpots": 1, "relegationSpots": 4, "playoffFormat": "RELEGATION_2LEG", "clubs": GER_T3},
        ]),
        ("fra", "Prancis", "FRA", [
            {"id": "fra-liga-1", "name": "Ligue 1", "tier": 1, "promotionSpots": 0, "relegationSpots": 2, "relegationPlayoffSpots": 1, "playoffFormat": "RELEGATION_2LEG", "clubs": FRA_T1},
            {"id": "fra-liga-2", "name": "Ligue 2", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 3, "relegationSpots": 2, "relegationPlayoffSpots": 1, "playoffFormat": "RELEGATION_2LEG", "clubs": FRA_T2},
            {"id": "fra-liga-3", "name": "Championnat National", "tier": 3, "promotionSpots": 2, "promotionPlayoffSpots": 1, "relegationSpots": 3, "playoffFormat": "RELEGATION_2LEG", "clubs": FRA_T3},
        ]),
        ("ned", "Belanda", "NED", [
            {"id": "ned-liga-1", "name": "Eredivisie", "tier": 1, "promotionSpots": 0, "relegationSpots": 2, "relegationPlayoffSpots": 1, "playoffFormat": "RELEGATION_2LEG", "clubs": NED_T1},
            {"id": "ned-liga-2", "name": "Eerste Divisie", "tier": 2, "promotionSpots": 2, "promotionPlayoffSpots": 6, "relegationSpots": 0, "playoffFormat": "EERSTE_DIVISIE_PERIODS", "clubs": NED_T2},
        ]),
    ]

    new_entries = [build_pack(c, name, fifa, lspecs, tm_by_club) for c, name, fifa, lspecs in specs]

    # Update public/data/packs/index.json cleanly (preserve all existing AFC packs, upsert UEFA Top 6)
    idx_path = PACKS_DIR / "index.json"
    with open(idx_path, encoding="utf-8") as f:
        manifest = json.load(f)
    new_codes = {e["code"] for e in new_entries}
    kept = [p for p in manifest.get("packs", []) if p.get("code") not in new_codes]
    manifest["packs"] = kept + new_entries
    manifest["generatedAt"] = datetime.now(timezone.utc).isoformat()
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"Updated {idx_path} -> total {len(manifest['packs'])} country packs!")


if __name__ == "__main__":
    main()
