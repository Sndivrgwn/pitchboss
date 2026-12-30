#!/usr/bin/env python3
"""
Fetch missing club logos for ALL tiers (Tier 1 & Tier 2) across all 47 AFC packs.
Saves valid logos directly as optimized WebP (max 256px) in public/logos/{club_id}.webp
and updates logoUrl in public/data/packs/*.json.
"""

import concurrent.futures
import glob
import io
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from PIL import Image

UA = "PitchBossLogoBot/2.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

COUNTRY_NAMES = {
    "afg": "Afghanistan", "aus": "Australia", "ban": "Bangladesh", "bhr": "Bahrain",
    "bhu": "Bhutan", "bru": "Brunei", "cam": "Cambodia", "chn": "China",
    "gum": "Guam", "hkg": "Hong Kong", "idn": "Indonesia", "ind": "India",
    "irn": "Iran", "irq": "Iraq", "jor": "Jordan", "jpn": "Japan",
    "kgz": "Kyrgyzstan", "kor": "South Korea", "ksa": "Saudi Arabia", "kuw": "Kuwait",
    "lao": "Laos", "lbn": "Lebanon", "mac": "Macau", "mas": "Malaysia",
    "mdv": "Maldives", "mng": "Mongolia", "mya": "Myanmar", "nep": "Nepal",
    "nmi": "Northern Mariana Islands", "oma": "Oman", "pak": "Pakistan",
    "phi": "Philippines", "ple": "Palestine", "prk": "North Korea", "qat": "Qatar",
    "sau": "Saudi Arabia", "sgp": "Singapore", "sri": "Sri Lanka", "syr": "Syria",
    "tha": "Thailand", "tjk": "Tajikistan", "tkm": "Turkmenistan", "tls": "Timor-Leste",
    "tpe": "Taiwan", "uae": "United Arab Emirates", "uzb": "Uzbekistan",
    "vie": "Vietnam", "yem": "Yemen",
}

LOCAL_WIKI = {
    "jpn": "ja", "kor": "ko", "chn": "zh", "hkg": "zh", "tpe": "zh", "mac": "zh",
    "sau": "ar", "uae": "ar", "qat": "ar", "kuw": "ar", "bhr": "ar", "oma": "ar",
    "irq": "ar", "jor": "ar", "lbn": "ar", "syr": "ar", "ple": "ar", "yem": "ar",
    "irn": "fa", "tha": "th", "vie": "vi", "idn": "id", "mas": "ms",
}

BAD_IMG = re.compile(
    r"(flag_of|kit_|stadium|arena|jersey|map|locator|silhouette|placeholder|no_image|"
    r"soccer_ball|football_pictogram|commons-logo|wiki|ambox|question_book|portrait|"
    r"headshot|manager|coach|captain|trophy|cup_icon|medal|arrow|icon_|symbol_|red_pog|"
    r"increase|decrease|steady|yellow_card|red_card|subon|suboff|goal|penmiss|shirt|"
    r"uniform|ground|pitch|fans|supporters|ultras|banner|bus|train|coat_of_arms_of_)",
    re.IGNORECASE,
)

LOGO_HINT = re.compile(r"(logo|crest|badge|emblem|escudo|wappen|seal|fc|sc|club|fk)", re.IGNORECASE)


def http_get(url: str, headers: dict, retries: int = 3, timeout: int = 12) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt + 1 < retries:
                time.sleep(0.5)
                continue
            return None
    return None


