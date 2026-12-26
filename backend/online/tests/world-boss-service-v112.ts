/**
 * Hidden World Boss service evidence: the reserve / fight / settle transaction
 * (V109) around the V108 rules, with real shared-engine fights of REAL saved
 * characters (V112) and an in-memory store. Nothing here is live.
 *
 * The roster source is the production one (`createWorldBossLiveRosterSourceV112`)
 * reading in-memory saves through a two-statement SQL stand-in, so ownership,
 * companions, the tonic check, freezing and thawing are the shipped code.
 *
 * Build with tsconfig.online.json and run from `backend`.
 */
import {strict as assert} from 'node:assert';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {worldBossRosterBenchmarkV108} from '../../src/server/combat/v2/world-boss-balance-v108';
import {openWorldBossChestV108,worldBossDamageChestRollV108} from '../../src/server/combat/v2/world-boss-chest-opening-v108';
import {WORLD_BOSS_TONIC_IDS_V112,fightWorldBossV112,playWorldBossAttemptV112,worldBossCombatPortsV112,worldBossPartyDigestV112,
 type WorldBossFighterV112,type WorldBossFrozenPartyV112,type WorldBossReplayV112} from '../../src/server/combat/v2/world-boss-fight-v112';
import {createWorldBossEventV108} from '../../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_DEAD_WORKER_MS_V109,WORLD_BOSS_STUCK_ATTEMPT_MS_V109,attackWorldBossV109,buyWorldSigilItemV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossOverviewV109,
 worldBossRankingsV109,worldBossReplayV109,WORLD_BOSS_SERVICE_V109_LIVE,type WorldBossFightRequestV109,
 type WorldBossPortsV109} from '../../src/server/combat/v2/world-boss-service-v109';
import type {WorldBossPartyStoreV112,WorldBossSqlV110} from '../../src/server/combat/v2/world-boss-store-pg-v110';
import {WorldBossMemoryStoreV109} from '../../src/server/combat/v2/__tests__/world-boss-memory-store-v109';
import {createWorldBossLiveRosterSourceV112,worldBossCharacterIdsV112,worldBossPartyFromStateV112} from '../world-boss-live-v112';
import {wbAccountState,type WbMember} from './world-boss-fixtures-v112';

assert.equal(WORLD_BOSS_SERVICE_V109_LIVE,false);
const account=(letter:string)=>'00000000-0000-4000-8000-00000000000'+letter;
const A=account('a'),B=account('b'),C=account('c');
// Account A owns five characters: the largest party an account can field. Two of them have the SAME companion equipped.
const MEMBERS:Readonly<Record<string,readonly WbMember[]>>={
 [A]:[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER',companionId:'UNIT_002'},{classId:'STONECALLER',companionId:'UNIT_002'},
  {classId:'RAVAGER'},{classId:'DAWNKEEPER'}],
 [B]:[{classId:'HEXWEAVER'},{classId:'DAWNKEEPER'}],
 [C]:[{classId:'KNIFE_DANCER'},{classId:'DAWNKEEPER'}],
};
const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR,E='EVT_HOLLOW_1',SAVE_REVISION=7;
const VIGOR='GREATER_VIGOR_TONIC',WARD='GREATER_WARD_TONIC';
assert.ok(WORLD_BOSS_TONIC_IDS_V112.includes(VIGOR)&&WORLD_BOSS_TONIC_IDS_V112.includes(WARD));
const FIVE_ROLES=['tank','damage','support','damage','support'] as const;
// Forty full-party attempts' worth of world HP: the handful of attempts fought below never leaves the Armored phase.
const WORLD_HP=40*worldBossRosterBenchmarkV108('hollowroot','armored',FIVE_ROLES);
const secret=new Uint8Array(32).fill(7);
const realRoll=worldBossDamageChestRollV108(secret);
const FIRST_DAMAGE_CHEST='wb108:'+E+':'+A+':damage_1';

