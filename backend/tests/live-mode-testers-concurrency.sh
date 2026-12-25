#!/usr/bin/env bash
# Refunds racing ordinary saves and test rewards on a real PostgreSQL. Uses a throwaway cluster; nothing outside it is touched.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)";bin="${PG_BIN:-/usr/lib/postgresql/16/bin}";port="${LIVE_MODE_PG_PORT:-5483}"
[ -x "$bin/initdb" ] || { echo "live-mode-testers-concurrency: PostgreSQL not found, set PG_BIN" >&2;exit 1; }
work="${LIVE_MODE_PG_DIR:-$(mktemp -d)}";mkdir -p "$work";as=();[ "$(id -u)" != 0 ] || as=(unshare --user --map-user=1000 --map-group=1000)
"${as[@]}" "$bin/initdb" -D "$work/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$work/data" -o "-p $port -k $work -c listen_addresses= -c fsync=off -c deadlock_timeout=200ms" -l "$work/log" -w start >/dev/null
trap '"${as[@]}" "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1||true;rm -rf "$work/data"' EXIT
q(){ "$bin/psql" -X -q -At -v ON_ERROR_STOP=1 -h "$work" -p "$port" -U postgres -d postgres "$@"; }
q -f "$here/fixtures/live-mode-testers-schema.sql";q -f "$here/../supabase/migrations/20261224165000_live_mode_testers_v1.sql"
q <<'SQL'
create table public.t_sigils(account_id uuid primary key references auth.users(id),n bigint not null);
create function private.live_mode_test_wipe_world_boss_v1(p uuid[]) returns jsonb language plpgsql set search_path='' as $$ begin update public.t_sigils set n=0 where account_id=any(p);return '{}';end $$;
create function public.uid(n int) returns uuid language sql immutable as $$ select (lpad(n::text,8,'0')||'-0000-4000-8000-000000000000')::uuid $$;
insert into auth.users select uid(n) from generate_series(1,4) n;
insert into public.characters(id,account_id,name,class_id) select uid(n+100),uid(n),'Tester'||n,'BASTION' from generate_series(1,4) n;
insert into public.character_wallets select uid(n+100),100000 from generate_series(1,4) n;insert into public.t_sigils select uid(n),0 from generate_series(1,4) n;
insert into public.online_game_states(account_id,character_id,state) select uid(n),uid(n+100),jsonb_build_object('character',jsonb_build_object('id',uid(n+100),'gold',100000),'account','{}'::jsonb,'settings','{}'::jsonb,
  'inventory','{"stacks":[],"capacity":30}'::jsonb,'overflow','{"stacks":[]}'::jsonb,'otherCharacters','[]'::jsonb,'bank','{"capacity":50,"stacks":[{"itemId":"WOOD","quantity":100000},{"itemId":"ORE","quantity":1000}]}'::jsonb,'saved',0) from generate_series(1,4) n;
