#!/usr/bin/env python3
"""
PitchBoss Data Pipeline: Indonesia Super League (Liga 1) & Championship (Liga 2)
-------------------------------------------------------------------------------
Scrapes real club squads and logos from English/Indonesian Wikipedia MediaWiki API,
normalizes positions into PitchBoss's 13-position system with flexible secondary
positions and adaptability, fills any missing squad depth with realistic Indonesian
filler players, and exports to public/data/database.json.

Zero external dependencies (Python 3 standard library only).
"""

from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import random
import re
import ssl
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_OUT = ROOT_DIR / "public" / "data" / "database.json"
LOGOS_DIR = ROOT_DIR / "public" / "logos"

USER_AGENT = "PitchBossDataPipeline/1.0 (https://github.com/pitchboss; local-dev)"

# ---------------------------------------------------------------------------
# Club Master Definitions (2025-26 Indonesia Super League & Championship)
# ---------------------------------------------------------------------------

LIGA_1_CLUBS: list[dict[str, Any]] = [
    {"id": "persib", "name": "Persib Bandung", "shortCode": "PSB", "wiki": "Persib Bandung", "city": "Bandung", "stadium": "Gelora Bandung Lautan Api", "capacity": 38000, "primary": "#0055A4", "secondary": "#FFFFFF", "rep": 84, "tierScore": 74},
    {"id": "persija", "name": "Persija Jakarta", "shortCode": "PRJ", "wiki": "Persija Jakarta", "city": "Jakarta", "stadium": "Jakarta International Stadium", "capacity": 82000, "primary": "#D92121", "secondary": "#FFFFFF", "rep": 83, "tierScore": 73},
    {"id": "borneo", "name": "Borneo FC Samarinda", "shortCode": "BFC", "wiki": "Borneo F.C. Samarinda", "city": "Samarinda", "stadium": "Stadion Segiri", "capacity": 16000, "primary": "#F26522", "secondary": "#1A1A1A", "rep": 79, "tierScore": 72},
    {"id": "dewa-united", "name": "Dewa United Banten", "shortCode": "DWU", "wiki": "Dewa United F.C.", "city": "Serang", "stadium": "Banten International Stadium", "capacity": 30000, "primary": "#C5A059", "secondary": "#111111", "rep": 77, "tierScore": 72},
    {"id": "persebaya", "name": "Persebaya Surabaya", "shortCode": "PBY", "wiki": "Persebaya Surabaya", "city": "Surabaya", "stadium": "Gelora Bung Tomo", "capacity": 46806, "primary": "#00843D", "secondary": "#FFFFFF", "rep": 81, "tierScore": 71},
    {"id": "bali-united", "name": "Bali United", "shortCode": "BLI", "wiki": "Bali United F.C.", "city": "Gianyar", "stadium": "Kapten I Wayan Dipta", "capacity": 18000, "primary": "#C8102E", "secondary": "#111111", "rep": 80, "tierScore": 71},
    {"id": "psm", "name": "PSM Makassar", "shortCode": "PSM", "wiki": "PSM Makassar", "city": "Makassar", "stadium": "Gelora B.J. Habibie", "capacity": 20000, "primary": "#9E1B32", "secondary": "#FFFFFF", "rep": 78, "tierScore": 70},
    {"id": "malut-united", "name": "Malut United", "shortCode": "MLT", "wiki": "Malut United F.C.", "city": "Ternate", "stadium": "Gelora Kie Raha", "capacity": 15000, "primary": "#B22222", "secondary": "#111111", "rep": 73, "tierScore": 70},
    {"id": "arema", "name": "Arema FC", "shortCode": "ARM", "wiki": "Arema F.C.", "city": "Malang", "stadium": "Stadion Kanjuruhan", "capacity": 21603, "primary": "#0038A8", "secondary": "#FFFFFF", "rep": 78, "tierScore": 69},
    {"id": "persik", "name": "Persik Kediri", "shortCode": "PSK", "wiki": "Persik Kediri", "city": "Kediri", "stadium": "Stadion Brawijaya", "capacity": 20000, "primary": "#5E2A84", "secondary": "#F5D033", "rep": 72, "tierScore": 68},
    {"id": "madura-united", "name": "Madura United", "shortCode": "MDR", "wiki": "Madura United F.C.", "city": "Pamekasan", "stadium": "Gelora Madura Ratu Pamelingan", "capacity": 13500, "primary": "#C8102E", "secondary": "#FFFFFF", "rep": 74, "tierScore": 68},
    {"id": "persita", "name": "Persita Tangerang", "shortCode": "PST", "wiki": "Persita Tangerang", "city": "Tangerang", "stadium": "Indomilk Arena", "capacity": 15000, "primary": "#662D91", "secondary": "#FFFFFF", "rep": 70, "tierScore": 67},
    {"id": "bhayangkara", "name": "Bhayangkara Presisi", "shortCode": "BHY", "wiki": "Bhayangkara Presisi Indonesia F.C.", "city": "Bandar Lampung", "stadium": "Stadion Sumpah Pemuda", "capacity": 15000, "primary": "#F4C430", "secondary": "#1B263B", "rep": 71, "tierScore": 67},
    {"id": "psim", "name": "PSIM Yogyakarta", "shortCode": "PSM2", "wiki": "PSIM Yogyakarta", "city": "Yogyakarta", "stadium": "Stadion Mandala Krida", "capacity": 25000, "primary": "#003DA5", "secondary": "#FFFFFF", "rep": 72, "tierScore": 66},
    {"id": "persis", "name": "Persis Solo", "shortCode": "PRS", "wiki": "Persis Solo", "city": "Surakarta", "stadium": "Stadion Manahan", "capacity": 20000, "primary": "#C41E3A", "secondary": "#FFFFFF", "rep": 73, "tierScore": 66},
    {"id": "semen-padang", "name": "Semen Padang", "shortCode": "SPD", "wiki": "Semen Padang F.C.", "city": "Padang", "stadium": "Gelora Haji Agus Salim", "capacity": 11000, "primary": "#B22222", "secondary": "#F4C430", "rep": 70, "tierScore": 65},
    {"id": "persijap", "name": "Persijap Jepara", "shortCode": "PJP", "wiki": "Persijap Jepara", "city": "Jepara", "stadium": "Gelora Bumi Kartini", "capacity": 20000, "primary": "#D21F3C", "secondary": "#FFFFFF", "rep": 66, "tierScore": 64},
    {"id": "psbs-biak", "name": "PSBS Biak", "shortCode": "PSB2", "wiki": "PSBS Biak", "city": "Biak", "stadium": "Stadion Cendrawasih", "capacity": 15000, "primary": "#0072CE", "secondary": "#F4C430", "rep": 65, "tierScore": 64},
]

