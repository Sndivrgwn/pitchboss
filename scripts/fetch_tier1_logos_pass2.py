#!/usr/bin/env python3
"""
Pass 2 targeted logo fetcher for remaining Tier 1 clubs without logos.
Uses:
  1. Exact Wikipedia title overrides & multi-query search
  2. Full Wikipedia prop=images + prop=pageimages + infobox wikitext
  3. Wikidata P154 (logo) / P94 (coat of arms)
  4. Wikimedia Commons search
  5. Polite rate-limited downloads with retry on 429
"""

import glob
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "PitchBossLogoBot/1.1 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

# Exact English Wikipedia article titles for clubs with tricky/ambiguous names
EXACT_WIKI_TITLES = {
    "shaheen-asmayee": "Shaheen Asmayee F.C.",
    "toofan-harirod": "Toofan Harirod F.C.",
    "simorgh-alborz": "Simorgh Alborz F.C.",
    "de-maiwind": "De Maiwand Atalan F.C.",
    "rtc-fc": "RTC FC",
    "bff-academy": "BFF Academy U-19",
    "kota-ranger": "Kota Ranger FC",
    "ms-abdb": "MS ABDB",
    "ms-ppdb": "MS PPDB",
    "nagaworld": "NagaWorld FC",
    "angkor-tiger": "Angkor Tiger FC",
    "tiffy-army": "Tiffy Army FC",
    "kirivong": "Kirivong Sok Sen Chey F.C.",
    "prey-veng": "Prey Veng FC",
    "north-district": "North District FC",
    "hyderabad-fc": "Hyderabad FC",
    "nagoya": "Nagoya Grampus",
    "tokyo-verdy": "Tokyo Verdy",
    "avispa": "Avispa Fukuoka",
    "kyoto-sanga": "Kyoto Sanga F.C.",
    "neftchi-kochkor": "FC Neftchi Kochkor-Ata",
    "alga-bishkek": "FC Alga Bishkek",
    "ilbirs-bishkek": "Ilbirs Bishkek FC",
    "al-tadhamon": "Al-Tadamon SC (Kuwait)",
    "master-7": "Master 7 FC",
    "viengchanh": "Viengchanh FC",
    "al-ahed": "Al Ahed FC",
    "racing-beirut": "Racing Beirut",
    "lun-lok": "Lun Lok",
    "pdrm": "PDRM FC",
    "erchim-fc": "Khaan Khuns-Erchim FC",
    "tuv-azarganuud": "Tuv Azarganuud FC",
    "bch-lions": "BCH Lions",
    "yadanarbon": "Yadanarbon F.C.",
    "ispe-fc": "ISPE F.C.",
    "jawalakhel": "Jawalakhel YC",
    "sankata-club": "Sankata Boys S.C.",
    "mp-united": "MP United F.C.",
    "paire-fc": "Paire Football Club",
    "kano-fc": "Kanoa F.C.",
    "matansa-fc": "Matansa F.C.",
    "al-rustaq": "Al-Rustaq Club",
    "taraji-wadi-al-nes": "Taraji Wadi Al-Nes",
    "islami-qalqilya": "Islami Qalqilya",
    "ryomyong": "Ryomyong Sports Club",
    "amrokkang": "Amrokkang Sports Club",
    "kigwancha": "Kigwancha Sports Club",
    "hwaebul": "Hwaebul Sports Club",
    "sonbong": "Sonbong Sports Club",
    "al-shahania": "Al-Shahania SC",
    "al-ittihad": "Al-Ittihad Club (Jeddah)",
    "al-ettifaq": "Al-Ettifaq FC",
    "al-fayha": "Al-Fayha FC",
    "renown-sc": "Renown SC",
    "port-fc": "Port F.C.",
    "ratchaburi": "Ratchaburi F.C.",
    "lamphun": "Lamphun Warriors F.C.",
    "ravshan-kulob": "Ravshan Kulob",
    "khujand": "FK Khujand",
    "regar-tadaz": "Regar-TadAZ Tursunzoda",
    "khatlon": "FK Khatlon",
    "hosilot": "Hosiloti Farkhor",
    "assalam-fc": "Assalam FC",
    "taipower": "Taiwan Power Company F.C.",
    "ac-taipei": "AC Taipei",
    "leopard-cat": "Tatung F.C.",
    "taipei-vikings": "Taipei Vikings",
    "ming-chuan": "Ming Chuan University F.C.",
    "al-urooba": "Al Urooba Club",
    "okmk": "FC AGMK",
    "neftchi-fergana": "FC Neftchi Fergana",
    "sogdiana": "FC Sogdiana Jizzakh",
    "lokomotiv-tashkent": "PFC Lokomotiv Tashkent",
    "hai-phong": "Hải Phòng FC",
    "shabab-al-jeel": "Shabab Al-Jeel",
}

