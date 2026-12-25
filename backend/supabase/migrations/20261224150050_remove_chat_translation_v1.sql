-- Manual chat translation was never released and has been removed from the app.
-- Dropping the table also drops its link to auth.users, which locks that table for a moment:
-- give up quickly instead of making every sign-in wait. Running it again is safe.
begin;
set local lock_timeout='3s';
drop function if exists public.claim_chat_translation_v1();
drop table if exists private.chat_translation_quota_v1;
commit;
