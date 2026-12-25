/**
 * World Boss V112 sizing: the two read-only queries (`supabase/ops/world-boss-sizing-*.sql`) on a disposable
 * embedded Postgres, through to the proposal the command prints.
 *
 *   pnpm --dir backend exec tsc -p tsconfig.online.json
 *   node backend/tests/world-boss-sizing-sql-v112.mjs
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
const built=join(resolve(process.env.WB_ONLINE_BUILD||fileURLToPath(new URL('../dist/online',import.meta.url))),'backend');
const {proposeWorldBossEventSizeV112}=require(join(built,'online/world-boss-size-event-v112.js'));
const {measureWorldBossStrengthV112,readWorldBossSaveSampleV112}=require(join(built,'online/world-boss-measure-strength-v112.js'));
const {wbAccountState}=require(join(built,'online/tests/world-boss-fixtures-v112.js'));
const sql=name=>readFileSync(new URL('../supabase/'+name,import.meta.url),'utf8');
const activitySql=sql('ops/world-boss-sizing-activity-preview.sql'),previousSql=sql('ops/world-boss-sizing-previous-event-preview.sql');
const sampleSql=sql('ops/world-boss-sizing-save-sample-preview.sql');
// Both queries only read.
for(const text of [activitySql,previousSql,sampleSql])assert.doesNotMatch(text.replace(/--.*$/gm,''),/\b(insert|update|delete|truncate|alter|drop|create|grant)\b/i);

const db=await PGlite.create();
await db.exec('create role anon;create role authenticated;create role service_role;'+
 'create table public.player_activity_daily(account_id uuid not null,activity_date date not null,primary key(account_id,activity_date));'+
 'create table public.online_game_states(account_id uuid primary key,revision bigint not null default 1,state jsonb);');
await db.exec(sql('migrations/20261224170100_world_boss_runtime_v110.sql'));

const id=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const DAY=86_400_000,today=new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),new Date().getUTCDate()));
const day=ago=>new Date(today.getTime()-ago*DAY).toISOString().slice(0,10);
let serial=0;
/** One account: the levels and classes of its characters in saved order, and how many days ago it played. */
async function account(characters,playedDaysAgo,state){
 const accountId=id(++serial),[active,...others]=characters.map(([level,classId])=>({character:{id:id(1_000_000+ ++serial),level,classId}}));
 await db.query('insert into public.online_game_states(account_id,state) values($1,$2::jsonb)',
  [accountId,JSON.stringify(state===undefined?{character:active.character,otherCharacters:others}:state)]);
 for(const ago of playedDaysAgo)await db.query('insert into public.player_activity_daily values($1,$2::date)',[accountId,day(ago)]);
 return accountId;
}
// Latest week (1–7 days ago): three eligible accounts and one with a single character.
await account([[30,'RAVAGER'],[20,'DAWNKEEPER']],[1,3,9]);                                    // party average 25, also week 2
await account([[60,'IRONWARDEN'],[58,'HEXWEAVER'],[56,'DAWNKEEPER'],[5,'RAVAGER']],[7]);      // four characters: the fourth stays home
await account([[12,'KNIFE_DANCER'],[4,'STONECALLER'],[2,'BASTION']],[2]);                     // average 6
await account([[40,'RAVAGER']],[1,2]);                                                        // one character: not eligible
// Earlier weeks only.
await account([[25,'RAVAGER'],[25,'WAYFINDER']],[10]);                                        // week 2
await account([[25,'RAVAGER'],[25,'WAYFINDER']],[22,27]);                                     // week 4
await account([[25,'RAVAGER'],[25,'WAYFINDER']],[29]);                                        // older than the window
// Played today only: the unfinished day is left out. A save with no character and an odd save never break the read.
await account([[25,'RAVAGER'],[25,'WAYFINDER']],[0]);
await account([],[1],{});
await account([],[1],{character:{id:id(9),level:'high',classId:'RAVAGER'},otherCharacters:[{character:{level:10}},{nothing:true},7]});

const row=(await db.query(activitySql)).rows[0];
const activity=typeof row.sizing==='string'?JSON.parse(row.sizing):row.sizing;
assert.deepEqual(activity.weeklyEligible,[4,2,0,1]);     // the odd save holds two readable characters
assert.deepEqual(activity.weeklyActive,[6,2,0,1]);
assert.equal(activity.partyOfThree,2);
assert.deepEqual(activity.levelBuckets,{'5':2,'25':1,'55':1});   // 6 and (1+10)/2 share a bucket; 25; (60+58+56)/3
assert.deepEqual(activity.classes,{RAVAGER:2,DAWNKEEPER:2,IRONWARDEN:1,HEXWEAVER:1,KNIFE_DANCER:1,STONECALLER:1,BASTION:1});
assert.equal(JSON.stringify(activity).includes('00000000-0000-4000'),false,'no account is named');

