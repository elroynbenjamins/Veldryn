/**
 * Hidden World Boss V109 service evidence: the reserve / fight / settle
 * transaction around the V108 rules, with real Combat 2.0 fights of synthetic
 * characters and an in-memory store. Nothing here is live.
 */
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import type {ClassIdV2} from '../build-contract';
import {openWorldBossChestV108,worldBossDamageChestRollV108} from '../world-boss-chest-opening-v108';
import {createWorldBossEventV108} from '../world-boss-season-v108';
import {attackWorldBossV109,buyWorldSigilItemV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossOverviewV109,
 worldBossRankingsV109,worldBossReplayV109,WORLD_BOSS_SERVICE_V109_LIVE,type WorldBossFightRequestV109,
 type WorldBossPortsV109} from '../world-boss-service-v109';
import {worldBossCombatPortsV109,type WorldBossCompiledCharacterV109,type WorldBossRosterSourceV109} from '../world-boss-fight-v109';
import {playWorldBossAttemptV108} from './world-boss-attempt-harness-v108';
import {harnessCharactersV108} from './world-boss-fight-harness-v108';
import {WorldBossMemoryStoreV109} from './world-boss-memory-store-v109';

assert.equal(WORLD_BOSS_SERVICE_V109_LIVE,false);
// Character IDs are the synthetic fixture's own, so the compiled characters need no rewriting.
const PREFIX='QA_WB111_CHAR_';
const A_tank=PREFIX+'IRONWARDEN',A_dps=PREFIX+'WAYFINDER',A_heal=PREFIX+'STONECALLER',A_rav=PREFIX+'RAVAGER';
const B_dps=PREFIX+'HEXWEAVER',B_heal=PREFIX+'DAWNKEEPER',C_dps=PREFIX+'KNIFE_DANCER';
const classOf=(characterId:string)=>characterId.slice(PREFIX.length) as ClassIdV2;
const HOUR=3_600_000,START=1_800_000_000_000,END=START+72*HOUR;
const secret=new Uint8Array(32).fill(7);
const realRoll=worldBossDamageChestRollV108(secret);

function world(worldMaxHp=400_000){
 const store=new WorldBossMemoryStoreV109();
 const made=createWorldBossEventV108({eventId:'EVT_HOLLOW_1',bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp});
 store.addEvent({event:made.event,world:made.world,campLevels:{fortifications:0,fieldProvisions:0,siegecraft:0},shopClosesAtMs:START+14*24*HOUR});
 const state={now:START+HOUR,seeds:0,fights:0,failFights:0,frozen:0,epicGear:new Set<string>()};
 const owned:Record<string,string[]>={ACC_A:[A_tank,A_dps,A_heal,A_rav],ACC_B:[B_dps,B_heal],ACC_C:[C_dps]};
 // A roster source the way the Combat 2.0 compiler will provide one: verify
 // ownership, compile the CURRENT gear, and keep the snapshot under its digest.
 const frozen=new Map<string,readonly WorldBossCompiledCharacterV109[]>();
 const source:WorldBossRosterSourceV109={
  freeze:async({accountId,characterIds})=>{
   if(characterIds.some(id=>!owned[accountId]?.includes(id)))throw Error('qa_not_owned');
   state.frozen++;
   const grades=characterIds.map(id=>state.epicGear.has(id)?1:0);
   const digest=createHash('sha256').update([accountId,state.frozen,...characterIds,...grades].join('|')).digest('hex');
   const characters=harnessCharactersV108('hollowroot',characterIds.map((id,i)=>({classId:classOf(id),spec:0 as const,grade:grades[i] as 0|1})),accountId);
   frozen.set(digest,characters);
   return {digest,characters};
  },
  thaw:async({accountId,digest})=>{
   const characters=frozen.get(digest);
   if(!characters||characters.some(c=>c.port.accountId!==accountId))throw Error('qa_unknown_snapshot');
   return characters;
  },
 };
 const combat=worldBossCombatPortsV109(source);
 const ports:WorldBossPortsV109={store,
  nowMs:()=>state.now,
  seed:()=>'QA_SERVER_SEED_'+String(++state.seeds).padStart(4,'0'),
  freezeRoster:combat.freezeRoster,
  fight:async(request:WorldBossFightRequestV109)=>{
   state.fights++;
   if(state.failFights>0){state.failFights--;throw Error('qa_worker_crashed');}
   return combat.fight(request);
  },
  // The first Impact roll of account A is a hit so that a Damage Chest exists; the odds elsewhere are the real ones.
  chestRoll:key=>key==='wb108:EVT_HOLLOW_1:ACC_A:damage_1'?0:realRoll(key),
  openChest:({sourceKey,bossId,kind,ownedSlots})=>{
   const r=openWorldBossChestV108({secret,sourceKey,bossId,kind,ownedSlots:ownedSlots as never});
   return {resources:r.resources,gear:r.gear};
  },
  displayName:async accountId=>'Player '+accountId.slice(-1),
 };
 return {store,ports,state};
}
const rejects=async(work:()=>Promise<unknown>,code:string)=>{
 let message='resolved';
 try{await work();}catch(error){message=(error as Error).message;}
 assert.equal(message,code);
};
const E='EVT_HOLLOW_1';