function world(worldMaxHp=WORLD_HP){
 const store=new WorldBossMemoryStoreV109();
 const made=createWorldBossEventV108({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp});
 store.addEvent({event:made.event,world:made.world,campLevels:{fortifications:0,fieldProvisions:0,siegecraft:0},shopClosesAtMs:START+14*24*HOUR});
 const state={now:START+HOUR,seeds:0,fights:0,failFights:0,frozen:0,
  /** A tonic the save still shows although it is gone (another session spent it after the save was read). */
  staleTonic:null as null|{accountId:string;itemId:string},
  /** Companions on a hosted scouting trip (the answer if anything asks), and fights that never come back (a killed worker reports nothing). */
  scouting:[] as string[],killFights:0};
 const saves=new Map<string,GameState>(Object.entries(MEMBERS).map(([accountId,members])=>[accountId,wbAccountState('hollowroot',members)]));
 const ids=(accountId:string)=>worldBossCharacterIdsV112(saves.get(accountId)!);
 // The account save as the server reads it. Tonics the account holds are the store's (`data.tonics`), shown in the active character's bag.
 const savedState=(accountId:string):GameState=>{
  const save=structuredClone(saves.get(accountId)!);
  const held={...(store.data.tonics[accountId]??{})};
  if(state.staleTonic?.accountId===accountId)held[state.staleTonic.itemId]=(held[state.staleTonic.itemId]??0)+1;
  save.inventory.stacks=[...save.inventory.stacks.filter(s=>!WORLD_BOSS_TONIC_IDS_V112.includes(s.itemId)),
   ...Object.entries(held).filter(([,quantity])=>quantity>0).map(([itemId,quantity])=>({itemId,quantity}))];
  return save;
 };
 const sql:WorldBossSqlV110={query:async<T extends object>(statement:string,parameters:readonly unknown[])=>{
  const accountId=String(parameters[0]),known=saves.has(accountId);
  if(statement.includes('from public.online_game_states'))
   return {rows:(known?[{revision:String(SAVE_REVISION),state:savedState(accountId)}]:[]) as unknown as T[]};
  if(statement.includes('from public.expedition_run_members'))return {rows:[] as T[]};
  if(statement.includes('from public.characters'))return {rows:(known?ids(accountId).map(id=>({id})):[]) as unknown as T[]};
  if(statement.includes('from public.scouting_assignments_v1'))return {rows:(accountId===A?state.scouting.map(id=>({id})):[]) as unknown as T[]};
  throw Error('qa_unexpected_sql');
 }};
 const frozen=new Map<string,unknown>();
 const parties:WorldBossPartyStoreV112={
  put:async({accountId,digest,party})=>{state.frozen++;if(!frozen.has(accountId+'|'+digest))frozen.set(accountId+'|'+digest,structuredClone(party));},
  get:async({accountId,digest})=>structuredClone(frozen.get(accountId+'|'+digest)??null),
 };
 const combat=worldBossCombatPortsV112(createWorldBossLiveRosterSourceV112({sql,parties}));
 const ports:WorldBossPortsV109={store,
  nowMs:()=>state.now,
  seed:()=>'QA_SERVER_SEED_'+String(++state.seeds).padStart(4,'0'),
  freezeRoster:combat.freezeRoster,
  fight:async(request:WorldBossFightRequestV109)=>{
   state.fights++;
   if(state.killFights>0){state.killFights--;return new Promise<never>(()=>undefined);}
   if(state.failFights>0){state.failFights--;throw Error('qa_worker_crashed');}
   return combat.fight(request);
  },
  // The first Impact roll of account A is a hit so that a Damage Chest exists; the odds elsewhere are the real ones.
  chestRoll:key=>key===FIRST_DAMAGE_CHEST?0:realRoll(key),
  openChest:({sourceKey,bossId,kind,ownedSlots})=>{
   const r=openWorldBossChestV108({secret,sourceKey,bossId,kind,ownedSlots:ownedSlots as never});
   return {resources:r.resources,gear:r.gear};
  },
  displayName:async accountId=>'Player '+accountId.slice(-1).toUpperCase(),
 };
 /** The fighters the production path compiles from the save as it is right now. */
 const fighters=(accountId:string,characterIds:readonly string[]):WorldBossFighterV112[]=>
  worldBossPartyFromStateV112(accountId,savedState(accountId),SAVE_REVISION,characterIds);
 const tonics=(accountId:string,itemId:string)=>store.data.tonics[accountId]?.[itemId]??0;
 const row=(accountId:string)=>store.data.accounts[E+'|'+accountId];
 return {store,ports,state,saves,ids,fighters,frozen,tonics,row};
}
const rejects=async(work:()=>Promise<unknown>,code:string)=>{
 let message='resolved';
 try{await work();}catch(error){message=(error as Error).message;}
 assert.equal(message,code);
};
const replayOf=async(ports:WorldBossPortsV109,accountId:string,ordinal:number)=>
 await worldBossReplayV109(ports,{accountId,eventId:E,ordinal}) as WorldBossReplayV112;

