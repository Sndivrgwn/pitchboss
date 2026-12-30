#!/usr/bin/env python3
"""
Convert all non-WebP images in public/logos/ (including competitions/) to WebP,
remove the old PNG/JPG/JPEG/GIF files, and rewrite all logoUrl references in
public/data/packs/*.json and public/data/database.json.
"""

import glob
import json
import os
import re
from PIL import Image

IMG_EXT_RE = re.compile(r"\.(png|jpe?g|gif)$", re.IGNORECASE)


def convert_all_logos():
    all_files = sorted(glob.glob(os.path.join("public", "logos", "**", "*"), recursive=True))
    converted = 0
    failed = []
    bytes_before = 0
    bytes_after = 0

    for fp in all_files:
        if not os.path.isfile(fp):
            continue
        if not IMG_EXT_RE.search(fp):
            continue

        orig_size = os.path.getsize(fp)
        bytes_before += orig_size
        webp_path = IMG_EXT_RE.sub(".webp", fp)

        try:
            with Image.open(fp) as im:
                im = im.convert("RGBA")
                w, h = im.size
                if max(w, h) > 256:
                    im.thumbnail((256, 256), Image.Resampling.LANCZOS)
                im.save(webp_path, format="WEBP", quality=85, method=6)

            if os.path.exists(webp_path) and os.path.getsize(webp_path) > 0:
                bytes_after += os.path.getsize(webp_path)
                os.remove(fp)
                converted += 1
            else:
                failed.append((fp, "Empty output"))
        except Exception as e:
            failed.append((fp, str(e)))

    print(
        f"Converted {converted} images to WebP. "
        f"Size: {bytes_before / 1024 / 1024:.2f} MB -> {bytes_after / 1024 / 1024:.2f} MB "
        f"(saved {(1 - bytes_after / max(bytes_before, 1)) * 100:.1f}%)"
    )
    if failed:
        print(f"Failed ({len(failed)}):", failed[:10])


def update_json_refs():
    json_files = sorted(glob.glob(os.path.join("public", "data", "packs", "*.json")))
    db_json = os.path.join("public", "data", "database.json")
    if os.path.exists(db_json):
        json_files.append(db_json)

    updated_files = 0
    updated_urls = 0

    for jf in json_files:
        if os.path.basename(jf) == "index.json":
            continue
        with open(jf, encoding="utf-8") as f:
            data = json.load(f)

        changed = False
        for coll in ("leagues", "clubs"):
            for item in data.get(coll, []):
                lu = item.get("logoUrl")
                if isinstance(lu, str) and IMG_EXT_RE.search(lu):
                    new_lu = IMG_EXT_RE.sub(".webp", lu)
                    if os.path.exists(os.path.join("public", new_lu.lstrip("/"))):
                        item["logoUrl"] = new_lu
                        changed = True
                        updated_urls += 1

        if changed:
            with open(jf, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            updated_files += 1

    print(f"Updated {updated_urls} logoUrl fields across {updated_files} JSON files.")


if __name__ == "__main__":
    convert_all_logos()
    update_json_refs()
