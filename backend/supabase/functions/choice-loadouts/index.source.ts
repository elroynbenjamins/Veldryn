/**
 * Production choice-loadout deployment adapter.
 * The deployment build bundles the reviewed implementation and all local
 * dependencies into index.ts before Supabase deploys it.
 */
import "../../../review/choice-loadout-production-edge.ts";
