/**
 * World Boss V112 — write the SQL that creates one event.
 *
 * `store.addEvent` is the rule for a valid event, but it needs a database connection the operator does not have at a
 * desk. This command applies the same input rules and writes a SQL file that applies the same database rules
 * (no event with this ID, no overlapping window, at most three events and no repeated boss in a season) and then
 * inserts the event and clears the frozen parties of finished events, all in one transaction. It connects to nothing:
 * the owner reads the file and runs it.
 *
 * Build with tsconfig.online.json, then from `backend`:
 *   node dist/online/backend/online/world-boss-create-event-v112.js --event EVT_HOLLOW_1 --boss hollowroot
 *     --starts 2027-01-18T00:00:00Z --ends 2027-02-01T00:00:00Z --shop-closes 2027-02-01T00:00:00Z
 *     --hp 565000 [--season SEASON_1] [--out create-event.sql]
 */
import {writeFileSync} from 'node:fs';
import {WORLD_BOSS_SEASON_EVENTS_V108} from '../src/server/combat/v2/world-boss-rankings-v108';
import {WORLD_BOSS_ROTATION_V108,createWorldBossEventV108,type WorldBossIdV108} from '../src/server/combat/v2/world-boss-season-v108';

const EVENT=/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const fail=(code:string):never=>{throw Error('world_boss_v112_'+code);};

export interface WorldBossCreateEventOptionsV112{
 readonly eventId:string;readonly bossId:WorldBossIdV108;readonly startsAtMs:number;readonly endsAtMs:number;
 readonly shopClosesAtMs:number;readonly worldMaxHp:number;readonly seasonId?:string;
}
/** The SQL that creates this event, or an error when the event itself is invalid. Every value in it is checked first. */
export function worldBossCreateEventSqlV112(options:WorldBossCreateEventOptionsV112):string{
 const made=createWorldBossEventV108({eventId:options.eventId,bossId:options.bossId,startsAtMs:options.startsAtMs,endsAtMs:options.endsAtMs,worldMaxHp:options.worldMaxHp});
 const e=made.event,shop=options.shopClosesAtMs,season=options.seasonId;
 // The same rules as `store.addEvent`. The ID patterns allow letters, digits, _ and - only, so the values are safe to write out.
 if(!EVENT.test(e.eventId)||!Number.isSafeInteger(shop)||shop<e.endsAtMs)return fail('invalid_event');
 if(season!==undefined&&!EVENT.test(season))return fail('invalid_event');
 const iso=(ms:number)=>new Date(ms).toISOString();
 return [
  '-- World Boss event '+e.eventId+' ('+e.bossId+')',
  '--   fights  '+iso(e.startsAtMs)+'  to  '+iso(e.endsAtMs),
  '--   chests and Sigil Shop stay open until  '+iso(shop),
  '--   boss health  '+e.worldMaxHp.toLocaleString('en-US')+(season?'    season  '+season:'    season  (this event alone)'),
  '-- Creates the event only. Who can enter is the separate feature.world_boss.live switch.',
  '-- Refuses, changing nothing, when: the ID exists, the window overlaps another event (start to shop close),',
  '-- the season already has '+WORLD_BOSS_SEASON_EVENTS_V108+' events, or this boss is already in the season.',
  'begin;',
  'do $create$',
  'declare',
  " v_event text := '"+e.eventId+"';",
  " v_boss text := '"+e.bossId+"';",
  ' v_start bigint := '+e.startsAtMs+';',
  ' v_end bigint := '+e.endsAtMs+';',
  ' v_shop bigint := '+shop+';',
  ' v_hp bigint := '+e.worldMaxHp+';',
  ' v_season text := '+(season?"'"+season+"'":'null')+';',
  ' v_now bigint := floor(extract(epoch from clock_timestamp())*1000);',
  'begin',
  " if exists(select 1 from world_boss_v110.events where event_id=v_event) then raise exception 'EVENT_EXISTS'; end if;",
  " if exists(select 1 from world_boss_v110.events where starts_at_ms<v_shop and shop_closes_at_ms>v_start) then raise exception 'EVENT_OVERLAPS'; end if;",
  ' if v_season is not null then',
  '  if (select count(*) from world_boss_v110.events where coalesce(season_id,event_id)=v_season)>='+WORLD_BOSS_SEASON_EVENTS_V108+" then raise exception 'SEASON_FULL'; end if;",
  "  if exists(select 1 from world_boss_v110.events where coalesce(season_id,event_id)=v_season and boss_id=v_boss) then raise exception 'SEASON_BOSS_REPEATED'; end if;",
  ' end if;',
  ' insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,revision,season_id)',
  '  values(v_event,v_boss,v_start,v_end,v_shop,v_hp,'+made.world.remainingHp+','+made.world.revision+',v_season);',
  ' -- Frozen parties of events that ended more than a day ago, except one a reserved attempt still needs.',
  ' delete from world_boss_v110.rosters r where',
  '  (not exists(select 1 from world_boss_v110.events e where e.event_id=r.event_id) or',
  '   exists(select 1 from world_boss_v110.events e where e.event_id=r.event_id and e.ends_at_ms<v_now-86400000)) and',
  "  not exists(select 1 from world_boss_v110.accounts a where a.account_id=r.account_id and a.event_id=r.event_id and a.doc#>>'{reservation,roster,digest}'=r.digest);",
  'end',
  '$create$;',
  'commit;',''].join('\n');
}

