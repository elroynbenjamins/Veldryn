# Player safety moderation — 2.0.1

Reports submitted through the player profile are stored in `public.social_player_reports_v1`. They are not automatically sanctions, and reporting does not block the target. The table is service-role-only; never grant ordinary players access to report rows or expose a service key in the mobile client.

## Operator queue

An authorized operator can use the Supabase Dashboard Table Editor for `social_player_reports_v1` (filter `status = open`, oldest first) or the SQL Editor. The following read-only query shows the open queue and optional message evidence. Treat reports and account identifiers as confidential.

```sql
select r.id, r.created_at, r.reason, r.reporter_account_id,
       r.target_account_id, r.channel_type, r.channel_id,
       r.message_id, m.body as reported_message
from public.social_player_reports_v1 r
left join public.chat_messages m on m.id = r.message_id
where r.status = 'open'
order by r.created_at, r.id
limit 100;
```

Review context before deciding whether to dismiss or act. Use existing authorized moderation procedures for any sanctions; updating the report status alone does not mute or ban an account. Set `reviewed_at` and `review_note` when changing status, retain the review record, and do not disclose the reporter to the target. Review the open queue at least daily (within 24 hours), with an assigned operator and coverage for absences. A database ledger alone does not establish that reports are actively reviewed.

## Release acceptance (two dedicated QA accounts)

- Open an actual player profile from World, Guild and Party chat, Friends and Rankings. Block and Report must open within the profile, not behind it. Cancel/back must not submit or block.
- Submit a report for each reason. Confirm success; harassment/spam from a chat row must retain the matching message ID. Confirm the ledger row with the operator; duplicate submission must not create another row in the same 24-hour window. Verify errors are visible.
- Block the other QA account. Verify immediate chat removal in all cached channels, removal of friendships and pending requests, search exclusion, persistence on app restart, and explicit unblock through Friends. Verify another signed-in account does not inherit the block.
- Verify the production migrations for `set_player_block`, `blocked_player_list` and `report_social_player_v1`; do not test against unsuspecting live players. Confirm RLS/permissions prevent ordinary authenticated users from reading reports.
- Run CI and perform the above on physical iOS and Android devices before claiming release readiness. The operator must confirm their review process is staffed before submission.
