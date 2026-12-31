#!/usr/bin/env python3
"""
PitchBoss UEFA Competition, Domestic Cup & Continental Logo Fetcher (WebP 160x160 Pillow-validated)
Fetches official logos for:
  - All 70 UEFA domestic leagues (England 6 tiers/7 divs, Spain/Italy/Germany/France 3 tiers, Netherlands 2 tiers, + 49 UEFA nations)
  - 4 UEFA Continental competitions (UCL, UEL, UECL, UEFA Super Cup) + FIFA Intercontinental Cup
  - England 5 Cups & Top 6 European Domestic Cups + Super Cups
Saves to public/logos/competitions/<id>.webp and updates logoUrl in public/data/packs/*.json.
"""

from __future__ import annotations

import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "public" / "data" / "packs"
OUT_DIR = ROOT / "public" / "logos" / "competitions"
OUT_DIR.mkdir(parents=True, exist_ok=True)

UA = "PitchBossLogoBot/2.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

BAD_IMG = re.compile(
    r"(flag_of|map|locator|stadium|arena|trophy_photo|commons-logo|wiki|ambox|"
    r"question_book|portrait|kit_|jersey|football_pictogram|soccer_ball|silhouette)",
    re.I,
)

# Exact Wikipedia article titles for all UEFA leagues, continental comps & major cups
EXACT_TITLES: dict[str, str] = {
    # Continental & Global
    "ucl": "UEFA Champions League",
    "uel": "UEFA Europa League",
    "uecl": "UEFA Conference League",
    "uefa-super-cup": "UEFA Super Cup",
    "fifa-intercontinental": "FIFA Intercontinental Cup",
    # England 6 Tiers (7 divisions) + 5 Cups
    "eng-liga-1": "Premier League",
    "eng-liga-2": "EFL Championship",
    "eng-liga-3": "EFL League One",
    "eng-liga-4": "EFL League Two",
    "eng-liga-5": "National League (division)",
    "eng-liga-6-north": "National League North",
    "eng-liga-6-south": "National League South",
    "eng-fa-cup": "FA Cup",
    "eng-efl-cup": "EFL Cup",
    "eng-efl-trophy": "EFL Trophy",
    "eng-fa-trophy": "FA Trophy",
    "eng-community-shield": "FA Community Shield",
    # Spain 3 Tiers + Cups
    "esp-liga-1": "La Liga",
    "esp-liga-2": "Segunda División",
    "esp-liga-3": "Primera Federación",
    "esp-copa-del-rey": "Copa del Rey",
    "esp-supercopa": "Supercopa de España",
    # Italy 3 Tiers + Cups
    "ita-liga-1": "Serie A",
    "ita-liga-2": "Serie B",
    "ita-liga-3": "Serie C",
    "ita-coppa-italia": "Coppa Italia",
    "ita-supercoppa": "Supercoppa Italiana",
    # Germany 3 Tiers + Cups
    "ger-liga-1": "Bundesliga",
    "ger-liga-2": "2. Bundesliga",
    "ger-liga-3": "3. Liga",
    "ger-dfb-pokal": "DFB-Pokal",
    "ger-dfl-supercup": "DFL-Supercup",
    # France 3 Tiers + Cups
    "fra-liga-1": "Ligue 1",
    "fra-liga-2": "Ligue 2",
    "fra-liga-3": "Championnat National",
    "fra-coupe-de-france": "Coupe de France",
    "fra-trophee-des-champions": "Trophée des Champions",
    # Netherlands 2 Tiers + Cups
    "ned-liga-1": "Eredivisie",
    "ned-liga-2": "Eerste Divisie",
    "ned-knvb-cup": "KNVB Cup",
    "ned-johan-cruyff-shield": "Johan Cruyff Shield",
    # Remaining 49 UEFA Nations
    "por-liga-1": "Primeira Liga",
    "bel-liga-1": "Belgian Pro League",
    "tur-liga-1": "Süper Lig",
    "sco-liga-1": "Scottish Premiership",
    "aut-liga-1": "Austrian Football Bundesliga",
    "sui-liga-1": "Swiss Super League",
    "cze-liga-1": "Czech First League",
    "gre-liga-1": "Super League Greece",
    "den-liga-1": "Danish Superliga",
    "nor-liga-1": "Eliteserien",
    "pol-liga-1": "Ekstraklasa",
    "cro-liga-1": "Croatian Football League",
    "srb-liga-1": "Serbian SuperLiga",
    "ukr-liga-1": "Ukrainian Premier League",
    "rus-liga-1": "Russian Premier League",
    "swe-liga-1": "Allsvenskan",
    "rou-liga-1": "Liga I",
    "hun-liga-1": "Nemzeti Bajnokság I",
    "bul-liga-1": "First Professional Football League (Bulgaria)",
    "svk-liga-1": "Slovak First Football League",
    "svn-liga-1": "Slovenian PrvaLiga",
    "isr-liga-1": "Israeli Premier League",
    "cyp-liga-1": "Cypriot First Division",
    "aze-liga-1": "Azerbaijan Premier League",
    "kaz-liga-1": "Kazakhstan Premier League",
    "fin-liga-1": "Veikkausliiga",
    "irl-liga-1": "League of Ireland Premier Division",
    "bih-liga-1": "Premier League of Bosnia and Herzegovina",
    "mkd-liga-1": "Macedonian First Football League",
    "alb-liga-1": "Kategoria Superiore",
    "arm-liga-1": "Armenian Premier League",
    "geo-liga-1": "Erovnuli Liga",
    "blr-liga-1": "Belarusian Premier League",
    "mda-liga-1": "Moldovan Super Liga",
    "lva-liga-1": "Latvian Higher League",
    "ltu-liga-1": "A Lyga",
    "est-liga-1": "Meistriliiga",
    "isl-liga-1": "Besta deild karla",
    "lux-liga-1": "Luxembourg National Division",
    "mne-liga-1": "Montenegrin First League",
    "kos-liga-1": "Football Superleague of Kosovo",
    "nir-liga-1": "NIFL Premiership",
    "wal-liga-1": "Cymru Premier",
    "fro-liga-1": "Faroe Islands Premier League",
    "mlt-liga-1": "Maltese Premier League",
    "and-liga-1": "Primera Divisió",
    "gib-liga-1": "Gibraltar Football League",
    "smr-liga-1": "Campionato Sammarinese di Calcio",
    "lie-liga-1": "Liechtenstein Football Cup",
}


