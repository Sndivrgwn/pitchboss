#!/usr/bin/env python3
"""
Strict Logo Quality Fixer for PitchBoss.
Targets every Tier 1 club that had:
  - a JPEG file (often a photo of a person/stadium/mine instead of a crest)
  - a non-square aspect ratio (often a 2:1 country flag or banner)
  - a duplicate MD5 hash shared with another club

ONLY accepts logos extracted directly from `{{Infobox football club ... | image = ... }}`
and rejects photos/flags/banners. If no genuine crest exists, deletes the bad file and
removes `logoUrl` so the app cleanly renders the club's colored vector shield.
"""

import glob
import hashlib
import json
import os
import re
import struct
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "PitchBossStrictLogoFixer/1.0 (https://pitchboss.local; contact@pitchboss.local)"
HEADERS = {"User-Agent": UA, "Accept": "application/json"}
IMG_HEADERS = {"User-Agent": UA, "Accept": "image/*,*/*;q=0.8"}

# Exact verified English Wikipedia article titles for known clubs in the suspect list
EXACT_CLUB_WIKI = {
    "al-ahli-sa": "Al-Ahli Saudi FC",
    "al-orobah": "Al-Orobah F.C.",
    "gol-gohar": "Gol Gohar Sirjan F.C.",
    "mes-rafsanjan": "Mes Rafsanjan F.C.",
    "foolad": "Foolad F.C.",
    "prachuap": "PT Prachuap F.C.",
    "bangkok-utd": "Bangkok United F.C.",
    "dibba-hisn": "Dibba Al-Hisn SC",
    "baniyas": "Baniyas Club",
    "bunyodkor": "FC Bunyodkor",
    "sogdiana": "FC Sogdiana Jizzakh",
    "dinamo-samarkand": "FC Dinamo Samarqand",
    "kowloon-city": "Kowloon City District SA",
    "kuching-city": "Kuching City F.C.",
    "bashundhara-kings": "Bashundhara Kings",
    "al-khaldiya": "Al-Khaldiya SC",
    "east-riffa": "East Riffa Club",
    "al-ahli-bhr": "Al-Ahli Club (Manama)",
    "manama-club": "Manama Club",
    "hkfc": "Hong Kong Football Club",
    "rangers-hk": "Hong Kong Rangers FC",
    "nepal-police": "Nepal Police Club",
    "tribhuvan-army": "Tribhuvan Army F.C.",
    "bourj-fc": "Bourj FC",
    "shabab-al-sahel": "Shabab Al-Sahel FC",
    "al-ahli-sanaa": "Al-Ahli Club Sanaa",
    "al-wahda-sanaa": "Al-Wahda Club (Sanaa)",
    "al-yarmuk-sanaa": "Al-Yarmuk Al-Rawda",
    "al-seeb": "Al-Seeb Club",
    "al-shabab-oma": "Al-Shabab SC (Oman)",
    "bahla-club": "Bahla Club",
    "binh-dinh": "Quy Nhon Binh Dinh FC",
    "angkor-tiger": "Angkor Tiger FC",
    "eleven-tiger": "Angkor Tiger FC",  # skip if same
    "prey-veng": "Prey Veng FC",
    "shaheen-asmayee": "Shaheen Asmayee F.C.",
    "toofan-harirod": "Toofan Harirod F.C.",
    "de-maiwind": "De Maiwand Atalan F.C.",
    "kigwancha": "Kigwancha Sports Club",
    "hwaebul": "Hwaebul Sports Club",
    "sonbong": "Sonbong Sports Club",
    "pyongyang-city": "Pyongyang Sports Club",
    "warriors-sg": "Warriors FC",
    "k-electric": "K-Electric F.C.",
    "lalenok-utd": "Lalenok United F.C.",
    "renown-sc": "Renown SC",
    "defenders-fc": "Defenders FC",
    "blue-eagles-sri": "Blue Eagles SC",
    "master-7": "Master 7 FC",
    "namtha-utd": "Namtha United FC",
    "ka-i": "Windsor Arch Ka I",
    "rovers-guam": "Rovers FC (Guam)",
    "guam-shipyard": "Guam Shipyard",
    "wings-fc": "Wings FC",
    "tigers-guam": "Tigers FC (Guam)",
    "tan-holdings": "Tan Holdings FC",
    "rtc-fc": "RTC FC",
}

# Clubs whose logos are already verified good (e.g. PSBS Biak local Indonesia logo, Albirex JP/SG legitimately identical)
KEEP_AS_IS = {"psbs-biak", "albirex-jp", "albirex-sg"}

