#!/usr/bin/env python3
"""
Fetches official logos for all 61 domestic leagues + 3 AFC continental competitions
(ACLE, ACL2, ACGL) from Wikipedia / Wikidata / Commons.
Saves to public/logos/competitions/<id>.<ext> and updates logoUrl in public/data/packs/*.json.
"""

import glob
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "PitchBossCompLogoBot/1.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

EXACT_TITLES = {
    # AFC Continental
    "acle": "AFC Champions League Elite",
    "acl2": "AFC Champions League Two",
    "acgl": "AFC Challenge League",
    # Domestic Leagues (exact Wikipedia titles)
    "afg-liga-1": "Afghanistan Champions League",
    "aus-liga-1": "A-League Men",
    "ban-liga-1": "Bangladesh Premier League (football)",
    "bhr-liga-1": "Bahraini Premier League",
    "bhu-liga-1": "Bhutan Premier League",
    "bru-liga-1": "Brunei Super League",
    "cam-liga-1": "Cambodian Premier League",
    "chn-liga-1": "Chinese Super League",
    "chn-liga-2": "China League One",
    "gum-liga-1": "Guam Soccer League",
    "hkg-liga-1": "Hong Kong Premier League",
    "hkg-liga-2": "Hong Kong First Division League",
    "idn-liga-1": "Liga 1 (Indonesia)",
    "idn-liga-2": "Liga 2 (Indonesia)",
    "ind-liga-1": "Indian Super League",
    "ind-liga-2": "I-League",
    "irn-liga-1": "Persian Gulf Pro League",
    "irn-liga-2": "Azadegan League",
    "irq-liga-1": "Iraq Stars League",
    "jor-liga-1": "Jordanian Pro League",
    "jpn-liga-1": "J1 League",
    "jpn-liga-2": "J2 League",
    "kgz-liga-1": "Kyrgyz Premier League",
    "kor-liga-1": "K League 1",
    "kor-liga-2": "K League 2",
    "kuw-liga-1": "Kuwait Premier League",
    "lao-liga-1": "Lao League 1",
    "lbn-liga-1": "Lebanese Premier League",
    "mac-liga-1": "Liga de Elite",
    "mas-liga-1": "Malaysia Super League",
    "mas-liga-2": "Malaysia A1 Semi-Pro League",
    "mdv-liga-1": "Dhivehi Premier League",
    "mng-liga-1": "Mongolian Premier League",
    "mya-liga-1": "Myanmar National League",
    "nep-liga-1": "Martyr's Memorial A-Division League",
    "nmi-liga-1": "Marianas Soccer League",
    "oma-liga-1": "Oman Professional League",
    "pak-liga-1": "Pakistan Premier League",
    "phi-liga-1": "Philippines Football League",
    "ple-liga-1": "West Bank Premier League",
    "prk-liga-1": "DPR Korea Premier Football League",
    "qat-liga-1": "Qatar Stars League",
    "qat-liga-2": "Qatari Second Division",
    "sau-liga-1": "Saudi Pro League",
    "sau-liga-2": "Saudi First Division League",
    "sgp-liga-1": "Singapore Premier League",
    "sgp-liga-2": "Singapore Football League",
    "sri-liga-1": "Super League (Sri Lanka)",
    "syr-liga-1": "Syrian Premier League",
    "tha-liga-1": "Thai League 1",
    "tha-liga-2": "Thai League 2",
    "tjk-liga-1": "Tajikistan Higher League",
    "tkm-liga-1": "Ýokary Liga",
    "tls-liga-1": "Liga Futebol Timor-Leste",
    "tpe-liga-1": "Taiwan Football Premier League",
    "uae-liga-1": "UAE Pro League",
    "uae-liga-2": "UAE First Division League",
    "uzb-liga-1": "Uzbekistan Super League",
    "vie-liga-1": "V.League 1",
    "vie-liga-2": "V.League 2",
    "yem-liga-1": "Yemeni League",
}

BAD_IMG = re.compile(
    r"(flag_of|kit_|stadium|arena|jersey|map|locator|silhouette|placeholder|no_image|"
    r"soccer_ball|football_pictogram|commons-logo|wiki|ambox|question_book|portrait|"
    r"headshot|manager|coach|captain|medal|arrow|icon_|symbol_|red_pog|increase|decrease)",
    re.I,
)