LIGA_2_WEST_CLUBS: list[dict[str, Any]] = [
    {"id": "garudayaksa", "name": "Garudayaksa FC", "shortCode": "GRD", "wiki": "Garudayaksa F.C.", "city": "Bekasi", "stadium": "Stadion Wibawa Mukti", "capacity": 25000, "primary": "#8B1E24", "secondary": "#D4AF37", "rep": 63, "tierScore": 63},
    {"id": "adhyaksa", "name": "Adhyaksa Banten FC", "shortCode": "ADH", "wiki": "Adhyaksa F.C.", "city": "Tangerang", "stadium": "Stadion Benteng Reborn", "capacity": 15000, "primary": "#0F4C3A", "secondary": "#F4C430", "rep": 61, "tierScore": 62},
    {"id": "bekasi-city", "name": "FC Bekasi City", "shortCode": "BKC", "wiki": "FC Bekasi City", "city": "Bekasi", "stadium": "Stadion Patriot Candrabhaga", "capacity": 30000, "primary": "#111111", "secondary": "#F5A623", "rep": 60, "tierScore": 61},
    {"id": "persiraja", "name": "Persiraja Banda Aceh", "shortCode": "PRJ2", "wiki": "Persiraja Banda Aceh", "city": "Banda Aceh", "stadium": "Stadion Harapan Bangsa", "capacity": 45000, "primary": "#F26522", "secondary": "#111111", "rep": 64, "tierScore": 61},
    {"id": "psms-medan", "name": "PSMS Medan", "shortCode": "PSMS", "wiki": "PSMS Medan", "city": "Medan", "stadium": "Stadion Teladan", "capacity": 20000, "primary": "#007A33", "secondary": "#FFFFFF", "rep": 66, "tierScore": 61},
    {"id": "psps-pekanbaru", "name": "PSPS Pekanbaru", "shortCode": "PSPS", "wiki": "PSPS Pekanbaru", "city": "Pekanbaru", "stadium": "Stadion Kaharuddin Nasution", "capacity": 25000, "primary": "#0055A4", "secondary": "#FFFFFF", "rep": 62, "tierScore": 60},
    {"id": "persikad", "name": "Persikad Depok", "shortCode": "PKD", "wiki": "Persikad Depok", "city": "Depok", "stadium": "Stadion Merpati", "capacity": 10000, "primary": "#0047AB", "secondary": "#F4C430", "rep": 56, "tierScore": 59},
    {"id": "sumsel-united", "name": "Sumsel United", "shortCode": "SSU", "wiki": "Sumsel United", "city": "Palembang", "stadium": "Gelora Sriwijaya Jakabaring", "capacity": 23000, "primary": "#C8102E", "secondary": "#F4C430", "rep": 57, "tierScore": 59},
    {"id": "persekat", "name": "Persekat Tegal", "shortCode": "PKT", "wiki": "Persekat Tegal", "city": "Tegal", "stadium": "Stadion Tri Sanja", "capacity": 10000, "primary": "#C8102E", "secondary": "#111111", "rep": 56, "tierScore": 58},
    {"id": "sriwijaya", "name": "Sriwijaya FC", "shortCode": "SFC", "wiki": "Sriwijaya F.C.", "city": "Palembang", "stadium": "Gelora Sriwijaya Jakabaring", "capacity": 23000, "primary": "#F4C430", "secondary": "#00843D", "rep": 67, "tierScore": 58},
]

LIGA_2_EAST_CLUBS: list[dict[str, Any]] = [
    {"id": "pss-sleman", "name": "PSS Sleman", "shortCode": "PSS", "wiki": "PSS Sleman", "city": "Sleman", "stadium": "Stadion Maguwoharjo", "capacity": 31700, "primary": "#006B3F", "secondary": "#FFFFFF", "rep": 69, "tierScore": 64},
    {"id": "barito-putera", "name": "Barito Putera", "shortCode": "BRT", "wiki": "PS Barito Putera", "city": "Banjarmasin", "stadium": "Stadion 17 Mei", "capacity": 15000, "primary": "#F4C430", "secondary": "#0033A0", "rep": 68, "tierScore": 63},
    {"id": "persipura", "name": "Persipura Jayapura", "shortCode": "PPR", "wiki": "Persipura Jayapura", "city": "Jayapura", "stadium": "Stadion Mandala", "capacity": 30000, "primary": "#C8102E", "secondary": "#111111", "rep": 72, "tierScore": 62},
    {"id": "psis-semarang", "name": "PSIS Semarang", "shortCode": "PSIS", "wiki": "PSIS Semarang", "city": "Semarang", "stadium": "Stadion Jatidiri", "capacity": 25000, "primary": "#0055A4", "secondary": "#FFFFFF", "rep": 68, "tierScore": 62},
    {"id": "persela", "name": "Persela Lamongan", "shortCode": "PSL", "wiki": "Persela Lamongan", "city": "Lamongan", "stadium": "Stadion Surajaya", "capacity": 16000, "primary": "#3895D3", "secondary": "#FFFFFF", "rep": 65, "tierScore": 61},
    {"id": "deltras", "name": "Deltras Sidoarjo", "shortCode": "DLT", "wiki": "Deltras F.C.", "city": "Sidoarjo", "stadium": "Gelora Delta", "capacity": 35000, "primary": "#B22222", "secondary": "#FFFFFF", "rep": 63, "tierScore": 61},
    {"id": "kendal-tornado", "name": "Kendal Tornado FC", "shortCode": "KTF", "wiki": "Tornado F.C. Pekanbaru", "city": "Kendal", "stadium": "Stadion Kebondalem", "capacity": 12000, "primary": "#1E3A8A", "secondary": "#F59E0B", "rep": 58, "tierScore": 60},
    {"id": "persiba", "name": "Persiba Balikpapan", "shortCode": "PBA", "wiki": "Persiba Balikpapan", "city": "Balikpapan", "stadium": "Stadion Batakan", "capacity": 40000, "primary": "#0055A4", "secondary": "#FFFFFF", "rep": 63, "tierScore": 60},
    {"id": "persiku", "name": "Persiku Kudus", "shortCode": "PKU", "wiki": "Persiku Kudus", "city": "Kudus", "stadium": "Stadion Wergu Wetan", "capacity": 12000, "primary": "#0055A4", "secondary": "#F4C430", "rep": 57, "tierScore": 59},
    {"id": "persipal", "name": "Persipal Palu", "shortCode": "PPL", "wiki": "Persipal Palu", "city": "Palu", "stadium": "Stadion Gawalise", "capacity": 20000, "primary": "#007A33", "secondary": "#F4C430", "rep": 57, "tierScore": 58},
]

