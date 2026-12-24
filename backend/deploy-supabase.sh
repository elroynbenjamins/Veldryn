#!/usr/bin/env bash
# Deploy Veldryn Supabase migrations + the gameplay/coop/choice-loadouts Edge
# Functions to
# staging, let you verify, then (on explicit confirmation) to production.
#
# This script performs the deploy; it does NOT generate the Edge bundle. Run the
# bundle build first (pnpm --dir backend build:online) and commit it, so the
# committed, verified bundle is what ships. Requires the Supabase CLI and a prior
# `supabase login` (or SUPABASE_ACCESS_TOKEN in the environment). Never commit
# tokens; pass them through the environment.
#
# Usage:
#   backend/deploy-supabase.sh staging      # staging only
#   backend/deploy-supabase.sh production   # staging, verify, then production
#   backend/deploy-supabase.sh production --functions-only   # skip db push
#   ... --with-world-boss                    # also deploy the world-boss function
#
# The same rules as .github/workflows/supabase-deploy.yml: only a committed state
# whose GitHub check "merge-gate" succeeded. In an emergency:
#   EMERGENCY_REASON="why this cannot wait" backend/deploy-supabase.sh production
set -euo pipefail

STAGING_REF="iqfmmpvwanvvmxcftfxw"
PRODUCTION_REF="nyjwigipamnvpdvpauuv"
# Every Edge Function built from the repo. choice-loadouts was missing here
# while the release workflow deployed it, so this script shipped two of the
# three and left the third serving older content. Keep the list complete.
FUNCTIONS=("gameplay" "coop" "choice-loadouts")

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SUPABASE_DIR="$ROOT/backend/supabase"
TARGET="${1:-}"
EMERGENCY_REASON="${EMERGENCY_REASON:-}"
FUNCTIONS_ONLY="false"

if [[ "$TARGET" != "staging" && "$TARGET" != "production" ]]; then
  echo "Usage: $0 <staging|production> [--functions-only] [--with-world-boss]" >&2
  exit 2
fi
for option in "${@:2}"; do
  case "$option" in
    --functions-only) FUNCTIONS_ONLY="true" ;;
    --with-world-boss) FUNCTIONS+=("world-boss") ;;
    *) echo "Unknown option: $option" >&2; exit 2 ;;
  esac
done

# The same CLI version as the workflow, so both deploy in the same way.
sb() { npx --yes supabase@3.3.0 "$@"; }

require_merge_gate() {
  if [[ -n "$(git -C "$ROOT" status --porcelain)" ]]; then
    echo "The working tree has uncommitted changes. Deploy only a committed state." >&2
    exit 1
  fi
  SHA="$(git -C "$ROOT" rev-parse HEAD)"
  local gate
  gate="$(cd "$ROOT" && gh api "repos/{owner}/{repo}/commits/$SHA/check-runs?check_name=merge-gate&per_page=100" \
    --jq '[.check_runs[]|select(.app.slug=="github-actions")]|sort_by(.id)|last|if .==null then "missing" else (.conclusion // .status) end' 2>/dev/null)" || gate="unknown (gh is missing, not signed in, or the commit is not pushed)"
  echo "==> Commit $SHA, merge-gate: $gate"
  if [[ "$gate" != "success" ]]; then
    if [[ "${#EMERGENCY_REASON}" -lt 15 ]]; then
      echo "This commit has no successful merge-gate. Set EMERGENCY_REASON only in an emergency." >&2
      exit 1
    fi
    echo "==> DEPLOYING WITHOUT A SUCCESSFUL MERGE GATE: $EMERGENCY_REASON"
  fi
}

verify_bundle() {
  echo "==> Verifying committed gameplay/coop Edge bundles match the shared engine"
  node "$ROOT/tools/verify-gameplay-edge.mjs"
  # choice-loadouts is generated from its own source, so the engine check above
  # says nothing about it. Without this it can fall behind unnoticed.
  echo "==> Verifying committed choice-loadouts Edge bundle matches its source"
  node "$ROOT/tools/verify-choice-edge.mjs"
  if [[ " ${FUNCTIONS[*]} " == *" world-boss "* ]]; then
    node "$ROOT/tools/build-world-boss-edge.mjs" --check
  fi
  for fn in "${FUNCTIONS[@]}"; do
    echo "    $fn $(sha256sum "$SUPABASE_DIR/functions/$fn/index.ts" | cut -d' ' -f1)"
  done
}

deploy_env() {
  local ref="$1" name="$2"
  echo
  echo "==> [$name] linking project $ref"
  sb link --project-ref "$ref" --workdir "$SUPABASE_DIR"
  if [[ "$FUNCTIONS_ONLY" != "true" ]]; then
    echo "==> [$name] applying migrations (db push)"
    sb db push --workdir "$SUPABASE_DIR"
  fi
  for fn in "${FUNCTIONS[@]}"; do
    echo "==> [$name] deploying function: $fn"
    sb functions deploy "$fn" --project-ref "$ref" --workdir "$SUPABASE_DIR"
  done
  echo "==> [$name] done"
}

require_merge_gate
verify_bundle
deploy_env "$STAGING_REF" "STAGING"

if [[ "$TARGET" == "production" ]]; then
  echo
  echo "Staging deploy complete. Verify staging (Guild Skills snapshot, upgrade"
  echo "gating, Guild Bank deposits, Projects load) before continuing."
  read -r -p "Type 'DEPLOY PRODUCTION' to apply to production ($PRODUCTION_REF): " CONFIRM
  if [[ "$CONFIRM" != "DEPLOY PRODUCTION" ]]; then
    echo "Aborted; production untouched." >&2
    exit 1
  fi
  deploy_env "$PRODUCTION_REF" "PRODUCTION"
fi

echo
echo "All requested deploys finished."