const first=proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:[row]});
assert.equal(first.eligibleAccounts,4);assert.equal(first.partyOfThreeShare,.5);assert.equal(first.onBandShare,.5);
assert.equal(first.basis,'first_event_assumptions');assert.ok(first.proposal.worldMaxHp>0);

// The save sample: eligible accounts of the latest week only, saves and nothing else, the same pick on a second run.
const sample=(await db.query(sampleSql)).rows;
assert.equal(sample.length,4);
assert.deepEqual(Object.keys(sample[0]),['state']);
assert.deepEqual((await db.query(sampleSql)).rows,sample);
// Those stand-in saves are not real characters: every one is skipped, none stops the run.
const unreadable=measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:readWorldBossSaveSampleV112(sample)});
assert.equal(unreadable.measuredParties,0);assert.equal(unreadable.skippedSaves,3);assert.equal(unreadable.singleCharacterSaves,1);
assert.throws(()=>proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:[row],strength:unreadable}),/invalid_strength/);

// Real saves through the same path: stored, sampled, fought, sized.
const real=[['IRONWARDEN','WAYFINDER','STONECALLER'],['RAVAGER','DAWNKEEPER']].map(classes=>wbAccountState('hollowroot',classes.map(classId=>({classId}))));
for(const save of real){
 const accountId=id(++serial);
 await db.query('insert into public.online_game_states(account_id,state) values($1,$2::jsonb)',[accountId,JSON.stringify(save)]);
 await db.query('insert into public.player_activity_daily values($1,$2::date)',[accountId,day(4)]);
}
const fought=measureWorldBossStrengthV112({bossIds:['hollowroot'],saves:readWorldBossSaveSampleV112(JSON.stringify((await db.query(sampleSql)).rows))});
assert.equal(fought.measuredParties,2);assert.equal(fought.skippedSaves,3);
assert.ok(fought.bosses.hollowroot.averageImpact>.7);
const sized=proposeWorldBossEventSizeV112({bossId:'hollowroot',activity:(await db.query(activitySql)).rows,strength:fought});
assert.equal(sized.proposal.strengthBasis,'measured');assert.equal(sized.eligibleAccounts,6);
assert.equal(sized.proposal.damagePerAttempt.exposed,fought.bosses.hollowroot.damagePerAttempt.exposed.mean);
await db.query('delete from public.player_activity_daily where activity_date=$1::date',[day(4)]);

// No event has ended: the second query answers nothing.
const now=Date.now();
const event=(eventId,bossId,startAgoDays,endAgoDays)=>db.query('insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,'+
 'shop_closes_at_ms,world_max_hp,remaining_hp) values($1,$2,$3,$4,$4,1000000,$5)',[eventId,bossId,now-startAgoDays*DAY,now-endAgoDays*DAY,eventId==='EVT_OLD'?0:250000]);
await event('EVT_RUNNING','sunscar',1,-2);
assert.equal((await db.query(previousSql)).rows.length,0);

// Two ended events: the later one is read. It started 8 days ago, so "before" is days 9–15.
await event('EVT_OLD','hollowroot',40,37);
await event('EVT_LAST','hollowroot',8,5);
const rank=(eventId,n,attempts,damage,impact)=>db.query('insert into world_boss_v110.rankings(event_id,account_id,display_name,attempts,'+
 'credited_damage,impact,best_attempt_damage,reached_at_ms) values($1,$2,$3,$4,$5,$6,$5,1)',[eventId,id(n),'Player '+n,attempts,damage,impact]);
await rank('EVT_LAST',1,3,400_000,2.4);await rank('EVT_LAST',2,2,300_000,1.1);await rank('EVT_OLD',1,1,9,0.1);
const prevRow=(await db.query(previousSql)).rows[0];
const previous=typeof prevRow.previous==='string'?JSON.parse(prevRow.previous):prevRow.previous;
assert.deepEqual(previous,{eventId:'EVT_LAST',bossId:'hollowroot',worldMaxHp:1000000,remainingHp:250000,participants:2,attempts:5,impact:3.5,
 creditedDamage:700000,eligibleBefore:2});

const second=proposeWorldBossEventSizeV112({bossId:'sunscar',activity:[row],previous:[prevRow]});
assert.equal(second.basis,'previous_event');assert.equal(second.previousEventId,'EVT_LAST');
assert.equal(second.proposal.assumptions.participationRate,1);assert.equal(second.proposal.assumptions.attemptsPerParticipant,2.5);

// The days before the event are gone (rolled up and pruned): the count is reported as unknown, not as zero.
await db.query('delete from public.player_activity_daily where activity_date<$1::date',[day(8)]);
const pruned=(await db.query(previousSql)).rows[0].previous;
assert.equal((typeof pruned==='string'?JSON.parse(pruned):pruned).eligibleBefore,null);
await db.close();
console.log('world-boss-sizing-sql-v112: ok');