# ---------------------------------------------------------------------------
# Position & Secondary Position / Adaptability Logic
# ---------------------------------------------------------------------------

POSITIONS = ["GK", "LB", "RB", "CB", "CDM", "CM", "CAM", "LM", "RM", "LW", "RW", "CF", "ST"]

# Realistic secondary position pools for each primary position
SECONDARY_POOLS: dict[str, list[str]] = {
    "GK": [],
    "CB": ["CDM", "LB", "RB"],
    "LB": ["LM", "CB", "RB", "LW"],
    "RB": ["RM", "CB", "LB", "RW"],
    "CDM": ["CM", "CB", "LB", "RB"],
    "CM": ["CDM", "CAM", "LM", "RM"],
    "CAM": ["CM", "CF", "LW", "RW", "LM", "RM"],
    "LM": ["LW", "LB", "CM", "RM"],
    "RM": ["RW", "RB", "CM", "LM"],
    "LW": ["RW", "LM", "CF", "ST", "CAM"],
    "RW": ["LW", "RM", "CF", "ST", "CAM"],
    "CF": ["ST", "CAM", "LW", "RW"],
    "ST": ["CF", "LW", "RW"],
}

# Target squad blueprint (22 players) so every club can play any formation smoothly
TARGET_SQUAD_POSITIONS = [
    "GK", "GK",
    "CB", "CB", "CB", "CB", "LB", "LB", "RB", "RB",
    "CDM", "CDM", "CM", "CM", "CAM", "LM", "RM",
    "LW", "RW", "CF", "ST", "ST",
]

# Indonesian realistic name pools for filler players & free agents
ID_FIRST_NAMES = [
    "Aditya", "Agung", "Ahmad", "Aji", "Alfin", "Andi", "Andik", "Ardi", "Arief",
    "Bagas", "Bagus", "Bambang", "Bayu", "Bima", "Budi", "Candra", "Dandi", "Dani",
    "Dedi", "Dimas", "Dwi", "Egi", "Eko", "Fajar", "Farhan", "Fauzan", "Febri",
    "Fikri", "Firman", "Galih", "Gilang", "Hadi", "Hanif", "Hendra", "Irfan",
    "Ilham", "Imam", "Indra", "Iqbal", "Kurniawan", "Luthfi", "Maulana", "Muhammad",
    "Naufal", "Nugroho", "Pratama", "Putra", "Rafi", "Rahmat", "Raka", "Rama",
    "Rendy", "Reza", "Rian", "Ricki", "Rico", "Ridho", "Rifki", "Rizky", "Septian",
    "Syahrian", "Taufik", "Teguh", "Wahyu", "Wawan", "Yoga", "Yudha", "Zulfiandi",
]

ID_LAST_NAMES = [
    "Abimanyu", "Aditama", "Alamsyah", "Ardiansyah", "Bachtiar", "Cahyono", "Darmawan",
    "Fadillah", "Febriansyah", "Firmansyah", "Gunawan", "Hakim", "Hidayat", "Irawan",
    "Jaya", "Kurnia", "Kusuma", "Lestaluhu", "Mahendra", "Mulyadi", "Nugraha",
    "Pahabol", "Pamungkas", "Pangestu", "Permana", "Prasetyo", "Purnomo", "Putranto",
    "Rachman", "Ramadhan", "Ramadhani", "Ramdani", "Ridwan", "Rifai", "Rumakiek",
    "Santoso", "Saputra", "Setiawan", "Setyawan", "Sihombing", "Siregar", "Subagja",
    "Suharto", "Sulistyawan", "Supriadi", "Suryadi", "Susanto", "Syahputra",
    "Tuharea", "Utomo", "Wahyudi", "Wibowo", "Wicaksono", "Widodo", "Wijaya", "Yulianto",
]

FOREIGN_NAMES = [
    ("Lucas", "Silva", "BRA"), ("Matheus", "Costa", "BRA"), ("Gabriel", "Mendes", "BRA"),
    ("Rafael", "Oliveira", "BRA"), ("Bruno", "Moreira", "BRA"), ("Diego", "Almeida", "ARG"),
    ("Nicolás", "Fernández", "ARG"), ("Carlos", "Mendoza", "COL"), ("Kenji", "Takahashi", "JPN"),
    ("Taisei", "Nakamura", "JPN"), ("Min-Jae", "Park", "KOR"), ("Jae-Sung", "Kim", "KOR"),
    ("Marko", "Kovačević", "CRO"), ("Luka", "Petrović", "SRB"), ("Moussa", "Diallo", "SEN"),
    ("Kofi", "Mensah", "GHA"), ("Ibrahim", "Koné", "CIV"), ("Álvaro", "Gómez", "ESP"),
]

