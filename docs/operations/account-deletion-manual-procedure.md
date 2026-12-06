# Manual account deletion procedure

For iOS 2.0 and Android 2.0. The app lets a signed-in player (including a guest) request deletion under
Settings → Data & Privacy → Online account deletion. The app promises: **the account and its data are
deleted within 30 days of the request, and the request can be withdrawn until deletion starts.**
Nothing deletes accounts automatically. This procedure is how each request is fulfilled.

Who runs it: the owner, in the Supabase SQL editor of the production project.
How often: check for requests at least once a week, so no request waits longer than 30 days.

## 1. Find open requests

```sql
select account_id, status, requested_at, now() - requested_at as waiting
from private.online_account_deletion_requests_v1
where status in ('pending_review','reviewing')
order by requested_at;
```

A request is authentic by construction: only the signed-in owner of the account can create it, with a
typed confirmation and a live session. No further identity check is needed. Do not delete an account on
the strength of an email or a chat message; ask the player to submit the request in the app.

Wait at least 7 days after `requested_at` before deleting, so a player who changes their mind can
withdraw. A withdrawn request has status `cancelled` and must not be acted on.

## 2. Delete the account

Open [account-deletion-manual-procedure.sql](account-deletion-manual-procedure.sql), paste the account
ID on the marked line and run the whole script. It is a single transaction: either the account is
completely deleted or nothing changes.

What it does, in order:

1. Refuses unless the account exists and has an open request.
2. Refuses in the cases of section 3.
3. For finished co-op runs the account started with other players, moves "started by" to another member
   so those players keep the run and their reward records.
4. Deletes the account's event dungeon completions and its Apple purchase records (bindings,
   transactions, subscription snapshots, stored notifications).
5. Deletes the Auth user. The database then removes everything else that belongs to the account:
   characters, inventory, bank, progress, chat messages, friends, guild membership, co-op membership,
   Google Play purchase links, sessions and sign-in identities. Fields in other players' or staff records
   that merely name the account (for example "last edited by") are set to empty.

There are no file storage buckets on production, so there are no files to remove.

## 3. When the script stops

| Message | Meaning | What to do |
|---|---|---|
| `ACCOUNT_NOT_FOUND` | Wrong ID, or already deleted. | Check the ID. |
| `NO_OPEN_DELETION_REQUEST` | No request, or the player withdrew it. | Do nothing. |
| `ACCOUNT_OWNS_A_GUILD` | Deleting would leave a guild without an owner. | Ask the player to hand over or disband the guild in the game, then run the script again. If the player does not respond, decide who takes the guild; this needs a developer. |
| `UNFINISHED_SHARED_COOP_RUN` | Other players are in a co-op run this account started. | Run the script again a day later. |
| `STAFF_ACCOUNT` | A staff or operator account with audit history. | Not handled here. Needs a developer. |
| Any other error | Something this procedure did not foresee. Nothing was changed. | Keep the message and ask a developer. Do not remove checks from the script. |

If a request cannot be completed within 30 days, tell the player why before the deadline.

## 4. Afterwards

- The request row disappears with the account, so the list in section 1 is the to-do list.
- Keep a private log outside the database: date, and that a request was fulfilled. Do not log the email.
- Store subscriptions are not cancelled by deletion. The app tells the player to cancel in the App Store
  or Google Play; Apple and Google keep their own purchase records.
- A deleted player who signs up again starts empty. Past Apple purchases cannot be restored to the new
  account, because each purchase is tied to the deleted account.

## 5. What has and has not been verified

- The script was run on staging on 2026-12-06 against a non-existent account with a rollback: every
  statement is valid there. The unmodified script correctly refused with `ACCOUNT_NOT_FOUND`.
- **No real account has been deleted with it yet.** Before the first production use, delete one
  disposable staging account that has a character, a guild membership and a sandbox Apple purchase, and
  confirm the player can no longer sign in (step 9 of the sandbox test script).
- Foreign keys were read from production on 2026-12-06: 172 cascade, 20 set to empty, 11 block. Of the 11
  blocking ones, only guild ownership and event dungeon completions concern ordinary players; the rest
  are staff tables. New tables added later may add blockers; the script then stops safely.
- The rule in step 3 of section 2 (hand a finished co-op run to another member) is a proposal and should
  be confirmed by the owner.
