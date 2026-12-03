#!/usr/bin/env python3
"""Read-only verification against private rollback capture; never deploys."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

PROJECT = "nyjwigipamnvpdvpauuv"
BASE = "77c00d317f37516ac8042c596b68edac487f07b7"
BUNDLE = "backend/supabase/functions/gameplay/index.ts"
EXPECTED_BLOB = "82a14ab20cfe7601996a48e56a4e03625d10b46c"
EXPECTED_PACKAGE = "fbe740f4d797ea09a91335cdf708308e0dfe75262e91bc101240370ac232daf5"

def verify(capture, checkout):
    metadata = json.loads((capture / "metadata.json").read_text())
    if metadata.get("project") != PROJECT or metadata.get("before") != metadata.get("after"):
        raise ValueError("Wrong project or deployment changed during capture")
    rows = [r for r in metadata["before"] if r.get("slug") == "gameplay"]
    if len(rows) != 1:
        raise ValueError("Missing or duplicate gameplay metadata")
    row = rows[0]
    if (str(row.get("version")) != "77" or row.get("status") != "ACTIVE"
        or row.get("verify_jwt") is not False or row.get("ezbr_sha256") != EXPECTED_PACKAGE):
        raise ValueError("Production gameplay metadata changed; re-evaluate hotfix")
    source = capture / "functions" / "gameplay"
    files = sorted(p.relative_to(source).as_posix() for p in source.rglob("*") if p.is_file())
    if files != ["index.ts"]:
        raise ValueError("Unexpected deployed source files")
    live = (source / "index.ts").read_bytes()
    base = subprocess.check_output(["git", "show", BASE + ":" + BUNDLE], cwd=checkout)
    blob = hashlib.sha1(("blob " + str(len(base)) + "\0").encode() + base).hexdigest()
    if blob != EXPECTED_BLOB:
        raise ValueError("Pinned Git baseline blob mismatch")
    if live != base:
        raise ValueError("Deployed source differs from pinned v77 candidate; do not deploy")
    print("PASS exact production gameplay source matches pinned v77")
    print("source SHA-256:", hashlib.sha256(live).hexdigest())
    print("Keep rollback capture private. Recheck deployment metadata before activation.")

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("capture", type=Path)
    p.add_argument("--checkout", type=Path, default=Path.cwd())
    a = p.parse_args()
    verify(a.capture, a.checkout)