# ---------------------------------------------------------------------------
# Wikipedia API Scraping Helpers
# ---------------------------------------------------------------------------

SSL_CTX = ssl.create_default_context()


def http_get_json(url: str, timeout: int = 12) -> dict[str, Any] | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def download_logo(url: str, club_id: str) -> str | None:
    """Download logo to public/logos/<club_id>.<ext> and return public path."""
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    parsed = urllib.parse.urlparse(url)
    ext = os.path.splitext(parsed.path)[1].lower()
    if ext not in (".png", ".svg", ".webp", ".jpg", ".jpeg"):
        ext = ".png"
    target = LOGOS_DIR / f"{club_id}{ext}"
    if target.exists() and target.stat().st_size > 200:
        return f"/logos/{club_id}{ext}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=12, context=SSL_CTX) as resp:
            data = resp.read()
            if len(data) < 200:
                return None
            target.write_bytes(data)
            return f"/logos/{club_id}{ext}"
    except Exception:
        return None


def fetch_wikipedia_club_data(wiki_title: str, club_id: str) -> tuple[list[dict[str, str]], str | None]:
    """
    Fetch current squad players (via {{Fs player}} templates) and club logo URL
    from English Wikipedia (falling back to Indonesian Wikipedia if needed).
    """
    players: list[dict[str, str]] = []
    logo_path: str | None = None

    for lang in ("en", "id"):
        encoded = urllib.parse.quote(wiki_title)
        url = (
            f"https://{lang}.wikipedia.org/w/api.php"
            f"?action=query&prop=revisions|pageimages&rvprop=content&rvslots=main"
            f"&piprop=thumbnail&pithumbsize=256&redirects=1&format=json&titles={encoded}"
        )
        data = http_get_json(url)
        if not data:
            continue

        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            if "missing" in page:
                continue

            # 1) Try thumbnail / logo
            if not logo_path:
                thumb = page.get("thumbnail", {}).get("source")
                if thumb and any(k in thumb.lower() for k in ("logo", "crest", "badge", "fc", "pers", "ps", "bali", "arema", "madura", "borneo", "dewa", "malut", "semen", "barito", "sriwijaya", "deltras")):
                    logo_path = download_logo(thumb, club_id)

            # 2) Parse wikitext for {{Fs player|...}}
            revs = page.get("revisions", [])
            if not revs:
                continue
            wikitext = revs[0].get("slots", {}).get("main", {}).get("*", "")
            if not wikitext:
                continue

            # Also check infobox image if thumbnail wasn't a logo
            if not logo_path:
                m_img = re.search(r"\|\s*image\s*=\s*([^\n|]+)", wikitext, re.IGNORECASE)
                if m_img:
                    img_file = m_img.group(1).strip()
                    img_file = re.sub(r"^\[\[File:|^\[\[Image:|\]\]$", "", img_file, flags=re.IGNORECASE).split("|")[0].strip()
                    if img_file and not img_file.startswith("{{"):
                        img_info_url = (
                            f"https://{lang}.wikipedia.org/w/api.php"
                            f"?action=query&titles=File:{urllib.parse.quote(img_file)}"
                            f"&prop=imageinfo&iiprop=url&iiurlwidth=256&format=json"
                        )
                        img_data = http_get_json(img_info_url)
                        if img_data:
                            for ipage in img_data.get("query", {}).get("pages", {}).values():
                                iinfo = ipage.get("imageinfo", [])
                                if iinfo:
                                    dl_url = iinfo[0].get("thumburl") or iinfo[0].get("url")
                                    if dl_url:
                                        logo_path = download_logo(dl_url, club_id)

            # Parse {{Fs player|no=...|nat=...|pos=...|name=...}}
            # Stop before "Out on loan" section if present
            squad_text = wikitext
            loan_idx = re.search(r"===\s*(?:Out on loan|Dipinjamkan)\s*===", squad_text, re.IGNORECASE)
            if loan_idx:
                squad_text = squad_text[:loan_idx.start()]

            fs_matches = re.findall(r"\{\{\s*[Ff]s[_ ]player\s*\|([^}]+)\}\}", squad_text)
            parsed_here: list[dict[str, str]] = []
            seen_names: set[str] = set()
            for raw in fs_matches:
                # Split on '|' ONLY outside [[...]] wiki links so [[Name (footballer)|Name]] stays intact
                parts: list[str] = []
                buf: list[str] = []
                bracket_depth = 0
                i = 0
                while i < len(raw):
                    if raw[i:i+2] == "[[":
                        bracket_depth += 1
                        buf.append("[[")
                        i += 2
                    elif raw[i:i+2] == "]]" and bracket_depth > 0:
                        bracket_depth -= 1
                        buf.append("]]")
                        i += 2
                    elif raw[i] == "|" and bracket_depth == 0:
                        parts.append("".join(buf))
                        buf = []
                        i += 1
                    else:
                        buf.append(raw[i])
                        i += 1
                if buf:
                    parts.append("".join(buf))

                fields: dict[str, str] = {}
                for part in parts:
                    if "=" in part:
                        k, v = part.split("=", 1)
                        fields[k.strip().lower()] = v.strip()
                raw_name = fields.get("name", "")
                # Extract Wikipedia article title for Wikidata birthdate lookup
                m_link = re.search(r"\[\[([^|\]]+)(?:\|[^\]]+)?\]\]", raw_name)
                wiki_page = m_link.group(1).strip() if m_link else ""
                # Clean [[Target|Display]] -> Display, [[Target]] -> Target
                clean_name = re.sub(r"\[\[[^|\]]+\|([^\]]+)\]\]", r"\1", raw_name)
                clean_name = re.sub(r"\[\[([^\]]+)\]\]", r"\1", clean_name)
                clean_name = re.sub(r"\{\{[^}]+\}\}", "", clean_name)
                clean_name = re.sub(r"<[^>]+>", "", clean_name)
                # Remove Wikipedia disambiguation parentheses like (footballer, born 1995) or (pemain sepak bola)
                clean_name = re.sub(r"\s*\([^)]*(?:football|soccer|born|pemain|lahir|\d{4})[^)]*\)", "", clean_name, flags=re.IGNORECASE)
                # Strip any stray brackets/quotes
                clean_name = re.sub(r"[\[\]\{\}]", "", clean_name)
                clean_name = re.sub(r"\s+", " ", clean_name).strip()
                if not clean_name or len(clean_name) < 3 or clean_name.lower() in seen_names:
                    continue
                seen_names.add(clean_name.lower())

                raw_pos = fields.get("pos", "MF").upper()[:2]
                nat = fields.get("nat", "IDN").upper()[:3]
                if nat in ("IND", "INA", "ID"):
                    nat = "IDN"
                parsed_here.append({
                    "name": clean_name,
                    "wikiTitle": wiki_page,
                    "wikiLang": lang,
                    "macroPos": raw_pos if raw_pos in ("GK", "DF", "MF", "FW") else "MF",
                    "nationality": nat if len(nat) == 3 and nat.isalpha() else "IDN",
                })

            if len(parsed_here) >= 8:
                players = parsed_here
                break
            elif len(parsed_here) > len(players):
                players = parsed_here

        if len(players) >= 12 and logo_path:
            break

    return players, logo_path


