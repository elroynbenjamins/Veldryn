# Player Market: test it with chosen players, refund them, release it

Everything here is typed in the Supabase SQL editor of the project. Players cannot call any of it. Names, parties and refunds work the
same for all hidden modes and are explained in [live-mode-testers.md](live-mode-testers.md). This page is only what is special about the Market.

Do every step on **staging** first, then on production.

## 1. Install (once, by a developer)

1. Apply these migrations in this order. They open nothing.

       20261224165000_live_mode_testers_v1.sql
       20261224190000_market_catchup_layers_v4_v17.sql
       20261224191000 to 20261224195900 (the ten files with _market_ in the name)

2. Deploy the game function, so that the app learns which modes an account may see.
3. Apply `market_release_activation_v18.sql`, then `market_equipment_activation_v23.sql`, then `market_buy_orders_activation_v26.sql` from `backend/supabase/release-candidates`. The
   first one opens trading with materials, the second trading with gear, the third buy orders for
   materials. **Nobody sees anything yet**: the tester list is still empty.
   If only the first file is applied, only materials can be traded, without buy orders.

## 2. Let testers in

At least two accounts are needed, because nobody can buy from himself. Choose them by character or party name:

    select * from private.live_mode_testers_preview_v1('Bram, Odin', 'WOLF', 'player_market');   -- only looks
    select * from private.live_mode_testers_add_v1('Bram, Odin', 'WOLF', 'player_market');

The testers need app version 2.0.7 or later. In the tab **Account** they see **Player Market** after the next load of the game.

- Testers trade only with testers. Nobody else sees the Market, its listings or its deliveries.
- Testers have no daily limits and no limit on trades between the same two players. Price range, fee, level rule and the 20 listings
  per player stay, so what they see is what everybody gets later. `private.live_mode_testers_list_v1()` shows who is in.
- The Market tells them that everything is undone after the test.

## 3. Take somebody out

    select * from private.live_mode_testers_remove_v1('Odin', '', 'player_market');

This refunds Odin and deletes what he had in the Market. What he sold to other testers stays with them until they are refunded too. Until then such
a gear copy exists twice; both cannot be put on sale at once.

## 4. Undo the test

Always everybody together, because testers traded with each other:

    select * from private.live_mode_test_refund_preview_v1('', '', 'player_market');   -- only looks
    select * from private.live_mode_test_refund_v1('', '', 'player_market');

Every listing, purchase, sale, fee, delivery and buy order is undone; Gold set aside for an order is back at once. Gold and items are as if the Market had never been used, and what the players
earned in ordinary play in between stays. What cannot be undone: a bought item that was already used, or Gold that was already spent, is
written off for its holder (`not_returned`), while the other side still gets everything back. Materials put into upgrading a bought gear
copy that was then sold on are not returned either. They remain testers. A row that says `NOT DONE` changed nothing for that player: run it again.

`MARKET_GOODS_FROM_BEFORE_THE_TEST` means that this player still has a listing or delivery from a time without refunds. They have to cancel
it and collect it, then run the refund again.

`REFUND_TOGETHER` means that this player carried something from this test into another one: run `select * from private.live_mode_test_refund_v1();` for all modes at once, then repeat the command.

## 5. Close

| What you want | Command |
|---|---|
| **Close it for the testers.** They can still cancel their listings and collect their deliveries. Nothing is lost. Somebody who listed in the last five minutes may see the menu entry again only after the next run of the five-minute job. | `select private.live_mode_close_v1('player_market');` |
| Open it again for the same testers | `select private.live_mode_open_for_testers_v1('player_market');` |
| **Emergency stop.** Nothing moves any more, for anybody: no listing, buying, cancelling or collecting. Use it when goods or Gold look wrong. | `update private.market_runtime_guard_v1 set trading_enabled=false where singleton;` |
| End the emergency stop | `update private.market_runtime_guard_v1 set trading_enabled=true where singleton;` |
| Stop only gear. Gear listings and deliveries wait where they are. | `update private.market_equipment_guard_v8 set equipment_transfers_enabled=false where singleton;` |
| Stop only buy orders. Open ones wait, their owners can cancel them, and expired ones still return the Gold. | `update private.market_order_guard_v26 set orders_enabled=false where singleton;` |

During an emergency stop listings and deliveries wait where they are. A refund also works then.

## 6. Release for everybody

    select * from private.live_mode_test_finish_v1('player_market');            -- closes and refunds everybody
    select * from private.live_mode_testers_list_v1('player_market');           -- to_refund must be 0 everywhere
    select private.live_mode_open_for_everyone_v1('player_market');             -- a minute later

The daily limits of `private.market_abuse_limit_policy_v17` count from then on. Closing after the release is the same command as above. Players
then still see the Market entry while they have goods in it, and can take them out.

## 7. Look after it

    -- Must all be 0: Gold or goods that do not add up, and expired listings that could not be returned.
    select count(*) from private.market_expiry_problems_v24;
    select count(*) from private.market_custody_holds_v1 where status='held' and expires_at<now()-interval '1 hour';

Every five minutes the server returns expired listings to their owners. That needs the extension `pg_cron`; `select * from cron.job where
jobname='veldryn-market-worker';` must show one row.

Deleting an account: the procedure in `account-deletion-manual-procedure.sql` also empties the Market for that account.

## For developers

- Access: `private.market_access_v24` asks the shared tester list, in every public function and for both sides of a trade. The release
  flags in the app stay `false`; the entry comes from `liveModes` in the game load.
- Undo of the installation: close the Market, refund everybody, set `trading_enabled=false`. The objects can then stay; they are idle.
- Tests: `pnpm --dir backend test:market-readiness`, `pnpm --dir backend test:player-market` (needs a local PostgreSQL, see
  `backend/tests/market-v24-pg-harness.mjs`), `pnpm --dir apps/mobile test:market`.
- Look at the screens: `apps/mobile/src/dev/MarketReview.tsx`.