BAD_FILENAME = re.compile(
    r"(flag_of|super_cup|premier_league|pro_league|kit_|stadium|arena|jersey|map|locator|"
    r"mine|portrait|headshot|manager|coach|captain|trophy|medal|arrow|icon_|symbol_|red_pog|"
    r"panorama|skyline|city|building|ground|pitch)",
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


def img_dims_from_bytes(b: bytes) -> tuple[str | None, int, int]:
    if len(b) < 350:
        return (None, 0, 0)
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", b[16:24])
        return ("png", w, h)
    if b[:3] == b"\xff\xd8\xff":
        i = 2
        while i < len(b) - 9:
            if b[i] != 0xFF:
                break
            m = b[i + 1]
            if m in (0xC0, 0xC1, 0xC2, 0xC3):
                h, w = struct.unpack(">HH", b[i + 5 : i + 9])
                return ("jpg", w, h)
            ln = struct.unpack(">H", b[i + 2 : i + 4])[0]
            i += 2 + ln
        return ("jpg", 0, 0)
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return ("webp", 0, 0)
    return (None, 0, 0)


def img_dims_from_file(fp: str) -> tuple[str | None, int, int]:
    return img_dims_from_bytes(open(fp, "rb").read(65536))


def resolve_file_url(lang: str, fname: str) -> str | None:
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote('File:' + fname)}&prop=imageinfo"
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


def strict_infobox_club_logo(lang: str, title: str) -> tuple[str | None, str | None]:
    """
    ONLY extracts `| image = ...` from inside `{{Infobox football club ... }}`.
    Returns (img_url, filename) or (None, None).
    """
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query"
        f"&titles={urllib.parse.quote(title)}&redirects=1"
        "&prop=revisions&rvprop=content&rvsection=0&format=json"
    )
    data = fetch_json(url)
    if not data:
        return (None, None)
    for pid, p in data.get("query", {}).get("pages", {}).items():
        if str(pid) == "-1":
            continue
        revs = p.get("revisions")
        if not revs:
            continue
        txt = revs[0].get("*", "")
        # STRICT: must literally be an Infobox football club!
        ib_match = re.search(r"\{\{\s*Infobox\s+football\s+club\b(.*)", txt, re.I | re.S)
        if not ib_match:
            continue
        ib_body = ib_match.group(1)
        m = re.search(r"\|\s*image\s*=\s*([^\n\r\}]+)", ib_body, re.I)
        if not m:
            continue
        raw_val = re.sub(r"<!--.*?-->", "", m.group(1), flags=re.S)
        ml = re.search(r"\[\[(?:File|Image):([^|\]]+)", raw_val, re.I)
        fname = ml.group(1) if ml else re.sub(r"^(?:File|Image)\s*:\s*", "", raw_val, flags=re.I).split("|")[0]
        fname = fname.replace("[[", "").replace("]]", "").strip()
        if not fname or not re.search(r"\.(png|svg|jpg|jpeg|webp)$", fname, re.I):
            continue
        if BAD_FILENAME.search(fname):
            continue
        u = resolve_file_url(lang, fname)
        if u:
            return (u, fname)
    return (None, None)


