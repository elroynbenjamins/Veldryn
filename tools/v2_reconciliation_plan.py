#!/usr/bin/env python3
"""Read-only pinned reconciliation inventory. Never selects a conflict winner."""
import argparse
import collections
import json
import os
from pathlib import Path
import subprocess

def git(*args):
    return subprocess.check_output(["git", *args])

def tree(ref):
    result = {}
    for entry in git("ls-tree", "-r", "-z", ref).split(b"\0"):
        if entry:
            meta, path = entry.split(b"\t", 1)
            result[os.fsdecode(path)] = meta.decode()
    return result

def classify(ui, core, common):
    if ui == core:
        return "identical"
    if ui == common:
        return "core-only"
    if core == common:
        return "ui-only"
    return "both-changed"

def category(path):
    if path in {"backend/supabase/functions/gameplay/index.ts", "backend/supabase/functions/coop/index.ts"}:
        return "generated-edge"
    if path.startswith("backend/supabase/migrations/"):
        return "migration"
    if "/tests/" in path or "/__tests__/" in path or path.endswith(".test.ts"):
        return "test"
    if path.startswith("apps/mobile/"):
        return "mobile"
    if path.startswith("backend/"):
        return "backend"
    return "other"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ui", required=True)
    parser.add_argument("--core", required=True)
    parser.add_argument("--common", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    for ref in (args.ui, args.core, args.common):
        if len(ref) != 40 or any(c not in "0123456789abcdef" for c in ref):
            raise ValueError("use exact pinned commit SHA")
        git("cat-file", "-e", ref + "^{commit}")
    actual = git("merge-base", args.ui, args.core).decode().strip()
    if actual != args.common:
        raise ValueError("common ancestor changed: " + actual)
    u,c,b = map(tree, (args.ui,args.core,args.common))
    rows = []
    for path in sorted(u.keys() | c.keys() | b.keys()):
        kind = classify(u.get(path), c.get(path), b.get(path))
        if kind != "identical":
            rows.append({"path":path,"classification":kind,"category":category(path),
                         "ui":u.get(path),"core":c.get(path),"common":b.get(path)})
    counts = collections.Counter(row["classification"] for row in rows)
    by_category = collections.Counter((row["classification"],row["category"]) for row in rows)
    report = {"schema":"veldryn-reconciliation-v1","ui":args.ui,"core":args.core,
              "common":actual,"paths":len(rows),"counts":dict(counts),
              "byCategory":[{"classification":k,"category":v,"count":n} for (k,v),n in sorted(by_category.items())],
              "rows":rows}
    Path(args.out).write_text(json.dumps(report,indent=2)+"\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k!="rows"},indent=2))
    print("Inventory only: review both-changed paths, migrations, deletions and generated bundles; no source changes applied.")
if __name__ == "__main__":
    main()
