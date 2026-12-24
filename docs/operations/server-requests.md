# Server requests: caches, delays and rollout

What the servers and the app keep for a short time, how long a change needs to reach players, and how to roll the savings out and back. Request counts are from the logs of one day (24 December 2026).

## How long a change takes to reach players

| Change | Reaches players after | Why |
| --- | --- | --- |
| Maintenance mode, new minimum version (`app_release_policy`) | at most 30 s | gameplay, coop and scouting keep the last good policy for 30 s per running copy |
| `force_after` time that was set earlier | at once | the time is compared on every request |
| Closing Scouting | writes at once, menu entry at most 60 s | only `scouting/status` is cached (open 60 s, closed 10 s); every action checks the gate again in its own transaction |
| Opening Scouting | at most 10 s, then the app's own 5-minute check | same cache |
| Event schedule | at most 5 min, start and end within about 20 s | the app sets one timer for the next known start or end |
| Paid badges and code rewards | at once | purchase, restore and code ask for a fresh read; opening the profile re-reads after one minute |
| Other badge changes, other players' new names | at most 5 min | badge poll and chat name cache |
| Chat, friend and guild badges | at most about 65 s | badge poll; open chats are live and a return to the app reads at once |

**Before destructive work: switch maintenance on, wait 30 seconds, then start.** The gate may still let requests through until then.

No cache keeps a failure. After a failed read the next request asks again.

## What the local login check may be used for

`backend/online/supabase-jwt-verify.ts` checks a login token without asking Supabase Auth. It cannot see that a session was ended or an account was deleted; such a token stays valid until it expires (one hour). It is used for `scouting/status` only, which returns the same yes or no to everyone. Writes, purchases, admin routes and private saves keep the check with Supabase Auth. If the token cannot be judged locally, for example with a new kind of signing key, Auth decides as before.

## What a cold start sends

Read from `App.tsx` and the online hooks for a signed-in guild leader who lands on Home with the chat bar on. It is a count from the code, not a recording.

| Request | Before | After |
| --- | --- | --- |
| Release policy, patch notes | 2 | 2 |
| Game load (`gameplay`) | 1 | 1 |
| Presence, own badges | 2 | 2 |
| Party state and active character | 2 | 2 |
| Badge snapshot (`social_notification_snapshot`) | 1 | 1 |
| Guild membership, project rewards, open applications | 3 | 0, part of snapshot v2 |
| Event window (`visible_live_events`) | 1 | 0, already in the game load |
| Dungeon reminder (time zone, pending) | 2 | 2 |
| `scouting/status` | 1 | 1 |
| World chat: messages at start and again when the live connection opens | 2 | 2 |
| World chat: identities, sender names | 1 + 2 | 1 + 1 |
| Guild card on Home (check-in, roster, activity, rewards) | 4 | 4 |
| **Total** | **24** | **19** |

While playing, the badge group drops from up to 4 requests every 30 s to 1 every 60 s, own badges from 60 s to 5 min, the event window from 60 s to 5 min, and a scheduled party poll from 2 requests to 1. Opening Skills no longer sends an unused loadout read. The event check of the game load itself still runs every 2 minutes.

Hidden modes send nothing extra: the game load says which modes are open for the account.

Polls that send requests stop or stay silent in the background. A new poll uses `runWhileForeground` or `runAtWhileForeground` from `apps/mobile/src/online/foreground-tasks.ts`.

## Rollout

Each step works without the later ones and needs the owner's approval.

1. **Gameplay and coop** with the policy cache. Check: normal play works, `app_release_policy` reads from the servers fall.
2. **Scouting**, together with the policy cache. First compare the deployed source with the new build: the logs suggest that the running version has no release gate. If so, this deploy also starts to enforce the minimum version on Scouting. Test an iOS and an Android build on staging before production.
3. **Migration `20261224160000`**: four indexes. It waits at most a few seconds for a lock and changes no data.
4. **Migration `20261224160100`**: `social_notification_snapshot_v2`. Apps that ask before it exists use version 1 and try again after 30 minutes.
5. **Store build** with the app changes. Android 2.0.6 keeps its old polling until the player updates.

### Rollback

- Steps 1 and 2: deploy the previous function version. No data changes.
- Step 3: run `backend/supabase/release-candidates/20261224160000_server_request_indexes_v1.rollback.sql`.
- Step 4: run `backend/supabase/release-candidates/20261224160100_social_notification_snapshot_v2.rollback.sql`. Apps fall back to version 1 by themselves.
- To make maintenance mode immediate again, set `RELEASE_POLICY_TTL_MS` in `backend/online/release-gate.ts` to 0 and deploy gameplay, coop and scouting.

## What to measure

Count requests by path 24 hours after each step.

| Path | Before, per day | Expected |
| --- | --- | --- |
| `app_release_policy` from the servers | 45,000 | about 10,000 after steps 1 and 2 |
| `/auth/v1/user` from the servers | 97,000 | about 55,000 after step 2 |
| `scouting/status` | 42,000 | about 5,000 with the store build |
| Badge group (snapshot, membership, rewards, applications) | 55,000 | 11,000 to 28,000 with the store build |
| `chat_sender_names_v1` | 26,000 | about 5,000 with the store build |

The expected values are upper-bound estimates from one day of logs, not results.
