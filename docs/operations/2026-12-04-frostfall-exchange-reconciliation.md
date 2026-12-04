# Frostfall surplus exchange — 2026-12-04

The production snapshot RPC was absent; the existing repository migration was applied to production. Do not replay its CREATE statements in either environment.

| Environment | Recorded version |
| --- | --- |
| Repository canonical | 20261130095900 |
| Staging | 20261130193954 |
| Production | 20261204083754 |

The SQL statement MD5 in both remote histories and the repository file was verified as `4b69bd87c6c576346e27959f29cee3b3`. All three deployed RPC definitions matched across environments. Re-check these facts immediately before repairing history; do not repair other migration entries by name alone.

## Repair procedure (not executed)
Use a separately linked Supabase CLI session for each environment from the backend project directory. Verify the linked project, take a migration-history backup, and run `supabase migration list --linked` before and after the operation. Only if the canonical version is absent and the exact corresponding remote version is present with the verified SQL and schema, mark the canonical version applied and then mark the duplicate remote version reverted. These commands repair history, not schema:

- Staging: `supabase migration repair 20261130095900 --status applied --linked`, then `supabase migration repair 20261130193954 --status reverted --linked`.
- Production: `supabase migration repair 20261130095900 --status applied --linked`, then `supabase migration repair 20261204083754 --status reverted --linked`.

Stop on any discrepancy. No broad db push until reviewed. Reference: https://supabase.com/docs/reference/cli/supabase-migration-repair

## QA evidence
Production: signed-in-context snapshot recognized 250 lights and a 1000-light allowance; closed redemption rejected without receipt or balance changes. Staging: ten rollback-only token cases passed (including exact settlement, duplicate receipt, conflicting nonce, cap, protection and wrong character); five additional rollback-only guild eligibility cases passed. Gold: an isolated TypeScript test harness compiled the exact repository gold reducer (blob 789d1d95778a44a8e5db02882b1a3ccd7323b72f) with minimal fixture types and the item constant; ten groups passed, including cutoff, delayed grace, credit/debit, protected stock, invalid input and overflow. This does not certify the deployed gameplay handler, real wallet CAS or physical device rendering. No history edits or new production gameplay changes performed during this pass.
