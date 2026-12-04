#!/usr/bin/env python3
"""Normalize accepted chat weapon art to the Equipment 2.0 shipping contract.

This is a deterministic packaging pass: it preserves the accepted artwork,
crops only transparent padding, scales it into the canonical slot span and
encodes a visually guarded 192px WebP with the shared optimizer.
"""
from __future__ import annotations

import argparse
import importlib.util
from pathlib import Path
import tempfile


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_FOLDER = ROOT / "apps/mobile/assets/equipment-2-0/weapons-chat"
OFFHAND_TOKENS = (
    "AEGIS",
    "BUCKLER",
    "CHARM",
    "FOCUS",
    "LENS",
    "QUIVER",
    "RELIC",
    "SHIELD",
    "TOTEM",
)


def load_packer():
    path = ROOT / "tools/pack-equipment-v2-atlas.py"
    spec = importlib.util.spec_from_file_location("equipment_v2_packer", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"cannot_load_packer:{path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def slot_for(stem: str) -> str:
    return "offhand" if any(token in stem for token in OFFHAND_TOKENS) else "weapon"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--quality", type=int, default=80)
    args = parser.parse_args()

    packer = load_packer()
    files = sorted(args.folder.glob("*.webp"))
    if not files:
        raise SystemExit(f"no_weapon_assets:{args.folder}")

    reports = []
    with tempfile.TemporaryDirectory(prefix="veldryn-weapon-normalize-") as temp:
        temp_dir = Path(temp)
        for source in files:
            slot = slot_for(source.stem)
            art = packer.normalize(source, slot)
            target = temp_dir / source.name
            report = packer.export(art, target, args.quality)
            reports.append((source, target, slot, report))

        # Replace only after every source has normalized successfully.
        for source, target, _, _ in reports:
            source.write_bytes(target.read_bytes())

    above_target = [source.name for source, _, _, report in reports if report["above_target"]]
    total_bytes = sum(report["output_bytes"] for _, _, _, report in reports)
    print(
        f"Normalized {len(reports)} weapon icons to 192x192; "
        f"{total_bytes} bytes total; {len(above_target)} above 32 KiB."
    )
    if above_target:
        print("Above target: " + ", ".join(above_target))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
