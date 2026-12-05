# UI 2.0 pass 05 — ability, talent and passive tree refinement

Builds on the actual private 2.0 tree, including nine class identities, graph/camera/route helpers, exact server point projection and injected repository. No policy, stat, effect, route, or allocation changes.

- Shared labeled Tree/Nodes/Stats tabs and node filters, accessible point progress, wrapped class title and selected list rows.
- Selecting a node in Nodes stays in the list; explicit Show on tree opens the corresponding map location. Allocation/refund and route planning still use the existing server-validated commands.
- Map legend/help is optional, reset on opening/character scope change; preserve zoom, fit, origin, labels, paths and class colors. Compact details footer is scrollable and bounded so the graph/list can retain space; native small-height/large-text validation remains essential.
- Read-only tree and combat-lock behavior unchanged; existing confirmation, pending revision, refresh and Android back prevention retained.
- Local Skills preview now states the level 30 signature unlock and rejects a supplied passive tree from another character when a character ID is provided.

Existing 2.0 core base only. No live routing, backend edits, merge or deployment. Run node tests/ui-v2-passive-tree.cjs from apps/mobile and existing tools/test-passive-tree-mobile-review.mjs from root. Full compiled and native validation pending. Dedicated Faith/class sync and remaining independent branches still need inspection/integration.
