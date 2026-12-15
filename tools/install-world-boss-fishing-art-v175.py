#!/usr/bin/env python3
"""Install the exact V175 Rimebound Angler handoff. Dry-run by default.
No network, no CI, no git mutation, no arbitrary manifest paths.
"""
import argparse
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = Path("apps/mobile/assets/equipment-v2/icons")
REGISTRY = ROOT / "apps/mobile/src/theme/equipment-v2-runtime-art.generated.ts"
PREFIX = "EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_"
HASHES = {
    "HELMET": "5e321c1f4278c31244f1f7bb16364dbb4ed521e545e5bc51c91c5502422e71e1",
    "CHEST": "290d29803007d520db161db7e99d34e39ebe6b9ed77a5bb4ccb257873a23c0b1",
    "GLOVES": "9a025eb50fe81e19cbe59645615920c24bda828ee2f1eddffeeab1e1db288229",
    "LEGS": "90a728d8db2956762974451e8921a0e9866455f6777c654410cf2909f9029a45",
    "BOOTS": "e6ce5e7d1b9c6bbdbedae47af5b1d5d0268315c1ad9af7c1b117a16e655f4c84",
    "WEAPON": "ccec03db81f640374b3aac9c910dcc08bc0eafc145bccdd7fee54b3febc80255",
    "OFFHAND": "c11c97724f11e8bb99dd4d5910cc6b09b2e036e35d5e85e08d8fc1f1b094f8d6",
    "CAPE": "c5ef1c6eadf5def19216fe48e90fe99c7af361038c31cd033ed19817ca4a2a10",
    "AMULET": "d700d668f285e5bbe274829c620c0f45b75ef7785e5c7b79a7612e21cf14b9cb",
    "RING": "c28edcb9c920ce0599b6ee4974c62005d2e8f8dd6850f84362fbb4e3f207dcad",
}
ANCHOR = "  EQ2_WORLDBOSS_MINING_SUNFORGED_PROSPECTOR_AMULET:"

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("unpacked_directory", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    source = args.unpacked_directory.resolve()
    text = REGISTRY.read_text(encoding="utf-8")
    lines = text.splitlines(keepends=True)
    if sum(line.startswith(ANCHOR) for line in lines) != 1:
        raise SystemExit("Expected exact World Boss registry anchor not found")
    staged = []
    new_rows = []
    for slot, expected in sorted(HASHES.items()):
        art = PREFIX + slot
        relative = ASSETS / (art + ".webp")
        src, dst = source / relative, ROOT / relative
        if not src.is_file() or src.is_symlink() or not src.resolve().is_relative_to(source):
            raise SystemExit("Missing or unsafe source: " + str(relative))
        raw = src.read_bytes()
        if hashlib.sha256(raw).hexdigest() != expected or raw[:4] != b"RIFF" or raw[8:12] != b"WEBP":
            raise SystemExit("V175 hash or WebP format mismatch: " + art)
        if dst.is_symlink() or not dst.resolve().is_relative_to(ROOT):
            raise SystemExit("Unsafe destination: " + str(dst))
        if dst.exists() and dst.read_bytes() != raw:
            raise SystemExit("Refusing to overwrite differing artwork: " + art)
        row = "  " + art + ": require('../../assets/equipment-v2/icons/" + art + ".webp'),"
        existing = [line.rstrip("\r\n") for line in lines if line.lstrip().startswith(art + ":")]
        if existing and existing != [row]:
            raise SystemExit("Conflicting registry entry: " + art)
        if not existing:
            new_rows.append(row + "\n")
        staged.append((dst, raw))
    print("Verified", len(staged), "exact assets;", len(new_rows), "new registry entries")
    if not args.apply:
        print("Dry run only. Re-run with --apply to install.")
        return
    for dst, raw in staged:
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists():
            with dst.open("xb") as file:
                file.write(raw)
    if new_rows:
        offset = next(i for i, line in enumerate(lines) if line.startswith(ANCHOR))
        updated = "".join(lines[:offset] + new_rows + lines[offset:])
        temp = REGISTRY.with_suffix(".v175.tmp")
        with temp.open("x", encoding="utf-8", newline="") as file:
            file.write(updated)
        temp.replace(REGISTRY)
    print("Installed. Review git status/diff and in-app art before commit.")

if __name__ == "__main__":
    main()
