-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261002072017.
-- Original recorded SQL follows unchanged.
begin;
create or replace function private.is_staff_account_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from private.player_staff_badges_v1 where account_id=p_account_id and enabled) or exists(select 1 from public.liveops_admin_users where account_id=p_account_id and enabled); $$;
revoke all on function private.is_staff_account_v1(uuid) from public,anon,authenticated;
create or replace function private.reject_staff_social_target_v1()
returns trigger language plpgsql security definer set search_path='public,private'
as $$ declare target_id uuid; begin for target_id in select nullif(to_jsonb(new)->>key,'')::uuid from unnest(array['account_id','recipient_account_id','owner_account_id','leader_account_id']) key where to_jsonb(new) ? key loop if private.is_staff_account_v1(target_id) then raise exception 'STAFF_ACCOUNT_SOCIAL_RESTRICTED'; end if; end loop; return new; end; $$;
create or replace function private.keep_staff_profiles_private_v1()
returns trigger language plpgsql security definer set search_path='public,private'
as $$ begin if private.is_staff_account_v1(new.account_id) then new.profile_visibility:='private'; end if; return new; end; $$;
do $$ declare table_name text; begin foreach table_name in array array['guild_members','guild_applications','guild_invitations_v1','guild_invites','guilds','party_members','party_invitations_v1','parties'] loop if to_regclass('public.'||table_name) is not null then execute format('drop trigger if exists staff_social_target_guard on public.%I',table_name); execute format('create trigger staff_social_target_guard before insert or update on public.%I for each row execute function private.reject_staff_social_target_v1()',table_name); end if; end loop; end; $$;
drop trigger if exists staff_profile_privacy_guard on public.player_profiles;
create trigger staff_profile_privacy_guard before insert or update on public.player_profiles for each row execute function private.keep_staff_profiles_private_v1();
delete from public.guild_invitations_v1 where recipient_account_id in (select account_id from private.player_staff_badges_v1 where enabled);
delete from public.guild_invites where account_id in (select account_id from private.player_staff_badges_v1 where enabled);
delete from public.guild_applications where account_id in (select account_id from private.player_staff_badges_v1 where enabled);
delete from public.party_invitations_v1 where recipient_account_id in (select account_id from private.player_staff_badges_v1 where enabled);
delete from public.party_members where account_id in (select account_id from private.player_staff_badges_v1 where enabled);
delete from public.guild_members where account_id in (select account_id from private.player_staff_badges_v1 where enabled);
commit;
