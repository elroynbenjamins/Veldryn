"""Export only reproducible source from the production build; never any secrets."""
import hashlib
import json
from pathlib import Path
import subprocess

source = Path("build/scouting-hosted-qa/production.ts")
target = Path("ops/generated/scouting-production-edge")
target.mkdir(parents=True, exist_ok=True)
for old in target.glob("part-*.txt"):
    old.unlink()
raw = source.read_bytes()
source_text = raw.decode("utf-8")
# Text chunks remain valid UTF-8. Reassembly must match the exact build bytes.
parts = []
for i in range(0, len(source_text), 240000):
    chunk = source_text[i:i+240000].encode("utf-8")
    name = f"part-{len(parts):03d}.txt"
    (target / name).write_bytes(chunk)
    parts.append({"name": name, "bytes": len(chunk), "sha256": hashlib.sha256(chunk).hexdigest()})
assert b"".join((target / p["name"]).read_bytes() for p in parts) == raw
manifest = {
    "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
    "entrypoint": "production.ts",
    "bytes": len(raw),
    "sha256": hashlib.sha256(raw).hexdigest(),
    "parts": parts,
    "target_project": "nyjwigipamnvpdvpauuv",
    "function": "scouting"
}
(target / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":"))+"\n", encoding="utf-8")
print("Exported", len(raw), "bytes in", len(parts), "parts; no database or deployment writes.")