select count(*) from private.live_mode_testers_add_v1('Tester1,Tester2,Tester3,Tester4','','world_boss');
-- An ordinary save: read, think, write only when the revision is still the same. Earns 3 Gold and 1 WOOD.
create procedure public.play(p uuid,times int) language plpgsql as $$ declare g public.online_game_states%rowtype;s jsonb;done int:=0;begin
  while done<times loop
    select * into g from public.online_game_states where account_id=p;perform pg_sleep(random()*.002);
    s:=jsonb_set(jsonb_set(jsonb_set(g.state,'{character,gold}',to_jsonb((g.state#>>'{character,gold}')::bigint+3)),'{bank,stacks,0,quantity}',to_jsonb((g.state#>>'{bank,stacks,0,quantity}')::bigint+1)),'{saved}',to_jsonb((g.state->>'saved')::int+1));
    update public.online_game_states set state=s,revision=revision+1 where account_id=p and revision=g.revision;
    if found then update public.character_wallets set gold=(s#>>'{character,gold}')::bigint where character_id=g.character_id;done:=done+1;end if;commit;
  end loop;end $$;
-- A test action: 50 Gold, 2 WOOD and a Sigil for 1 ORE.
create function public.test_action(p uuid,receipt text) returns void language plpgsql as $$ declare g public.online_game_states%rowtype;s jsonb;begin
  if not private.live_mode_allows_v1('world_boss',p) then raise exception 'CLOSED';end if;
  select * into g from public.online_game_states where account_id=p for update;perform pg_sleep(random()*.003);
  s:=jsonb_set(jsonb_set(jsonb_set(g.state,'{character,gold}',to_jsonb((g.state#>>'{character,gold}')::bigint+50)),'{bank,stacks,0,quantity}',to_jsonb((g.state#>>'{bank,stacks,0,quantity}')::bigint+2)),'{bank,stacks,1,quantity}',to_jsonb((g.state#>>'{bank,stacks,1,quantity}')::bigint-1));
  update public.online_game_states set state=s,revision=revision+1 where account_id=p;update public.character_wallets set gold=(s#>>'{character,gold}')::bigint where character_id=g.character_id;
  update public.t_sigils set n=n+1 where account_id=p;
  perform private.live_mode_test_record_save_v1('world_boss','run',p,receipt,g.state,s);perform private.live_mode_test_note_v1('world_boss','run',p,receipt,'sigils',1);
end $$;
create procedure public.test_play(p uuid,times int,tag text) language plpgsql as $$ begin for i in 1..times loop begin perform public.test_action(p,tag||i);exception when raise_exception then null;end;commit;end loop;end $$;
SQL
# A slow machine plays less in a second, so refunds wait for actions and not for the clock. At most a minute.
played(){ for _ in $(seq 600);do [ "$(q -c "select count(distinct (account_id,receipt)) from private.live_mode_test_ledger_v1")" -lt "$1" ]||return 0;sleep .1;done;echo "only few test actions after a minute" >&2;return 1; }
pids=()
for n in 1 2 3 4;do q -c "call public.play(uid($n),150)" & pids+=($!);q -c "call public.test_play(uid($n),120,'a$n-')" & pids+=($!);q -c "call public.test_play(uid($n),120,'b$n-')" & pids+=($!);done
# Two owners' windows, each refunding again and again while the testers play.
for call in "live_mode_test_refund_v1()" "live_mode_test_refund_v1('Tester2')";do (for after in 10 30 50 70;do played $after;q -c "select count(*) from private.$call" >/dev/null;done) & pids+=($!);done
played 100;q -c "select distinct note from private.live_mode_test_finish_v1() where what='NOT DONE'" & pids+=($!)
for p in "${pids[@]}";do wait "$p";done
# Whoever was busy at the end is done by running it again, as the guide says.
q -c "select 'NOT DONE: '||note from private.live_mode_test_finish_v1() where what='NOT DONE'"
bad="$(q -c "select format('%s gold %s wallet %s wood %s ore %s sigils %s',s.account_id,s.state#>>'{character,gold}',w.gold,s.state#>>'{bank,stacks,0,quantity}',s.state#>>'{bank,stacks,1,quantity}',t.n) from public.online_game_states s join public.character_wallets w using(character_id) join public.t_sigils t using(account_id)
  where (s.state#>>'{character,gold}')::int<>100450 or w.gold<>100450 or (s.state#>>'{bank,stacks,0,quantity}')::int<>100150 or (s.state#>>'{bank,stacks,1,quantity}')::int<>1000 or t.n<>0 or (s.state->>'saved')::int<>150")"
[ -z "$bad" ] || { echo "ordinary play was changed or a test remained: $bad" >&2;exit 1; }
[ "$(q -c "select count(*) from private.live_mode_test_ledger_v1 where settlement_id is null")" = 0 ]
actions="$(q -c "select count(distinct (account_id,receipt)) from private.live_mode_test_ledger_v1")";settlements="$(q -c "select count(*) from private.live_mode_test_settlements_v1")"
[ "$actions" -gt 50 ] && [ "$settlements" -gt 4 ] || { echo "the race did not happen: $actions actions, $settlements refunds" >&2;exit 1; }
if q -c "select public.test_action(uid(1),'late')" >/dev/null 2>&1;then echo "a test action after the end was accepted" >&2;exit 1;fi
echo "live-mode-testers-concurrency: ok ($actions test actions, 600 ordinary saves, $settlements refunds)"
