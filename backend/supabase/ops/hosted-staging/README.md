# Hosted staging-only migration ledger
These SQL files record migrations already applied to staging iqfmmpvwanvvmxcftfxw. They are intentionally outside the automatic production migrations directory: they create a staging-only test-account role and per-account QA release controls. Never push these to production. Staging ledger timestamps must be reconciled explicitly if using the CLI; do not repair/remove hosted history or blindly push all migrations. The portable dormant foundation remains in the normal migrations directory, but is not yet approved for production deployment.
- 20261209094057 exploration_hosted_qa_scoped_role_v1
- 20261209094546 exploration_hosted_qa_account_phase_v1
Operator setup is still required: a newly created disposable staging auth account, a dedicated NOINHERIT login with SET-only membership in veldryn_scouting_hosted_qa, a verified staging database URL and CA in Edge secret management, and reviewed compiled artifacts. Do not copy secrets into repository files, GitHub comments, chat, or SQL migrations. Keep SCOUTING_HOSTED_QA_ENABLED off until the alias and exact test account have been verified. Global release remains disabled during QA. Production requires separate authorization design and release checks.

## Scoped operator migration (no HTTP migration route)

Use the verified artifact from **Build isolated scouting hosted Edge candidate** on the exact reviewed candidate. Verify SHA256SUMS and commit.txt before running either entrypoint. The operator bundle is not a deployable Edge alias.

1. Provision the dedicated staging-only login through a trusted operator with permission to create roles; grant only SET membership in the existing QA role. Use a securely generated password, the direct or session pooler URL (port 5432), and the verified project CA. Never pass owner credentials to the candidate.
2. Select a dedicated staging QA account, verify its legacy drain is empty, then set the singleton QA scope to that account in drain phase under the existing cutover lock. Keep global phase legacy, gates_passed false and released false.
3. In a trusted terminal, inject the database URL, CA, QA account ID, SUPABASE_URL=https://iqfmmpvwanvvmxcftfxw.supabase.co, SCOUTING_HOSTED_QA_ENABLED=false and SCOUTING_QA_OPERATOR_CONFIRM=I_UNDERSTAND_STAGING_SCOPED_MIGRATION from secure environment configuration. Run the operator artifact:

```sh
deno run --allow-net --allow-env --allow-read scouting-hosted-qa-migrate.ts
```

The operator runs the same canonical migration and replay through the dedicated restricted connection. It prints no account IDs, XP values or credentials. Existing captures with inconsistent XP/access fail closed; investigate rather than overwrite them. A successful first transaction can persist even if the replay check fails; inspect the canonical state before retrying. It never advances the phase, grants privileges, enables release or modifies other accounts.

4. Only after independent projection and isolation verification, advance the QA scope to scouting while keeping global release disabled. Deploy only the reviewed scouting-hosted-qa.ts alias, with the dedicated account and connection secrets, and test the actual authenticated HTTP lifecycle. Do not deploy the migration entrypoint.
