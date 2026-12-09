-- Restrictive: existing membership/channel policies must still allow the message.
-- System messages have no sender and remain visible.
create policy chat_messages_blocked_accounts_read_guard_v1
on public.chat_messages as restrictive for select to authenticated
using (account_id is null or not public.party_social_blocked_v16(account_id));
