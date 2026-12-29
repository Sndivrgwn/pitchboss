#!/usr/bin/env python3
"""
Multi-source Tier 1 AFC Club Logo Fetcher for PitchBoss.
Sources (in priority order):
  1. English Wikipedia Infobox football club (country-disambiguated search -> 256px PNG thumb)
  2. Local-language Wikipedia (ar, fa, ja, ko, zh, th, vi, ru, ms, id)
  3. Wikimedia Commons direct file search (logo / crest / badge)
  4. Wikidata entity P154 (logo image)

Saves validated images to public/logos/<club_id>.<ext> and updates logoUrl in public/data/packs/*.json.
"""

import glob
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

UA = "PitchBossLogoBot/1.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

COUNTRY_NAMES = {
    "afg": "Afghanistan", "aus": "Australia", "ban": "Bangladesh", "bhr": "Bahrain",
    "bhu": "Bhutan", "bru": "Brunei", "cam": "Cambodia", "chn": "China",
    "gum": "Guam", "hkg": "Hong Kong", "idn": "Indonesia", "ind": "India",
    "irn": "Iran", "irq": "Iraq", "jor": "Jordan", "jpn": "Japan",
    "kgz": "Kyrgyzstan", "kor": "South Korea", "kuw": "Kuwait", "lao": "Laos",
    "lbn": "Lebanon", "mac": "Macau", "mas": "Malaysia", "mdv": "Maldives",
    "mng": "Mongolia", "mya": "Myanmar", "nep": "Nepal", "nmi": "Northern Mariana Islands",
    "oma": "Oman", "pak": "Pakistan", "phi": "Philippines", "ple": "Palestine",
    "prk": "North Korea", "qat": "Qatar", "sau": "Saudi Arabia", "sgp": "Singapore",
    "sri": "Sri Lanka", "syr": "Syria", "tha": "Thailand", "tjk": "Tajikistan",
    "tkm": "Turkmenistan", "tls": "Timor-Leste", "tpe": "Taiwan", "uae": "United Arab Emirates",
    "uzb": "Uzbekistan", "vie": "Vietnam", "yem": "Yemen",
}

LOCAL_WIKI = {
    "sau": "ar", "uae": "ar", "qat": "ar", "irq": "ar", "jor": "ar",
    "bhr": "ar", "kuw": "ar", "oma": "ar", "lbn": "ar", "syr": "ar",
    "ple": "ar", "yem": "ar", "irn": "fa", "jpn": "ja", "kor": "ko",
    "chn": "zh", "hkg": "zh", "mac": "zh", "tpe": "zh", "tha": "th",
    "vie": "vi", "uzb": "ru", "tjk": "ru", "tkm": "ru", "kgz": "ru",
    "mas": "ms", "idn": "id",
}

BAD_IMAGE_PATTERNS = re.compile(
    r"(flag_of|kit_|stadium|arena|jersey|map|locator|silhouette|placeholder|no_image|"
    r"soccer_ball|football_pictogram|commons-logo|wiki|ambox|question_book|portrait|"
    r"headshot|manager|coach|captain|trophy|cup_icon|medal|arrow|icon_)",
    re.I,
)


def http_get(url: str, headers: dict, retries: int = 3, timeout: int = 14) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 502):
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.8 * (attempt + 1))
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


def clean_filename(raw: str) -> str | None:
    if not raw:
        return None
    s = raw.strip()
    # Strip wiki comments & templates
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"\{\{.*?\}\}", "", s, flags=re.S)
    # Handle [[File:Name.png|...]]
    m_link = re.search(r"\[\[(?:File|Image):([^|\]]+)", s, re.I)
    if m_link:
        s = m_link.group(1)
    else:
        s = re.sub(r"^(?:File|Image)\s*:\s*", "", s, flags=re.I)
        s = s.split("|")[0].split("\n")[0]
    s = s.replace("[[", "").replace("]]", "").strip()
    if not s or len(s) < 4:
        return None
    if not re.search(r"\.(png|svg|jpg|jpeg|webp|gif)$", s, re.I):
        return None
    if BAD_IMAGE_PATTERNS.search(s):
        return None
    return s


def resolve_wiki_file_url(lang: str, filename: str) -> str | None:
    title = f"File:{filename}"
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&prop=imageinfo"
        f"&iiprop=url|mime&iiurlwidth=256&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        infos = p.get("imageinfo")
        if infos:
            info = infos[0]
            # Prefer thumburl (renders SVG cleanly to 256px PNG!)
            return info.get("thumburl") or info.get("url")
    return None


