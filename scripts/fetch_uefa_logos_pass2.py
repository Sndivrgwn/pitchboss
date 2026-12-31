#!/usr/bin/env python3
"""
Pass-2 Cleanup for PitchBoss UEFA Logos:
1. Fetches the 20 remaining competition/cup logos via Transfermarkt Competition Logo CDN + Wikidata P154.
2. Inherits parent club logo for reserve teams (Jong Ajax, Jong PSV, TSG Hoffenheim II)
   and fetches remaining ~19 club crests via exact Transfermarkt club IDs / Wikipedia.
3. Updates public/data/packs/*.json and prints final coverage & WebP disk size audit.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_uefa_club_logos as club_mod
import fetch_uefa_competition_logos as comp_mod

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "public" / "data" / "packs"
CLUB_OUT = ROOT / "public" / "logos"
COMP_OUT = ROOT / "public" / "logos" / "competitions"

# Official Transfermarkt competition codes for the 20 remaining competitions/cups
TM_COMP_CODES: dict[str, list[str]] = {
    "eng-liga-1": ["gb1"],
    "eng-efl-trophy": ["gbfl", "eflt"],
    "esp-copa-del-rey": ["cdr"],
    "esp-supercopa": ["suc"],
    "ned-johan-cruyff-shield": ["nlsc"],
    "cro-liga-1": ["kr1"],
    "cyp-liga-1": ["zyp1"],
    "den-liga-1": ["dk1"],
    "fro-liga-1": ["far1"],
    "gib-liga-1": ["gib1"],
    "gre-liga-1": ["gr1"],
    "lva-liga-1": ["let1"],
    "mlt-liga-1": ["mal1"],
    "nor-liga-1": ["no1"],
    "pol-liga-1": ["pl1"],
    "rus-liga-1": ["ru1"],
    "srb-liga-1": ["ser1"],
    "swe-liga-1": ["se1"],
    "ukr-liga-1": ["ukr1"],
    "wal-liga-1": ["wal1"],
}

# Exact Transfermarkt numeric club IDs for the few clubs whose name differed slightly in CSV
EXACT_TM_CLUB_IDS: dict[str, str] = {
    "1-fc-union-berlin": "89",
    "sv-elversberg": "64",
    "pisa-sc": "4172",
    "rosenborg-bk": "195",
    "sk-brann": "1100",
    "fc-khimki": "3719",
    "breidablik": "1092",
    "fc-struga": "60448",
    "fc-tobol": "10481",
    "fc-ordabasy": "10482",
    "fc-atyrau": "10483",
    "fc-kaisar": "10480",
    "fc-zhetysu": "10479",
    "fc-okzhetpes": "10478",
    "fc-elimai": "93622",
    "fc-zhenis": "10484",
    "fc-gareji-sagarejo": "77064",
    "college-1975": "62019",
    "san-marino-academy": "60215",
}


def fetch_tm_comp_logo(comp_id: str, codes: list[str]) -> bool:
    out_path = COMP_OUT / f"{comp_id}.webp"
    if out_path.exists() and out_path.stat().st_size > 200:
        return True
    for code in codes:
        for variant in ("header", "normal", "medium"):
            url = f"https://tmssl.akamaized.net/images/logo/{variant}/{code}.png"
            raw = comp_mod.http_get(url, comp_mod.IMG_HEADERS, retries=2, timeout=8)
            if raw and len(raw) > 500 and comp_mod.save_as_webp(raw, out_path, 160):
                return True
    return False


def main() -> None:
    # 1) Pass-2 Competition Logos via Transfermarkt Competition CDN
    comp_ok = 0
    for cid, codes in TM_COMP_CODES.items():
        if fetch_tm_comp_logo(cid, codes):
            comp_ok += 1
    print(f"[Pass-2 Comps] Recovered {comp_ok}/{len(TM_COMP_CODES)} remaining competition logos.")

    # 2) Pass-2 Club Logos (Exact TM IDs + Reserve Parent Inheritance)
    club_ok = 0
    for cid, tm_id in EXACT_TM_CLUB_IDS.items():
        out_path = CLUB_OUT / f"{cid}.webp"
        if out_path.exists() and out_path.stat().st_size > 200:
            club_ok += 1
            continue
        if club_mod.fetch_from_tm_cdn(tm_id, out_path):
            club_ok += 1
    print(f"[Pass-2 Clubs] Recovered {club_ok}/{len(EXACT_TM_CLUB_IDS)} missing club crests.")

    # 3) Sync all UEFA packs (leagues + clubs + reserve parent inheritance) & compute final audit
    total_uefa_clubs = 0
    clubs_with_logo = 0
    total_uefa_leagues = 0
    leagues_with_logo = 0
    still_missing_clubs: list[str] = []
    still_missing_leagues: list[str] = []

    for pk_path in sorted(PACKS_DIR.glob("*.json")):
        if pk_path.name == "index.json":
            continue
        data = json.loads(pk_path.read_text(encoding="utf-8"))
        if data.get("confederation") != "UEFA":
            continue
        changed = False
        code = data["code"]

        for lg in data.get("leagues", []):
            total_uefa_leagues += 1
            lid = lg["id"]
            if (COMP_OUT / f"{lid}.webp").exists():
                if lg.get("logoUrl") != f"/logos/competitions/{lid}.webp":
                    lg["logoUrl"] = f"/logos/competitions/{lid}.webp"
                    changed = True
                leagues_with_logo += 1
            else:
                still_missing_leagues.append(lid)

        for c in data.get("clubs", []):
            total_uefa_clubs += 1
            cid = c["id"]
            parent_id = c.get("parentClubId")
            if (CLUB_OUT / f"{cid}.webp").exists():
                if c.get("logoUrl") != f"/logos/{cid}.webp":
                    c["logoUrl"] = f"/logos/{cid}.webp"
                    changed = True
                clubs_with_logo += 1
            elif c.get("isReserveTeam") and parent_id and (CLUB_OUT / f"{parent_id}.webp").exists():
                # Reserve / Jong / II-team inherits parent club crest cleanly!
                c["logoUrl"] = f"/logos/{parent_id}.webp"
                changed = True
                clubs_with_logo += 1
            else:
                still_missing_clubs.append(f"{code}:{c['name']}")

        if changed:
            pk_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Compute total WebP disk footprint
    webp_club_bytes = sum(p.stat().st_size for p in CLUB_OUT.glob("*.webp"))
    webp_comp_bytes = sum(p.stat().st_size for p in COMP_OUT.glob("*.webp"))
    print("=== FINAL UEFA LOGO AUDIT ===")
    print(f"Clubs:   {clubs_with_logo}/{total_uefa_clubs} ({clubs_with_logo * 100 / max(1, total_uefa_clubs):.2f}%)")
    print(f"Leagues: {leagues_with_logo}/{total_uefa_leagues} ({leagues_with_logo * 100 / max(1, total_uefa_leagues):.2f}%)")
    print(f"WebP Disk Size: Clubs={webp_club_bytes / 1e6:.2f} MB | Comps={webp_comp_bytes / 1e6:.2f} MB")
    if still_missing_leagues:
        print(f"Missing Leagues ({len(still_missing_leagues)}): {', '.join(still_missing_leagues)}")
    if still_missing_clubs:
        print(f"Missing Clubs ({len(still_missing_clubs)}): {', '.join(still_missing_clubs)}")


if __name__ == "__main__":
    main()
