# Exploration 2.0 hosted cutover review — 2026-12-09
Production: 529 saves, 511 pass the narrow legacy drain check, 18 blocked (15 foreground, 2 queued, 2 with pending reports; overlaps possible). Zero account captures and zero scouting assignments. Staging: 10 saves, all drain-clear; 9 existing captures; zero assignments. These are aggregate read-only results, not full migration readiness.

- Hosted reservation guard candidate passed transactional staging regression: disabled fence, completed/unclaimed custody, equip/ownership/character/legacy overlap rejection, unrelated companion allowed, release after claim, client RPC denial. Rolled back; no hosted deployment.
- Full-catalogue review engine: protect locked/favorite item types and locked stacks at quote and debit, require all three gold projections equal. Add disposable PostgreSQL regression cases; actual TypeScript CI pending.
- Fixed guide legacy queue lookup to canonical character.activityQueue, with legacy root fallback.
- Full-catalogue adapter still requires a real pinned transactional hosted driver, private durable history storage, coherent RPC/HTTP contract, legacy drain/fence, refreshed migration and integration tests. Do not mix guide-only and full settlement history. Do not remove disposable fences until all gates pass.
- Do not silently cancel the 18 outstanding legacy accounts' activities or reports. Preserve earned rewards, roster and travel access, then re-run the preview. No production writes or release flag changes in this pass.
