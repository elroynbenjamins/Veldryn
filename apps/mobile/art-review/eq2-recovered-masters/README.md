# Recovered equipment 2.0 source masters

21 original artist-accepted PNG blobs from the five historical branches recorded in `docs/art/eq2-recovered-masters.json`. Consolidated in commit `87677c03259ecfabc01f5d1725965f8f7ae78353`; all 21 content API readbacks matched their pinned Git blob SHA and PNG prefix. This is source preservation, not runtime export approval.

Never import or require these PNGs from mobile runtime code. Run `python tools/export-eq2-recovered-art.py` from the repository root with Pillow installed. The exporter checks canonical ID and slot, hashes the original Git blob bytes, normalizes to 192×192, verifies alpha and geometry, and emits optimized WebPs and the exact-ID preview registry. Run `python tools/audit-equipment-v2-bundle.py --json` afterward. The read-only workflow emits artifacts; do not activate or merge to main from these artifacts alone. Final visual QA and actual mobile bundle validation remain required.