def fetch_json(url: str) -> dict | None:
    raw = http_get(url, HEADERS, retries=3, timeout=12)
    if not raw:
        return None
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def resolve_file_url(lang: str, filename: str) -> str | None:
    clean = filename.strip()
    if not clean.lower().startswith("file:"):
        clean = "File:" + clean
    for api_base in (
        f"https://{lang}.wikipedia.org/w/api.php",
        "https://commons.wikimedia.org/w/api.php",
    ):
        url = (
            f"{api_base}?action=query&titles={urllib.parse.quote(clean)}"
            "&prop=imageinfo&iiprop=url&iiurlwidth=256&format=json"
        )
        data = fetch_json(url)
        if not data:
            continue
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            ii = p.get("imageinfo")
            if ii and isinstance(ii, list):
                info = ii[0]
                u = info.get("thumburl") or info.get("url")
                if u and not u.lower().endswith(".svg"):
                    return u
                # If svg, thumburl from iiurlwidth=256 is rendered PNG!
                if info.get("thumburl"):
                    return info["thumburl"]
    return None


def extract_logo_from_page(lang: str, title: str) -> str | None:
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&redirects=1"
        "&prop=images|pageimages|revisions&rvprop=content&rvsection=0"
        "&piprop=thumbnail&pithumbsize=256&imlimit=25&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for pid, p in pages.items():
        if str(pid) == "-1":
            continue
        # 1. Check infobox image/logo in wikitext
        revs = p.get("revisions", [])
        if revs:
            wt = revs[0].get("*", "")
            for m in re.finditer(
                r"\|\s*(?:image|logo|club_logo|crest|emblem)\s*=\s*(?:\[\[(?:File|Image):)?([^|\n\]\}]+)",
                wt,
                re.IGNORECASE,
            ):
                cand = m.group(1).strip()
                if cand and "." in cand and not BAD_IMG.search(cand):
                    u = resolve_file_url(lang, cand)
                    if u:
                        return u
        # 2. Check page images with logo hint
        cands = []
        for im in p.get("images", []):
            ft = im.get("title", "")
            if BAD_IMG.search(ft):
                continue
            if not re.search(r"\.(png|jpg|jpeg|webp|svg)$", ft, re.IGNORECASE):
                continue
            score = 0
            if LOGO_HINT.search(ft):
                score += 10
            if ft.lower().endswith(".png") or ft.lower().endswith(".svg"):
                score += 4
            if score >= 10:
                cands.append((score, ft))
        cands.sort(key=lambda x: x[0], reverse=True)
        if cands:
            u = resolve_file_url(lang, cands[0][1])
            if u:
                return u
        # 3. Fallback pageimages thumbnail if not bad
        thumb = p.get("thumbnail", {}).get("source")
        if thumb and not BAD_IMG.search(thumb):
            return thumb
    return None


def search_wikipedia_logo(lang: str, query: str) -> str | None:
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query&list=search"
        f"&srsearch={urllib.parse.quote(query)}&srlimit=3&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    for item in data.get("query", {}).get("search", []):
        title = item.get("title", "")
        snippet = (item.get("snippet") or "").lower()
        if lang == "en" and not any(
            k in (title.lower() + " " + snippet)
            for k in ("football", "soccer", "f.c.", "fc", "s.c.", "sc", "club", "league")
        ):
            continue
        u = extract_logo_from_page(lang, title)
        if u:
            return u
    return None


def search_wikidata_logo(club_name: str, country_name: str) -> str | None:
    for q in (f"{club_name} {country_name}", club_name):
        url = (
            "https://www.wikidata.org/w/api.php?action=wbsearchentities"
            f"&search={urllib.parse.quote(q)}&language=en&limit=3&format=json"
        )
        data = fetch_json(url)
        if not data:
            continue
        for item in data.get("search", []):
            desc = (item.get("description") or "").lower()
            if not any(k in desc for k in ("football", "soccer", "sports club", "club")):
                continue
            qid = item["id"]
            ent = fetch_json(
                f"https://www.wikidata.org/w/api.php?action=wbgetentities&ids={qid}&props=claims|sitelinks&format=json"
            )
            if not ent:
                continue
            e = ent.get("entities", {}).get(qid, {})
            claims = e.get("claims", {})
            for prop in ("P154", "P94"):
                if prop in claims:
                    val = claims[prop][0].get("mainsnak", {}).get("datavalue", {}).get("value")
                    if isinstance(val, str) and not BAD_IMG.search(val):
                        u = resolve_file_url("en", val)
                        if u:
                            return u
            sitelinks = e.get("sitelinks", {})
            for sk in ("enwiki", "jawiki", "kowiki", "zhwiki", "arwiki", "fawiki", "thwiki", "viwiki", "mswiki", "idwiki"):
                if sk in sitelinks:
                    u = extract_logo_from_page(sk.replace("wiki", ""), sitelinks[sk]["title"])
                    if u:
                        return u
    return None