async function main(){
 // 1. A whole event for one account: three attempts with five, four and one character.
 const w=world();
 const {ports,store,state}=w;
 const [A_tank,A_dps,A_heal,A_rav,A_dawn]=w.ids(A),[B_dps,B_heal]=w.ids(B),[C_dps,C_heal]=w.ids(C);
 assert.equal(w.ids(A).length,5);
 const first=[A_tank,A_dps,A_heal];
 const a1=await attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-1',characterIds:first});
 assert.equal(a1.repeated,false);assert.equal(a1.receipt.ordinal,1);assert.equal(a1.receipt.phaseBefore,'armored');
 assert.ok(a1.receipt.creditedDamage>0);
 assert.equal(store.data.events[E].world.remainingHp,WORLD_HP-a1.receipt.worldHpDamage);
 assert.equal(store.data.events[E].world.revision,2);
 assert.equal(w.row(A).reservation,null);
 // A full on-band party of three lands around the benchmark it is measured against.
 assert.deepEqual(store.data.accounts[E+'|'+A].account.attempts[0].roles,FIVE_ROLES.slice(0,3));
 assert.ok(a1.receipt.impact>=.5&&a1.receipt.impact<=1.4,'party of three Impact '+a1.receipt.impact);
 const fightsAfterFirst=state.fights;

 // 2. Repeating the request changes nothing and does not fight again.
 const again=await attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-1',characterIds:[A_heal,A_dps,A_tank]});
 assert.equal(again.repeated,true);assert.deepEqual(again.receipt,a1.receipt);
 assert.equal(state.fights,fightsAfterFirst);
 assert.equal(store.data.events[E].world.revision,2);
 // A repeat is answered from the record even when the party sent with it differs (the active character may have changed since).
 const other=await attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-1',characterIds:[A_dps,A_tank]});
 assert.equal(other.repeated,true);assert.deepEqual(other.receipt,a1.receipt);assert.equal(state.fights,fightsAfterFirst);

 // 3. Only the account's own characters fight; a refused roster reserves nothing.
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-steal-01',characterIds:[B_dps,B_heal]}),'world_boss_v112_character_not_owned');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-steal-02',characterIds:[A_tank,B_dps]}),'world_boss_v112_character_not_owned');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-dupes-01',characterIds:[A_dps,A_dps]}),'world_boss_v109_invalid_roster');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-none-0001',characterIds:[]}),'world_boss_v109_two_characters_required');
 // A World Boss is fought by a party: one character alone is refused before anything is reserved.
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-solo-0001',characterIds:[A_tank]}),'world_boss_v109_two_characters_required');
 // Three is the largest party for now; a fourth ID is refused before anything is read, also when the account owns it.
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-four-0001',characterIds:[A_tank,A_dps,A_heal,A_rav]}),'world_boss_v109_invalid_roster');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:'EVT_NONE',requestId:'req-a-none-001',characterIds:[A_dps,A_tank]}),'world_boss_v109_unknown_event');
 assert.equal(w.row(A).reservation,null);
 assert.equal(w.row(A).account.attempts.length,1);

 // 4. A worker that dies after reserving loses nothing: the attempt is not spent,
 //    no second fight may start, and repeating the request fights the SAME fight.
 const four=[A_dps,A_rav,A_dawn];
 const frozenFour=w.fighters(A,four);
 state.failFights=1;
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-2',characterIds:four}),'qa_worker_crashed');
 // The player takes the Wayfinder's gear off while the attempt is pending: the reserved fight still uses the frozen characters.
 const saveBefore=structuredClone(w.saves.get(A)!);
 w.saves.get(A)!.otherCharacters!.find(entry=>entry.character.id===A_dps)!.character.equipment={};
 const pending=w.row(A).reservation!;
 assert.equal(pending.requestId,'req-a-attack-2');assert.equal(pending.ordinal,2);assert.equal(pending.roster.tonicItemId,null);
 assert.equal(pending.roster.digest,worldBossPartyDigestV112(A,{fighters:frozenFour,tonicItemId:null}));
 assert.equal(w.row(A).account.attempts.length,1);
 assert.equal((await worldBossOverviewV109(ports,{accountId:A,eventId:E})).pendingRequestId,'req-a-attack-2');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-other-02',characterIds:[A_dps,A_tank]}),'world_boss_v109_attempt_in_progress');
 const seedsBefore=state.seeds,frozenBefore=state.frozen;
 const a2=await attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-2',characterIds:four});
 assert.equal(state.seeds,seedsBefore,'a resumed attempt keeps its seed');
 assert.equal(state.frozen,frozenBefore,'a resumed attempt is not frozen again');
 assert.equal(a2.receipt.ordinal,2);assert.equal(a2.repeated,false);
 const attempt2={bossId:'hollowroot' as const,phase:pending.phase,seed:pending.seed,eventId:E,camp:pending.campLevels};
 const expected=playWorldBossAttemptV112({...attempt2,fighters:frozenFour});
 assert.equal(a2.receipt.creditedDamage,Math.floor(expected.result.matchedSubsetMaximum));
 assert.deepEqual(await replayOf(ports,A,2),expected.replay);
 const stripped=playWorldBossAttemptV112({...attempt2,fighters:w.fighters(A,four)});
 assert.ok(stripped.result.matchedSubsetMaximum<expected.result.matchedSubsetMaximum,'the gear worn now would have dealt less');
 w.saves.set(A,saveBefore);

 // 5. The same request sent twice at once settles once.
 const before=store.data.events[E].world;
 const twin=await Promise.all([1,2].map(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-3',characterIds:[A_dps,A_tank]})));
 assert.deepEqual(twin[0].receipt,twin[1].receipt);
 assert.equal(twin.filter(t=>t.repeated).length,1);
 assert.equal(store.data.events[E].world.remainingHp,before.remainingHp-twin[0].receipt.worldHpDamage);
 assert.equal(store.data.events[E].world.revision,before.revision+1);
 assert.equal(w.row(A).account.attempts.length,3);
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-a-attack-4',characterIds:[A_dps,A_tank]}),'world_boss_v109_no_attempts_left');

 // 6. Two accounts attacking at the same moment both land on the shared pool.
 const hpBefore=store.data.events[E].world.remainingHp;
 const [b1,c1]=await Promise.all([
  attackWorldBossV109(ports,{accountId:B,eventId:E,requestId:'req-b-attack-1',characterIds:[B_dps,B_heal]}),
  attackWorldBossV109(ports,{accountId:C,eventId:E,requestId:'req-c-attack-1',characterIds:[C_dps,C_heal]})]);
 assert.equal(store.data.events[E].world.remainingHp,hpBefore-b1.receipt.worldHpDamage-c1.receipt.worldHpDamage);
 assert.equal(b1.receipt.worldHpBefore-b1.receipt.worldHpDamage===c1.receipt.worldHpBefore||
  c1.receipt.worldHpBefore-c1.receipt.worldHpDamage===b1.receipt.worldHpBefore,true,'the two settlements are serialised');
 assert.equal(store.data.events[E].world.remainingHp>WORLD_HP*.7,true,'this scenario stays in the Armored phase');

 // 7. Ledger, wallet, rankings and replays agree with the settled attempts.
 const overview=await worldBossOverviewV109(ports,{accountId:A,eventId:E});
 const accountA=w.row(A).account;
 assert.equal(overview.attemptsLeft,0);assert.equal(overview.pendingRequestId,null);
 assert.equal(overview.attempts.length,3);
 assert.equal(overview.sigilsThisEvent,accountA.sigils.reduce((n,e)=>n+e.sigils,0));
 assert.ok(overview.sigilsThisEvent>=15&&overview.sigilsThisEvent<=100);
 assert.equal(overview.walletBalance,overview.sigilsThisEvent,'every Sigil of the event is in the wallet exactly once');
 assert.equal(store.data.wallets[A].creditedKeys.length,accountA.sigils.length);
 const damage=await worldBossRankingsV109(ports,{accountId:B,eventId:E,board:'damage'});
 assert.equal(damage.totalRanked,3);assert.equal(damage.top[0].accountId,A);assert.equal(damage.viewer?.accountId,B);
 assert.equal(damage.top[0].creditedDamage,overview.creditedTotal);
 // Each row carries the party of the account's latest attempt: class and level, nothing that identifies a character.
 assert.deepEqual(damage.top[0].party,[{classId:'WAYFINDER',level:25},{classId:'IRONWARDEN',level:25}]);
 assert.deepEqual(damage.viewer?.party?.map(p=>p.classId),['HEXWEAVER','DAWNKEEPER']);
 // Season damage: this event stands alone, so the season board equals its damage board.
 const season=await worldBossRankingsV109(ports,{accountId:C,eventId:E,board:'season'});
 assert.equal(season.viewer?.displayName,'Player C');assert.equal(season.board,'season');
 assert.deepEqual(season.top.map(r=>[r.accountId,r.creditedDamage]),damage.top.map(r=>[r.accountId,r.creditedDamage]));
 const partiesOfA=[first,four,[A_dps,A_tank]];
 for(const ordinal of [1,2,3]){
  const replay=await replayOf(ports,A,ordinal);
  assert.equal(replay.party.length,[3,3,2][ordinal-1]);assert.ok(replay.events.length>10);
  assert.equal(replay.tonicItemId,null);
  // The replay shows short stable identities, never the saved character IDs.
  assert.deepEqual(replay.party.map(p=>p.characterId),partiesOfA[ordinal-1].map((_,i)=>'hero_'+(i+1)));
  assert.ok(replay.party.every(p=>p.level===25&&p.maxHp>0));
  assert.deepEqual(replay.ledger.map(r=>r.characterId),replay.party.map(p=>p.characterId));
  assert.ok(!JSON.stringify(replay).includes(A_dps));
 }
 assert.equal(await worldBossReplayV109(ports,{accountId:B,eventId:E,ordinal:2}),null);

 // 7b. Each character brings its own companion, and one companion stands beside one character only.
 {
  const five=await replayOf(ports,A,1);
  // The Stonecaller has the Wayfinder's companion equipped: it stays home for the second of the two.
  assert.deepEqual(five.party.map(p=>p.companionId),['UNIT_001','UNIT_002',null]);
  assert.ok(five.ledger[0].companionAssists>0&&five.ledger[1].companionAssists>0,'both companions act');
  assert.deepEqual(five.ledger.slice(2).map(r=>r.companionAssists),[0]);
  assert.ok(five.events.some(e=>e.abilityId==='COMPANION_UNIT_001'&&e.actorId==='hero_1'));
  assert.ok(five.events.some(e=>e.abilityId==='COMPANION_UNIT_002'&&e.actorId==='hero_2'));
  const companionBeats=five.events.filter(e=>e.type.startsWith('companion_'));
  assert.ok(companionBeats.length>0&&companionBeats.every(e=>/^companion_(strike|heal|shield)$/.test(e.type)&&/^COMPANION_UNIT_00[12]$/.test(e.abilityId)));
  assert.ok(five.events.filter(e=>/^COMPANION_UNIT_/.test(e.abilityId)).every(e=>e.actorId==='hero_'+e.abilityId.slice(-1)),'a companion acts for its own character only');
  assert.ok(five.events.filter(e=>e.abilityId==='COMPANION_REFLECT').every(e=>five.party.some(p=>p.characterId===e.actorId&&p.companionId)),'reflected damage stays attributed to the actual companion owner');
  // Without the Wayfinder in the party the same companion comes with the Stonecaller instead.
  assert.deepEqual(w.fighters(A,[A_heal,A_dps]).map(f=>f.companionId),['UNIT_002',null]);
  assert.deepEqual((await replayOf(ports,A,2)).party.map(p=>p.companionId),['UNIT_002',null,null]);
  // A party that claims one companion twice is never fought, and a roster source may not hand one over.
  const shared=w.fighters(A,[A_tank,A_dps]).map(f=>({...f,companionId:'UNIT_001'}));
  assert.throws(()=>fightWorldBossV112({bossId:'hollowroot',phase:'armored',fighters:shared,seed:'qa-shared',eventId:E}),/world_boss_v112_shared_companion/);
  const forged=worldBossCombatPortsV112({
   freeze:async({accountId,tonicItemId})=>({digest:worldBossPartyDigestV112(accountId,{fighters:shared,tonicItemId}),party:{fighters:shared,tonicItemId}}),
   thaw:async()=>({fighters:shared,tonicItemId:null})});
  await rejects(()=>forged.freezeRoster({accountId:A,eventId:E,characterIds:[A_tank,A_dps],tonicItemId:null}),'world_boss_v112_shared_companion');
 }

 // 8. Donations: the bundle is consumed with the Sigils or not at all; two per event.
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:A,eventId:E,requestId:'req-a-donate-1',track:'fortifications'}),'qa_insufficient_supplies');
 assert.equal(w.row(A).account.donations,0);
 store.data.supplies[A]=5;
 const d1=await donateWorldBossSuppliesV109(ports,{accountId:A,eventId:E,requestId:'req-a-donate-1',track:'fortifications'});
 assert.equal(d1.donations,1);assert.equal(d1.campLevels.fortifications,1);
 const d1again=await donateWorldBossSuppliesV109(ports,{accountId:A,eventId:E,requestId:'req-a-donate-1',track:'fortifications'});
 assert.equal(d1again.repeated,true);assert.equal(store.data.supplies[A],4);
 const d2=await donateWorldBossSuppliesV109(ports,{accountId:A,eventId:E,requestId:'req-a-donate-2',track:'siegecraft'});
 assert.equal(d2.donations,2);assert.equal(d2.sigilsThisEvent,Math.min(100,overview.sigilsThisEvent+10));
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:A,eventId:E,requestId:'req-a-donate-3',track:'siegecraft'}),'world_boss_v108_donation_cap');
 assert.equal(store.data.supplies[A],3,'a refused donation consumes nothing');
 assert.equal(store.data.wallets[A].balance,d2.sigilsThisEvent);

 // 9. Chests: the War Camp, Warrior and Damage chests exist; each opens once.
 const chests=(await worldBossOverviewV109(ports,{accountId:A,eventId:E})).chests;
 const kinds=chests.map(c=>c.kind).sort();
 assert.ok(kinds.includes('three_attempts')&&kinds.includes('donations_goal')&&kinds.includes('personal_damage'),kinds.join(','));
 const grantsBefore=Object.keys(store.data.grants).length;
 const opened=await openWorldBossChestV109(ports,{accountId:A,eventId:E,sourceKey:chests[0].sourceKey});
 assert.equal(opened.repeated,false);
 assert.deepEqual(opened.receipt.resources,openWorldBossChestV108({secret,sourceKey:chests[0].sourceKey,bossId:'hollowroot',kind:chests[0].kind,ownedSlots:[]}).resources);
 assert.ok(opened.receipt.resources.some(r=>r.itemId==='gold'&&r.quantity>0));
 const reopened=await openWorldBossChestV109(ports,{accountId:A,eventId:E,sourceKey:chests[0].sourceKey});
 assert.equal(reopened.repeated,true);assert.deepEqual(reopened.receipt,opened.receipt);
 assert.equal(Object.keys(store.data.grants).length,grantsBefore+1,'one grant per chest');
 await rejects(()=>openWorldBossChestV109(ports,{accountId:A,eventId:E,sourceKey:'wb108:'+E+':'+A+':damage_99'}),'world_boss_v109_unknown_chest');
 await rejects(()=>openWorldBossChestV109(ports,{accountId:B,eventId:E,sourceKey:chests[0].sourceKey}),'world_boss_v109_unknown_chest');
 for(const chest of chests.slice(1))await openWorldBossChestV109(ports,{accountId:A,eventId:E,sourceKey:chest.sourceKey});
 assert.ok((await worldBossOverviewV109(ports,{accountId:A,eventId:E})).chests.every(c=>c.opened));
 assert.equal(Object.keys(store.data.grants).filter(k=>k.startsWith('chest:')).length,chests.length);

 // 10. Shop: a purchase debits the wallet and queues its grant once.
 const balance=store.data.wallets[A].balance;
 const bought=await buyWorldSigilItemV109(ports,{accountId:A,eventId:E,requestId:'req-a-shop-001',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'wolf_pelt'});
 assert.equal(bought.receipt.price,15);
 assert.equal(bought.repeated,false);assert.equal(bought.balance,balance-bought.receipt.price);
 const boughtAgain=await buyWorldSigilItemV109(ports,{accountId:A,eventId:E,requestId:'req-a-shop-001',itemId:bought.receipt.itemId,optionId:bought.receipt.optionId});
 assert.equal(boughtAgain.repeated,true);assert.equal(store.data.wallets[A].balance,balance-bought.receipt.price);
 assert.equal(Object.keys(store.data.grants).filter(k=>k.startsWith('shop:')).length,1);
 await rejects(()=>buyWorldSigilItemV109(ports,{accountId:C,eventId:E,requestId:'req-c-shop-001',itemId:'WBS_HOLLOWROOT_PET'}),'world_sigil_shop_v108_insufficient_sigils');

 // 11. Reading the event pays what the realm unlocked while the player was away.
 const sigilsC=(await worldBossOverviewV109(ports,{accountId:C,eventId:E})).sigilsThisEvent;
 const eventRow=store.data.events[E];
 store.data.events[E]={...eventRow,world:{...eventRow.world,remainingHp:Math.floor(eventRow.event.worldMaxHp*.25),revision:eventRow.world.revision+1}};
 const later=await worldBossOverviewV109(ports,{accountId:C,eventId:E});
 assert.equal(later.phase,'enraged');
 assert.ok(later.sigilsThisEvent>sigilsC);assert.equal(later.walletBalance,later.sigilsThisEvent);
 assert.ok(later.chests.some(c=>c.kind==='community_damage_goal'));
 assert.equal((await worldBossOverviewV109(ports,{accountId:C,eventId:E})).sigilsThisEvent,later.sigilsThisEvent,'reading twice pays once');

 // 12. An attempt reserved before the event ends still settles; a new one afterwards is refused.
 state.failFights=1;state.now=END-1_000;
 await rejects(()=>attackWorldBossV109(ports,{accountId:C,eventId:E,requestId:'req-c-attack-2',characterIds:[C_dps,C_heal]}),'qa_worker_crashed');
 state.now=END+60_000;
 const late=await attackWorldBossV109(ports,{accountId:C,eventId:E,requestId:'req-c-attack-2',characterIds:[C_dps,C_heal]});
 assert.equal(late.receipt.ordinal,2);
 assert.equal(w.row(C).account.attempts[1].settledAtMs,END-1);
 assert.equal(w.row(C).account.attempts[1].phase,'enraged','the phase reserved, not the phase at settlement');
 await rejects(()=>attackWorldBossV109(ports,{accountId:C,eventId:E,requestId:'req-c-attack-3',characterIds:[C_dps,C_heal]}),'world_boss_v109_event_closed');
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:C,eventId:E,requestId:'req-c-donate-1',track:'siegecraft'}),'world_boss_v108_event_closed');

 // 13. Malformed commands never reach the store.
 const tx=store.transactions;
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC A',eventId:E,requestId:'req-x-attack-1',characterIds:[A_dps,A_tank]}),'world_boss_v109_invalid_scope');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'short',characterIds:[A_dps,A_tank]}),'world_boss_v109_invalid_request');
 await rejects(()=>attackWorldBossV109(ports,{accountId:A,eventId:E,requestId:'req-x-attack-2',characterIds:[A_dps,A_tank],tonicItemId:'greater vigor tonic'}),'world_boss_v109_invalid_tonic');
 await rejects(()=>worldBossRankingsV109(ports,{accountId:A,eventId:E,board:'gold' as never}),'world_boss_v109_invalid_board');
 // A fourth attempt exists for testers only: for everybody else there is no recording of it. Beyond the test limit no attempt can exist.
 assert.equal(await worldBossReplayV109(ports,{accountId:A,eventId:E,ordinal:4}),null);
 for(const ordinal of [0,5001,1.5])await rejects(()=>worldBossReplayV109(ports,{accountId:A,eventId:E,ordinal}),'world_boss_v109_invalid_ordinal');
 assert.equal(store.transactions,tx);

 const tonicSummary=await tonicScenarios();
 console.log(JSON.stringify({kind:'WORLD_BOSS_V112_SERVICE_NOT_LIVE',fights:state.fights,transactions:store.transactions,rollbacks:store.rollbacks,
  accountA:{sigils:w.row(A).account.sigils.reduce((n,e)=>n+e.sigils,0),wallet:store.data.wallets[A].balance,
   credited:w.row(A).account.attempts.map(a=>a.creditedDamage),chests:chests.length,grants:Object.keys(store.data.grants).length},tonic:tonicSummary}));
 console.log('world-boss-service-v112: PASS (reserve / fight / settle on real saved characters; parties of 1-5, companions, one tonic per attempt; idempotent, crash-safe, serialised; nothing live)');
}