/** Canonical production provisioning: the entire fortnight is open; next rotation starts at shop close.
 * The V116 database guard independently verifies adjacency and rotation. No automatic activation. */
export function worldBossCreateFlexibleEventSqlV116(options:WorldBossCreateEventOptionsV112):string{
 const start=options.startsAtMs,end=start+14*86400000;
 if(!Number.isSafeInteger(start)||start<0||start%86400000!==0||new Date(start).getUTCDay()!==1||
    options.endsAtMs!==end||options.shopClosesAtMs!==end||options.eventId.startsWith('test-'))return fail('flexible_window');
 // No silent insertion into the old schema. The reviewed migration must be installed first.
 return worldBossCreateEventSqlV112(options).replace("begin;\ndo $create$", "begin;\ndo $policy$ begin if not exists(select 1 from pg_trigger where tgrelid=to_regclass('world_boss_v110.events') and tgname='world_boss_flexible_event_schedule_v116' and tgenabled='O') then raise exception 'WORLD_BOSS_FLEXIBLE_POLICY_MISSING'; end if; end $policy$;\ndo $create$");
}

function main(argv:readonly string[]):void{
 const flag=(name:string)=>{const i=argv.indexOf('--'+name);return i>=0?argv[i+1]:undefined;};
 const time=(name:string)=>{const v=flag(name),ms=v&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;
  if(!Number.isSafeInteger(ms))throw Error('invalid --'+name+' (a full time with zone, like 2027-01-15T12:00:00Z)');return ms;};
 const eventId=flag('event'),bossId=flag('boss') as WorldBossIdV108|undefined,hp=Number(flag('hp'));
 if(!eventId||!bossId||!WORLD_BOSS_ROTATION_V108.includes(bossId)||!flag('starts')||!flag('ends')||!flag('shop-closes')||!flag('hp')){
  console.error('usage: world-boss-create-event-v112 --event <id> --boss <'+WORLD_BOSS_ROTATION_V108.join('|')+'> --starts <time> --ends <time> '+
   '--shop-closes <time> --hp <boss health> [--season <id>] [--out <file>]');
  process.exitCode=2;return;
 }
 const sql=worldBossCreateFlexibleEventSqlV116({eventId,bossId,startsAtMs:time('starts'),endsAtMs:time('ends'),shopClosesAtMs:time('shop-closes'),worldMaxHp:hp,seasonId:flag('season')});
 const out=flag('out');
 if(out){writeFileSync(out,sql,'utf8');console.log('Written to '+out+'. Nothing was changed; read it, then run it.');}else console.log(sql);
}
if(require.main===module)main(process.argv.slice(2));