async function main(){
 // 1. A whole event for one account: three attempts with one, two and three characters.
 const w=world();
 const {ports,store,state}=w;
 const a1=await attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-1',characterIds:[A_tank,A_dps,A_heal]});
 assert.equal(a1.repeated,false);assert.equal(a1.receipt.ordinal,1);assert.equal(a1.receipt.phaseBefore,'armored');
 assert.ok(a1.receipt.creditedDamage>0);
 assert.equal(store.data.events[E].world.remainingHp,400_000-a1.receipt.worldHpDamage);
 assert.equal(store.data.events[E].world.revision,2);
 assert.equal(store.data.accounts[E+'|ACC_A'].reservation,null);
 const fightsAfterFirst=state.fights;

 // 2. Repeating the request changes nothing and does not fight again.
 const again=await attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-1',characterIds:[A_heal,A_dps,A_tank]});
 assert.equal(again.repeated,true);assert.deepEqual(again.receipt,a1.receipt);
 assert.equal(state.fights,fightsAfterFirst);
 assert.equal(store.data.events[E].world.revision,2);
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-1',characterIds:[A_dps]}),'world_boss_v109_request_reused');

 // 3. Only the account's own characters fight; a refused roster reserves nothing.
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-steal-01',characterIds:[B_dps]}),'qa_not_owned');
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-dupes-01',characterIds:[A_dps,A_dps]}),'world_boss_v109_invalid_roster');
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-four-001',characterIds:[A_tank,A_dps,A_heal,A_rav]}),'world_boss_v109_invalid_roster');
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:'EVT_NONE',requestId:'req-a-none-001',characterIds:[A_dps]}),'world_boss_v109_unknown_event');
 assert.equal(store.data.accounts[E+'|ACC_A'].reservation,null);
 assert.equal(store.data.accounts[E+'|ACC_A'].account.attempts.length,1);

 // 4. A worker that dies after reserving loses nothing: the attempt is not spent,
 //    no second fight may start, and repeating the request fights the SAME fight.
 state.failFights=1;
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-2',characterIds:[A_dps,A_heal]}),'qa_worker_crashed');
 // The player upgrades gear while the attempt is pending: the reserved fight still uses the frozen characters.
 state.epicGear.add(A_dps);
 const pending=store.data.accounts[E+'|ACC_A'].reservation!;
 assert.equal(pending.requestId,'req-a-attack-2');assert.equal(pending.ordinal,2);
 assert.equal(store.data.accounts[E+'|ACC_A'].account.attempts.length,1);
 assert.equal((await worldBossOverviewV109(ports,{accountId:'ACC_A',eventId:E})).pendingRequestId,'req-a-attack-2');
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-other-02',characterIds:[A_dps]}),'world_boss_v109_attempt_in_progress');
 const seedsBefore=state.seeds;
 const a2=await attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-2',characterIds:[A_dps,A_heal]});
 assert.equal(state.seeds,seedsBefore,'a resumed attempt keeps its seed');
 assert.equal(a2.receipt.ordinal,2);assert.equal(a2.repeated,false);
 const expected=playWorldBossAttemptV108({bossId:'hollowroot',phase:pending.phase,seed:pending.seed,accountId:'ACC_A',eventId:E,attempt:2,
  camp:pending.campLevels,members:[{classId:'WAYFINDER',spec:0,grade:0},{classId:'STONECALLER',spec:0,grade:0}]});
 assert.equal(a2.receipt.creditedDamage,Math.floor(expected.result.matchedSubsetMaximum));
 const upgraded=playWorldBossAttemptV108({bossId:'hollowroot',phase:pending.phase,seed:pending.seed,accountId:'ACC_A',eventId:E,attempt:2,
  camp:pending.campLevels,members:[{classId:'WAYFINDER',spec:0,grade:1},{classId:'STONECALLER',spec:0,grade:0}]});
 assert.ok(upgraded.result.matchedSubsetMaximum>expected.result.matchedSubsetMaximum,'better gear would have dealt more');
 state.epicGear.clear();

 // 5. The same request sent twice at once settles once.
 const before=store.data.events[E].world;
 const twin=await Promise.all([1,2].map(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-3',characterIds:[A_dps]})));
 assert.deepEqual(twin[0].receipt,twin[1].receipt);
 assert.equal(twin.filter(t=>t.repeated).length,1);
 assert.equal(store.data.events[E].world.remainingHp,before.remainingHp-twin[0].receipt.worldHpDamage);
 assert.equal(store.data.events[E].world.revision,before.revision+1);
 assert.equal(store.data.accounts[E+'|ACC_A'].account.attempts.length,3);
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-attack-4',characterIds:[A_dps]}),'world_boss_v109_no_attempts_left');

 // 6. Two accounts attacking at the same moment both land on the shared pool.
 const hpBefore=store.data.events[E].world.remainingHp;
 const [b1,c1]=await Promise.all([
  attackWorldBossV109(ports,{accountId:'ACC_B',eventId:E,requestId:'req-b-attack-1',characterIds:[B_dps,B_heal]}),
  attackWorldBossV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-attack-1',characterIds:[C_dps]})]);
 assert.equal(store.data.events[E].world.remainingHp,hpBefore-b1.receipt.worldHpDamage-c1.receipt.worldHpDamage);
 assert.equal(b1.receipt.worldHpBefore-b1.receipt.worldHpDamage===c1.receipt.worldHpBefore||
  c1.receipt.worldHpBefore-c1.receipt.worldHpDamage===b1.receipt.worldHpBefore,true,'the two settlements are serialised');

 // 7. Ledger, wallet, rankings and replays agree with the settled attempts.
 const overview=await worldBossOverviewV109(ports,{accountId:'ACC_A',eventId:E});
 const accountA=store.data.accounts[E+'|ACC_A'].account;
 assert.equal(overview.attemptsLeft,0);assert.equal(overview.pendingRequestId,null);
 assert.equal(overview.attempts.length,3);
 assert.equal(overview.sigilsThisEvent,accountA.sigils.reduce((n,e)=>n+e.sigils,0));
 assert.ok(overview.sigilsThisEvent>=15&&overview.sigilsThisEvent<=100);
 assert.equal(overview.walletBalance,overview.sigilsThisEvent,'every Sigil of the event is in the wallet exactly once');
 assert.equal(store.data.wallets.ACC_A.creditedKeys.length,accountA.sigils.length);
 const damage=await worldBossRankingsV109(ports,{accountId:'ACC_B',eventId:E,board:'damage'});
 assert.equal(damage.totalRanked,3);assert.equal(damage.top[0].accountId,'ACC_A');assert.equal(damage.viewer?.accountId,'ACC_B');
 assert.equal(damage.top[0].creditedDamage,overview.creditedTotal);
 const impact=await worldBossRankingsV109(ports,{accountId:'ACC_C',eventId:E,board:'impact'});
 assert.equal(impact.viewer?.displayName,'Player C');
 for(const ordinal of [1,2,3]){
  const replay=await worldBossReplayV109(ports,{accountId:'ACC_A',eventId:E,ordinal}) as {party:unknown[];events:unknown[]};
  assert.equal(replay.party.length,[3,2,1][ordinal-1]);assert.ok(replay.events.length>10);
 }
 assert.equal(await worldBossReplayV109(ports,{accountId:'ACC_B',eventId:E,ordinal:2}),null);

 // 8. Donations: the bundle is consumed with the Sigils or not at all; two per event.
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-donate-1',track:'fortifications'}),'qa_insufficient_supplies');
 assert.equal(store.data.accounts[E+'|ACC_A'].account.donations,0);
 store.data.supplies.ACC_A=5;
 const d1=await donateWorldBossSuppliesV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-donate-1',track:'fortifications'});
 assert.equal(d1.donations,1);assert.equal(d1.campLevels.fortifications,1);
 const d1again=await donateWorldBossSuppliesV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-donate-1',track:'fortifications'});
 assert.equal(d1again.repeated,true);assert.equal(store.data.supplies.ACC_A,4);
 const d2=await donateWorldBossSuppliesV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-donate-2',track:'siegecraft'});
 assert.equal(d2.donations,2);assert.equal(d2.sigilsThisEvent,Math.min(100,overview.sigilsThisEvent+10));
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-donate-3',track:'siegecraft'}),'world_boss_v108_donation_cap');
 assert.equal(store.data.supplies.ACC_A,3,'a refused donation consumes nothing');
 assert.equal(store.data.wallets.ACC_A.balance,d2.sigilsThisEvent);

 // 9. Chests: the War Camp, Warrior and Damage chests exist; each opens once.
 const chests=(await worldBossOverviewV109(ports,{accountId:'ACC_A',eventId:E})).chests;
 const kinds=chests.map(c=>c.kind).sort();
 assert.ok(kinds.includes('three_attempts')&&kinds.includes('donations_goal')&&kinds.includes('personal_damage'),kinds.join(','));
 const grantsBefore=Object.keys(store.data.grants).length;
 const opened=await openWorldBossChestV109(ports,{accountId:'ACC_A',eventId:E,sourceKey:chests[0].sourceKey});
 assert.equal(opened.repeated,false);assert.ok(opened.receipt.resources.some(r=>r.itemId==='gold'&&r.quantity===450));
 const reopened=await openWorldBossChestV109(ports,{accountId:'ACC_A',eventId:E,sourceKey:chests[0].sourceKey});
 assert.equal(reopened.repeated,true);assert.deepEqual(reopened.receipt,opened.receipt);
 assert.equal(Object.keys(store.data.grants).length,grantsBefore+1,'one grant per chest');
 await rejects(()=>openWorldBossChestV109(ports,{accountId:'ACC_A',eventId:E,sourceKey:'wb108:EVT_HOLLOW_1:ACC_A:damage_99'}),'world_boss_v109_unknown_chest');
 await rejects(()=>openWorldBossChestV109(ports,{accountId:'ACC_B',eventId:E,sourceKey:chests[0].sourceKey}),'world_boss_v109_unknown_chest');
 for(const chest of chests.slice(1))await openWorldBossChestV109(ports,{accountId:'ACC_A',eventId:E,sourceKey:chest.sourceKey});
 assert.ok((await worldBossOverviewV109(ports,{accountId:'ACC_A',eventId:E})).chests.every(c=>c.opened));
 assert.equal(Object.keys(store.data.grants).filter(k=>k.startsWith('chest:')).length,chests.length);

 // 10. Shop: a purchase debits the wallet and queues its grant once.
 const balance=store.data.wallets.ACC_A.balance;
 const bought=await buyWorldSigilItemV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-shop-001',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'wolf_pelt'});
 assert.equal(bought.receipt.price,15);
 assert.equal(bought.repeated,false);assert.equal(bought.balance,balance-bought.receipt.price);
 const boughtAgain=await buyWorldSigilItemV109(ports,{accountId:'ACC_A',eventId:E,requestId:'req-a-shop-001',itemId:bought.receipt.itemId,optionId:bought.receipt.optionId});
 assert.equal(boughtAgain.repeated,true);assert.equal(store.data.wallets.ACC_A.balance,balance-bought.receipt.price);
 assert.equal(Object.keys(store.data.grants).filter(k=>k.startsWith('shop:')).length,1);
 await rejects(()=>buyWorldSigilItemV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-shop-001',itemId:'WBS_HOLLOWROOT_PET'}),'world_sigil_shop_v108_insufficient_sigils');

 // 11. Reading the event pays what the realm unlocked while the player was away.
 const sigilsC=(await worldBossOverviewV109(ports,{accountId:'ACC_C',eventId:E})).sigilsThisEvent;
 const row=store.data.events[E];
 store.data.events[E]={...row,world:{...row.world,remainingHp:Math.floor(row.event.worldMaxHp*.25),revision:row.world.revision+1}};
 const later=await worldBossOverviewV109(ports,{accountId:'ACC_C',eventId:E});
 assert.equal(later.phase,'enraged');
 assert.ok(later.sigilsThisEvent>sigilsC);assert.equal(later.walletBalance,later.sigilsThisEvent);
 assert.ok(later.chests.some(c=>c.kind==='community_damage_goal'));
 assert.equal((await worldBossOverviewV109(ports,{accountId:'ACC_C',eventId:E})).sigilsThisEvent,later.sigilsThisEvent,'reading twice pays once');

 // 12. An attempt reserved before the event ends still settles; a new one afterwards is refused.
 state.failFights=1;state.now=END-1_000;
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-attack-2',characterIds:[C_dps]}),'qa_worker_crashed');
 state.now=END+60_000;
 const late=await attackWorldBossV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-attack-2',characterIds:[C_dps]});
 assert.equal(late.receipt.ordinal,2);
 assert.equal(store.data.accounts[E+'|ACC_C'].account.attempts[1].settledAtMs,END-1);
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-attack-3',characterIds:[C_dps]}),'world_boss_v109_event_closed');
 await rejects(()=>donateWorldBossSuppliesV109(ports,{accountId:'ACC_C',eventId:E,requestId:'req-c-donate-1',track:'siegecraft'}),'world_boss_v108_event_closed');

 // 13. Malformed commands never reach the store.
 const tx=store.transactions;
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC A',eventId:E,requestId:'req-x-attack-1',characterIds:[A_dps]}),'world_boss_v109_invalid_scope');
 await rejects(()=>attackWorldBossV109(ports,{accountId:'ACC_A',eventId:E,requestId:'short',characterIds:[A_dps]}),'world_boss_v109_invalid_request');
 await rejects(()=>worldBossRankingsV109(ports,{accountId:'ACC_A',eventId:E,board:'gold' as never}),'world_boss_v109_invalid_board');
 await rejects(()=>worldBossReplayV109(ports,{accountId:'ACC_A',eventId:E,ordinal:4}),'world_boss_v109_invalid_ordinal');
 assert.equal(store.transactions,tx);

 console.log(JSON.stringify({kind:'WORLD_BOSS_V109_SERVICE_NOT_LIVE',fights:state.fights,transactions:store.transactions,rollbacks:store.rollbacks,
  accountA:{sigils:store.data.accounts[E+'|ACC_A'].account.sigils.reduce((n,e)=>n+e.sigils,0),wallet:store.data.wallets.ACC_A.balance,
   chests:chests.length,grants:Object.keys(store.data.grants).length}}));
 console.log('WORLD_BOSS_V109_SERVICE: reserve / fight / settle around the V108 rules; idempotent, crash-safe, serialised; nothing live');
}
main().catch(error=>{console.error(error);process.exit(1);});