def http_get(url: str, headers: dict, retries: int = 4, timeout: int = 16) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 502):
                time.sleep(2.2 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(1.0 * (attempt + 1))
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


def resolve_file_url(lang: str, file_title: str) -> str | None:
    if not file_title.lower().startswith("file:"):
        file_title = f"File:{file_title}"
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(file_title)}&prop=imageinfo"
        "&iiprop=url|mime&iiurlwidth=256&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    for p in data.get("query", {}).get("pages", {}).values():
        infos = p.get("imageinfo")
        if infos:
            return infos[0].get("thumburl") or infos[0].get("url")
    return None


def extract_logo(lang: str, title: str) -> str | None:
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&redirects=1"
        "&prop=revisions|images&rvprop=content&rvsection=0&imlimit=25&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    for pid, p in data.get("query", {}).get("pages", {}).items():
        if str(pid) == "-1":
            continue
        revs = p.get("revisions")
        if revs:
            txt = revs[0].get("*", "")
            m = re.search(r"\|\s*(?:logo|image)\s*=\s*([^\n\r\}]+)", txt, re.I)
            if m:
                s = re.sub(r"<!--.*?-->", "", m.group(1), flags=re.S)
                ml = re.search(r"\[\[(?:File|Image):([^|\]]+)", s, re.I)
                fn = ml.group(1) if ml else re.sub(r"^(?:File|Image)\s*:\s*", "", s, flags=re.I).split("|")[0]
                fn = fn.replace("[[", "").replace("]]", "").strip()
                if fn and re.search(r"\.(png|svg|jpg|jpeg|webp|gif)$", fn, re.I) and not BAD_IMG.search(fn):
                    u = resolve_file_url(lang, fn)
                    if u:
                        return u
        # Fallback: scan page images for logo/league/emblem
        cands = []
        for im in p.get("images", []):
            ft = im.get("title", "")
            if BAD_IMG.search(ft):
                continue
            if not re.search(r"\.(png|svg|jpg|jpeg|webp)$", ft, re.I):
                continue
            fl = ft.lower()
            score = (10 if any(k in fl for k in ("logo", "league", "liga", "afc", "crest", "emblem")) else 0) + (
                4 if fl.endswith((".svg", ".png")) else 0
            )
            if score > 0:
                cands.append((score, ft))
        cands.sort(key=lambda x: x[0], reverse=True)
        if cands:
            u = resolve_file_url(lang, cands[0][1])
            if u:
                return u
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


def main():
    out_dir = os.path.join("public", "logos", "competitions")
    os.makedirs(out_dir, exist_ok=True)

    logo_urls: dict[str, str] = {}
    found = 0
    missing = []

    items = list(EXACT_TITLES.items())
    print(f"Fetching logos for {len(items)} competitions (61 leagues + 3 AFC)...", flush=True)

    for idx, (cid, title) in enumerate(items, 1):
        img_url = extract_logo("en", title)
        if img_url:
            time.sleep(0.3)
            b = http_get(img_url, IMG_HEADERS, retries=4, timeout=18)
            ext = detect_ext(b) if b else None
            if b and ext:
                out_path = os.path.join(out_dir, f"{cid}.{ext}")
                with open(out_path, "wb") as f:
                    f.write(b)
                logo_urls[cid] = f"/logos/competitions/{cid}.{ext}"
                found += 1
                print(f"  [{idx}/{len(items)}] OK  {cid} ({ext})", flush=True)
                continue
        missing.append((cid, title))
        print(f"  [{idx}/{len(items)}] --  {cid} ({title})", flush=True)

    # Update league logoUrl in all country packs
    updated_packs = 0
    for p in sorted(glob.glob(os.path.join("public", "data", "packs", "*.json"))):
        if p.endswith("index.json"):
            continue
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        changed = False
        for lg in d.get("leagues", []):
            if lg["id"] in logo_urls:
                lg["logoUrl"] = logo_urls[lg["id"]]
                changed = True
        if changed:
            with open(p, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False, indent=2)
            updated_packs += 1

    print(f"DONE! Downloaded {found}/{len(items)} competition logos. Updated {updated_packs} packs.", flush=True)
    if missing:
        print("Missing:", missing, flush=True)


if __name__ == "__main__":
    main()
