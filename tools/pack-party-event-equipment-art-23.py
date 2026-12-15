#!/usr/bin/env python3
"""Pack explicitly approved Party Event equipment masters, never generate art.

Example (not a CI target):
  python tools/pack-party-event-equipment-art-23.py --masters /path/to/masters \
    --approvals /path/to/approval.json --report /tmp/party-art-report.json

Approval JSON: {"style":"veldryn-eq2-storybook-v1","rows":[
 {"id":"EQ2_PE_T3_WAYFARERS_PACT_BOOTS","sha256":"<master hash>",
  "referenceSha256":"<bundled reference hash>","approved":true,
  "visualReview":"review note identifying the approved comparison"}
]}
The five calibration masters must be approved together before any other
piece is accepted. No assets, requires, or release flags are created from
an unapproved master. Does not run automatically during a build.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/roadmap/party-events/party-equipment-art-manifest-23-review.json"
ART = ROOT / "apps/mobile/assets/equipment-v2/party-events"
REFERENCE = ROOT / "apps/mobile/assets/equipment-v2/icons"
REGISTRY = ROOT / "apps/mobile/src/theme/party-event-equipment-art.generated.ts"
STYLE = "veldryn-eq2-storybook-v1"


def load_tool(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / "tools" / filename)
    if spec is None or spec.loader is None:
        raise ValueError(f"missing_tool:{filename}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--masters", type=Path, required=True)
    parser.add_argument("--approvals", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    manifest = read_json(MANIFEST)
    approvals = read_json(args.approvals)
    if (manifest["schemaVersion"] != "party-event-equipment-art-23-review"
            or manifest["style"] != STYLE or manifest["releaseActivation"] is not False
            or approvals.get("style") != STYLE):
        raise ValueError("invalid_art_policy")
    rows = {r["id"]: r for r in manifest["rows"]}
    if (len(rows) != len(manifest["rows"]) or len(rows) != 60
            or any(r["id"] != f"EQ2_PE_T{r['tier']}_{r['pieceId'][3:]}"
                   or r["master"] != r["id"] + ".png"
                   or r["runtime"] != f"apps/mobile/assets/equipment-v2/party-events/{r['id']}.webp"
                   or r["tier"] not in manifest["familyTiers"].get(r["family"], [])
                   or r["slot"] not in ("boots", "gloves", "cape", "ring", "amulet")
                   for r in rows.values())):
        raise ValueError("invalid_manifest")
    accepted = {a["id"]: a for a in approvals["rows"]}
    if (not accepted or len(accepted) != len(approvals["rows"])
            or not accepted.keys() <= rows.keys()):
        raise ValueError("invalid_approval_ids")
    calibration = {r["id"] for r in rows.values() if r["batch"] == "calibration"}
    if len(calibration) != 5 or not calibration <= accepted.keys():
        raise ValueError("approve_all_five_calibration_masters_first")
    # Never silently drop previously packed assets when someone supplies a
    # partial approval file. The approval manifest is cumulative.
    if ART.exists() and not {p.stem for p in ART.glob("*.webp")} <= accepted.keys():
        raise ValueError("approval_file_omits_existing_art")
    pack = load_tool("party_eq2_pack", "pack-equipment-v2-atlas.py")
    validator = load_tool("party_eq2_validate", "validate-equipment-v2-art.py")
    report = []
    seen_masters = set()
    with tempfile.TemporaryDirectory(prefix="party-eq2-art-") as directory:
        staged = Path(directory)
        for id in sorted(accepted):
            row, approval = rows[id], accepted[id]
            master = args.masters / row["master"]
            ref = REFERENCE / (row["referenceId"] + ".webp")
            if (approval.get("approved") is not True
                    or not isinstance(approval.get("visualReview"), str)
                    or len(approval["visualReview"].strip()) < 12
                    or sha(master) != approval.get("sha256")
                    or sha(ref) != approval.get("referenceSha256")
                    or approval["sha256"] in seen_masters):
                raise ValueError(f"missing_or_reused_approved_master:{id}")
            seen_masters.add(approval["sha256"])
            from PIL import Image
            with Image.open(master) as image:
                if image.format != "PNG" or "A" not in image.getbands():
                    raise ValueError(f"invalid_master_format:{id}")
            output = staged / (id + ".webp")
            encode = pack.export(pack.normalize(master, row["slot"]), output, 80)
            checked = validator.validate(output, "icon", reference=ref)
            if not checked["passed"] or output.stat().st_size > 70 * 1024:
                raise ValueError(f"invalid_export:{id}:{checked['errors']}")
            report.append({"id": id, "sha256": sha(output), "bytes": output.stat().st_size,
                           "referenceId": row["referenceId"], "geometry": checked,
                           "encoding": encode, "visualReview": approval["visualReview"]})
        # Only publish after the full batch has passed geometry validation.
        ART.mkdir(parents=True, exist_ok=True)
        for id in sorted(accepted):
            (ART / (id + ".webp")).write_bytes((staged / (id + ".webp")).read_bytes())
        lines = [
            "// Generated by tools/pack-party-event-equipment-art-23.py from explicitly approved masters.",
            "import type {ImageSourcePropType} from 'react-native';",
            "export const partyEventEquipmentArtById23:Readonly<Partial<Record<string,ImageSourcePropType>>>={",
        ]
        for id in sorted(accepted):
            lines.append(f" {id}:require('../../assets/equipment-v2/party-events/{id}.webp'),")
        lines.extend([
            "};",
            "export function partyEventEquipmentArtworkSource23(itemId:string):ImageSourcePropType|undefined{",
            " return Object.prototype.hasOwnProperty.call(partyEventEquipmentArtById23,itemId)?partyEventEquipmentArtById23[itemId]:undefined;",
            "}",
        ])
        REGISTRY.write_text("\n".join(lines) + "\n", encoding="utf-8")
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps({"style": STYLE, "approved": len(report), "missing": sorted(rows.keys()-accepted.keys()),
                                      "releaseActivation": False, "items": report}, indent=2, default=str) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
