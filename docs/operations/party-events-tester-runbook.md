# Party Events: test them hidden, then release them

Everything here is typed in the Supabase SQL editor of the project. Do it on staging first. Players cannot call any of it.
Who tests is the shared list of all hidden modes: [live-mode-testers.md](live-mode-testers.md). This page is only what is special to
Party Events.

## What a tester needs

- A **party of 2 to 4 players in which at least two are testers, the party leader among them.** Only the leader can start an event.
  Members who are not on the list see nothing and cannot join.
- An app build with the new Party Event screens. Older apps keep working and show nothing new, also for a tester.

## Start testing

1. Add the testers, by character name or by party name. The simplest is the whole party:

       select * from private.live_mode_testers_add_v1('', 'WOLF', 'party_events');

2. Switch the test on, here for 7 days. **Without this step a listed tester still sees nothing.**

       select private.party_event_testing_start_v1(7);

3. In the app: Social, Party, open the Party Event, choose a story and a difficulty, start. The others tap **Join the event**.

Step 2 can be repeated at any time to change something. All numbers, with what you get when you leave them away:

    select private.party_event_testing_start_v1(7, 60, 10);

- `7`: days until the test ends by itself (1 to 14).
- `60`: how many times faster than normal play counts (1 to 240). Supplies are smaller by the same factor. At 60, one minute of
  hunting counts as one hour. The speed is fixed per event when it starts.
- `10`: runs per account and week that pay a reward (0 to 50). More runs and all fights are unlimited, they just pay nothing.

## What to try in the app

The box **Test event** on the event screen has the shortcuts. Only testers get them, and the server checks that too.

| Button | What it does |
| --- | --- |
| Finish this stage | Fills points, goals and supplies of the running stage |
| Next day | Closes today's vote and opens the next one |
| Fight the finale now | Saves the gear of everyone and fights the boss |
| Fight the finale again | Same boss, with the gear worn now. As often as you like |
| Fight again | Repeats the last encounter of the party path |
| Start over | Ends this run for the whole party. A new one can start at once |

One full round takes about ten minutes:

1. Start, let the others join, give some supplies, look at the event goals.
2. Vote on the party path, press **Next day**, open the result. If it was a fight, press **Watch the fight**.
3. Save your gear, then **Fight the finale now** and **Watch the finale**.
4. Collect the reward, open the Sigil shop, buy something, apply a name colour.
5. Look at the rankings. During a test they show test runs only, and players never see them.
6. **Start over** with another story. There are four stories and three difficulties.

## Look and help

    select private.party_event_testing_overview_v1();              -- what is on, until when, how many testers and events
    select private.party_event_test_reset_v1('Bram', '');          -- gives up the test event of these players, by names
    select * from private.live_mode_testers_list_v1();             -- who is in, and what is still to be refunded

## Refund

    select * from private.live_mode_test_refund_preview_v1('', 'WOLF', 'party_events');
    select * from private.live_mode_test_refund_v1('', 'WOLF', 'party_events');

- Comes back: supplies that were delivered and whatever else was spent.
- Is taken back: Gold, items, pets, companions, profile sets and name colours from rewards and from the Sigil shop, all Sigils and
  Renown, all test events and rankings. A name colour from before the test is put on again.
- Is kept: everything the player did next to the test. Hunting for an event is ordinary play and keeps its loot and XP.
- Test runs pay **no XP**, because XP cannot be taken back safely. The reward screen says so.

`REFUND_TOGETHER` means that this player carried something from this test into another one: run `select * from private.live_mode_test_refund_v1();` for all modes at once, then repeat the command.

## Stop

    select private.party_event_testing_stop_v1();

Closes all test events and hides Party Events again. It refunds nothing; do that before or after, both work.

## Release for everyone

1. Finish the test. This closes the list and refunds everybody. Repeat it while a row says `NOT DONE`:

       select * from private.live_mode_test_finish_v1('party_events');

2. Wait one minute, then:

       select private.live_mode_open_for_everyone_v1('party_events');
       select private.party_event_release_v1();

The second line refuses until the first one is done. The event of the running week opens at once for every party. Events run one week and
rest two, so release early in an event week.

## Close in an emergency

    select private.live_mode_close_v1('party_events');
    select private.party_event_close_v1();

Works before and after the release, for everyone. Events, rewards and Sigils are kept. To open again after a release, first open the list
(see the shared page), then `select private.party_event_release_v1();`.

## Install and undo

Order: `20261224165000_live_mode_testers_v1.sql`, `20261224180000_party_events_live_service_v1.sql`,
`20261224180100_party_events_tester_controls_v1.sql`, then the Edge Functions. All of them leave Party Events closed.
Undo: `backend/supabase/release-candidates/party_events_live_service_v1.rollback.sql`, after everybody is refunded.

Tests: `pnpm --dir backend test:party-events-live`.
