# Luxe future acquisition — 2.0.1 boundary

Owner direction (2026-12-09): the four retained Luxe sets will eventually be obtainable with real money or limited cosmetic currency earned from major events. This supersedes developer-grant-only distribution as the long-term product direction, not the current release gate.

## Contract
- Same canonical account collection for Draconic, Paradox, Sakura and Stormforged, irrespective of acquisition source. Existing grants are retained, not migrated into consumable products. Celestial and Abyssal remain historical identities, not new offers.
- Full collection includes matching scene/frame, enhanced signature effects/showcase, worn badge and animated name preset. No retired Deluxe pets, combat stats or subscription requirement. Independently owned ordinary cosmetics remain untouched.
- Keep unowned wardrobe entries hidden in 2.0.1; future public store discovery is independent of wardrobe eligibility. Preview is never entitlement.
- Proposed earned currency: account-wide, non-tradable, persistent across major events, not purchasable; actual name, prices, award caps, event schedules and exchange rate await owner approval.
- Real-money path: platform-verified non-consumable purchase, canonical product-to-collection mapping, verified receipt and restore; validate current platform policies before implementation. No client-supplied price, receipt trust or arbitrary grant.
- Event path: server-priced, authoritative event wallet and atomic debit plus collection grant; check already-owned before spending. Both paths serialize on account and collection, deduplicate receipts and never auto-equip.
- Ledger tracks source, account, collection, verified receipt/settlement ID, amount/currency where applicable, audit time, and refund status. Refund/revoke must preserve independently valid ownership sources. Duplicate callbacks must not double debit or grant; overlapping payment/event purchases require explicit reconciliation.
- Before enabling: stage isolated schema and rollback tests, duplicate and concurrent acquisition, replay, insufficient funds, receipt spoofing, cross-account isolation, restore/refund, erasure, existing grants, no gameplay delta and all four mobile wardrobe/public rendering paths.

This pass introduces a disabled server-side allowlist/preflight only. No live products, currency, ledger, RPC, payment handler, entitlement grant or production deployment. Prices and currency design remain unapproved.