# ---------------------------------------------------------------------------
# Deterministic Player & Stat Generator
# ---------------------------------------------------------------------------

def deterministic_rng(seed_str: str) -> random.Random:
    digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()
    return random.Random(int(digest[:16], 16))


def assign_detailed_position(macro_pos: str, counters: dict[str, int], rng: random.Random) -> str:
    if macro_pos == "GK":
        return "GK"
    if macro_pos == "DF":
        cycle = ["CB", "CB", "LB", "RB", "CB", "LB", "RB", "CB"]
        idx = counters.get("DF", 0)
        counters["DF"] = idx + 1
        return cycle[idx % len(cycle)]
    if macro_pos == "MF":
        cycle = ["CDM", "CM", "CAM", "CM", "LM", "RM", "CDM", "CM"]
        idx = counters.get("MF", 0)
        counters["MF"] = idx + 1
        return cycle[idx % len(cycle)]
    # FW
    cycle = ["ST", "LW", "RW", "ST", "CF", "LW", "RW"]
    idx = counters.get("FW", 0)
    counters["FW"] = idx + 1
    return cycle[idx % len(cycle)]


def generate_secondary_positions(primary: str, rng: random.Random) -> tuple[list[str], int]:
    """
    Returns (secondaryPositions, adaptability).
    Each player has variable versatility: 0, 1, 2, or 3+ secondary positions
    (e.g. a CB who can play CDM, LB, and RB) with individual adaptability (45-95).
    """
    pool = SECONDARY_POOLS.get(primary, [])
    if not pool:
        return [], rng.randint(40, 65)

    roll = rng.random()
    if roll < 0.15:
        count = 0
    elif roll < 0.50:
        count = 1
    elif roll < 0.82:
        count = min(2, len(pool))
    else:
        count = min(3, len(pool))

    chosen = rng.sample(pool, count) if count > 0 else []
    # Versatile players tend to have slightly higher adaptability, with variance
    base_adapt = 52 + count * 10 + rng.randint(-12, 16)
    adaptability = max(40, min(96, base_adapt))
    return chosen, adaptability


def build_player_stats(position: str, overall: int, rng: random.Random) -> dict[str, int]:
    """Build (atk, mid, def, gk) stats consistent with position & overall."""
    def clamp(v: int) -> int:
        return max(20, min(99, v))

    j = lambda lo, hi: rng.randint(lo, hi)

    if position == "GK":
        return {
            "atk": clamp(overall - j(30, 42)),
            "mid": clamp(overall - j(20, 32)),
            "def": clamp(overall - j(16, 26)),
            "gk": clamp(overall + j(-1, 3)),
        }
    if position == "CB":
        return {
            "atk": clamp(overall - j(18, 28)),
            "mid": clamp(overall - j(8, 16)),
            "def": clamp(overall + j(1, 4)),
            "gk": clamp(j(12, 22)),
        }
    if position in ("LB", "RB"):
        return {
            "atk": clamp(overall - j(10, 18)),
            "mid": clamp(overall - j(3, 10)),
            "def": clamp(overall + j(0, 3)),
            "gk": clamp(j(12, 22)),
        }
    if position == "CDM":
        return {
            "atk": clamp(overall - j(12, 20)),
            "mid": clamp(overall + j(0, 3)),
            "def": clamp(overall - j(0, 5)),
            "gk": clamp(j(12, 22)),
        }
    if position == "CM":
        return {
            "atk": clamp(overall - j(5, 13)),
            "mid": clamp(overall + j(1, 4)),
            "def": clamp(overall - j(5, 13)),
            "gk": clamp(j(12, 22)),
        }
    if position == "CAM":
        return {
            "atk": clamp(overall - j(1, 7)),
            "mid": clamp(overall + j(1, 4)),
            "def": clamp(overall - j(15, 24)),
            "gk": clamp(j(12, 22)),
        }
    if position in ("LM", "RM"):
        return {
            "atk": clamp(overall - j(2, 8)),
            "mid": clamp(overall + j(0, 3)),
            "def": clamp(overall - j(10, 18)),
            "gk": clamp(j(12, 22)),
        }
    if position in ("LW", "RW", "CF"):
        return {
            "atk": clamp(overall + j(1, 4)),
            "mid": clamp(overall - j(3, 10)),
            "def": clamp(overall - j(20, 30)),
            "gk": clamp(j(12, 22)),
        }
    # ST
    return {
        "atk": clamp(overall + j(2, 5)),
        "mid": clamp(overall - j(10, 18)),
        "def": clamp(overall - j(24, 34)),
        "gk": clamp(j(12, 22)),
    }


