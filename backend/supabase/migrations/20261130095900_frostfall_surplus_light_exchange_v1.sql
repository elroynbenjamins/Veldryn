-- Frostfall 2026 surplus exchange. Account-wide, inventory-backed, exactly-once.
-- Does not enable the event, change guild progress, or mint reputation/prestige.
create table public.frostfall_light_exchange_2026 (
 account_id uuid not null references auth.users(id) on delete cascade,
 request_key text not null check(request_key ~ '^[A-Za-z0-9_-]{8,96}$'),
 character_id uuid not null,
 mode text not null check(mode in ('tokens','gold')),
 quantity integer not null check(quantity between 1 and 1000),
 reward integer not null check(reward>0),
 receipt jsonb not null,
 created_at timestamptz not null default now(),
 primary key(account_id,request_key),
 check((mode='tokens' and quantity%10=0 and reward=quantity/2) or (mode='gold' and reward=quantity))
);
alter table public.frostfall_light_exchange_2026 enable row level security;
revoke all on public.frostfall_light_exchange_2026 from public,anon,authenticated;
grant select on public.frostfall_light_exchange_2026 to service_role;

-- Internal helper uses the real event schedule and earned milestone, not client time.
-- Token settlement is limited to the four crafting windows' maximum of 1,000 lights.
create function public.frostfall_light_exchange_mode_2026(p_account_id uuid)
returns text language plpgsql stable security invoker set search_path='' as $$
declare e public.live_events; t timestamptz:=now(); finish timestamptz; grace timestamptz;
begin
 select * into e from public.live_events where event_id='EVT_ANNUAL_012_2026';
 if not found or e.starts_at is null or e.ends_at is null then return 'closed';end if;
 finish:=least(e.ends_at,'2026-12-27 00:00:00+00'::timestamptz);
 grace:=least(coalesce(e.grace_ends_at,e.ends_at+interval '2 days'),'2026-12-29 00:00:00+00'::timestamptz);
 if t>=greatest('2026-12-27 00:00:00+00'::timestamptz,grace) then return 'gold';end if;
 if not e.enabled or t<greatest(e.starts_at,'2026-12-03 00:00:00+00'::timestamptz) or t>=grace then return 'closed';end if;
 if t>=finish then return 'tokens';end if;
 if exists(select 1 from public.guild_members m join public.guild_winter_hearth_2026_milestones h on h.guild_id=m.guild_id and h.percent=100 where m.account_id=p_account_id) then return 'tokens';end if;
 return 'closed';
end $$;
revoke all on function public.frostfall_light_exchange_mode_2026(uuid) from public,anon,authenticated;
grant execute on function public.frostfall_light_exchange_mode_2026(uuid) to service_role;

