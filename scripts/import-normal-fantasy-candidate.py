#!/usr/bin/env python3
"""Stage the exact reviewed Pass 7 binary art into an inactive candidate folder.

No release flag, catalog, gameplay, entitlement or receipt changes. Python 3 standard library only.
"""
import argparse
import hashlib
import json
import pathlib
import tempfile
import zipfile

PINNED_MANIFEST_SHA256 = "8c8e5f17bbcecf1212f94f04dc490389c64ff427513189a0bf57aa81cbd63761"
TARGET = pathlib.Path("apps/mobile/assets/profile-cosmetics-fantasy-candidates")
SETS = {"nightreaver", "moonblossom"}
MAX_ARCHIVE_BYTES = 8_000_000

def sha(data):
    return hashlib.sha256(data).hexdigest()

def validate(path):
    if path.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("Unexpected archive size; use the runtime-only candidate ZIP")
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or len(names) != 45:
            raise ValueError("Unexpected archive contents")
        if sum(info.file_size for info in archive.infolist()) > MAX_ARCHIVE_BYTES:
            raise ValueError("Unexpected uncompressed archive size")
        raw = archive.read("manifest.json")
        if sha(raw) != PINNED_MANIFEST_SHA256:
            raise ValueError("Wrong manifest version or modified manifest")
        manifest = json.loads(raw)
        if (manifest["status"] != "candidate_art_only" or manifest["releaseEnabled"] or
                manifest["checkoutEnabled"] or set(manifest["collections"]) != SETS):
            raise ValueError("Candidate release boundary invalid")
        expected = manifest["files"]
        if len(expected) != 44 or set(names) != set(expected) | {"manifest.json"}:
            raise ValueError("Unexpected or missing runtime art")
        data = {"manifest.json": raw}
        for name, metadata in expected.items():
            p = pathlib.PurePosixPath(name)
            if (p.is_absolute() or ".." in p.parts or "\\" in name or p.parts[0] not in SETS
                    or p.suffix not in {".png", ".webp", ".json"}):
                raise ValueError("Unsafe art path: " + name)
            content = archive.read(name)
            if len(content) != metadata["bytes"] or sha(content) != metadata["sha256"]:
                raise ValueError("Binary mismatch: " + name)
            if p.suffix == ".png":
                if content[:8] != b"\x89PNG\r\n\x1a\n" or content[12:16] != b"IHDR":
                    raise ValueError("Invalid PNG: " + name)
                w, h = int.from_bytes(content[16:20], "big"), int.from_bytes(content[20:24], "big")
                if [w,h] != metadata["size"] or content[25] != 6:
                    raise ValueError("Wrong RGBA PNG dimensions: " + name)
            data[name] = content
    return data

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=pathlib.Path)
    parser.add_argument("--repo-root", type=pathlib.Path, default=pathlib.Path.cwd())
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    data = validate(args.archive)
    print("Validated 44 exact runtime candidate assets, plus pinned manifest.")
    if args.verify_only:
        return
    root = args.repo_root.resolve()
    if not (root / "apps/mobile/assets").is_dir():
        raise ValueError("Not a Veldryn repository root")
    target = root / TARGET
    if target.exists():
        raise FileExistsError("Candidate directory already exists; refusing to overwrite")
    with tempfile.TemporaryDirectory(prefix="fantasy-candidate-", dir=target.parent) as tmp:
        staged = pathlib.Path(tmp) / "candidate"
        staged.mkdir()
        for name, content in data.items():
            dest = staged / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)
        staged.rename(target)
    print("Staged inactive artwork at", target)
    print("No existing catalog, entitlement, receipt or release files were modified.")

if __name__ == "__main__":
    main()