def fetch_real_ages_from_wikidata(
    all_scraped: list[dict[str, str]], ref_year: int = 2026
) -> dict[str, int]:
    """
    Batch-fetches real player birthdates (Wikidata P569) in chunks of 50
    using Wikipedia pageprops -> Wikidata wbgetentities API.
    Returns mapping: (wikiLang:wikiTitle) -> real age in years.
    """
    by_lang: dict[str, list[str]] = {"en": [], "id": []}
    seen: set[tuple[str, str]] = set()
    for sp in all_scraped:
        title = sp.get("wikiTitle", "").strip()
        lang = sp.get("wikiLang", "en")
        if title and (lang, title) not in seen:
            seen.add((lang, title))
            by_lang.setdefault(lang, []).append(title)

    # Step 1: Wikipedia titles -> Wikidata QIDs (50 per request)
    title_to_qid: dict[tuple[str, str], str] = {}
    qids_set: set[str] = set()

    def fetch_qids_batch(lang: str, batch: list[str]) -> list[tuple[str, str, str]]:
        joined = "|".join(batch)
        url = (
            f"https://{lang}.wikipedia.org/w/api.php"
            f"?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json"
            f"&titles={urllib.parse.quote(joined)}"
        )
        data = http_get_json(url, timeout=15)
        if not data:
            return []
        query = data.get("query", {})
        # Build reverse redirect/normalized map
        norm_map: dict[str, str] = {}
        for item in query.get("normalized", []):
            norm_map[item["to"]] = item["from"]
        redir_map: dict[str, str] = {}
        for item in query.get("redirects", []):
            redir_map[item["to"]] = item["from"]

        out: list[tuple[str, str, str]] = []
        for page in query.get("pages", {}).values():
            qid = page.get("pageprops", {}).get("wikibase_item")
            title = page.get("title")
            if qid and title:
                out.append((lang, title, qid))
                orig = redir_map.get(title, title)
                orig = norm_map.get(orig, orig)
                if orig != title:
                    out.append((lang, orig, qid))
        return out

    tasks: list[tuple[str, list[str]]] = []
    for lang, titles in by_lang.items():
        for i in range(0, len(titles), 50):
            tasks.append((lang, titles[i:i + 50]))

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(fetch_qids_batch, lang, b) for lang, b in tasks]
        for fut in concurrent.futures.as_completed(futs):
            for lang, t, qid in fut.result():
                title_to_qid[(lang, t)] = qid
                qids_set.add(qid)

    # Step 2: Wikidata QIDs -> P569 birth year (50 per request)
    qid_to_age: dict[str, int] = {}
    qids_list = list(qids_set)

    def fetch_birth_batch(qbatch: list[str]) -> list[tuple[str, int]]:
        url = (
            "https://www.wikidata.org/w/api.php"
            f"?action=wbgetentities&ids={'|'.join(qbatch)}&props=claims&format=json"
        )
        data = http_get_json(url, timeout=15)
        if not data:
            return []
        res: list[tuple[str, int]] = []
        for qid, ent in data.get("entities", {}).items():
            p569 = ent.get("claims", {}).get("P569", [])
            if not p569:
                continue
            time_str = (
                p569[0]
                .get("mainsnak", {})
                .get("datavalue", {})
                .get("value", {})
                .get("time", "")
            )
            m_yr = re.search(r"(\d{4})-(\d{2})-(\d{2})", time_str)
            if m_yr:
                byear = int(m_yr.group(1))
                age = ref_year - byear
                if 16 <= age <= 45:
                    res.append((qid, age))
        return res

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futs = [
            pool.submit(fetch_birth_batch, qids_list[i:i + 50])
            for i in range(0, len(qids_list), 50)
        ]
        for fut in concurrent.futures.as_completed(futs):
            for qid, age in fut.result():
                qid_to_age[qid] = age

    age_map: dict[str, int] = {}
    for (lang, title), qid in title_to_qid.items():
        if qid in qid_to_age:
            age_map[f"{lang}:{title}"] = qid_to_age[qid]
    return age_map


def make_player_entity(
    player_id: str,
    club_id: str | None,
    name: str,
    nationality: str,
    position: str,
    tier_score: int,
    rng: random.Random,
    is_starter_tier: bool = False,
    real_age: int | None = None,
) -> dict[str, Any]:
    age = real_age if real_age is not None else rng.choices(
        [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35],
        weights=[3, 4, 5, 6, 7, 8, 9, 9, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1],
        k=1,
    )[0]

    # Foreign players in Indonesian leagues are typically slightly higher OVR
    foreign_boost = rng.randint(2, 5) if nationality != "IDN" else 0
    starter_boost = rng.randint(1, 4) if is_starter_tier else rng.randint(-5, 2)
    overall = max(45, min(84, tier_score + foreign_boost + starter_boost))

    if age <= 21:
        potential = min(90, overall + rng.randint(6, 16))
    elif age <= 25:
        potential = min(88, overall + rng.randint(2, 8))
    else:
        potential = overall

    secondary, adaptability = generate_secondary_positions(position, rng)
    stats = build_player_stats(position, overall, rng)

    # Market value & weekly wage in base currency (EUR)
    # Realistic Indonesian league scale: €25k – €650k value, €400 – €8,000/week wage
    age_factor = 1.25 if age <= 24 else (1.0 if age <= 29 else 0.65)
    raw_val = ((max(overall - 42, 4)) ** 2.35) * 140 * age_factor
    market_value = int(round(raw_val / 5000) * 5000)
    market_value = max(20000, market_value)

    raw_wage = (market_value / 65) * (0.85 + rng.random() * 0.3)
    wage = max(350, int(round(raw_wage / 50) * 50))

    return {
        "id": player_id,
        "clubId": club_id,
        "name": name,
        "age": age,
        "nationality": nationality,
        "position": position,
        "secondaryPositions": secondary,
        "adaptability": adaptability,
        "stats": stats,
        "overall": overall,
        "potential": potential,
        "stamina": rng.randint(85, 100),
        "morale": rng.randint(65, 85),
        "form": rng.randint(60, 80),
        "marketValue": market_value,
        "wage": wage,
        "contractYears": rng.randint(1, 4) if club_id else 0,
        "injuryWeeks": 0,
        "yellowCards": 0,
        "redCards": 0,
        "suspendedMatches": 0,
        "seasonStats": {
            "appearances": 0,
            "goals": 0,
            "assists": 0,
            "cleanSheets": 0,
            "avgRating": 0,
        },
    }