create function public.frostfall_light_exchange_snapshot_2026()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); g public.online_game_states; used bigint; stock bigint;
begin
 if a is null then raise exception 'AUTH_REQUIRED';end if;
 select * into g from public.online_game_states where account_id=a;
 if not found or g.character_id is null then return jsonb_build_object('mode','closed','stock',0,'tokenLightsRemaining',0);end if;
 select coalesce(sum(quantity),0) into used from public.frostfall_light_exchange_2026 where account_id=a and mode='tokens';
 select coalesce(sum(greatest(0,(x->>'quantity')::bigint)),0) into stock
 from jsonb_array_elements(coalesce(g.state#>'{inventory,stacks}','[]'::jsonb)) x
 where x->>'itemId'='FROSTFALL_CHRISTMAS_LIGHTS_2026' and coalesce((x->>'locked')::boolean,false)=false
 and not (coalesce(g.state#>'{settings,lockedItemIds}','[]'::jsonb) ? 'FROSTFALL_CHRISTMAS_LIGHTS_2026')
 and not (coalesce(g.state#>'{settings,favoriteItemIds}','[]'::jsonb) ? 'FROSTFALL_CHRISTMAS_LIGHTS_2026');
 return jsonb_build_object('mode',public.frostfall_light_exchange_mode_2026(a),'stock',stock,'tokenLightsRemaining',greatest(0,1000-used),'characterId',g.character_id);
end $$;
revoke all on function public.frostfall_light_exchange_snapshot_2026() from public,anon,authenticated;
grant execute on function public.frostfall_light_exchange_snapshot_2026() to authenticated;

create function public.frostfall_light_exchange_redeem_2026(p_character_id uuid,p_mode text,p_quantity integer,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); g public.online_game_states; old public.frostfall_light_exchange_2026; gid uuid;
 mode_now text; s jsonb; x jsonb; stacks jsonb:='[]'; remaining int; take int; available bigint;
 reward int; used bigint; balance bigint; wallet bigint; receipt jsonb; event_id constant text:='EVT_ANNUAL_012_2026';
begin
 if a is null then raise exception 'AUTH_REQUIRED';end if;
 if p_character_id is null or p_mode is null or p_mode not in ('tokens','gold') or p_quantity is null or p_quantity not between 1 and 1000
 or (p_mode='tokens' and p_quantity%10<>0) or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,96}$' then raise exception 'LIGHT_EXCHANGE_INVALID';end if;
 -- Same account/row lock as the normal gameplay commit, so concurrent claims or switches cannot overwrite this debit.
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||a::text,0));
 select * into g from public.online_game_states where account_id=a for update;
 select * into old from public.frostfall_light_exchange_2026 where account_id=a and request_key=p_request_key;
 if found then
  if old.character_id<>p_character_id or old.mode<>p_mode or old.quantity<>p_quantity then raise exception 'LIGHT_EXCHANGE_NONCE_CONFLICT';end if;
  return old.receipt;
 end if;
 if g.character_id is distinct from p_character_id then raise exception 'LIGHT_EXCHANGE_CHARACTER_CHANGED';end if;
 if not exists(select 1 from public.characters where id=p_character_id and account_id=a) then raise exception 'LIGHT_EXCHANGE_CHARACTER_CHANGED';end if;
 -- Lock guild and membership before checking completion; claim-period eligibility requires no guild.
 select guild_id into gid from public.guild_members where account_id=a order by joined_at desc limit 1;
 if gid is not null then
  perform 1 from public.guilds where id=gid for update;
  perform 1 from public.guild_members where account_id=a and guild_id=gid for share;
 end if;
 mode_now:=public.frostfall_light_exchange_mode_2026(a);
 if mode_now<>p_mode then raise exception 'LIGHT_EXCHANGE_CLOSED';end if;
 if p_mode='tokens' then
  select coalesce(sum(quantity),0) into used from public.frostfall_light_exchange_2026 where account_id=a and mode='tokens';
  if used+p_quantity>1000 then raise exception 'LIGHT_EXCHANGE_LIMIT';end if;
 end if;
 s:=g.state;
 if coalesce(s#>'{settings,lockedItemIds}','[]'::jsonb) ? 'FROSTFALL_CHRISTMAS_LIGHTS_2026'
 or coalesce(s#>'{settings,favoriteItemIds}','[]'::jsonb) ? 'FROSTFALL_CHRISTMAS_LIGHTS_2026' then raise exception 'LIGHT_EXCHANGE_PROTECTED';end if;
 remaining:=p_quantity;
 for x in select value from jsonb_array_elements(coalesce(s#>'{inventory,stacks}','[]'::jsonb)) loop
  if x->>'itemId'='FROSTFALL_CHRISTMAS_LIGHTS_2026' and coalesce((x->>'locked')::boolean,false)=false and remaining>0 then
   available:=greatest(0,(x->>'quantity')::bigint);take:=least(remaining,available)::int;remaining:=remaining-take;
   if available>take then stacks:=stacks||jsonb_build_array(jsonb_set(x,'{quantity}',to_jsonb(available-take)));end if;
  else stacks:=stacks||jsonb_build_array(x);end if;
 end loop;
 if remaining<>0 then raise exception 'LIGHT_EXCHANGE_STOCK';end if;
 s:=jsonb_set(s,'{inventory,stacks}',stacks);
 if p_mode='tokens' then
  reward:=p_quantity/2;
  balance:=coalesce((s#>>array['account','eventCurrencyBalanceById',event_id])::bigint,0);
  if balance<0 or balance+reward>9007199254740991 then raise exception 'LIGHT_EXCHANGE_OVERFLOW';end if;
  s:=jsonb_set(s,'{account,eventCurrencyBalanceById}',coalesce(s#>'{account,eventCurrencyBalanceById}','{}'::jsonb)||jsonb_build_object(event_id,balance+reward));
 else
  reward:=p_quantity;
  select gold into wallet from public.character_wallets where character_id=p_character_id for update;
  if not found or wallet<0 or wallet+reward>9007199254740991 then raise exception 'LIGHT_EXCHANGE_WALLET';end if;
  update public.character_wallets set gold=wallet+reward,updated_at=now() where character_id=p_character_id;
  update public.characters set gold=wallet+reward,updated_at=now() where id=p_character_id and account_id=a;
  s:=jsonb_set(s,'{character,gold}',to_jsonb(wallet+reward));
 end if;
 update public.online_game_states set state=s,revision=revision+1,updated_at=now() where account_id=a;
 receipt:=jsonb_build_object('characterId',p_character_id,'mode',p_mode,'quantity',p_quantity,'reward',reward,'requestKey',p_request_key);
 insert into public.frostfall_light_exchange_2026(account_id,request_key,character_id,mode,quantity,reward,receipt)
 values(a,p_request_key,p_character_id,p_mode,p_quantity,reward,receipt);
 return receipt;
end $$;
revoke all on function public.frostfall_light_exchange_redeem_2026(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.frostfall_light_exchange_redeem_2026(uuid,text,integer,text) to authenticated;
