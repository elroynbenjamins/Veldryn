# Purchase replay backfill and financial retention gate

Review only. Not a deployment, retention policy approval, or account-deletion authorization.

## Cutover order

- Obtain a reviewed, provider-verified historical inventory including Google linked-token ancestry and Apple chains/transactions. Missing history requires reconciliation, not guessed ownership.
- Stop and drain all settlement, restore, notification, RTDN, reconciliation and erasure workers; verify the complete writer inventory and gate provisioning. Provision the stable HMAC key through approved secret handling, not a committed SQL value.
- Use one reviewed transaction to compose the registry, writer guards and backfill, with explicit maintenance exclusivity and a bounded statement timeout. The candidate backfill locks all relevant source/gate/key/registry tables NOWAIT. Any failure aborts the cutover. No automatic retries or concurrent online execution.
- Check aggregate source coverage and conflicts; repeated invocation must insert zero additional rows. Validate all restricted writer roles and reopen only after approved deployment verification. An empty staging ledger is not production evidence.
- The candidate validates persisted source ownership and Google ancestry consistency, but cannot independently verify provider history, legal retention, or historical purchases already lost before backfill.

## Financial retention: separate purpose from replay protection

The replay registry retains a scoped keyed digest and retirement timestamp after account detachment. That is pseudonymous anti-replay data, not a financial archive. Do not retain all live payment payloads by default. Existing Google ledger metadata does not establish actual gross/net amounts, currency, fees, taxes or payout reconciliation. Apple candidate facts likewise are not complete accounting records.

Before implementing any financial archive, approve a field-by-field retention policy, lawful basis and retention/disposal schedule for the applicable jurisdiction and business entity. Reconcile platform financial reports to the accounting ledger rather than inventing amounts from game entitlements. Determine whether provider order/reference identifiers are needed, who may access them, and whether a link to a deleted account is genuinely necessary. Avoid copying raw purchase tokens, authorization grants, signed payloads, device data or account profiles into a financial archive. Restrict access, audit retrieval, and document deletion exceptions and support/restore procedures. No retention period or lawful basis is assumed by this review.

Final erasure must fail closed until the approved archive/reconciliation evidence, source dependency settlement, replay retirement, provider disposition and session/write protection are independently verified. Do not mistake a boolean proof shape or a synthetic test receipt for actual accounting evidence.

## Verified rehearsal

Managed staging, rollback-only, used two synthetic accounts and three historical Google rows (one linked), one Apple chain and transaction. Initial backfill registered five identities; repeat registered zero; new linked purchase registered one. Missing key, cross-owner/missing/cyclic ancestry, fenced account, retired collision, partial rollback and unauthorized execution assertions passed. Independent catalog check verified no candidate roles/relations/functions, synthetic accounts/purchases or triggers; original Google writer and permissions restored. No real data backfilled, no production key, no financial archive, no retention policy approval, no account deletion or release activation.