def save_as_webp(img_bytes: bytes, out_path: str) -> bool:
    try:
        im = Image.open(io.BytesIO(img_bytes))
        w, h = im.size
        if w < 24 or h < 24:
            return False
        # Skip extremely wide banners/photos (logos are roughly square-ish)
        aspect = max(w / h, h / w)
        if aspect > 2.6:
            return False
        im = im.convert("RGBA")
        if max(w, h) > 256:
            im.thumbnail((256, 256), Image.Resampling.LANCZOS)
        im.save(out_path, format="WEBP", quality=85, method=6)
        return os.path.exists(out_path) and os.path.getsize(out_path) > 200
    except Exception:
        return False


def fetch_one_club(task: tuple[str, str, str]) -> tuple[str, str, bool]:
    ct, cid, cname = task
    country = COUNTRY_NAMES.get(ct, "")
    out_path = os.path.join("public", "logos", f"{cid}.webp")

    img_url = None
    # 1. English Wikipedia search with club + football club
    img_url = search_wikipedia_logo("en", f"{cname} football club {country}")
    if not img_url:
        img_url = search_wikipedia_logo("en", f"{cname} FC")
    # 2. Wikidata P154 / sitelinks
    if not img_url:
        img_url = search_wikidata_logo(cname, country)
    # 3. Local language Wikipedia
    local_lang = LOCAL_WIKI.get(ct)
    if not img_url and local_lang:
        img_url = search_wikipedia_logo(local_lang, cname)

    if img_url:
        img_bytes = http_get(img_url, IMG_HEADERS, retries=3, timeout=15)
        if img_bytes and save_as_webp(img_bytes, out_path):
            return (ct, cid, True)

    return (ct, cid, False)


def main():
    packs = sorted(glob.glob(os.path.join("public", "data", "packs", "*.json")))
    pack_data = {}
    missing = []

    for p in packs:
        if os.path.basename(p) == "index.json":
            continue
        ct = os.path.basename(p).replace(".json", "")
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        pack_data[ct] = (p, d)
        for c in d.get("clubs", []):
            lu = c.get("logoUrl")
            if lu and os.path.exists(os.path.join("public", lu.lstrip("/"))):
                continue
            missing.append((ct, c["id"], c["name"]))

    print(f"Fetching logos for {len(missing)} clubs without logos...", flush=True)
    found_map: dict[str, dict[str, str]] = {}
    found_count = 0
    done_count = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(fetch_one_club, t): t for t in missing}
        for fut in concurrent.futures.as_completed(futs):
            ct, cid, ok = fut.result()
            done_count += 1
            if ok:
                found_count += 1
                found_map.setdefault(ct, {})[cid] = f"/logos/{cid}.webp"
                print(f"  [{done_count}/{len(missing)}] OK  {ct}/{cid}", flush=True)
            elif done_count % 20 == 0:
                print(f"  [{done_count}/{len(missing)}] progress... (found={found_count})", flush=True)

    # Update packs
    for ct, cmap in found_map.items():
        path, data = pack_data[ct]
        for c in data.get("clubs", []):
            if c["id"] in cmap:
                c["logoUrl"] = cmap[c["id"]]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"DONE! Found {found_count}/{len(missing)} new club logos as WebP.", flush=True)


if __name__ == "__main__":
    main()
