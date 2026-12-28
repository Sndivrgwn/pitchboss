"""
Rework Global OVR <-> Real Market Value & Real Age for PitchBoss (Future-Proof for Europe).

1. Downloads & caches public Transfermarkt open datasets (salimt/football-datasets):
   - player_profiles.csv (date_of_birth, club, citizenship, position)
   - player_latest_market_value.csv (real Market Value in EUR)
2. Matches players across all 14 AFC packs + public/data/database.json using normalized name + club/nationality disambiguation.
3. Applies ONE universal global formula (Effective MV -> OVR) with full headroom for Top European Leagues (OVR 78-93):
   - Liga 2 Indonesia / ASEAN Tier 2 : OVR 48-59 | MV €25K - €150K
   - Liga 1 Indonesia / ASEAN Tier 1 : OVR 56-68 | MV €75K - €650K
   - Saudi / UAE / Qatar Local       : OVR 60-68 | MV €150K - €900K (below J1 League!)
   - J1 League / K League 1          : OVR 65-75 | MV €300K - €3.5M
   - Saudi Foreign Stars             : OVR 75-86 | MV €3M - €45M
   - (Future) Top 5 European Leagues : OVR 75-93 | MV €5M - €200M
4. Re-calibrates club budgets, wage budgets, reputation, and best Starting XI cleanly.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import os
import random
import re
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "scripts" / ".cache"
PACKS_DIR = ROOT / "public" / "data" / "packs"
DB_JSON = ROOT / "public" / "data" / "database.json"

PROFILES_URL = "https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/player_profiles/player_profiles.csv"
MV_URL = "https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/player_latest_market_value/player_latest_market_value.csv"

SEASON_REF_YEAR = 2025

# Country FIFA codes per league prefix
LEAGUE_LOCAL_FIFA: dict[str, str] = {
    "idn": "IDN", "tha": "THA", "mas": "MAS", "vie": "VIE", "sgp": "SGP",
    "aus": "AUS", "phi": "PHI", "cam": "CAM", "mya": "MYA", "lao": "LAO", "bru": "BRU", "tls": "TLS",
    "jpn": "JPN", "kor": "KOR", "chn": "CHN", "hkg": "HKG",
    "tpe": "TPE", "mac": "MAC", "prk": "PRK", "mng": "MNG", "gum": "GUM", "nmi": "NMI",
    "sau": "SAU", "uae": "UAE", "qat": "QAT",
    "irq": "IRQ", "jor": "JOR", "oma": "OMA", "bhr": "BHR", "kuw": "KUW", "syr": "SYR", "lbn": "LBN", "yem": "YEM", "ple": "PLE",
    "irn": "IRN", "uzb": "UZB", "tjk": "TJK", "kgz": "KGZ", "tkm": "TKM", "afg": "AFG",
    "ind": "IND", "ban": "BAN", "mdv": "MDV", "nep": "NEP", "sri": "SRI", "bhu": "BHU", "pak": "PAK",
}

# Realistic fallback Market Value ranges (EUR) by league tier, split by (local_min, local_max, foreign_min, foreign_max)
# Notice: Saudi/UAE/Qatar LOCAL players are calibrated BELOW J1/K1 local players, while FOREIGN players are much higher!
LEAGUE_MV_FALLBACK: dict[str, tuple[int, int, int, int]] = {
    # East Asia
    "jpn-liga-1": (350_000, 1_800_000, 600_000, 2_800_000),
    "jpn-liga-2": (120_000, 480_000, 200_000, 750_000),
    "kor-liga-1": (280_000, 1_400_000, 500_000, 2_200_000),
    "kor-liga-2": (100_000, 380_000, 180_000, 600_000),
    "chn-liga-1": (150_000, 750_000, 600_000, 2_800_000),
    "chn-liga-2": (60_000, 240_000, 150_000, 500_000),
    "hkg-liga-1": (50_000, 200_000, 100_000, 380_000),
    "hkg-liga-2": (25_000, 80_000, 40_000, 140_000),
    # West Asia (Locals realistic & below J1; Foreign stars scaled by club tier!)
    "sau-liga-1": (120_000, 650_000, 450_000, 2_800_000),
    "sau-liga-2": (60_000, 240_000, 200_000, 850_000),
    "uae-liga-1": (120_000, 550_000, 500_000, 3_000_000),
    "uae-liga-2": (55_000, 200_000, 150_000, 550_000),
    "qat-liga-1": (110_000, 500_000, 500_000, 3_000_000),
    "qat-liga-2": (50_000, 180_000, 140_000, 500_000),
    "irn-liga-1": (150_000, 750_000, 350_000, 1_400_000),
    "irn-liga-2": (55_000, 200_000, 120_000, 400_000),
    # South Asia
    "ind-liga-1": (75_000, 320_000, 250_000, 900_000),
    "ind-liga-2": (25_000, 110_000, 75_000, 260_000),
    # ASEAN
    "tha-liga-1": (130_000, 600_000, 350_000, 1_500_000),
    "tha-liga-2": (45_000, 160_000, 100_000, 350_000),
    "mas-liga-1": (100_000, 450_000, 280_000, 1_200_000),
    "mas-liga-2": (35_000, 130_000, 80_000, 260_000),
    "idn-liga-1": (75_000, 350_000, 200_000, 650_000),
    "idn-liga-2": (25_000, 110_000, 75_000, 220_000),
    "vie-liga-1": (75_000, 320_000, 180_000, 600_000),
    "vie-liga-2": (25_000, 100_000, 60_000, 180_000),
    "sgp-liga-1": (50_000, 220_000, 150_000, 550_000),
    "sgp-liga-2": (25_000, 80_000, 40_000, 140_000),
    # Remaining 33 AFC Tier 1 Leagues
    "aus-liga-1": (220_000, 1_100_000, 450_000, 1_800_000),
    "uzb-liga-1": (160_000, 800_000, 350_000, 1_400_000),
    "irq-liga-1": (150_000, 700_000, 300_000, 1_200_000),
    "jor-liga-1": (110_000, 500_000, 220_000, 800_000),
    "kuw-liga-1": (110_000, 480_000, 280_000, 1_000_000),
    "bhr-liga-1": (95_000, 420_000, 220_000, 800_000),
    "oma-liga-1": (95_000, 400_000, 200_000, 750_000),
    "tjk-liga-1": (75_000, 320_000, 160_000, 550_000),
    "kgz-liga-1": (65_000, 260_000, 140_000, 480_000),
    "tkm-liga-1": (65_000, 260_000, 120_000, 400_000),
    "syr-liga-1": (65_000, 260_000, 120_000, 400_000),
    "lbn-liga-1": (65_000, 260_000, 140_000, 450_000),
    "ple-liga-1": (55_000, 220_000, 100_000, 320_000),
    "prk-liga-1": (65_000, 260_000, 65_000, 260_000),
    "phi-liga-1": (55_000, 220_000, 120_000, 420_000),
    "cam-liga-1": (55_000, 220_000, 120_000, 420_000),
    "ban-liga-1": (55_000, 220_000, 140_000, 480_000),
    "mya-liga-1": (45_000, 175_000, 95_000, 320_000),
    "tpe-liga-1": (45_000, 175_000, 95_000, 320_000),
    "mdv-liga-1": (40_000, 150_000, 85_000, 280_000),
    "nep-liga-1": (35_000, 125_000, 75_000, 240_000),
    "mng-liga-1": (35_000, 125_000, 75_000, 240_000),
    "mac-liga-1": (35_000, 125_000, 75_000, 240_000),
    "lao-liga-1": (30_000, 110_000, 65_000, 200_000),
    "bru-liga-1": (30_000, 100_000, 60_000, 180_000),
    "bhu-liga-1": (30_000, 100_000, 60_000, 180_000),
    "yem-liga-1": (30_000, 100_000, 55_000, 170_000),
    "afg-liga-1": (30_000, 100_000, 55_000, 170_000),
    "pak-liga-1": (30_000, 100_000, 55_000, 170_000),
    "sri-liga-1": (25_000, 90_000, 50_000, 150_000),
    "tls-liga-1": (25_000, 90_000, 50_000, 150_000),
    "gum-liga-1": (25_000, 75_000, 40_000, 120_000),
    "nmi-liga-1": (25_000, 70_000, 35_000, 100_000),
}


SAUDI_ELITE_CLUBS = {"al-hilal", "al-nassr", "al-ittihad", "al-ahli-sa", "al-qadsiah"}

NAT_ALIAS_TO_CANONICAL: dict[str, str] = {
    "KSA": "SAU", "SIN": "SGP", "INA": "IDN", "IRA": "IRN", "IRI": "IRN",
    "BAH": "BHR", "MAL": "MAS", "JAP": "JPN", "ROK": "KOR", "PAL": "PLE",
    "LIB": "LBN", "KWT": "KUW", "SER": "SRB", "NGR": "NGA", "SPA": "ESP",
    "NET": "NED", "MOR": "MAR", "DRC": "COD", "SLO": "SVN", "EQU": "EQG",
    "THE": "GAM", "TGO": "TOG", "SOU": "RSA", "ROM": "ROU", "LIT": "LTU",
    "KVX": "KOS", "GIN": "GUI", "GDL": "GLP",
}


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def det_rng(seed: str) -> random.Random:
    return random.Random(int(hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16], 16))


def ensure_cache() -> tuple[Path, Path]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prof_path = CACHE_DIR / "player_profiles.csv"
    mv_path = CACHE_DIR / "player_latest_market_value.csv"
    for dst, url in [(prof_path, PROFILES_URL), (mv_path, MV_URL)]:
        if not dst.exists() or dst.stat().st_size < 100_000:
            print(f"Downloading {dst.name}...")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=90) as r, open(dst, "wb") as f:
                f.write(r.read())
    return prof_path, mv_path


def load_tm_lookup(prof_path: Path, mv_path: Path) -> dict[str, list[dict[str, Any]]]:
    mv_by_id: dict[str, tuple[int, str]] = {}
    with open(mv_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            try:
                v = float(row["value"])
                if v > 0:
                    mv_by_id[row["player_id"]] = (int(round(v)), row.get("date_unix", ""))
            except Exception:
                pass

    by_name: dict[str, list[dict[str, Any]]] = {}
    with open(prof_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            pid = row["player_id"]
            mv, mv_date = mv_by_id.get(pid, (0, ""))
            dob = row.get("date_of_birth", "")
            club_raw = row.get("current_club_name", "")
            if club_raw.lower() == "retired":
                continue
            if mv <= 0 and not dob:
                continue
            # salimt dataset appends " (<player_id>)" to player_name — strip it!
            clean_name = re.sub(r"\s*\(\d+\)\s*$", "", row.get("player_name", ""))
            nm = norm_text(clean_name)
            if not nm:
                continue
            rec = {
                "mv": mv,
                "mv_date": mv_date,
                "dob": dob,
                "club": norm_text(club_raw),
                "cit": norm_text(row.get("citizenship", "")),
            }
            by_name.setdefault(nm, []).append(rec)
            # Also index slug (e.g. "cristiano-ronaldo" -> "cristiano ronaldo") if different
            slug_nm = norm_text((row.get("player_slug") or "").replace("-", " "))
            if slug_nm and slug_nm != nm:
                by_name.setdefault(slug_nm, []).append(rec)
    return by_name


def age_value_multiplier(age: int) -> float:
    if age <= 20:
        return 1.35
    if age <= 23:
        return 1.25
    if age <= 27:
        return 1.10
    if age <= 29:
        return 0.95
    if age <= 31:
        return 0.72
    if age <= 33:
        return 0.50
    if age <= 35:
        return 0.34
    if age <= 37:
        return 0.22
    return 0.15


def pos_value_multiplier(pos: str) -> float:
    if pos == "GK":
        return 0.78
    if pos in ("CB", "LB", "RB"):
        return 0.88
    if pos in ("CDM", "CM"):
        return 0.95
    return 1.05


def mv_to_global_ovr(mv: int, age: int, pos: str) -> int:
    """
    Universal global formula (Asia Tier 2 -> Top 5 European Superstars):
      €25K  -> ~51 (Liga 2)
      €200K -> ~61 (Liga 1 / Local Saudi)
      €1M   -> ~68 (J1 / K1 / Top ASEAN)
      €10M  -> ~79 (Starter Top 5 Europe / Foreign Saudi)
      €30M  -> ~84 (UCL Star / Top Foreign Saudi)
      €150M -> ~91 (World Superstar)
    """
    eff_mv = max(15_000.0, mv / (age_value_multiplier(age) * pos_value_multiplier(pos)))
    raw = 51.0 + 10.6 * math.log10(eff_mv / 25_000.0)
    # Soft cap for very old veterans so 40yo €12M doesn't become 90
    if age >= 38:
        raw = min(raw, 85.0)
    elif age >= 36:
        raw = min(raw, 86.5)
    return max(46, min(93, int(round(raw))))


def realistic_weekly_wage(mv: int) -> int:
    """
    Balanced weekly wage curve so Liga 1 Indonesia clubs stay solvent while
    high-MV Saudi/European stars command realistically higher (but sustainable) wages.
    """
    if mv <= 1_000_000:
        w = mv / 210.0
    elif mv <= 10_000_000:
        w = (1_000_000 / 210.0) + ((mv - 1_000_000) / 360.0)
    else:
        w = (1_000_000 / 210.0) + (9_000_000 / 360.0) + ((mv - 10_000_000) / 550.0)
    return max(250, int(round(w / 50.0) * 50))


def build_stats_for_ovr(pos: str, ovr: int) -> dict[str, int]:
    clamp = lambda v: max(18, min(99, v))
    if pos == "GK":
        return {"atk": clamp(ovr - 32), "mid": clamp(ovr - 22), "def": clamp(ovr - 18), "gk": clamp(ovr + 1)}
    if pos in ("CB", "LB", "RB"):
        return {"atk": clamp(ovr - 15), "mid": clamp(ovr - 7), "def": clamp(ovr + 2), "gk": 16}
    if pos in ("CDM", "CM", "CAM", "LM", "RM"):
        return {"atk": clamp(ovr - 6), "mid": clamp(ovr + 2), "def": clamp(ovr - 7), "gk": 16}
    return {"atk": clamp(ovr + 3), "mid": clamp(ovr - 7), "def": clamp(ovr - 22), "gk": 16}


# Sanity cap (EUR) when matching by name+nationality without exact club match
# (Prevents e.g. Rodri of Man City €110M matching a different Rodri in Qatar, or João Pedro €50M in Korea)
LEAGUE_MAX_UNVERIFIED_CLUB_MV: dict[str, int] = {
    "sau-liga-1": 65_000_000,
    "uae-liga-1": 18_000_000,
    "qat-liga-1": 18_000_000,
    "jpn-liga-1": 8_000_000,
    "kor-liga-1": 6_000_000,
    "chn-liga-1": 8_000_000,
    "irn-liga-1": 4_000_000,
    "tha-liga-1": 3_500_000,
    "mas-liga-1": 3_000_000,
    "idn-liga-1": 2_000_000,
    "vie-liga-1": 1_800_000,
    "ind-liga-1": 2_000_000,
    "sgp-liga-1": 1_800_000,
    "hkg-liga-1": 1_200_000,
}

FIFA_TO_CITIZENSHIP_KEYWORD: dict[str, str] = {
    "IDN": "indonesia", "THA": "thailand", "MAS": "malaysia", "VIE": "vietnam", "SGP": "singapore",
    "JPN": "japan", "KOR": "korea", "CHN": "china", "HKG": "hong kong",
    "SAU": "saudi", "UAE": "united arab", "QAT": "qatar", "IRN": "iran", "IND": "india",
    "BRA": "brazil", "ARG": "argentina", "POR": "portugal", "ESP": "spain", "FRA": "france",
    "NED": "netherlands", "GER": "germany", "ENG": "england", "ITA": "italy", "CRO": "croatia",
    "SRB": "serbia", "COL": "colombia", "URU": "uruguay", "AUS": "australia", "NGA": "nigeria",
    "SEN": "senegal", "MAR": "morocco", "CIV": "ivory", "CMR": "cameroon", "EGY": "egypt",
    "ALG": "algeria", "TUN": "tunisia", "BEL": "belgium", "SWE": "sweden", "DEN": "denmark",
    "NOR": "norway", "POL": "poland", "TUR": "turkey", "RUS": "russia", "UKR": "ukraine",
    "MEX": "mexico", "USA": "united states", "CAN": "canada", "UZB": "uzbekistan", "IRQ": "iraq",
    "JOR": "jordan", "PHI": "philippines", "MYA": "myanmar", "CAM": "cambodia",
}


def pick_best_tm_match(
    candidates: list[dict[str, Any]],
    player_name_norm: str,
    player_fifa: str,
    club_norm: str,
    club_tokens: set[str],
    league_id: str,
) -> dict[str, Any] | None:
    is_single_word = len(player_name_norm.split()) < 2
    cit_kw = FIFA_TO_CITIZENSHIP_KEYWORD.get(player_fifa.upper(), "")
    mv_cap = LEAGUE_MAX_UNVERIFIED_CLUB_MV.get(league_id, 600_000)

    scored: list[tuple[int, int, dict[str, Any]]] = []
    for rec in candidates:
        c_hit = 0
        if rec["club"] and club_norm:
            if club_norm in rec["club"] or rec["club"] in club_norm:
                c_hit = 3
            else:
                rec_tokens = {t for t in rec["club"].split() if len(t) >= 4}
                if rec_tokens & club_tokens:
                    c_hit = 2

        cit_hit = 1 if (cit_kw and cit_kw in rec["cit"]) else 0

        # Strict anti-collision rules:
        # 1) Single-word names (Rodri, Paulinho, Murilo, Malcom) MUST match club!
        if is_single_word and c_hit < 2:
            continue
        # 2) Multi-word names without club match MUST match citizenship AND be within league MV sanity cap
        if c_hit < 2:
            if not cit_hit:
                continue
            if rec["mv"] > min(mv_cap, 15_000_000):
                continue

        scored.append((c_hit * 10 + cit_hit * 3, rec["mv"], rec))

    if not scored:
        return None
    scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
    return scored[0][2]


def parse_age_from_dob(dob: str) -> int | None:
    if not dob or len(dob) < 4:
        return None
    try:
        y = int(dob[:4])
        age = SEASON_REF_YEAR - y
        if 16 <= age <= 42:
            return age
    except Exception:
        pass
    return None


def rework_dataset(data: dict[str, Any], tm_lookup: dict[str, list[dict[str, Any]]]) -> tuple[int, int]:
    club_by_id = {c["id"]: c for c in data["clubs"]}
    players_by_club: dict[str, list[dict[str, Any]]] = {}

    matched_mv = 0
    matched_age = 0

    for p in data["players"]:
        # Normalize Wikipedia/IOC nationality aliases (KSA -> SAU, SIN -> SGP, SER -> SRB, etc.)
        raw_nat = (p.get("nationality") or "").strip().upper()
        p["nationality"] = NAT_ALIAS_TO_CANONICAL.get(raw_nat, raw_nat)

        cid = p.get("clubId")
        club = club_by_id.get(cid) if cid else None
        league_id = club["leagueId"] if club else "idn-liga-1"
        prefix = league_id.split("-")[0]
        local_fifa = LEAGUE_LOCAL_FIFA.get(prefix, "IDN")
        is_foreign = p["nationality"] != local_fifa

        club_norm = norm_text(club["name"]) if club else ""
        club_tokens = {t for t in club_norm.split() if len(t) >= 4}

        nm = norm_text(p["name"])
        cands = tm_lookup.get(nm)
        rng = det_rng(f"rework-{p['id']}-{nm}")

        tm_rec = (
            pick_best_tm_match(cands, nm, p["nationality"], club_norm, club_tokens, league_id)
            if cands
            else None
        )

        # 1. Real Age from Transfermarkt DOB if available
        if tm_rec:
            real_age = parse_age_from_dob(tm_rec["dob"])
            if real_age is not None:
                p["age"] = real_age
                matched_age += 1

        age = p["age"]

        # 2. Real Market Value if available, else realistic league + local/foreign fallback
        if tm_rec and tm_rec["mv"] > 0:
            mv = max(25_000, int(round(tm_rec["mv"] / 5000.0) * 5000))
            matched_mv += 1
        else:
            l_min, l_max, f_min, f_max = LEAGUE_MV_FALLBACK.get(
                league_id, (50_000, 250_000, 150_000, 500_000)
            )
            lo, hi = (f_min, f_max) if is_foreign else (l_min, l_max)
            # Only Saudi Big 5 clubs have €2M-€12M foreign fallback stars; mid/lower Saudi clubs stay realistic
            if is_foreign and cid in SAUDI_ELITE_CLUBS:
                lo, hi = (1_800_000, 11_000_000)
            # Slight boost based on club reputation within its league
            rep = club["reputation"] if club else 65
            rep_factor = max(0.75, min(1.30, rep / 76.0))
            # Skew distribution slightly toward lower-mid of range (realistic squad curve)
            u = rng.random() ** 1.45
            raw_mv = (lo + u * (hi - lo)) * rep_factor * (age_value_multiplier(age) / 1.05)
            mv = max(25_000, int(round(raw_mv / 5000.0) * 5000))

        # 3. Universal Global OVR from MV + Age + Position
        ovr = mv_to_global_ovr(mv, age, p["position"])
        pot = min(
            94,
            ovr + (rng.randint(6, 15) if age <= 20 else (rng.randint(3, 9) if age <= 23 else (rng.randint(1, 4) if age <= 26 else 0))),
        )

        p["marketValue"] = mv
        p["overall"] = ovr
        p["potential"] = pot
        p["stats"] = build_stats_for_ovr(p["position"], ovr)
        p["wage"] = realistic_weekly_wage(mv)

        if cid:
            players_by_club.setdefault(cid, []).append(p)

    # 4. Re-calibrate club reputation, wageBudget, and transfer budget proportionally to squad quality/MV
    for c in data["clubs"]:
        sq = players_by_club.get(c["id"], [])
        if not sq:
            continue
        top11 = sorted(sq, key=lambda x: x["overall"], reverse=True)[:11]
        avg_xi = sum(x["overall"] for x in top11) / len(top11)
        total_mv = sum(x["marketValue"] for x in sq)
        total_w = sum(x["wage"] for x in sq)

        # Club reputation aligns cleanly with XI OVR (scale ~48..88 for AFC, leaving 89..96 for Europe!)
        c["reputation"] = max(48, min(88, int(round(avg_xi + 4))))
        c["wageBudget"] = int(round((total_w * 1.25) / 500.0) * 500)
        # Healthy starting transfer budget (~14% of total squad MV, min €150K)
        c["budget"] = max(150_000, int(round((total_mv * 0.14) / 25_000.0) * 25_000))

    return matched_mv, matched_age


def main() -> None:
    prof_path, mv_path = ensure_cache()
    print("Loading Transfermarkt public lookup...")
    tm_lookup = load_tm_lookup(prof_path, mv_path)
    print(f"Loaded {len(tm_lookup):,} unique player names with real Transfermarkt data.\n")

    # 1. Rework public/data/database.json (Indonesia)
    if DB_JSON.exists():
        db = json.loads(DB_JSON.read_text(encoding="utf-8"))
        m_mv, m_age = rework_dataset(db, tm_lookup)
        DB_JSON.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Updated database.json: matched MV={m_mv}/{len(db['players'])}, Age={m_age}")

    # 2. Rework all 14 AFC packs
    idx = json.loads((PACKS_DIR / "index.json").read_text(encoding="utf-8"))
    total_p = 0
    total_mv_matched = 0

    for pk in idx["packs"]:
        pack_file = ROOT / "public" / pk["file"].lstrip("/")
        data = json.loads(pack_file.read_text(encoding="utf-8"))
        m_mv, m_age = rework_dataset(data, tm_lookup)
        pack_file.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        total_p += len(data["players"])
        total_mv_matched += m_mv

        # Summary stats for Tier 1 local vs foreign
        t1_id = f"{pk['code']}-liga-1"
        local_fifa = LEAGUE_LOCAL_FIFA[pk["code"]]
        t1_cids = {c["id"] for c in data["clubs"] if c["leagueId"] == t1_id}
        t1_loc = [p["overall"] for p in data["players"] if p["clubId"] in t1_cids and p["nationality"] == local_fifa]
        t1_for = [p["overall"] for p in data["players"] if p["clubId"] in t1_cids and p["nationality"] != local_fifa]
        avg_loc = sum(t1_loc) / len(t1_loc) if t1_loc else 0
        avg_for = sum(t1_for) / len(t1_for) if t1_for else 0
        top_p = sorted(data["players"], key=lambda x: x["marketValue"], reverse=True)[0]
        print(
            f"  [{pk['code'].upper()}] MV-real={m_mv:3d}/{len(data['players']):4d} | "
            f"T1 Local OVR={avg_loc:4.1f} | T1 Foreign OVR={avg_for:4.1f} | "
            f"Top: {top_p['name']} ({top_p['age']}th, OVR {top_p['overall']}, €{top_p['marketValue']:,})"
        )

    print("-" * 92)
    print(f"DONE! Total players: {total_p:,} | Real Transfermarkt MV matched: {total_mv_matched:,} ({total_mv_matched*100/total_p:.1f}%)")


if __name__ == "__main__":
    main()
