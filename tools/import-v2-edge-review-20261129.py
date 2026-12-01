#!/usr/bin/env python3
"""One-off reviewed Edge artifact import into a hidden worktree; no commit or deploy."""
import hashlib
import pathlib
import subprocess
import sys
import zipfile

SOURCE = "30ccbc345212cd6a6cf5f90464f553294116f6e1"
ARCHIVE = "e84fb130dd0c182e90fc0eeea5372b776b8b693e2f27756052422634fcfa94bb"
PROVENANCE = ("checkout_sha=82a4b3e0100da20947923904154962a4ebc1cfbd\n"
              "head_sha=" + SOURCE + "\n"
              "base_sha=06e1fb2e70b1bf2493ad287f13373178468e2eae\n"
              "run_id=46259997182\n")
FILES = {
    "gameplay.ts": ("824282e17baca6c12348007510e02bb1d6b6082436098f7ee53481bc8d5d713f",
                    "backend/supabase/functions/gameplay/index.ts"),
    "coop.ts": ("0a96bb99e37e2a7c312ac3da9b6739884ffb9e65a524baa2ed300a719fc1193f",
                "backend/supabase/functions/coop/index.ts"),
}
ALLOWED = {
    "tools/import-v2-edge-review-20261129.py",
    ".github/workflows/combat-v2-skills-validation.yml",
    "backend/src/server/combat/v2/__tests__/persisted-party-sync-full-matrix.ts",
}

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verified_archive(path):
    raw = pathlib.Path(path).read_bytes()
    require(sha(raw) == ARCHIVE, "archive checksum mismatch")
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        require(len(names) == 4 and set(names) == set(FILES) | {"PROVENANCE", "SHA256SUMS"},
                "unexpected archive entries")
        require(z.read("PROVENANCE").decode() == PROVENANCE, "artifact provenance mismatch")
        sums = z.read("SHA256SUMS").decode().splitlines()
        require(set(sums) == {digest + "  " + name for name, (digest, _) in FILES.items()},
                "checksum manifest mismatch")
        result = {}
        for name, (digest, destination) in FILES.items():
            data = z.read(name)
            require(sha(data) == digest, "bundle checksum mismatch: " + name)
            result[destination] = data
    return result

def main():
    require(len(sys.argv) in (2, 3) and (len(sys.argv) == 2 or sys.argv[2] == "--apply"),
            "usage: python tools/import-v2-edge-review-20261129.py artifact.zip [--apply]")
    data = verified_archive(sys.argv[1])
    if len(sys.argv) == 2:
        print("Verified exact artifact, provenance and both bundle checksums; no files written.")
        return
    root = pathlib.Path(git("rev-parse", "--show-toplevel"))
    require(git("branch", "--show-current") == "review/v2-sync-long-window-evidence-20261129",
            "wrong worktree branch")
    require(not git("status", "--porcelain"), "worktree must be clean")
    subprocess.run(["git", "merge-base", "--is-ancestor", SOURCE, "HEAD"], check=True)
    require(set(git("diff", "--name-only", SOURCE, "HEAD").splitlines()) <= ALLOWED,
            "source drift: regenerate instead of importing")
    for destination in data:
        path = root / destination
        require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root),
                "unsafe destination: " + destination)
    for destination, contents in data.items():
        (root / destination).write_bytes(contents)
    print("Imported both bundles; run node tools/verify-gameplay-edge.mjs before committing.")
    print("No commit, push or deployment performed.")

if __name__ == "__main__":
    main()