FORMATION_SLOTS_433 = [
    ("GK", "GK"),
    ("LB", "LB"), ("CB1", "CB"), ("CB2", "CB"), ("RB", "RB"),
    ("CDM", "CDM"), ("CM1", "CM"), ("CM2", "CM"),
    ("LW", "LW"), ("ST", "ST"), ("RW", "RW"),
]


def pick_initial_lineup(players: list[dict[str, Any]]) -> tuple[dict[str, str], list[str]]:
    """Greedily pick best 11 for 4-3-3 and put remaining on bench."""
    used: set[str] = set()
    lineup: dict[str, str] = {}

    for slot_key, target_pos in FORMATION_SLOTS_433:
        best_p = None
        best_score = -1.0
        for p in players:
            if p["id"] in used:
                continue
            if p["position"] == target_pos:
                mult = 1.0
            elif target_pos in p["secondaryPositions"]:
                mult = 0.92
            elif target_pos == "GK" or p["position"] == "GK":
                mult = 0.35
            else:
                mult = 0.72
            score = p["overall"] * mult
            if score > best_score:
                best_score = score
                best_p = p
        if best_p:
            lineup[slot_key] = best_p["id"]
            used.add(best_p["id"])

    bench = [p["id"] for p in sorted(players, key=lambda x: x["overall"], reverse=True) if p["id"] not in used][:9]
    return lineup, bench


