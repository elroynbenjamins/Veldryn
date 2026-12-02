#!/usr/bin/env python3
"""Read-only runtime profile artwork regression. Requires Pillow."""
import hashlib
import importlib.util
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / "apps/mobile"
NORMALIZED = MOBILE / "assets/profile-icons-normalized-v1"
SPEC = importlib.util.spec_from_file_location("review", ROOT / "tools/review-profile-icon-catalogue.py")
review = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(review)

def require(condition, message):
    if not condition:
        raise ValueError(message)

def main():
    report = json.loads((ROOT / "docs/profile-icon-normalization-v1.json").read_text())
    recorded = {row["id"]: row for row in report["icons"]}
    baseline = set(recorded)
    require(len(recorded) == len(report["icons"]), "Duplicate report IDs")
    require(len(baseline) == report["count"] == 49, "Unexpected migration baseline")
    rows = review.inventory()
    ids = {icon_id for icon_id, _, _ in rows}
    require(baseline <= ids, "A previously registered icon disappeared")
    cells = set()
    for icon_id, path, cell in rows:
        require(path.parent == NORMALIZED, f"{icon_id}: use normalized runtime artwork")
        require(icon_id in recorded, f"{icon_id}: missing artwork provenance")
        row = recorded[icon_id]
        require(path.name == row["runtime_asset"], f"{icon_id}: incorrect runtime mapping")
        require(hashlib.sha256(path.read_bytes()).hexdigest() == row["runtime_asset_sha256"],
                f"{icon_id}: runtime artwork hash mismatch")
        original_path = ROOT / row["original_source"]
        require(hashlib.sha256(original_path.read_bytes()).hexdigest() == row["original_source_sha256"],
                f"{icon_id}: original source hash mismatch")
        require(row["atlas_cell"] == (list(cell) if cell is not None else None),
                f"{icon_id}: atlas identity changed")
        with Image.open(path) as raw:
            require(raw.format == "WEBP", f"{icon_id}: expected WebP")
            require("A" in raw.getbands(), f"{icon_id}: no true alpha channel")
            require(raw.size == ((2048,1024) if cell is not None else (512,512)),
                    f"{icon_id}: invalid stored dimensions {raw.size}")
        if cell is not None:
            require(cell not in cells, f"{icon_id}: duplicate atlas cell")
            cells.add(cell)
        icon = review.open_source(path,cell)
        alpha = icon.getchannel("A")
        bbox = alpha.point(lambda value: 255 if value >= 16 else 0).getbbox()
        require(bbox is not None, f"{icon_id}: empty icon")
        require(list(bbox) == row["normalized_bounds"], f"{icon_id}: report bounds differ from runtime")
        l,t,r,b = bbox
        span=max(r-l,b-t)
        require(461 <= span <= 476, f"{icon_id}: visible span {span}/512, expected about 92%")
        require(min(l,t,512-r,512-b) >= 14, f"{icon_id}: inadequate edge clearance")
        require(abs(l-(512-r))<=8 and abs(t-(512-b))<=8, f"{icon_id}: off-center artwork")
        require(alpha.histogram()[0] >= 512*512*0.08, f"{icon_id}: excessive opaque background")
    require(cells == {(x,y) for x in range(4) for y in range(2)}, "Incomplete standard portrait atlas")
    social = (MOBILE / "src/components/SocialIdentity.tsx").read_text()
    require("COMPACT_PORTRAIT_SCALE" not in social and "artworkScale" not in social,
            "Do not double-scale normalized icons")
    print(f"PASS: {len(rows)} registered runtime profile icons; transparent, centered, normalized framing; complete atlas.")
    print("Optical face size, source resolution and native layout still require visual review.")

if __name__ == "__main__":
    main()
