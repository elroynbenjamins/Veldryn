# Launch60 potion custody rehearsal — 3 December 2026

Private successor to #2284, pinned 8ab317497ac78f138e39dcf24503f70de3916d79. Not a migration or public gameplay adapter.

## Settlement rules under review
- The trusted start proof freezes account, character, boss, input digest, potion identity and 0–3 allocated copies. The gateway supplies only identity and attempt ID, not a result or quantity.
- Reserve under the same character bag lock used by finish. One unresolved attempt per character; duplicate start does not debit twice. Bag-only funding in this fixture.
- Only a trusted terminal issuer writes usage evidence. The gateway cannot issue or change receipts or stock directly. Match stored boss, account, character, input/event digest, launch ruleset, item and cap before settlement.
- Actual used copies stay consumed on victory, wipe and timeout. Return only unused stock to the original bag. Victory invokes the existing launch completion fixture in the same transaction. Failed completion rolls back the refund and hold finalization. Missing/ambiguous evidence leaves stock held; no blind refund or auto-expiry.
- Replay returns the original usage without another stock change. The earlier standalone completion service is still a separate test role; production must not expose a bypass.

## Potion acquisition: authored source inspection
Source at the pinned parent: apps/mobile/src/content/alchemy.ts, herbalism.ts, world-map.ts and crafting-gold-cost.ts; shared healing fractions in backend/src/shared/healing-potion-catalog.ts.
| Draught | Healing | Alchemy level | Herbs per copy | Gold per copy | Base brewing seconds | Herb source |
|---|---:|---:|---|---:|---:|---|
| Dewleaf | 20% | 1 | 10 Dewleaf | 25 | 60 | Greenfields, Herbalism 1 |
| Riverheart | 35% | 25 | 25 River Mint | 110 | 105 | Silverbrook, Herbalism 8 |
| Oathbloom | 50% | 60 | 20 Dewleaf + 10 Oathblossom | 360 | 150 | King's Road, Herbalism 60 for Oathblossom |

Three copies cost 75/330/1080 Gold and 180/315/450 base brewing seconds respectively; excluding gathering, boosts, training, tool requirements and travel. All three herb source zones are authored in Asterfall (combat floors 1, 5, 20). Region location is not proof of actual gathering access. In particular, Oathbloom at profession level 60 must not be required for ordinary level-45 boss preparation merely because King's Road is accessible. Riverheart is a proposed baseline; preserve Oathbloom as optional high-investment aid pending the actual class matrix and profession pacing. No recipe, ingredient or unlock changes.

## Outstanding
The SQL uses a synthetic bag and superuser-owned SECURITY DEFINER functions in an ephemeral database, not the authoritative persisted GameState, actual equipped slot, reservation issuer, restricted deployment owner or save revision fencing. Production must integrate with existing shared save lifecycle (including account/character serialization, activity/custody, overflow handling, and real terminal engine event evidence). Cancellation before a fight, mixed potion identities, manual potion timing and ambiguous crash recovery are not implemented. Current QA engine potion plan only covers Sand Tyrant/Frost Wyrm; Fallen Knight is a synthetic custody case, not balance verification. No CI success claimed; no live deployment, migration or release activation.