COUNTRY_NAMES = {
    "afg": "Afghanistan", "bhu": "Bhutan", "bru": "Brunei", "cam": "Cambodia",
    "gum": "Guam", "hkg": "Hong Kong", "ind": "India", "jpn": "Japan",
    "kgz": "Kyrgyzstan", "kuw": "Kuwait", "lao": "Laos", "lbn": "Lebanon",
    "mac": "Macau", "mas": "Malaysia", "mng": "Mongolia", "mya": "Myanmar",
    "nep": "Nepal", "nmi": "Northern Mariana Islands", "oma": "Oman",
    "ple": "Palestine", "prk": "North Korea", "qat": "Qatar", "sau": "Saudi Arabia",
    "sri": "Sri Lanka", "tha": "Thailand", "tjk": "Tajikistan", "tls": "Timor-Leste",
    "tpe": "Taiwan", "uae": "United Arab Emirates", "uzb": "Uzbekistan",
    "vie": "Vietnam", "yem": "Yemen",
}

BAD_IMG = re.compile(
    r"(flag_of|kit_|stadium|arena|jersey|map|locator|silhouette|placeholder|no_image|"
    r"soccer_ball|football_pictogram|commons-logo|wiki|ambox|question_book|portrait|"
    r"headshot|manager|coach|captain|trophy|cup_icon|medal|arrow|icon_|symbol_|red_pog|"
    r"increase|decrease|steady|yellow_card|red_card|subon|suboff|goal|penmiss)",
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
                time.sleep(2.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(1.2 * (attempt + 1))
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


def extract_logo_from_page(lang: str, title: str) -> str | None:
    # 1. Try pageimages + images + wikitext in one call!
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&redirects=1"
        "&prop=revisions|pageimages|images&rvprop=content&rvsection=0"
        "&pithumbsize=256&imlimit=25&format=json"
    )
    data = fetch_json(url)
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for pid, p in pages.items():
        if str(pid) == "-1":
            continue
        # A. Infobox wikitext
        revs = p.get("revisions")
        if revs:
            txt = revs[0].get("*", "")
            for pat in (
                r"\|\s*(?:image|logo|crest|badge|club_logo)\s*=\s*([^\n\r\}]+)",
            ):
                m = re.search(pat, txt, re.I)
                if m:
                    s = re.sub(r"<!--.*?-->", "", m.group(1), flags=re.S)
                    m_link = re.search(r"\[\[(?:File|Image):([^|\]]+)", s, re.I)
                    fname = m_link.group(1) if m_link else re.sub(r"^(?:File|Image)\s*:\s*", "", s, flags=re.I).split("|")[0]
                    fname = fname.replace("[[", "").replace("]]", "").strip()
                    if fname and re.search(r"\.(png|svg|jpg|jpeg|webp|gif)$", fname, re.I) and not BAD_IMG.search(fname):
                        u = resolve_file_url(lang, fname)
                        if u:
                            return u
        # B. Scan prop=images for logo/crest/badge/clubname filenames
        imgs = p.get("images", [])
        logo_cands = []
        for im in imgs:
            ft = im.get("title", "")
            if BAD_IMG.search(ft):
                continue
            if not re.search(r"\.(png|svg|jpg|jpeg|webp)$", ft, re.I):
                continue
            fl = ft.lower()
            score = 0
            if any(k in fl for k in ("logo", "crest", "badge", "emblem", "seal", "fc", "sc")):
                score += 10
            if fl.endswith(".svg") or fl.endswith(".png"):
                score += 4
            if score > 0:
                logo_cands.append((score, ft))
        logo_cands.sort(key=lambda x: x[0], reverse=True)
        if logo_cands:
            u = resolve_file_url(lang, logo_cands[0][1])
            if u:
                return u
        # C. Fallback to pageimages thumbnail if non-bad
        thumb = p.get("thumbnail", {}).get("source")
        if thumb and not BAD_IMG.search(thumb):
            return thumb
    return None


def search_wikidata_logo(club_name: str, country_name: str) -> str | None:
    for q in (f"{club_name} {country_name}", club_name):
        url = (
            "https://www.wikidata.org/w/api.php?action=wbsearchentities"
            f"&search={urllib.parse.quote(q)}&language=en&limit=4&format=json"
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
            for prop in ("P154", "P94", "P18"):
                if prop in claims:
                    val = claims[prop][0].get("mainsnak", {}).get("datavalue", {}).get("value")
                    if isinstance(val, str) and not BAD_IMG.search(val):
                        u = resolve_file_url("en", val)
                        if u:
                            return u
            # Also try sitelinks on other wikis!
            sitelinks = e.get("sitelinks", {})
            for sk in ("enwiki", "arwiki", "fawiki", "jawiki", "kowiki", "zhwiki", "thwiki", "viwiki", "ruwiki", "frwiki", "dewiki", "eswiki"):
                if sk in sitelinks:
                    lang = sk.replace("wiki", "")
                    u = extract_logo_from_page(lang, sitelinks[sk]["title"])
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
    out_dir = os.path.join("public", "logos")
    packs = sorted(glob.glob(os.path.join("public", "data", "packs", "*.json")))

    pack_data = {}
    missing = []
    for p in packs:
        if p.endswith("index.json"):
            continue
        ct = os.path.basename(p).replace(".json", "")
        with open(p, encoding="utf-8") as f:
            d = json.load(f)
        pack_data[ct] = (p, d)
        t1 = {l["id"] for l in d.get("leagues", []) if l.get("tier") == 1}
        for c in d.get("clubs", []):
            if c.get("leagueId") not in t1:
                continue
            lu = c.get("logoUrl")
            if lu and os.path.exists(os.path.join("public", lu.lstrip("/"))):
                continue
            missing.append((ct, c["id"], c["name"]))

    print(f"Pass 2: Fetching logos for {len(missing)} remaining Tier 1 clubs...", flush=True)
    found = 0
    still_missing = []
    results_by_ct: dict[str, dict[str, str]] = {}

    for idx, (ct, cid, cname) in enumerate(missing, 1):
        country_name = COUNTRY_NAMES.get(ct, "")
        img_url = None

        # 1. Exact Wikipedia title override
        exact = EXACT_WIKI_TITLES.get(cid)
        if exact:
            img_url = extract_logo_from_page("en", exact)

        # 2. Wikidata P154 / sitelinks
        if not img_url:
            img_url = search_wikidata_logo(cname, country_name)

        if img_url:
            time.sleep(0.35)
            img_bytes = http_get(img_url, IMG_HEADERS, retries=4, timeout=18)
            ext = detect_ext(img_bytes) if img_bytes else None
            if img_bytes and ext:
                out_path = os.path.join(out_dir, f"{cid}.{ext}")
                with open(out_path, "wb") as f:
                    f.write(img_bytes)
                results_by_ct.setdefault(ct, {})[cid] = f"/logos/{cid}.{ext}"
                found += 1
                print(f"  [{idx}/{len(missing)}] OK  {ct}/{cid} ({ext})", flush=True)
                continue

        still_missing.append((ct, cid, cname))
        print(f"  [{idx}/{len(missing)}] --  {ct}/{cid} ({cname})", flush=True)

    # Save updated packs
    for ct, logo_map in results_by_ct.items():
        path, data = pack_data[ct]
        for c in data.get("clubs", []):
            if c["id"] in logo_map:
                c["logoUrl"] = logo_map[c["id"]]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"PASS 2 DONE! Newly downloaded: {found}, Still missing: {len(still_missing)}", flush=True)


if __name__ == "__main__":
    main()
