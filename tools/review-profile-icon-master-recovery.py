#!/usr/bin/env python3
"""Read-only comparison of recovered profile masters; never writes runtime assets."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / "apps/mobile"
SPEC = importlib.util.spec_from_file_location("normalization", ROOT / "tools/normalize-profile-icons-runtime-v1.py")
normalization = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(normalization)

# Explicit provenance from the Guild Token Shop source art README. Never infer
# identity from a filename or substitute a different reward's artwork.
MASTERS = {
    "guild:stormwatch-crest": MOBILE / "art-review/guild-token-shop-v1/guild-stormwatch-crest-source.png",
}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    output = parser.parse_args().out.resolve()
    if output == MOBILE or MOBILE in output.parents:
        raise ValueError("Review output must not overwrite shipping assets")
    output.mkdir(parents=True, exist_ok=True)
    report = json.loads(normalization.REPORT.read_text())
    rows = {r["id"]: r for r in report["icons"]}
    results, sheets = [], []
    for icon_id, path in MASTERS.items():
        row = rows[icon_id]
        with Image.open(path) as raw:
            has_alpha = "A" in raw.getbands() or "transparency" in raw.info
            master = raw.convert("RGBA")
        clear_fraction = master.getchannel("A").histogram()[0] / (master.width * master.height)
        record = {"id": icon_id, "master": str(path.relative_to(ROOT)),
                  "master_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                  "master_pixels": list(master.size), "source_has_alpha": has_alpha,
                  "clear_fraction": round(clear_fraction, 4), "review_only": True}
        before = normalization.review.open_source(normalization.OUT / row["runtime_asset"], None)
        if min(master.size) < 512 or not has_alpha or clear_fraction < .08:
            record["status"] = "manual-matting-or-master-recovery-required"
            master.thumbnail((512, 512), Image.Resampling.LANCZOS)
            master.save(output / "stormwatch-master-preview.png")
            sheets.append((icon_id, before, master))
        else:
            candidate, _, bbox = normalization.fit(master)
            name = row["runtime_asset"]
            normalization.save(candidate, output / name)
            record.update(status="candidate-awaiting-visual-approval",
                          candidate=name, candidate_sha256=hashlib.sha256((output / name).read_bytes()).hexdigest(),
                          candidate_bounds=list(bbox))
            sheets.append((icon_id, before, candidate))
        results.append(record)
    for size in (32, 96, 160):
        normalization.review.contact_sheet(sheets, output / f"master-comparison-{size}px.png", size)
    (output / "master-recovery.json").write_text(json.dumps(results, indent=2) + "\n")
    print(json.dumps(results, indent=2))

if __name__ == "__main__":
    main()