def extract_logo_from_wiki_page(lang: str, title: str, country_name: str, require_football: bool = True) -> str | None:
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&prop=revisions"
        f"&rvprop=content&rvsection=0&redirects=1&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        revs = p.get("revisions")
        if not revs:
            continue
        txt = revs[0].get("*", "")
        if not txt:
            continue
        low = txt.lower()
        if require_football and not any(
            kw in low
            for kw in (
                "infobox football club",
                "football club",
                "soccer club",
                "league",
                "fc",
                "f.c.",
                "sc",
                "s.c.",
                "نادي",
                "باشگاه",
                "サッカー",
                "축구",
                "足球",
                "สโมสร",
                "câu lạc bộ",
                "футбольный клуб",
            )
        ):
            continue

        # Try infobox image / logo fields
        for pat in (
            r"\|\s*(?:image|logo|crest|badge)\s*=\s*([^\n\r\}]+)",
            r"\|\s*club_logo\s*=\s*([^\n\r\}]+)",
        ):
            m = re.search(pat, txt, re.I)
            if m:
                fname = clean_filename(m.group(1))
                if fname:
                    img_url = resolve_wiki_file_url(lang, fname)
                    if img_url:
                        return img_url
    return None


def norm_tokens(s: str) -> set[str]:
    s = re.sub(r"[^a-z0-9\s]", " ", s.lower())
    stop = {"fc", "sc", "cf", "ac", "fk", "sk", "club", "football", "soccer", "sporting", "the", "al", "el"}
    return {w for w in s.split() if len(w) > 1 and w not in stop}


def search_wiki_for_club(lang: str, club_name: str, country_name: str) -> str | None:
    queries = [
        f"{club_name} {country_name} football club",
        f"{club_name} F.C.",
        f"{club_name} football club",
        club_name,
    ]
    seen_titles = set()
    club_toks = norm_tokens(club_name)

    for q in queries:
        url = (
            f"https://{lang}.wikipedia.org/w/api.php?action=query"
            f"&list=search&srsearch={urllib.parse.quote(q)}&srlimit=5&format=json"
        )
        data = fetch_json(url)
        if not data:
            continue
        hits = data.get("query", {}).get("search", [])
        # Score hits by name overlap & country presence
        scored = []
        for h in hits:
            title = h["title"]
            if title in seen_titles:
                continue
            snippet = re.sub(r"<[^>]+>", "", h.get("snippet", "")).lower()
            t_low = title.lower()
            # Avoid season pages, stadium pages, lists, women's/youth/reserve unless needed
            if any(bad in t_low for bad in ("season", "stadium", "list of", "women", "u-19", "u-21", "u-23", "reserves")):
                continue
            t_toks = norm_tokens(title)
            overlap = len(club_toks & t_toks)
            score = overlap * 10
            if country_name.lower() in snippet or country_name.lower() in t_low:
                score += 8
            if "f.c." in t_low or "fc" in t_low or "s.c." in t_low or "club" in t_low:
                score += 4
            if overlap == 0 and club_name.lower() not in t_low:
                continue
            scored.append((score, title))

        scored.sort(key=lambda x: x[0], reverse=True)
        for _, title in scored[:3]:
            seen_titles.add(title)
            img_url = extract_logo_from_wiki_page(lang, title, country_name, require_football=True)
            if img_url:
                return img_url
    return None


def search_commons_for_club(club_name: str) -> str | None:
    for suffix in ("logo", "crest", "FC"):
        q = f"{club_name} {suffix}"
        url = (
            "https://commons.wikimedia.org/w/api.php?action=query"
            f"&list=search&srnamespace=6&srsearch={urllib.parse.quote(q)}&srlimit=5&format=json"
        )
        data = fetch_json(url)
        if not data:
            continue
        club_toks = norm_tokens(club_name)
        for h in data.get("query", {}).get("search", []):
            title = h["title"]  # starts with File:
            fname = title.replace("File:", "", 1)
            if BAD_IMAGE_PATTERNS.search(fname):
                continue
            if not re.search(r"\.(png|svg|jpg|jpeg|webp)$", fname, re.I):
                continue
            if not (club_toks & norm_tokens(fname)):
                continue
            ii_url = (
                "https://commons.wikimedia.org/w/api.php?action=query"
                f"&titles={urllib.parse.quote(title)}&prop=imageinfo"
                "&iiprop=url&iiurlwidth=256&format=json"
            )
            ii = fetch_json(ii_url)
            if not ii:
                continue
            for p in ii.get("query", {}).get("pages", {}).values():
                infos = p.get("imageinfo")
                if infos:
                    return infos[0].get("thumburl") or infos[0].get("url")
    return None


