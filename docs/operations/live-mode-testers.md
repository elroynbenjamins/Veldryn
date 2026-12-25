# Testers of hidden modes: choose them by name, refund them, release

For World Boss (`world_boss`), Party Events (`party_events`) and Player Market (`player_market`). Everything here is typed in the
Supabase SQL editor of the project. Leave the last part away, or write `'all'`, to mean all three modes. Players cannot call any of it.

## Choose testers

Look first. This changes nothing:

    select * from private.live_mode_testers_preview_v1('Bram, Odin', 'WOLF');

The first text holds **character names**, the second **party names**, both with commas. One of them may stay empty: `''`.
Then the same with `add`:

    select * from private.live_mode_testers_add_v1('Bram, Odin', 'WOLF');
    select * from private.live_mode_testers_add_v1('Bram', '', 'world_boss');

- The whole **account** becomes a tester, with all its characters.
- Large or small letters do not matter. If one name is unknown or unclear, **nobody** is added and the row says why.
- Several players can have a character with the same name. Then you see level, class, start date and social name of each. Choose one
  with `@` and the social name, `'@AllFather'`, or with the account id.
- A party means its members **now**. After members came or went: `select * from private.live_mode_testers_refresh_v1();`
- `warning` tells what somebody cannot test yet: World Boss needs two characters on the account, a Party Event needs a party.
- At most 500 testers per mode. Adding somebody twice is harmless.
- The first `add` of a mode opens it for its testers, at once. The app shows it at the next load of the game, within about 30 seconds.
  The mode itself has to be installed on the server first.
- **Party Events need one more command** after `add`: `select private.party_event_testing_start_v1(7);`. See
  [party-events-tester-runbook.md](party-events-tester-runbook.md).

Who is in, by which name, and how many entries are still to be refunded:

    select * from private.live_mode_testers_list_v1();

Remove, by the words you added with or by the name of today. The player is refunded immediately:

    select * from private.live_mode_testers_remove_v1('Odin', '');
    select * from private.live_mode_testers_remove_v1('', 'WOLF');

Removing a party keeps members you also added by their own name.

## Refund

While a test runs, everything a hidden mode gives to or takes from a tester is written down. A refund gives back what was spent and
takes back what was gained. Look first, then do it:

    select * from private.live_mode_test_refund_preview_v1();
    select * from private.live_mode_test_refund_v1();

With names it is for those players only: `...refund_v1('Bram', '')`. The testers stay testers and start again from nothing.
For the Player Market refund everybody together: two testers traded with each other.

`change` is what the save gained or lost. `not_returned` is what the player had already used, sold or salvaged: it is written off, and
nothing else is taken for it. Normal progress of that week is not touched.

- Test equipment is taken off. Gems the player put into it, and the materials and Gold of its successful upgrades, come back. Materials
  of failed upgrade attempts do not, nor what was spent on training a test companion.
- What finds no room in bank or bag arrives in the reward inbox.
- Sigils, first clears, rankings and other records of the test are deleted.
- A tester gets **no XP** from a hidden mode while refunds are on. XP opens levels, points and content and cannot be taken back safely.
- An app that is open reloads the game by itself at its next action.
- `NOT DONE` in the column `what`: that player was not changed at all, the others were. The usual reasons are a companion from the test
  that is out on a job, or a busy moment. Run it again later. Running it twice is always safe.

Testers who are in several modes can carry things from one test into another, for example sell World Boss loot on the Market. When the
refund of one mode alone would then give something for free, that player gets `NOT DONE ... REFUND_TOGETHER`. Run
`select * from private.live_mode_test_refund_v1();` for all modes at once, then finish that one mode again.

## End the test and release

1. Close the test and refund everybody:

       select * from private.live_mode_test_finish_v1('world_boss');

2. Repeat it while a row says `NOT DONE`. Check that `to_refund` is 0 for everybody in the list.
3. Wait one minute, then open it for all players, one mode at a time:

       select private.live_mode_open_for_everyone_v1('world_boss');

Step 3 refuses while something is not refunded, also when somebody edits the settings row by hand. So everybody starts equal.
After the release `add`, `remove` and `finish` refuse for that mode, also as part of `all`. Name the other modes then: `'party_events, player_market'`.

## Close in an emergency

    select private.live_mode_close_v1('world_boss');               -- for everyone, immediately, also after the release
    select private.live_mode_open_for_testers_v1('world_boss');    -- open again for the testers of before

Closing loses nothing and refunds nothing. After a release, opening again for everyone is `update public.ops_remote_config set enabled=true
where config_key='feature.world_boss.live';`

## Good to know

- Settings rows: `feature.world_boss.live`, `feature.party_events_weekly.live`, `feature.player_market.live` in `public.ops_remote_config`.
  Their test options `{"unlimitedAttempts":true,"refundable":true}` count for testers only. Do not switch `refundable` off during a test:
  what happens afterwards is not written down and stays.
- Test goods a tester gives to somebody else (guild bank, donations) are gone from their account and count as `not_returned`. Ask testers not to.
- Deleting an account deletes its ledger. Its id leaves the list at the next change of the list.
- Undo of the installation: `backend/supabase/release-candidates/live_mode_testers_v1.rollback.sql`. It stops while something is not refunded.
- After a change of upgrade prices during a test, `private.live_mode_upgrade_costs_v1` still holds the prices of the installation.

## For developers

Rules for a mode are at the functions in `backend/supabase/migrations/20261224165000_live_mode_testers_v1.sql` and in
`backend/online/live-mode-test-ledger-v1.ts`. A mode must:

1. After **every** change of a save, in the same transaction and with the save row locked, call `private.live_mode_test_record_save_v1` or
   `recordLiveModeTestSaveV1`. `before` holds the Gold of the wallet, not an older figure. Both saves come from the same reader.
2. Note what lives in its own tables with `private.live_mode_test_note_v1`.
3. Pay no XP while `testing.refundable` is on.
4. Provide `private.live_mode_test_wipe_<mode>_v1(p_accounts uuid[]) returns jsonb`: it deletes the test records of these accounts in the
   mode's own tables, goods in custody included, and never touches a save, a wallet or the ledger. It is called with the save row
   locked, for one account at a time, possibly while other testers still have records. Without it a mode can be neither refunded nor released.

Tests: `pnpm --dir backend test:live-mode-testers`.