/** 14. One tonic per attempt: paid exactly once when the attempt is reserved, never on a retry, never without a reservation. */
async function tonicScenarios(){
 const w=world();
 const {ports,store,state}=w;
 const [A_tank,A_dps,A_heal,A_rav]=w.ids(A),trio=[A_tank,A_dps,A_heal];
 const attack=(accountId:string,requestId:string,characterIds:readonly string[],tonicItemId?:string|null)=>
  attackWorldBossV109(ports,{accountId,eventId:E,requestId,characterIds,tonicItemId});
 const untouched=async(accountId:string,attempts:number)=>{
  assert.equal(w.row(accountId)?.reservation??null,null,'nothing is reserved');
  assert.equal(w.row(accountId)?.account.attempts.length??0,attempts,'no attempt is consumed');
  const overview=await worldBossOverviewV109(ports,{accountId,eventId:E});
  assert.equal(overview.attemptsLeft,3-attempts);assert.equal(overview.pendingRequestId,null);
 };
 store.data.tonics[A]={[VIGOR]:2};

 // a. The tonic is spent with the reservation and the whole party of three fights under it.
 const frozenTrio=w.fighters(A,trio);
 const t1=await attack(A,'req-a-tonic-01',trio,VIGOR);
 assert.equal(t1.repeated,false);assert.equal(w.tonics(A,VIGOR),1,'one tonic for the whole party');
 const seed1='QA_SERVER_SEED_'+String(state.seeds).padStart(4,'0');
 const attempt1={bossId:'hollowroot' as const,phase:'armored' as const,seed:seed1,eventId:E,fighters:frozenTrio};
 const drank=playWorldBossAttemptV112({...attempt1,tonicItemId:VIGOR}),sober=playWorldBossAttemptV112({...attempt1,tonicItemId:null});
 assert.equal(t1.receipt.creditedDamage,Math.floor(drank.result.matchedSubsetMaximum));
 assert.ok(drank.result.matchedSubsetMaximum>sober.result.matchedSubsetMaximum,'the Vigor tonic was part of the fight');
 assert.ok(drank.fight.combat.players.every(p=>p.definition.alchemyModifiers!==undefined),'every fighter drank');
 assert.equal((await replayOf(ports,A,1)).tonicItemId,VIGOR);
 assert.deepEqual(await replayOf(ports,A,1),drank.replay);

 // b. An idempotent retry spends nothing; the same request with another tonic (or none) is a different request.
 const fights=state.fights,wardBefore=w.tonics(A,WARD);
 const t1again=await attack(A,'req-a-tonic-01',[A_heal,A_dps,A_tank],VIGOR);
 assert.equal(t1again.repeated,true);assert.deepEqual(t1again.receipt,t1.receipt);
 assert.equal(w.tonics(A,VIGOR),1);assert.equal(state.fights,fights);
 for(const repeat of [await attack(A,'req-a-tonic-01',trio,WARD),await attack(A,'req-a-tonic-01',trio)]){
  assert.equal(repeat.repeated,true);assert.deepEqual(repeat.receipt,t1.receipt);
 }
 assert.equal(state.fights,fights);assert.equal(w.tonics(A,WARD),wardBefore,'a repeat never spends the tonic it names');
 assert.equal(w.tonics(A,VIGOR),1);

 // c. Crash after reserving: the tonic is already paid, and finishing the attempt does not take another one.
 const quartet=[A_tank,A_dps,A_rav];
 state.failFights=1;
 await rejects(()=>attack(A,'req-a-tonic-02',quartet,VIGOR),'qa_worker_crashed');
 assert.equal(w.tonics(A,VIGOR),0,'paid when the attempt was reserved');
 const pending=w.row(A).reservation!;
 assert.equal(pending.roster.tonicItemId,VIGOR);assert.equal(w.row(A).account.attempts.length,1);
 await rejects(()=>attack(A,'req-a-tonic-03',quartet,VIGOR),'world_boss_v109_attempt_in_progress');
 // A second crash on the retry still costs nothing more. The retry names no tonic and another party (a restarted app
 // no longer knows what it sent): the pending attempt is found by its request and fought as it was reserved.
 state.failFights=1;
 await rejects(()=>attack(A,'req-a-tonic-02',[A_dps,A_tank]),'qa_worker_crashed');
 assert.equal(w.row(A).reservation!.roster.tonicItemId,VIGOR);assert.deepEqual(w.row(A).reservation!.roster.characterIds,pending.roster.characterIds);
 assert.equal(w.tonics(A,VIGOR),0);
 // A frozen party that was altered in storage is never fought.
 const partyKey=A+'|'+pending.roster.digest,stored=w.frozen.get(partyKey) as WorldBossFrozenPartyV112;
 const forged=structuredClone(stored) as unknown as {fighters:{actor:{stats:{attackPower:number}}}[];tonicItemId:string|null};
 forged.fighters[1].actor.stats.attackPower*=10;
 w.frozen.set(partyKey,forged);
 await rejects(()=>attack(A,'req-a-tonic-02',quartet,VIGOR),'world_boss_v112_roster_snapshot_changed');
 w.frozen.set(partyKey,{...stored,tonicItemId:null});
 await rejects(()=>attack(A,'req-a-tonic-02',quartet,VIGOR),'world_boss_v112_roster_snapshot_changed');
 w.frozen.set(partyKey,stored);
 assert.equal(w.row(A).reservation?.requestId,'req-a-tonic-02','the attempt is still pending');
 // The account holds no Vigor tonic any more; the reserved attempt still finishes with the one it paid for.
 const seeds=state.seeds;
 const t2=await attack(A,'req-a-tonic-02',quartet,VIGOR);
 assert.equal(t2.repeated,false);assert.equal(t2.receipt.ordinal,2);assert.equal(state.seeds,seeds);
 assert.equal(w.tonics(A,VIGOR),0);
 const replay2=await replayOf(ports,A,2);
 assert.equal(replay2.tonicItemId,VIGOR);assert.equal(replay2.party.length,3);
 assert.equal(t2.receipt.creditedDamage,Math.floor(playWorldBossAttemptV112({bossId:'hollowroot',phase:pending.phase,seed:pending.seed,eventId:E,
  camp:pending.campLevels,fighters:stored.fighters,tonicItemId:VIGOR}).result.matchedSubsetMaximum));
 assert.equal((await attack(A,'req-a-tonic-02',quartet,VIGOR)).repeated,true);
 assert.equal(w.tonics(A,VIGOR),0);

 // d. A tonic the account does not hold: refused, nothing reserved, no attempt consumed, nothing fought.
 const fightsBefore=state.fights;
 await rejects(()=>attack(A,'req-a-tonic-03',trio,VIGOR),'world_boss_v112_tonic_not_carried');
 await untouched(A,2);
 // Holding a different tonic does not help, and that tonic is not taken instead.
 store.data.tonics[A]={[VIGOR]:0,[WARD]:1};
 await rejects(()=>attack(A,'req-a-tonic-03',trio,VIGOR),'world_boss_v112_tonic_not_carried');
 assert.equal(w.tonics(A,WARD),1);
 // The save still showed the tonic but it is gone when the reservation pays: the whole reservation is rolled back.
 const rollbacks=store.rollbacks;
 state.staleTonic={accountId:A,itemId:VIGOR};
 await rejects(()=>attack(A,'req-a-tonic-03',trio,VIGOR),'world_boss_v112_tonic_not_carried');
 state.staleTonic=null;
 assert.equal(store.rollbacks,rollbacks+1);
 await untouched(A,2);
 // Something that is not a World Boss tonic is refused the same way.
 await rejects(()=>attack(A,'req-a-tonic-03',trio,'HEALING_POTION'),'world_boss_v112_invalid_tonic');
 await untouched(A,2);
 assert.equal(state.fights,fightsBefore);assert.equal(w.tonics(A,WARD),1);
 // Another account's tonics are not this account's.
 store.data.tonics[B]={[VIGOR]:3};
 await rejects(()=>attack(C,'req-c-tonic-01',w.ids(C),VIGOR),'world_boss_v112_tonic_not_carried');
 await untouched(C,0);assert.equal(w.tonics(B,VIGOR),3);

 // e. The refused request left no trace, so its ID is free; the last attempt takes the Ward tonic.
 const t3=await attack(A,'req-a-tonic-03',trio,WARD);
 assert.equal(t3.repeated,false);assert.equal(t3.receipt.ordinal,3);assert.equal(w.tonics(A,WARD),0);
 assert.equal((await replayOf(ports,A,3)).tonicItemId,WARD);
 // No attempt left: refused before any tonic is taken.
 store.data.tonics[A]={[VIGOR]:1};
 await rejects(()=>attack(A,'req-a-tonic-04',trio,VIGOR),'world_boss_v109_no_attempts_left');
 assert.equal(w.tonics(A,VIGOR),1);

 // f. The same request sent twice at once pays for one tonic; an attempt without a tonic takes none.
 const twin=await Promise.all([1,2].map(()=>attack(B,'req-b-tonic-01',w.ids(B),VIGOR)));
 assert.deepEqual(twin[0].receipt,twin[1].receipt);assert.equal(twin.filter(t=>t.repeated).length,1);
 assert.equal(w.tonics(B,VIGOR),2);
 await attack(B,'req-b-tonic-02',w.ids(B));
 await attack(B,'req-b-tonic-03',w.ids(B),null);
 assert.equal(w.tonics(B,VIGOR),2);
 assert.deepEqual([1,2,3].map(n=>w.row(B).attacks[n-1].rosterKey.endsWith('|'+VIGOR)),[true,false,false]);
 // g. A fight that keeps failing would leave the account unable to start anything else. While the attempt is
 // young, or has failed only a couple of times, it stays pending (section c: four failures, still finished).
 store.data.tonics[C]={[VIGOR]:1};
 const stuckAt=state.now;
 state.failFights=99;
 await rejects(()=>attack(C,'req-c-stuck-01',w.ids(C),VIGOR),'qa_worker_crashed');
 assert.equal(w.tonics(C,VIGOR),0);assert.equal(w.row(C).reservation!.failures,1);
 state.now=stuckAt+WORLD_BOSS_STUCK_ATTEMPT_MS_V109+1;
 await rejects(()=>attack(C,'req-c-stuck-01',w.ids(C),VIGOR),'qa_worker_crashed');
 assert.equal(w.row(C).reservation!.failures,2,'old enough, but it has only failed twice');
 // Third failure of an old attempt: released. The attempt is not used up and the tonic is queued to come back.
 await rejects(()=>attack(C,'req-c-stuck-01',w.ids(C)),'world_boss_v109_attempt_released');
 assert.equal(w.row(C).reservation,null);assert.equal(w.row(C).account.attempts.length,0);assert.equal(w.row(C).attacks.length,0);
 const refundKey='refund:'+E+':'+C+':req-c-stuck-01:'+stuckAt;
 assert.deepEqual(store.data.grants[refundKey],{kind:'refund',itemId:VIGOR,quantity:1});
 assert.equal(w.row(C).account.sigils.length,0,'nothing was fought, nothing was earned');
 // An attempt without a tonic is released the same way and queues nothing.
 const grantCount=Object.keys(store.data.grants).length;
 state.now=stuckAt;
 await rejects(()=>attack(C,'req-c-stuck-02',w.ids(C)),'qa_worker_crashed');
 await rejects(()=>attack(C,'req-c-stuck-02',w.ids(C)),'qa_worker_crashed');
 await rejects(()=>attack(C,'req-c-stuck-02',w.ids(C)),'qa_worker_crashed');
 assert.equal(w.row(C).reservation!.failures,3,'failed often, but it is still young');
 state.now=stuckAt+WORLD_BOSS_STUCK_ATTEMPT_MS_V109;
 await rejects(()=>attack(C,'req-c-stuck-02',w.ids(C)),'world_boss_v109_attempt_released');
 assert.equal(Object.keys(store.data.grants).length,grantCount);
 // The account is free again: the next attack is its first attempt.
 state.failFights=0;state.now=stuckAt;
 assert.equal((await attack(C,'req-c-stuck-03',w.ids(C))).receipt.ordinal,1);
 // h. A worker killed in the middle of a fight reports nothing. Its start was saved before the fight, so an attempt that
 // keeps losing its worker is given back as well — but never while the latest worker could still be fighting.
 store.data.tonics[C]={[VIGOR]:1};
 const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
 const killed=async(tonic?:string)=>{state.killFights=1;void attack(C,'req-c-dead-01',w.ids(C),tonic);while(state.killFights)await settle();};
 const deadAt=state.now;
 await killed(VIGOR);
 assert.equal(w.row(C).reservation!.starts,1);assert.equal(w.tonics(C,VIGOR),0);
 await killed();await killed();
 assert.equal(w.row(C).reservation!.starts,3);assert.equal(w.row(C).reservation!.failures,undefined);
 // Three dead workers, but the last one began a moment ago: the attempt is fought again rather than released.
 state.now=deadAt+WORLD_BOSS_DEAD_WORKER_MS_V109-1;
 await killed();
 assert.equal(w.row(C).reservation!.starts,4);
 state.now+=WORLD_BOSS_DEAD_WORKER_MS_V109;
 const fightsBeforeRelease=state.fights;
 await rejects(()=>attack(C,'req-c-dead-01',w.ids(C)),'world_boss_v109_attempt_released');
 assert.equal(state.fights,fightsBeforeRelease,'a released attempt is not fought');
 assert.equal(w.row(C).reservation,null);assert.equal(w.row(C).account.attempts.length,1,'the earlier attempt still counts, the lost one does not');
 assert.deepEqual(store.data.grants['refund:'+E+':'+C+':req-c-dead-01:'+deadAt],{kind:'refund',itemId:VIGOR,quantity:1});
 // A fight that reported its failure is not a dead worker: starts and failures cancel out (section c still holds).
 state.failFights=4;
 for(let n=0;n<4;n++)await rejects(()=>attack(C,'req-c-dead-02',w.ids(C)),'qa_worker_crashed');
 state.now+=WORLD_BOSS_DEAD_WORKER_MS_V109;
 assert.equal((await attack(C,'req-c-dead-02',w.ids(C))).receipt.ordinal,2);

 // i. A companion on a scouting trip fights beside its character like any other.
 const together=w.fighters(A,trio);
 assert.ok(together.some(f=>f.companionId==='UNIT_001'));
 const scoutFight=world();scoutFight.state.scouting=['UNIT_001'];
 await attackWorldBossV109(scoutFight.ports,{accountId:A,eventId:E,requestId:'req-a-scout-01',characterIds:scoutFight.ids(A).slice(0,3)});
 const sent=await replayOf(scoutFight.ports,A,1);
 assert.deepEqual(sent.party.map(p=>p.companionId),together.map(f=>f.companionId));assert.ok(sent.ledger[0].companionAssists>0,'it really assists');
 // A closed event takes no tonic either.
 state.now=END+1;
 await rejects(()=>attack(C,'req-c-tonic-02',w.ids(C),VIGOR),'world_boss_v109_event_closed');
 return {fights:state.fights,rollbacks:store.rollbacks,vigor:{withTonic:Math.floor(drank.result.matchedSubsetMaximum),without:Math.floor(sober.result.matchedSubsetMaximum)}};
}
main().catch(error=>{console.error(error);process.exit(1);});
