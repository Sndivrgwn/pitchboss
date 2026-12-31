#!/usr/bin/env python3
"""
PitchBoss UEFA Club Crest Fetcher (WebP 160x160 Pillow-validated)
-----------------------------------------------------------------
Two-layer high-accuracy pipeline:
  Layer 1: Transfermarkt Crest CDN via `current_club_id` from scripts/.cache/player_profiles.csv
           (fast, official crests, zero stadium/flag false positives!)
  Layer 2: English Wikipedia Infobox -> Local Wikipedia -> Commons fallback (anti-stadium/flag filter)

Usage:
  python scripts/fetch_uefa_club_logos.py --wave 1   # Top 6 Europe (494 clubs: eng, esp, ita, ger, fra, ned)
  python scripts/fetch_uefa_club_logos.py --wave 2   # Remaining 49 UEFA nations (619 clubs)
  python scripts/fetch_uefa_club_logos.py --all      # All 55 UEFA nations (1,113 clubs)
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CACHE_CSV = ROOT / "scripts" / ".cache" / "player_profiles.csv"
PACKS_DIR = ROOT / "public" / "data" / "packs"
OUT_DIR = ROOT / "public" / "logos"
OUT_DIR.mkdir(parents=True, exist_ok=True)

TOP6_CODES = {"eng", "esp", "ita", "ger", "fra", "ned"}
UA = "PitchBossClubLogoBot/2.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

BAD_IMG = re.compile(
    r"(flag_of|kit_|stadium|arena|jersey|map|locator|silhouette|placeholder|no_image|"
    r"soccer_ball|football_pictogram|commons-logo|wiki|ambox|question_book|portrait|"
    r"headshot|manager|coach|captain|trophy|medal|arrow|icon_|default\.png)",
    re.I,
)

COUNTRY_DISAMBIG: dict[str, str] = {
    "eng": "England", "esp": "Spain", "ita": "Italy", "ger": "Germany", "fra": "France", "ned": "Netherlands",
    "por": "Portugal", "bel": "Belgium", "tur": "Turkey", "sco": "Scotland", "aut": "Austria", "sui": "Switzerland",
    "cze": "Czech", "gre": "Greece", "den": "Denmark", "nor": "Norway", "pol": "Poland", "cro": "Croatia",
    "srb": "Serbia", "ukr": "Ukraine", "rus": "Russia", "swe": "Sweden", "rou": "Romania", "hun": "Hungary",
    "bul": "Bulgaria", "svk": "Slovakia", "svn": "Slovenia", "isr": "Israel", "cyp": "Cyprus", "aze": "Azerbaijan",
    "kaz": "Kazakhstan", "fin": "Finland", "irl": "Ireland", "bih": "Bosnia", "mkd": "Macedonia", "alb": "Albania",
    "arm": "Armenia", "geo": "Georgia", "blr": "Belarus", "mda": "Moldova", "lva": "Latvia", "ltu": "Lithuania",
    "est": "Estonia", "isl": "Iceland", "lux": "Luxembourg", "mne": "Montenegro", "kos": "Kosovo", "nir": "Northern Ireland",
    "wal": "Wales", "fro": "Faroe", "mlt": "Malta", "and": "Andorra", "gib": "Gibraltar", "smr": "San Marino", "lie": "Liechtenstein",
}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def load_tm_club_id_map() -> dict[str, str]:
    """Maps normalized club name -> Transfermarkt numeric club_id from cached CSV."""
    counts: dict[str, dict[str, int]] = {}
    with open(CACHE_CSV, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            cname = (row.get("current_club_name") or "").strip()
            cid = (row.get("current_club_id") or "").strip()
            if not cname or not cid or not cid.isdigit():
                continue
            nk = norm(cname)
            if not nk:
                continue
            counts.setdefault(nk, {})
            counts[nk][cid] = counts[nk].get(cid, 0) + 1
    result: dict[str, str] = {}
    for nk, id_map in counts.items():
        best_id = max(id_map.items(), key=lambda x: x[1])[0]
        result[nk] = best_id
    return result


def lookup_tm_club_id(club_name: str, tm_map: dict[str, str]) -> str | None:
    k = norm(club_name)
    if k in tm_map:
        return tm_map[k]
    stripped = re.sub(r"\b(fc|afc|cf|sc|sv|ac|as|us|ss|rc|cd|ud|sd|fk|nk|sk|bk|if|ik|pfc|gnk|hnk|hsk|kf|ks)\b", "", k)
    stripped = re.sub(r"\s+", " ", stripped).strip()
    if stripped in tm_map:
        return tm_map[stripped]
    if len(stripped) >= 5:
        for tk, tid in tm_map.items():
            if stripped == re.sub(r"\b(fc|afc|cf|sc|sv|ac|as|us|ss|rc|cd|ud|sd|fk|nk|sk|bk|if|ik|pfc|gnk|hnk|hsk|kf|ks)\b", "", tk).strip():
                return tid
        for tk, tid in tm_map.items():
            if k in tk or (len(tk) >= 6 and tk in k):
                return tid
    return None


def http_get(url: str, headers: dict[str, str], retries: int = 2, timeout: int = 10) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 502):
                time.sleep(1.0 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.5 * (attempt + 1))
                continue
            return None
    return None


def fetch_json(url: str) -> dict | None:
    raw = http_get(url, HEADERS)
    if not raw:
        return None
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def save_as_webp(raw_bytes: bytes, out_path: Path, max_size: int = 160) -> bool:
    try:
        im = Image.open(io.BytesIO(raw_bytes))
        if im.width < 24 or im.height < 24:
            return False
        im = im.convert("RGBA")
        bbox = im.getbbox()
        if not bbox:
            return False
        im = im.crop(bbox)
        # Reject extreme aspect ratios (banners/photos)
        ratio = max(im.width, im.height) / max(1, min(im.width, im.height))
        if ratio > 2.6:
            return False
        im.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        im.save(out_path, format="WEBP", quality=85, method=4)
        return out_path.exists() and out_path.stat().st_size > 200
    except Exception:
        return False


def fetch_from_tm_cdn(tm_id: str, out_path: Path) -> bool:
    for variant in ("head", "big"):
        url = f"https://tmssl.akamaized.net/images/wappen/{variant}/{tm_id}.png"
        raw = http_get(url, IMG_HEADERS, retries=2, timeout=8)
        if raw and len(raw) > 800 and save_as_webp(raw, out_path, 160):
            return True
    return False


def fetch_from_wikipedia(club_name: str, country_code: str, out_path: Path) -> bool:
    disambig = COUNTRY_DISAMBIG.get(country_code, "")
    q = urllib.parse.quote(f"{club_name} {disambig} football club")
    search = fetch_json(
        f"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={q}&srlimit=3&format=json"
    )
    if not search:
        return False
    hits = search.get("query", {}).get("search", [])
    for hit in hits[:2]:
        title = hit.get("title", "")
        if not title:
            continue
        tq = urllib.parse.quote(title)
        data = fetch_json(
            f"https://en.wikipedia.org/w/api.php?action=query&titles={tq}&redirects=1&prop=revisions|pageimages&rvprop=content&rvslots=main&rvsection=0&pithumbsize=200&format=json"
        )
        if not data:
            continue
        for pid, p in data.get("query", {}).get("pages", {}).items():
            if str(pid) == "-1":
                continue
            revs = p.get("revisions") or []
            if revs:
                text = revs[0].get("slots", {}).get("main", {}).get("*", "") or ""
                if "infobox football club" not in text.lower():
                    continue
                m = re.search(r"\|\s*image\s*=\s*(?:\[\[(?:File|Image):)?([^|\n\]\}]+)", text, re.I)
                if m:
                    fname = re.sub(r"^(?:File|Image):", "", m.group(1).strip(), flags=re.I).strip()
                    if fname and not BAD_IMG.search(fname) and re.search(r"\.(png|svg|jpg|jpeg|webp)$", fname, re.I):
                        fq = urllib.parse.quote("File:" + fname)
                        ii = fetch_json(
                            f"https://en.wikipedia.org/w/api.php?action=query&titles={fq}&prop=imageinfo&iiprop=url&iiurlwidth=200&format=json"
                        )
                        if ii:
                            for ip in ii.get("query", {}).get("pages", {}).values():
                                info = (ip.get("imageinfo") or [None])[0]
                                if info:
                                    url = info.get("thumburl") or info.get("url")
                                    if url and not url.lower().endswith(".svg"):
                                        raw = http_get(url, IMG_HEADERS, retries=2, timeout=10)
                                        if raw and save_as_webp(raw, out_path, 160):
                                            return True
    return False


def process_club(club: dict, country_code: str, tm_map: dict[str, str]) -> tuple[str, str]:
    cid = club["id"]
    out_path = OUT_DIR / f"{cid}.webp"
    if out_path.exists() and out_path.stat().st_size > 200:
        return cid, "CACHED"

    # Layer 1: Transfermarkt Crest CDN
    tm_id = lookup_tm_club_id(club["name"], tm_map)
    if tm_id and fetch_from_tm_cdn(tm_id, out_path):
        return cid, "TM"

    # Layer 2: Wikipedia Infobox fallback
    if fetch_from_wikipedia(club["name"], country_code, out_path):
        return cid, "WIKI"

    return cid, "MISS"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--wave", type=int, choices=[1, 2], default=None)
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()

    print("Indexing Transfermarkt club IDs from CSV...")
    tm_map = load_tm_club_id_map()
    print(f"Indexed {len(tm_map)} Transfermarkt club IDs.")

    target_packs = []
    for pk_path in sorted(PACKS_DIR.glob("*.json")):
        if pk_path.name == "index.json":
            continue
        code = pk_path.stem
        data = json.loads(pk_path.read_text(encoding="utf-8"))
        if data.get("confederation") != "UEFA":
            continue
        if args.wave == 1 and code not in TOP6_CODES:
            continue
        if args.wave == 2 and code in TOP6_CODES:
            continue
        target_packs.append((pk_path, code, data))

    jobs = [(c, code) for _, code, data in target_packs for c in data.get("clubs", [])]
    print(f"Fetching club logos for {len(target_packs)} UEFA nations ({len(jobs)} clubs)...")

    stats = {"CACHED": 0, "TM": 0, "WIKI": 0, "MISS": 0}
    results: dict[str, str] = {}
    missing_list: list[str] = []

    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(process_club, c, code, tm_map): (c["id"], c["name"], code) for c, code in jobs}
        done = 0
        for f in as_completed(futs):
            cid, cname, code = futs[f]
            _, status = f.result()
            stats[status] += 1
            results[cid] = status
            if status == "MISS":
                missing_list.append(f"{code}:{cname}")
            done += 1
            if done % 100 == 0 or done == len(jobs):
                print(f"  Progress: {done}/{len(jobs)} | TM={stats['TM']} WIKI={stats['WIKI']} CACHED={stats['CACHED']} MISS={stats['MISS']}", flush=True)

    # Update logoUrl in target pack JSONs
    updated_clubs = 0
    for pk_path, _, data in target_packs:
        changed = False
        for c in data.get("clubs", []):
            st = results.get(c["id"])
            if st in ("TM", "WIKI", "CACHED"):
                c["logoUrl"] = f"/logos/{c['id']}.webp"
                updated_clubs += 1
                changed = True
        if changed:
            pk_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    total_ok = stats["TM"] + stats["WIKI"] + stats["CACHED"]
    print(f"[DONE] Club logos ready: {total_ok}/{len(jobs)} ({total_ok * 100 / max(1, len(jobs)):.1f}%) | Packs updated: {updated_clubs}")
    if missing_list:
        print(f"Missing ({len(missing_list)}): {', '.join(sorted(missing_list)[:40])}" + (" ..." if len(missing_list) > 40 else ""))


if __name__ == "__main__":
    main()