def detect_ext(data: bytes) -> str | None:
    if len(data) < 350:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    head = data[:300].lstrip()
    if head.startswith(b"<svg") or b"<svg" in head:
        return "svg"
    return None


def fetch_club_logo(ct: str, club_id: str, club_name: str, out_dir: str) -> tuple[str, str, str | None, str]:
    country_name = COUNTRY_NAMES.get(ct, "")
    # 1. English Wikipedia
    img_url = search_wiki_for_club("en", club_name, country_name)
    source = "enwiki"
    # 2. Local-language Wikipedia
    if not img_url and ct in LOCAL_WIKI:
        local_lang = LOCAL_WIKI[ct]
        img_url = search_wiki_for_club(local_lang, club_name, country_name)
        source = f"{local_lang}wiki"
    # 3. Wikimedia Commons
    if not img_url:
        img_url = search_commons_for_club(club_name)
        source = "commons"

    if not img_url:
        return (ct, club_id, None, "not_found")

    img_bytes = http_get(img_url, IMG_HEADERS, retries=3, timeout=18)
    if not img_bytes:
        return (ct, club_id, None, "download_failed")

    ext = detect_ext(img_bytes)
    if not ext:
        return (ct, club_id, None, "invalid_image")

    out_path = os.path.join(out_dir, f"{club_id}.{ext}")
    with open(out_path, "wb") as f:
        f.write(img_bytes)
    return (ct, club_id, f"/logos/{club_id}.{ext}", source)


def main():
    out_dir = os.path.join("public", "logos")
    os.makedirs(out_dir, exist_ok=True)

    packs = sorted(glob.glob(os.path.join("public", "data", "packs", "*.json")))
    filter_countries = set(sys.argv[1:]) if len(sys.argv) > 1 else None

    tasks = []
    pack_data = {}

    for p in packs:
        if p.endswith("index.json"):
            continue
        ct = os.path.basename(p).replace(".json", "")
        if filter_countries and ct not in filter_countries:
            continue
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        pack_data[ct] = (p, d)
        t1_ids = {l["id"] for l in d.get("leagues", []) if l.get("tier") == 1}
        for c in d.get("clubs", []):
            if c.get("leagueId") not in t1_ids:
                continue
            lu = c.get("logoUrl")
            if lu and (lu.startswith("http") or os.path.exists(os.path.join("public", lu.lstrip("/")))):
                continue
            tasks.append((ct, c["id"], c["name"]))

    print(f"Fetching logos for {len(tasks)} Tier 1 clubs across {len(pack_data)} packs...", flush=True)

    found = 0
    failed = 0
    results_by_ct: dict[str, dict[str, str]] = {}

    # Polite concurrency (6 workers) to stay well within Wikimedia rate limits
    with ThreadPoolExecutor(max_workers=6) as ex:
        fut_map = {ex.submit(fetch_club_logo, ct, cid, cname, out_dir): (ct, cid, cname) for ct, cid, cname in tasks}
        done_count = 0
        for fut in as_completed(fut_map):
            ct, cid, cname = fut_map[fut]
            done_count += 1
            try:
                _, _, logo_url, src = fut.result()
            except Exception:
                logo_url, src = None, "error"
            if logo_url:
                found += 1
                results_by_ct.setdefault(ct, {})[cid] = logo_url
            else:
                failed += 1
            if done_count % 25 == 0 or done_count == len(tasks):
                print(f"  Progress: {done_count}/{len(tasks)} | Found: {found} | Missing: {failed}", flush=True)

    # Write updated logoUrls back into pack JSON files
    updated_packs = 0
    for ct, logo_map in results_by_ct.items():
        path, data = pack_data[ct]
        changed = False
        for c in data.get("clubs", []):
            if c["id"] in logo_map:
                c["logoUrl"] = logo_map[c["id"]]
                changed = True
        if changed:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            updated_packs += 1

    print(f"DONE! Downloaded {found} logos, {failed} still missing. Updated {updated_packs} country packs.", flush=True)


if __name__ == "__main__":
    main()
