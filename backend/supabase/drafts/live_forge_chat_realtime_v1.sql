-- Promote to a generated Supabase migration after local/staging verification.
-- No new player-write path, history RPC, or additional persisted chat rows.
begin;
create or replace function private.forge_world_feed_visible_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null
 and not exists (
  select 1 from public.player_profile_extensions p
  where p.account_id=p_account_id and (p.visibility<>'public' or p.world_feed_opt_out)
 );
$$;
revoke all on function private.forge_world_feed_visible_v1(uuid) from public,anon,authenticated;
grant execute on function private.forge_world_feed_visible_v1(uuid) to authenticated;
drop policy if exists forge_world_feed_visibility_v1 on public.world_milestone_feed;
create policy forge_world_feed_visibility_v1
 on public.world_milestone_feed as restrictive for select to authenticated
 using (kind not in ('forge_epic','forge_legendary','forge_mythic')
 or (not public.party_social_blocked_v16(account_id)
     and private.forge_world_feed_visible_v1(account_id)));
-- Prevent clients publishing forged messages even if default grants are broad.
revoke insert,update,delete,truncate on public.world_milestone_feed from anon,authenticated;
grant select on public.world_milestone_feed to authenticated;
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='world_milestone_feed')
 then alter publication supabase_realtime add table public.world_milestone_feed;
 end if;
end $$;
commit;