def main():
    out_dir = os.path.join("public", "logos")

    # 1. Identify all duplicate MD5 hashes first
    hashes: dict[str, list[str]] = {}
    for fp in sorted(glob.glob(os.path.join(out_dir, "*"))):
        if os.path.isdir(fp):
            continue
        h = hashlib.md5(open(fp, "rb").read()).hexdigest()
        hashes.setdefault(h, []).append(os.path.basename(fp))
    dup_files = {fn for group in hashes.values() if len(group) > 1 for fn in group}

    # 2. Scan all Tier 1 clubs for suspect logos (JPG, bad aspect ratio, or duplicate hash)
    pack_data = {}
    suspects = []
    for p in sorted(glob.glob(os.path.join("public", "data", "packs", "*.json"))):
        if p.endswith("index.json"):
            continue
        ct = os.path.basename(p).replace(".json", "")
        d = json.load(open(p, encoding="utf-8"))
        pack_data[ct] = (p, d)
        t1 = {l["id"] for l in d.get("leagues", []) if l.get("tier") == 1}
        for c in d.get("clubs", []):
            if c.get("leagueId") not in t1:
                continue
            cid = c["id"]
            if cid in KEEP_AS_IS:
                continue
            lu = c.get("logoUrl")
            if not lu:
                continue
            fp = os.path.join("public", lu.lstrip("/"))
            if not os.path.exists(fp):
                continue
            fmt, w, h = img_dims_from_file(fp)
            ratio = (w / h) if h > 0 else 1.0
            bn = os.path.basename(fp)
            is_bad_ratio = w > 0 and h > 0 and (ratio > 1.55 or ratio < 0.55)
            is_dup = bn in dup_files
            is_jpg = fmt == "jpg"
            if is_jpg or is_bad_ratio or is_dup:
                reason = []
                if is_jpg:
                    reason.append("jpg")
                if is_bad_ratio:
                    reason.append(f"ratio={ratio:.2f}")
                if is_dup:
                    reason.append("dup")
                suspects.append((ct, cid, c["name"], fp, ",".join(reason)))

    print(f"Auditing & fixing {len(suspects)} suspect Tier 1 club logos...", flush=True)

    fixed = 0
    removed = 0
    kept_valid = 0
    changed_packs = set()

    for idx, (ct, cid, cname, old_fp, reason) in enumerate(suspects, 1):
        title = EXACT_CLUB_WIKI.get(cid)
        img_url, fname = (None, None)
        if title:
            img_url, fname = strict_infobox_club_logo("en", title)
        if not img_url:
            # Try direct search for `<club name> F.C.`
            q = urllib.parse.quote(f"{cname} football club")
            sd = fetch_json(
                f"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={q}&srlimit=3&format=json"
            )
            for hit in (sd or {}).get("query", {}).get("search", []):
                img_url, fname = strict_infobox_club_logo("en", hit["title"])
                if img_url:
                    break

        if img_url:
            time.sleep(0.3)
            b = http_get(img_url, IMG_HEADERS, retries=4, timeout=18)
            fmt, w, h = img_dims_from_bytes(b) if b else (None, 0, 0)
            ratio = (w / h) if h > 0 else 1.0
            # Accept if valid image and reasonable crest aspect ratio (0.55..1.85)
            if b and fmt and (w == 0 or (0.55 <= ratio <= 1.85)):
                # Remove old file if extension changed
                new_fp = os.path.join(out_dir, f"{cid}.{fmt}")
                if os.path.exists(old_fp) and os.path.abspath(old_fp) != os.path.abspath(new_fp):
                    os.remove(old_fp)
                with open(new_fp, "wb") as f:
                    f.write(b)
                for c in pack_data[ct][1]["clubs"]:
                    if c["id"] == cid:
                        c["logoUrl"] = f"/logos/{cid}.{fmt}"
                changed_packs.add(ct)
                fixed += 1
                print(f"  [{idx}/{len(suspects)}] FIXED   {ct}/{cid} ({reason}) -> {fname} ({fmt} {w}x{h})", flush=True)
                continue

        # No valid Infobox football club logo found!
        # If it was a bad ratio (2:1 flag) or dup or wide JPG photo, REMOVE it cleanly!
        fmt_old, w_old, h_old = img_dims_from_file(old_fp)
        ratio_old = (w_old / h_old) if h_old > 0 else 1.0
        # Keep square JPG only if it wasn't a dup AND wasn't explicitly known bad
        if "dup" not in reason and "ratio" not in reason and 0.8 <= ratio_old <= 1.25 and cid not in ("al-ahli-sa", "prachuap"):
            kept_valid += 1
            print(f"  [{idx}/{len(suspects)}] KEPT    {ct}/{cid} ({reason}, square {w_old}x{h_old})", flush=True)
        else:
            if os.path.exists(old_fp):
                os.remove(old_fp)
            for c in pack_data[ct][1]["clubs"]:
                if c["id"] == cid and "logoUrl" in c:
                    del c["logoUrl"]
            changed_packs.add(ct)
            removed += 1
            print(f"  [{idx}/{len(suspects)}] REMOVED {ct}/{cid} ({reason}) -> fallback to ClubBadge", flush=True)

    # Save modified packs safely
    for ct in changed_packs:
        path, data = pack_data[ct]
        for attempt in range(5):
            try:
                with open(path, "w", encoding="utf-8") as f:
                    json.dump(data, f, ensure_ascii=False, indent=2)
                break
            except OSError:
                time.sleep(0.5)

    print(
        f"STRICT FIX DONE! Fixed: {fixed} | Removed bad/fake: {removed} | Kept valid square: {kept_valid} | Updated {len(changed_packs)} packs.",
        flush=True,
    )


if __name__ == "__main__":
    main()
