\set ON_ERROR_STOP on
\ir account-erasure-write-fence.sql
insert into fence_fixture.accounts(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into fence_fixture.wallet select id,100 from fence_fixture.accounts;
insert into fence_fixture.sessions values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',null),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',null),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000002',now()-interval '1 minute'),
 ('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000003',null);
insert into fence_fixture.approvals values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021',true),
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000023',true);
set role fixture_player;
select set_config('fixture.jwt_sub','00000000-0000-4000-8000-000000000001',false);
select set_config('fixture.jwt_session','00000000-0000-4000-8000-000000000011',false);
select fence_fixture.player_credit('00000000-0000-4000-8000-000000000001',10);
do $$begin
 begin
  perform fence_fixture.player_credit('00000000-0000-4000-8000-000000000002',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_CHANGED' then raise;end if;end;
 begin
  perform fence_fixture.activate_fence('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021');
  raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
 begin
  update fence_fixture.wallet set gold=999;
  raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
set role fixture_gateway;
do $$begin
 begin
  perform fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;end;
 begin
  perform fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000013',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;end;
 begin
  perform fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000012',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_REQUIRED' then raise;end if;end;
end $$;
reset role;
set role fixture_worker;
do $$begin
 begin
  perform fence_fixture.activate_fence('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000021');
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPROVAL_REQUIRED' then raise;end if;end;
end $$;
select fence_fixture.activate_fence('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021');
select fence_fixture.activate_fence('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021');
reset role;
-- Old claims remain set even after session removal; the fence still rejects them.
set role fixture_player;
do $$begin
 begin
  perform fence_fixture.player_credit('00000000-0000-4000-8000-000000000001',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_WRITE_FENCED' then raise;end if;end;
end $$;
reset role;
-- Simulate a newly issued session while erasure is pending; it is not a bypass.
insert into fence_fixture.sessions values ('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000001',null);
set role fixture_gateway;
do $$begin
 begin
  perform fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000015',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_WRITE_FENCED' then raise;end if;end;
end $$;
select fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012',20);
reset role;
delete from fence_fixture.sessions where id='00000000-0000-4000-8000-000000000012';
set role fixture_gateway;
do $$begin
 begin
  perform fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012',10);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;end;
end $$;
reset role;
do $$begin
 if (select gold from fence_fixture.wallet where account_id='00000000-0000-4000-8000-000000000001')<>110
 or (select gold from fence_fixture.wallet where account_id='00000000-0000-4000-8000-000000000002')<>120
 or (select fenced from fence_fixture.accounts where id='00000000-0000-4000-8000-000000000002')
 or exists(select 1 from fence_fixture.sessions where id='00000000-0000-4000-8000-000000000011')
 then raise exception 'fixture state changed unexpectedly';end if;
end $$;
