-- Hosted staging rollback only. Run after candidate in a transaction.
-- Actual hosted account loader and canonical CAS commit RPC; no Edge credentials.
do $test$
declare a constant uuid:='f1260000-0000-4000-8000-000000000031'; loaded jsonb; s jsonb; next_state jsonb; r jsonb; saved jsonb; v bigint; definition text; start_ms bigint:=floor(extract(epoch from timestamptz '2026-12-29 00:00:01+00')*1000)::bigint; claim_ms bigint:=floor(extract(epoch from timestamptz '2027-01-07 23:59:59+00')*1000)::bigint;
begin
 if exists(select 1 from auth.users where id=a) or exists(select 1 from private.remembrance_release_attestations_2026) then raise exception 'fixture requires clean staging identities and attestations';end if;
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,'2026-12-01 00:00+00','{}');
 loaded:=public.load_online_game_server_v1(a);v:=(loaded->>'version')::bigint;
 s:='{"version":11,"account":{},"character":null,"otherCharacters":[]}'::jsonb;
 r:=jsonb_build_object('state',s,'version',v+1,'accountId',a,'guildPveEffort','[]'::jsonb);
 if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-init',repeat('a',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'fixture commit mismatch';end if;
 v:=v+1;
 next_state:=jsonb_set(s,'{account}',jsonb_build_object('unlockedCosmeticPetIds',jsonb_build_array('EVT_PET_013'),'remembranceRedemptionsByYear',jsonb_build_object('2026',jsonb_build_array(jsonb_build_object('rewardId','EVT_PET_013','redeemedAtMs',start_ms)))));
 r:=jsonb_build_object('state',next_state,'version',v+1,'accountId',a,'guildPveEffort','[]'::jsonb);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-pet',repeat('b',64),r,'[]'::jsonb,null);
  raise exception 'disabled event committed';
 exception when others then if sqlerrm<>'remembrance_closed' then raise;end if;end;
 if exists(select 1 from public.server_action_receipts where account_id=a and idempotency_key='remembrance-fixture-pet') then raise exception 'failed commit leaked receipt';end if;
 update public.live_events set enabled=true,grace_ends_at='2027-01-08 00:00+00' where event_id='EVT_ANNUAL_001_2026';
 definition:=pg_get_functiondef('private.guard_remembrance_redemption_2026()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-29 00:00:01+00'')');
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-pet',repeat('b',64),r,'[]'::jsonb,null);
  raise exception 'unattested event committed';
 exception when others then if sqlerrm<>'remembrance_unavailable' then raise;end if;end;
 insert into private.remembrance_release_attestations_2026(event_id,actual_release_at,verified_at,evidence_reference) values
 ('EVT_ANNUAL_010_2026','2026-10-10 12:00+00','2026-10-11 00:00+00','SYNTHETIC STAGING ONLY'),
 ('EVT_ANNUAL_012_2026','2026-12-03 12:00+00','2026-12-04 00:00+00','SYNTHETIC STAGING ONLY'),
 ('EVT_ANNUAL_001_2026','2026-12-29 00:00+00','2026-12-29 00:00+00','SYNTHETIC STAGING ONLY');
 if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-pet',repeat('b',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'pet response mismatch';end if;
 if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-pet',repeat('b',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'pet replay mismatch';end if;
 if not exists(select 1 from public.online_game_states where account_id=a and revision=v+1 and state=next_state) then raise exception 'pet persistence mismatch';end if;
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-pet',repeat('c',64),r,'[]'::jsonb,null);
  raise exception 'changed hash replay accepted';
 exception when others then if sqlerrm<>'idempotency_key_conflict' then raise;end if;end;
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-stale',repeat('c',64),r,'[]'::jsonb,null);
  raise exception 'stale version accepted';
 exception when others then if sqlerrm<>'stale_state' then raise;end if;end;
 v:=v+1;s:=next_state;saved:=r;
 next_state:=jsonb_set(s,'{account,unlockedCosmeticPetIds}',jsonb_build_array('EVT_PET_013','EVT_PET_014'));
 next_state:=jsonb_set(next_state,'{account,remembranceRedemptionsByYear,2026}',(s#>'{account,remembranceRedemptionsByYear,2026}')||jsonb_build_array(jsonb_build_object('rewardId','EVT_PET_014','redeemedAtMs',start_ms)));
 r:=jsonb_build_object('state',next_state,'version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-extra',repeat('d',64),r,'[]'::jsonb,null);
  raise exception 'second pet accepted';
 exception when others then if sqlerrm<>'remembrance_spent' then raise;end if;end;
 r:=jsonb_build_object('state',s#-'{account,remembranceRedemptionsByYear,2026}','version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-erase',repeat('e',64),r,'[]'::jsonb,null);
  raise exception 'ledger erase accepted';
 exception when others then if sqlerrm<>'remembrance_invalid_ledger' then raise;end if;end;
 definition:=pg_get_functiondef('private.guard_remembrance_redemption_2026()'::regprocedure);
 execute replace(definition,'2026-12-29 00:00:01+00','2027-01-07 23:59:59+00');
 next_state:=jsonb_set(s,'{account,unlockedEmoteIds}',jsonb_build_array('emote_frostfall_wave'));
 next_state:=jsonb_set(next_state,'{account,remembranceRedemptionsByYear,2026}',(s#>'{account,remembranceRedemptionsByYear,2026}')||jsonb_build_array(jsonb_build_object('rewardId','emote_frostfall_wave','redeemedAtMs',claim_ms)));
 r:=jsonb_build_object('state',next_state,'version',v+1,'accountId',a,'guildPveEffort','[]'::jsonb);
 if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-emote',repeat('f',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'claim-period redemption failed';end if;
 v:=v+1;s:=next_state;
 definition:=pg_get_functiondef('private.guard_remembrance_redemption_2026()'::regprocedure);
 execute replace(definition,'2027-01-07 23:59:59+00','2027-01-08 00:00:00+00');
 next_state:=jsonb_set(s,'{account,unlockedEmoteIds}',jsonb_build_array('emote_frostfall_wave','emote_aurora_chime'));
 next_state:=jsonb_set(next_state,'{account,remembranceRedemptionsByYear,2026}',(s#>'{account,remembranceRedemptionsByYear,2026}')||jsonb_build_array(jsonb_build_object('rewardId','emote_aurora_chime','redeemedAtMs',claim_ms)));
 r:=jsonb_build_object('state',next_state,'version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-late',repeat('1',64),r,'[]'::jsonb,null);
  raise exception 'late commit accepted';
 exception when others then if sqlerrm<>'remembrance_closed' then raise;end if;end;
 if public.commit_online_game_guild_pve_v1(a,v-2,null,'remembrance-fixture-pet',repeat('b',64),saved,'[]'::jsonb,null) is distinct from saved then raise exception 'historical replay after expiry failed';end if;
 next_state:=jsonb_set(s,'{account,fixtureMarker}','true'::jsonb);
 r:=jsonb_build_object('state',next_state,'version',v+1,'accountId',a);
 if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fixture-normal',repeat('2',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'ordinary save blocked';end if;
 if (select count(*) from public.server_action_receipts where account_id=a and action='online_game_v1')<>4 then raise exception 'unexpected receipt count';end if;
 if has_function_privilege('authenticated','private.guard_remembrance_redemption_2026()','EXECUTE') or has_function_privilege('service_role','private.guard_remembrance_redemption_2026()','EXECUTE') then raise exception 'private function privilege leak';end if;
end $test$;

-- Complete the four-voucher account-wide allowance through the actual commit
-- path on an independent synthetic account. All state and evidence roll back.
do $full$
declare
 a constant uuid:='f1260000-0000-4000-8000-000000000032'; loaded jsonb; s jsonb; ns jsonb; r jsonb; v bigint; definition text;
 claim_ms bigint:=floor(extract(epoch from timestamptz '2027-01-07 23:59:59+00')*1000)::bigint; item record; seq integer:=0;
begin
 if exists(select 1 from auth.users where id=a) then raise exception 'fixture identity exists';end if;
 definition:=pg_get_functiondef('private.guard_remembrance_redemption_2026()'::regprocedure);
 execute replace(definition,'2027-01-08 00:00:00+00','2027-01-07 23:59:59+00');
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,'2026-12-01 00:00+00','{}');
 loaded:=public.load_online_game_server_v1(a);v:=(loaded->>'version')::bigint;
 s:='{"version":11,"account":{"remembranceRedemptionsByYear":{"2026":[]}},"character":null,"otherCharacters":[]}'::jsonb;
 r:=jsonb_build_object('state',s,'version',v+1,'accountId',a);
 perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-all-init',repeat('3',64),r,'[]'::jsonb,null);v:=v+1;
 -- Missing individual source proof is a hard rejection even when the festival is published.
 delete from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_012_2026';
 ns:=jsonb_set(s,'{account,unlockedCosmeticPetIds}',jsonb_build_array('EVT_PET_015'));
 ns:=jsonb_set(ns,'{account,remembranceRedemptionsByYear,2026}',jsonb_build_array(jsonb_build_object('rewardId','EVT_PET_015','redeemedAtMs',claim_ms)));
 r:=jsonb_build_object('state',ns,'version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-source-missing',repeat('4',64),r,'[]'::jsonb,null);
  raise exception 'missing source accepted';
 exception when others then if sqlerrm<>'remembrance_unavailable' then raise;end if;end;
 insert into private.remembrance_release_attestations_2026(event_id,actual_release_at,verified_at,evidence_reference) values
 ('EVT_ANNUAL_012_2026','2026-12-03 12:00+00','2026-12-04 00:00+00','SYNTHETIC STAGING ONLY');
 -- A receipt without the canonical ownership addition cannot spend a voucher.
 r:=jsonb_build_object('state',ns#-'{account,unlockedCosmeticPetIds}','version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-no-ownership',repeat('5',64),r,'[]'::jsonb,null);
  raise exception 'receipt without ownership accepted';
 exception when others then if sqlerrm<>'remembrance_grant_failed' then raise;end if;end;
 for item in select * from (values
 ('EVT_PET_015','unlockedCosmeticPetIds'),
 ('EVT_UNIT_012','unlockedCombatCompanionIds'),
 ('emote_lantern_watch','unlockedEmoteIds'),
 ('emote_frostfall_wave','unlockedEmoteIds')) t(id,owned_key)
 loop
  seq:=seq+1;
  ns:=jsonb_set(s,array['account',item.owned_key],coalesce(s#>array['account',item.owned_key],'[]'::jsonb)||jsonb_build_array(item.id));
  ns:=jsonb_set(ns,'{account,remembranceRedemptionsByYear,2026}',(s#>'{account,remembranceRedemptionsByYear,2026}')||jsonb_build_array(jsonb_build_object('rewardId',item.id,'redeemedAtMs',claim_ms)));
  r:=jsonb_build_object('state',ns,'version',v+1,'accountId',a);
  if public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-all-'||seq,repeat('6',64),r,'[]'::jsonb,null) is distinct from r then raise exception 'voucher commit mismatch';end if;
  v:=v+1;s:=ns;
 end loop;
 if not exists(select 1 from public.online_game_states where account_id=a and revision=v and jsonb_array_length(state#>'{account,remembranceRedemptionsByYear,2026}')=4 and state=s) then raise exception 'all four vouchers not persisted';end if;
 ns:=jsonb_set(s,'{account,unlockedEmoteIds}',(s#>'{account,unlockedEmoteIds}')||jsonb_build_array('emote_aurora_chime'));
 ns:=jsonb_set(ns,'{account,remembranceRedemptionsByYear,2026}',(s#>'{account,remembranceRedemptionsByYear,2026}')||jsonb_build_array(jsonb_build_object('rewardId','emote_aurora_chime','redeemedAtMs',claim_ms)));
 r:=jsonb_build_object('state',ns,'version',v+1,'accountId',a);
 begin
  perform public.commit_online_game_guild_pve_v1(a,v,null,'remembrance-fifth-voucher',repeat('7',64),r,'[]'::jsonb,null);
  raise exception 'fifth voucher accepted';
 exception when others then if sqlerrm<>'remembrance_invalid_ledger' then raise;end if;end;
 if (select count(*) from public.server_action_receipts where account_id=a and action='online_game_v1')<>5 then raise exception 'failed grant wrote receipt';end if;
end $full$;
