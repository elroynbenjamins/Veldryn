# Tool storage and reserve swap — QA contract

Uses the prior whole-account custody audit. Scope: selected idle character, two existing exact rolled copies of the same tool/tier, active and reserve. The old best-tool item pointer does not change. No currency, skill XP or gathering reward changes. The port requires whole-account serialization, independent reservation check, revision compare-and-swap and atomic request receipt; the disposable fixture checks concurrent retry, stale request, conflicting fingerprint, later revision retry, reservation lock, failed CAS, readback fault rollback and production denial.

No real persistence adapter is implemented. No migration, legacy unmarked-tool swap, inventory/capacity move, active activity settlement or Herbalism/T5 support. Trust must be established by a privileged storage adapter before real player use. CI on the preceding combined head is still unreported, so this is not validated for release.
