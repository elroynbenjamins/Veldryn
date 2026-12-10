-- Staging rollback only; install candidate in same transaction first.
do $test$
declare a uuid:=gen_random_uuid(); h jsonb:='{"version":1,"ledger":{"training":[],"camps":[],"claims":[]},"claims":{},"claimRequests":[],"surveys":{},"surveyOutcomes":{}}';
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 set local role service_role;
 insert into private.scouting_full_history_v1(account_id,payload) values(a,h);
 if (select payload from private.scouting_full_history_v1 where account_id=a) is distinct from h then raise exception 'history mismatch';end if;
 begin update private.scouting_full_history_v1 set payload=jsonb_set(h,'{ledger,wallets}','{}') where account_id=a;raise exception 'wallet duplication accepted';exception when check_violation then null;end;
 reset role;
 if has_table_privilege('authenticated','private.scouting_full_history_v1','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon','private.scouting_full_history_v1','SELECT,INSERT,UPDATE,DELETE') then raise exception 'history exposed';end if;
 if not (select relrowsecurity from pg_class where oid='private.scouting_full_history_v1'::regclass) then raise exception 'RLS missing';end if;
end $test$;