def http_get(url: str, headers: dict[str, str], retries: int = 3, timeout: int = 12) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 502):
                time.sleep(1.2 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.6 * (attempt + 1))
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
        # Trim empty transparent borders
        bbox = im.getbbox()
        if not bbox:
            return False
        im = im.crop(bbox)
        im.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        im.save(out_path, format="WEBP", quality=86, method=4)
        return out_path.exists() and out_path.stat().st_size > 200
    except Exception:
        return False


def get_wiki_thumb_url(title: str, lang: str = "en") -> str | None:
    # Try pageimages API first (handles infobox logo / SVG -> PNG thumb cleanly!)
    q = urllib.parse.quote(title)
    data = fetch_json(
        f"https://{lang}.wikipedia.org/w/api.php?action=query&titles={q}&redirects=1&prop=pageimages|revisions&rvprop=content&rvslots=main&rvsection=0&pithumbsize=256&format=json"
    )
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for pid, p in pages.items():
        if str(pid) == "-1":
            continue
        # 1) Try infobox logo filename directly from wikitext (more accurate than pageimages)
        revs = p.get("revisions") or []
        if revs:
            text = revs[0].get("slots", {}).get("main", {}).get("*", "") or ""
            m = re.search(r"\|\s*(?:logo|image)\s*=\s*(?:\[\[(?:File|Image):)?([^|\n\]\}]+)", text, re.I)
            if m:
                fname = m.group(1).strip()
                fname = re.sub(r"^(?:File|Image):", "", fname, flags=re.I).strip()
                if fname and not BAD_IMG.search(fname) and re.search(r"\.(png|svg|jpg|jpeg|webp)$", fname, re.I):
                    fq = urllib.parse.quote("File:" + fname)
                    ii = fetch_json(
                        f"https://{lang}.wikipedia.org/w/api.php?action=query&titles={fq}&prop=imageinfo&iiprop=url&iiurlwidth=256&format=json"
                    )
                    if ii:
                        for ip in ii.get("query", {}).get("pages", {}).values():
                            info = (ip.get("imageinfo") or [None])[0]
                            if info:
                                url = info.get("thumburl") or info.get("url")
                                if url and not url.lower().endswith(".svg"):
                                    return url
        # 2) Fallback to pageimages thumbnail
        thumb = (p.get("thumbnail") or {}).get("source")
        if thumb and not BAD_IMG.search(thumb):
            return thumb
    return None


def process_one(comp_id: str, wiki_title: str) -> tuple[str, bool]:
    out_path = OUT_DIR / f"{comp_id}.webp"
    if out_path.exists() and out_path.stat().st_size > 200:
        return comp_id, True
    url = get_wiki_thumb_url(wiki_title, "en")
    if not url:
        return comp_id, False
    raw = http_get(url, IMG_HEADERS)
    if not raw:
        return comp_id, False
    return comp_id, save_as_webp(raw, out_path, 160)


def main() -> None:
    print(f"Fetching {len(EXACT_TITLES)} UEFA competition & cup logos (WebP 160px)...")
    ok_ids: set[str] = set()
    missing: list[str] = []

    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(process_one, cid, title): cid for cid, title in EXACT_TITLES.items()}
        for f in as_completed(futs):
            cid, ok = f.result()
            if ok:
                ok_ids.add(cid)
            else:
                missing.append(cid)

    # Update logoUrl in all UEFA packs
    updated_leagues = 0
    for pk_path in sorted(PACKS_DIR.glob("*.json")):
        if pk_path.name == "index.json":
            continue
        data = json.loads(pk_path.read_text(encoding="utf-8"))
        if data.get("confederation") != "UEFA":
            continue
        changed = False
        for lg in data.get("leagues", []):
            lid = lg["id"]
            if lid in ok_ids:
                lg["logoUrl"] = f"/logos/competitions/{lid}.webp"
                updated_leagues += 1
                changed = True
        if changed:
            pk_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(f"[DONE] Competition logos fetched: {len(ok_ids)}/{len(EXACT_TITLES)} | Packs updated: {updated_leagues} leagues")
    if missing:
        print(f"Missing ({len(missing)}): {', '.join(sorted(missing))}")


if __name__ == "__main__":
    main()