def build_club_and_squad(
    club_cfg: dict[str, Any],
    league_id: str,
    group_id: str | None,
    scraped_players: list[dict[str, str]],
    logo_url: str | None,
    real_ages: dict[str, int],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    cid = club_cfg["id"]
    rng = deterministic_rng(f"club-{cid}-2025-26")
    tier_score = club_cfg["tierScore"]
    is_liga1 = league_id == "idn-liga-1"

    squad: list[dict[str, Any]] = []
    pos_counters: dict[str, int] = {}
    used_names: set[str] = set()

    # 1) Convert scraped real players (cap at 26)
    for idx, sp in enumerate(scraped_players[:26]):
        detailed_pos = assign_detailed_position(sp["macroPos"], pos_counters, rng)
        pid = f"{cid}-p{idx + 1:02d}"
        age_key = f"{sp.get('wikiLang', 'en')}:{sp.get('wikiTitle', '')}"
        real_age = real_ages.get(age_key)
        player = make_player_entity(
            player_id=pid,
            club_id=cid,
            name=sp["name"],
            nationality=sp["nationality"],
            position=detailed_pos,
            tier_score=tier_score,
            rng=rng,
            is_starter_tier=(idx < 14),
            real_age=real_age,
        )
        squad.append(player)
        used_names.add(sp["name"].lower())

    # 2) Top up missing positions so every club has at least 22 balanced players
    existing_counts: dict[str, int] = {}
    for p in squad:
        existing_counts[p["position"]] = existing_counts.get(p["position"], 0) + 1

    needed_positions: list[str] = []
    target_counts: dict[str, int] = {}
    for pos in TARGET_SQUAD_POSITIONS:
        target_counts[pos] = target_counts.get(pos, 0) + 1

    for pos, req_cnt in target_counts.items():
        have = existing_counts.get(pos, 0)
        for _ in range(max(0, req_cnt - have)):
            needed_positions.append(pos)

    next_idx = len(squad) + 1
    foreign_count = sum(1 for p in squad if p["nationality"] != "IDN")
    max_foreign = 6 if is_liga1 else 3

    for pos in needed_positions:
        # Occasionally generate a foreign player if club is below foreign quota
        use_foreign = (foreign_count < max_foreign) and (rng.random() < (0.18 if is_liga1 else 0.08))
        for _ in range(20):
            if use_foreign:
                fn, ln, nat = rng.choice(FOREIGN_NAMES)
                full_name = f"{fn} {ln}"
            else:
                full_name = f"{rng.choice(ID_FIRST_NAMES)} {rng.choice(ID_LAST_NAMES)}"
                nat = "IDN"
            if full_name.lower() not in used_names:
                used_names.add(full_name.lower())
                if nat != "IDN":
                    foreign_count += 1
                break
        else:
            full_name = f"Pemain {cid.upper()} {next_idx}"
            nat = "IDN"

        player = make_player_entity(
            player_id=f"{cid}-p{next_idx:02d}",
            club_id=cid,
            name=full_name,
            nationality=nat,
            position=pos,
            tier_score=tier_score,
            rng=rng,
            is_starter_tier=(len(squad) < 11),
        )
        squad.append(player)
        next_idx += 1

    lineup, bench = pick_initial_lineup(squad)

    # Club financial profile in EUR
    rep = club_cfg["rep"]
    budget = int(round(((rep - 45) ** 2) * (1400 if is_liga1 else 650) / 10000) * 10000)
    budget = max(150000, budget)
    total_wages = sum(p["wage"] for p in squad)
    wage_budget = int(round((total_wages * 1.25) / 500) * 500)

    facilities = {
        "stadium": 3 if club_cfg["capacity"] >= 30000 else (2 if club_cfg["capacity"] >= 18000 else 1),
        "training": 3 if rep >= 78 else (2 if rep >= 66 else 1),
        "academy": 3 if rep >= 78 else (2 if rep >= 65 else 1),
    }

    club_obj: dict[str, Any] = {
        "id": cid,
        "name": club_cfg["name"],
        "shortCode": club_cfg["shortCode"],
        "leagueId": league_id,
        "city": club_cfg["city"],
        "stadiumName": club_cfg["stadium"],
        "stadiumCapacity": club_cfg["capacity"],
        "primaryColor": club_cfg["primary"],
        "secondaryColor": club_cfg["secondary"],
        "reputation": rep,
        "budget": budget,
        "wageBudget": wage_budget,
        "facilities": facilities,
        "tactics": {
            "formation": "4-3-3",
            "mentality": "BAL",
            "lineup": lineup,
            "bench": bench,
        },
    }
    if group_id:
        club_obj["groupId"] = group_id
    if logo_url:
        club_obj["logoUrl"] = logo_url

    return club_obj, squad


def generate_free_agents(count: int = 32) -> list[dict[str, Any]]:
    rng = deterministic_rng("free-agents-idn-2025-26")
    agents: list[dict[str, Any]] = []
    used: set[str] = set()
    for i in range(count):
        pos = POSITIONS[i % len(POSITIONS)]
        is_foreign = rng.random() < 0.28
        if is_foreign:
            fn, ln, nat = rng.choice(FOREIGN_NAMES)
            name = f"{fn} {ln}"
        else:
            name = f"{rng.choice(ID_FIRST_NAMES)} {rng.choice(ID_LAST_NAMES)}"
            nat = "IDN"
        while name.lower() in used:
            name = f"{rng.choice(ID_FIRST_NAMES)} {rng.choice(ID_LAST_NAMES)}"
            nat = "IDN"
        used.add(name.lower())
        tier_score = rng.randint(57, 71)
        agents.append(
            make_player_entity(
                player_id=f"fa-{i + 1:02d}",
                club_id=None,
                name=name,
                nationality=nat,
                position=pos,
                tier_score=tier_score,
                rng=rng,
                is_starter_tier=False,
            )
        )
    return agents


def main() -> None:
    print("PitchBoss Data Pipeline: Scraping Liga 1 & Liga 2 Indonesia...")
    all_specs: list[tuple[dict[str, Any], str, str | None]] = []
    for c in LIGA_1_CLUBS:
        all_specs.append((c, "idn-liga-1", None))
    for c in LIGA_2_WEST_CLUBS:
        all_specs.append((c, "idn-liga-2", "idn-liga-2-west"))
    for c in LIGA_2_EAST_CLUBS:
        all_specs.append((c, "idn-liga-2", "idn-liga-2-east"))

    scraped_map: dict[str, tuple[list[dict[str, str]], str | None]] = {}

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        future_map = {
            pool.submit(fetch_wikipedia_club_data, spec[0]["wiki"], spec[0]["id"]): spec[0]["id"]
            for spec in all_specs
        }
        for fut in concurrent.futures.as_completed(future_map):
            cid = future_map[fut]
            try:
                scraped_map[cid] = fut.result()
            except Exception:
                scraped_map[cid] = ([], None)

    # Batch-fetch real player birthdates from Wikidata
    all_scraped_flat = [sp for sp_list, _ in scraped_map.values() for sp in sp_list[:26]]
    print(f"Fetching real birthdates from Wikidata for {len(all_scraped_flat)} scraped players...")
    real_ages = fetch_real_ages_from_wikidata(all_scraped_flat, ref_year=2026)
    print(f"  -> Matched real birthdates for {len(real_ages)} Wikipedia player profiles!")

    clubs: list[dict[str, Any]] = []
    players: list[dict[str, Any]] = []
    scraped_player_total = 0
    logo_count = 0

    for club_cfg, league_id, group_id in all_specs:
        cid = club_cfg["id"]
        sp_list, logo_url = scraped_map.get(cid, ([], None))
        scraped_player_total += len(sp_list)
        if logo_url:
            logo_count += 1
        club_obj, squad = build_club_and_squad(club_cfg, league_id, group_id, sp_list, logo_url, real_ages)
        clubs.append(club_obj)
        players.extend(squad)
        print(f"  [{league_id}] {club_cfg['name']:<24} scraped={len(sp_list):>2} -> squad={len(squad):>2} | logo={'OK' if logo_url else 'SVG'}")

    free_agents = generate_free_agents(32)
    players.extend(free_agents)

    leagues = [
        {
            "id": "idn-liga-1",
            "name": "Super League Indonesia (Liga 1)",
            "country": "Indonesia",
            "tier": 1,
            "format": "ROUND_ROBIN",
            "promotionSpots": 0,
            "relegationSpots": 3,
        },
        {
            "id": "idn-liga-2",
            "name": "Championship Indonesia (Liga 2)",
            "country": "Indonesia",
            "tier": 2,
            "format": "REGIONAL_GROUPS_PLAYOFF",
            "groups": [
                {
                    "id": "idn-liga-2-west",
                    "name": "Grup Barat",
                    "clubIds": [c["id"] for c in LIGA_2_WEST_CLUBS],
                },
                {
                    "id": "idn-liga-2-east",
                    "name": "Grup Timur",
                    "clubIds": [c["id"] for c in LIGA_2_EAST_CLUBS],
                },
            ],
            "promotionSpots": 3,
            "relegationSpots": 3,
        },
    ]

    db = {
        "version": "1.0.0",
        "season": "2025/2026",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "leagues": leagues,
        "clubs": clubs,
        "players": players,
    }

    DATA_OUT.parent.mkdir(parents=True, exist_ok=True)
    DATA_OUT.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")

    print("-" * 70)
    print(f"Done! Output: {DATA_OUT}")
    print(f"Leagues: {len(leagues)} | Clubs: {len(clubs)} | Players: {len(players)} (real scraped: {scraped_player_total}, free agents: {len(free_agents)}) | Logos downloaded: {logo_count}/{len(clubs)}")


if __name__ == "__main__":
    main()
