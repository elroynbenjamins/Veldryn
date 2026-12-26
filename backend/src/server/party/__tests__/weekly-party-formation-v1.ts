import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchPlayer} from '../../combat/content/launch-combat';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../../combat/engine';
import {issuePartyEventTargetAuthorityV1} from '../../combat/v2/party-event-target-authority-v1';
import type {CombatInput} from '../../combat/types';
import type {AuthoritativeLoadoutRecord,LoadoutRepository} from '../../coop/loadout-snapshots';
import {PARTY_EVENT_FORMATION_VERSION,PARTY_EVENT_TARGET_ORDERS,derivePartyEventFormationV1,revealPartyEventFormationV1,buildPartyEventFormationEnemiesV1,simulatePartyEventFormationV1} from '../weekly-party-formation-v1';
import {buildPartyFormationReplayV1} from '../weekly-party-formation-replay-v1';
import {partyEventTierBoss,freezePartyEventBossLoadout,resolvePartyEventDayEightBoss,PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS} from '../weekly-party-boss-v2';
import type {WeeklyPartyFamily} from '../weekly-party-events-v2';
const families:readonly WeeklyPartyFamily[]=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'];
const seen=new Set<string>(),allKits=new Map<string,string>();
for(const family of families){
 const variations=new Set<string>();
 for(let seed=0;seed<64;seed++){
  const input={eventId:'formation-'+family,family,seed};
  const formation=derivePartyEventFormationV1(input);
  assert.deepEqual(formation,derivePartyEventFormationV1(input));
  assert.equal(formation.enemies.length,3);assert.equal(new Set(formation.enemies.map(e=>e.enemyId)).size,3);
  assert.equal(new Set(formation.enemies.map(e=>e.role)).size,3);
  const boss=partyEventTierBoss(family,2,25,1,'standard');
  const actors=buildPartyEventFormationEnemiesV1(boss,formation);
  for(const [index,descriptor] of formation.enemies.entries()){
   if(descriptor.role==='boss'){assert.equal(descriptor.abilities,undefined);continue;}
   const authored=actors[index]!.abilities[0]!,preview=descriptor.abilities?.[0]!;
   assert.ok(descriptor.artKey&&descriptor.clue&&preview?.description);
   assert.equal(preview.abilityId,authored.id);assert.equal(preview.name,authored.name);
   assert.equal(preview.cooldownMs,authored.cooldownMs);assert.equal(preview.castTimeMs,authored.castTimeMs);assert.equal(preview.target,authored.target);
   assert.ok(authored.interruptible);
   // Normalize bodyguard position IDs only; every family+role has truly
   // distinct action timing/target/effects rather than cosmetic names.
   const signature=JSON.stringify({cooldownMs:authored.cooldownMs,castTimeMs:authored.castTimeMs,target:authored.target,effects:authored.effects});
   allKits.set(family+'/'+descriptor.role,signature);
  }

  const hidden=revealPartyEventFormationV1(formation,[]);
  assert.equal(hidden.knownEnemies.length,1);assert.equal(hidden.unknownCount,2);
  assert.ok(!JSON.stringify(hidden).includes('PARTY_EVENT_GUARD'));
  assert.ok(!JSON.stringify(hidden).includes(formation.enemies[1].name));
  assert.ok(!JSON.stringify(hidden).includes(formation.enemies[1].abilities![0].name));
  assert.ok(!JSON.stringify(hidden).includes(formation.enemies[1].artKey!));
  assert.ok(!JSON.stringify(hidden).includes(formation.enemies[1].clue!));
  const clue=revealPartyEventFormationV1(formation,['cache']);
  assert.deepEqual(clue.knownEnemies,formation.enemies.slice(0,2));assert.equal(clue.unknownCount,1);
  assert.ok(!JSON.stringify(clue).includes(formation.enemies[2].name));
  assert.deepEqual(revealPartyEventFormationV1(formation,['elite_won']).knownEnemies,formation.enemies);
  assert.equal(revealPartyEventFormationV1(formation,['encounter_lost','ambush']).unknownCount,2);
  variations.add(formation.enemies.map(e=>e.role).join('/'));formation.enemies.forEach(e=>seen.add(e.role));
 }
 assert.ok(variations.size>=3,family+' has multiple real compositions');
}
assert.deepEqual([...seen].sort(),['boss','buffer','fighter','healer','ranger']);
assert.equal(allKits.size,16,'all 16 named family-role kits exist in seeded compositions');
assert.equal(new Set(allKits.values()).size,16,'all 16 signatures differ in actual combat mechanics');
assert.throws(()=>derivePartyEventFormationV1({eventId:'x',family:'broken_caravan',seed:-1}),/invalid_identity/);
const family='broken_caravan' as const,eventId='formation-battle';
const seed=Array.from({length:64},(_,i)=>i).find(i=>derivePartyEventFormationV1({eventId,family,seed:i}).enemies.some(e=>e.role==='healer'))!;
const formation=derivePartyEventFormationV1({eventId,family,seed});
assert.throws(()=>revealPartyEventFormationV1(formation,['unresolved-choice']),/invalid_path/);
const healerId=formation.enemies.find(e=>e.role==='healer')!.enemyId;
for(const partySize of [2,4] as const){
 const party=['Ironwarden','Wayfinder','Dawnkeeper','Ravager'].slice(0,partySize).map((classId,i)=>({...launchPlayer(classId,25),id:'p'+i}));
 const boss=partyEventTierBoss(family,partySize,25,1,'standard');
 const enemies=buildPartyEventFormationEnemiesV1(boss,formation);
 assert.equal(enemies.reduce((n,e)=>n+e.stats.maxHp,0),boss.stats.maxHp);
 assert.equal(enemies.filter(e=>e.boss).length,1);assert.ok(enemies.every(e=>e.stats.maxHp>0));
 const combat:CombatInput={seed:'formation-'+partySize,players:party,enemies,maxDurationMs:90000};
 const baselineInput=JSON.stringify(combat);
 const first=simulatePartyEventFormationV1(combat,formation,'healers_first');
 const firstReplay=buildPartyFormationReplayV1(formation,'healers_first',first,36);
 const repeat=simulatePartyEventFormationV1(JSON.parse(baselineInput),formation,'healers_first');
 assert.deepEqual(first,repeat);
 assert.deepEqual(firstReplay,buildPartyFormationReplayV1(formation,'healers_first',repeat,36));
 assert.equal(JSON.stringify(combat),baselineInput,'input is unchanged');
 const bossFirst=simulatePartyEventFormationV1(combat,formation,'boss_first');
 const firstPlayerDamage=(result:typeof first)=>result.events.find(e=>e.type==='damage'&&e.actorId?.startsWith('p')&&e.targetId?.startsWith('PARTY_EVENT_'))?.targetId;
 assert.equal(firstPlayerDamage(first),healerId);
 assert.equal(firstPlayerDamage(bossFirst),'PARTY_EVENT_BOSS');
 assert.notDeepEqual(first.events,bossFirst.events);
 // Strong but still ordinary engine actors clear all three. Killing the boss
 // first is NOT a victory until both guards die, and no basic hit targets a
 // dead enemy. This executes the actual fight, not a mock victory result.
 const strong=party.map(p=>({...p,stats:{...p.stats,attackPower:p.stats.attackPower*9,maxHp:p.stats.maxHp*3}}));
 const cleared=simulatePartyEventFormationV1({...combat,players:strong},formation,'boss_first');
 assert.equal(cleared.victory,true);assert.ok(cleared.enemies.every(e=>e.hp===0));
 const deaths=cleared.events.filter(e=>e.type==='death'&&e.targetId?.startsWith('PARTY_EVENT_'));
 assert.equal(deaths.length,3);assert.equal(deaths[0]?.targetId,'PARTY_EVENT_BOSS');
 for(const death of deaths)assert.ok(!cleared.events.some(e=>e.atMs>death.atMs&&e.targetId===death.targetId&&e.abilityId==='BASIC'&&e.type==='damage'));
 assert.ok(deaths[2]!.atMs>=deaths[0]!.atMs&&cleared.durationMs>=deaths[2]!.atMs);
 assert.ok(bossFirst.events.some(e=>e.type==='heal'&&e.actorId===healerId&&(e.amount??0)>0),'the surviving healer actually restores enemy HP');
 const firstDead=first.events.find(e=>e.type==='death'&&e.targetId===healerId);
 if(firstDead)assert.ok(first.events.filter(e=>e.atMs>firstDead.atMs&&e.actorId===healerId).length===0,'dead healer never casts again');
 assert.ok(bossFirst.events.filter(e=>e.type==='heal'&&e.actorId===healerId).reduce((n,e)=>n+(e.amount??0),0)<=boss.stats.maxHp*.12,'enemy healing is bounded over the entire 90s fight');
 assert.ok(firstReplay.beats.length<=36);
 // A separate real combat scenario deliberately uses evasive opponents rather
 // than relying on an incidental miss in the ordinary balance fixture.
 const evasive=simulatePartyEventFormationV1({...combat,
  players:party.map((p,i)=>i===0?{...p,combatV2:{version:2 as const,resource:'guard' as const,specializationId:'QA_MISS'}}:p),
  enemies:enemies.map(e=>({...e,stats:{...e.stats,evasion:100000},combatV2:{version:2 as const,resource:'threads' as const,specializationId:'QA_MISS',
   equipmentEffects:{accuracyPp:0,evasionPp:.4,penetrationPp:0,wardPp:0,shieldStrengthPct:0,hexPotencyPct:0}}}))
 },formation,'healers_first');
 const misses=evasive.events.filter(e=>e.type==='miss'&&e.actorId&&e.targetId);
 assert.ok(misses.length>0,'actual deterministic B battle contains misses');
 const missReplay=buildPartyFormationReplayV1(formation,'healers_first',evasive,36);
 const missBeat=missReplay.beats.find(b=>b.k==='miss');
 assert.ok(missBeat,'a real miss survives bounded sampling');assert.equal(missBeat.amount,undefined);
 assert.ok(misses.some(e=>e.atMs===missBeat.t&&e.actorId===missBeat.actorId&&e.targetId===missBeat.targetId&&e.abilityId===missBeat.abilityId));
 const tightReplay=buildPartyFormationReplayV1(formation,'healers_first',evasive,3);
 assert.equal(tightReplay.beats.length,3);assert.ok(tightReplay.beats.some(b=>b.k==='miss'));assert.equal(tightReplay.beats.at(-1)?.k,'combat_end');
 assert.equal(firstReplay.partyActorIds.length,partySize);
 const final=firstReplay.beats.at(-1)!;
 assert.equal(final.k,'combat_end');assert.equal(final.t,first.durationMs);
 assert.deepEqual(final.enemyHp,first.enemies.map(e=>Math.round(e.hp/e.definition.stats.maxHp*1000)));
 assert.deepEqual(final.partyHp,first.players.map(e=>Math.round(e.hp/e.definition.stats.maxHp*1000)));
 assert.ok(firstReplay.beats.every(b=>b.enemyHp.length===3&&b.partyHp.length===partySize&&b.enemyHp.concat(b.partyHp).every(h=>h>=0&&h<=1000)));
 assert.ok(firstReplay.beats.filter(b=>b.k!=='combat_end').every(b=>first.events.some(e=>e.atMs===b.t&&e.type===b.k&&e.actorId===b.actorId&&e.targetId===b.targetId&&e.abilityId===b.abilityId)));
 const roles=Object.fromEntries(formation.enemies.map(e=>[e.enemyId,e.role]));
 const grant=issuePartyEventTargetAuthorityV1(combat,'healers_first',roles);
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(JSON.parse(baselineInput),{partyEventTargetOrder:grant}),/invalid_target_authority/);
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(combat,{partyEventTargetOrder:grant,aiPolicy:'tactical'}),/mixed_authority/);
 const plain=simulateCombat({seed:combat.seed,players:party,enemies:[boss],maxDurationMs:90000});
 const legacy=simulateCombatWithServerAuthoritiesV2({seed:combat.seed,players:party,enemies:[boss],maxDurationMs:90000},{});
 assert.deepEqual(plain,legacy,'unmarked single-boss engine execution is unchanged');
 console.log('Party size',partySize,'healer-first',first.reason,first.durationMs,'boss-first',bossFirst.reason,bossFirst.durationMs);
}
// Each family has a distinct support identity, with finite effect duration
// and cooldown; demonstrate actual buffer actions and a finite heal/shield
// budget with a deliberately long, durable two-player fixture.
for(const family of families){
 const eventId='support-'+family,seed=Array.from({length:64},(_,i)=>i).find(i=>derivePartyEventFormationV1({eventId,family,seed:i}).enemies.some(e=>e.role==='buffer'))!;
 const formation=derivePartyEventFormationV1({eventId,family,seed});
 const buffer=formation.enemies.find(e=>e.role==='buffer')!;
 const boss=partyEventTierBoss(family,2,25,1,'standard');
 const players=['Ironwarden','Wayfinder'].map((cls,i)=>{const a=launchPlayer(cls,25);return {...a,id:'support-p'+i,stats:{...a.stats,maxHp:a.stats.maxHp*10,attackPower:a.stats.attackPower*2}};});
 const enemies=buildPartyEventFormationEnemiesV1(boss,formation);
 const result=simulatePartyEventFormationV1({seed:eventId,players,enemies,maxDurationMs:90000},formation,'boss_first');
 const supports=result.events.filter(e=>e.actorId===buffer.enemyId&&(e.type==='shield'||e.type==='status_apply'));
 assert.ok(supports.length>0,family+' buffer actually uses its authored ally support');
 if(family==='broken_wards'||family==='lost_reliquary'){
  assert.ok(supports.every(e=>e.type==='shield'));
  assert.ok(supports.reduce((sum,e)=>sum+(e.amount??0),0)<=boss.stats.maxHp*.10);
 }else{
  assert.ok(supports.every(e=>e.type==='status_apply'&&e.expiresAtMs!==undefined&&e.expiresAtMs-e.atMs===6000));
  const casts=result.events.filter(e=>e.actorId===buffer.enemyId&&e.type==='cast_complete');
  assert.ok(casts.length<=7,'rally cannot stack indefinitely');
 }
}
// Exercise each of the sixteen authored signatures in the real engine.
// A durable party lets each guard act without inventing combat events.
for(const family of families)for(const role of ['healer','buffer','ranger','fighter'] as const){
 const eventId='kit-'+family+'-'+role,seed=Array.from({length:64},(_,i)=>i).find(i=>derivePartyEventFormationV1({eventId,family,seed:i}).enemies.some(e=>e.role===role))!;
 const formation=derivePartyEventFormationV1({eventId,family,seed});
 const guard=formation.enemies.find(e=>e.role===role)!,ability=guard.abilities![0]!;
 const boss=partyEventTierBoss(family,2,25,1,'standard');
 const players=['Ironwarden','Wayfinder'].map((cls,i)=>{const a=launchPlayer(cls,25);return {...a,id:'kit-p'+i,stats:{...a.stats,maxHp:a.stats.maxHp*10,attackPower:a.stats.attackPower*2}};});
 const enemies=buildPartyEventFormationEnemiesV1(boss,formation);
 const result=simulatePartyEventFormationV1({seed:eventId,players,enemies,maxDurationMs:90000},formation,'boss_first');
 const applied=result.events.filter(e=>e.actorId===guard.enemyId&&e.abilityId===ability.abilityId);
 assert.ok(applied.some(e=>e.type==='cast_complete'),family+'/'+role+' signature actually casts');
 if(role==='healer'){
  const healing=applied.filter(e=>e.type==='heal'||e.type==='hot_tick');
  assert.ok(healing.some(e=>(e.amount??0)>0),ability.name+' actually heals an ally');
  assert.ok(healing.reduce((sum,e)=>sum+(e.amount??0),0)<=boss.stats.maxHp*.12,ability.name+' finite healing budget');
 }else if(role==='buffer')assert.ok(applied.some(e=>e.type==='status_apply'||e.type==='shield'));
 else assert.ok(applied.some(e=>e.type==='damage'||e.type==='dot_tick'),ability.name+' actually attacks');
}
const start=1794182400000,end=start+7*86400000;
const records=new Map<string,AuthoritativeLoadoutRecord>();
for(const [i,classId] of ['Ironwarden','Wayfinder','Dawnkeeper','Ravager'].entries()){
 const actor=launchPlayer(classId,25),accountId='a'+i,characterId='p'+i;
 records.set(accountId,{accountId,characterId,classId,loadoutId:'main',revision:1,characterLevel:25,dungeonUnlocked:false,legalEquipment:true,abilities:actor.abilities,capabilities:[],stats:{...actor.stats,classId,characterId,level:25}});
}
const repository:LoadoutRepository={getOwnedLoadout:(account,character,loadoutId)=>{
 const row=records.get(account);return row?.characterId===character&&row.loadoutId===loadoutId?row:undefined;
}};
const frozen=[...records.values()].map(row=>freezePartyEventBossLoadout({selection:{accountId:row.accountId,characterId:row.characterId,loadoutId:row.loadoutId,expectedRevision:1},repository,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:end-1}));
for(const size of [2,4] as const){
 const input={eventId,family,seed,difficulty:'standard' as const,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:end+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,frozen:frozen.slice(0,size),orders:[],path:['cache']};
 const old=resolvePartyEventDayEightBoss(input);
 assert.equal(old.formationStrategy,undefined);assert.ok(old.replay.tiers.every(t=>t.formation===undefined));
 const encoded=JSON.stringify(old);
 // SHA256 pinned from the pre-B exact release candidate, not rebaselined
 // against this implementation. See local historical fixture comparison.
 assert.equal(createHash('sha256').update(encoded).digest('hex'),size===2?
  '401c102c76a4068c0bc122ed3fe20fac755e1689f2f4636a877d7d720e9c0e81':
  'cf25af682a0d7521dcc2dbad3e59a160505cba1f24feac5b7ffe8aca1a3c1483');
 console.log('Legacy result SHA256',size,createHash('sha256').update(encoded).digest('hex'));
 assert.deepEqual(old,resolvePartyEventDayEightBoss(JSON.parse(JSON.stringify(input))));
 for(const targetOrder of PARTY_EVENT_TARGET_ORDERS){
  const locked={...input,formationStrategy:{formationVersion:PARTY_EVENT_FORMATION_VERSION,targetOrder}};
  const result=resolvePartyEventDayEightBoss(locked);
  assert.deepEqual(result,resolvePartyEventDayEightBoss(JSON.parse(JSON.stringify(locked))));
  assert.deepEqual(result.formationStrategy,locked.formationStrategy);
  const last=result.tiers.at(-1)!;
  assert.equal(result.rewardBand,Math.min(6,Math.floor((result.tiersCleared+(last.cleared?0:last.formationDamage!/last.formationMaxHp!))/2)+1));
  assert.equal(result.totalPossibleBossHp,Math.round(result.tiers.reduce((sum,t)=>sum+t.formationMaxHp!,0)));
  for(const [index,tier] of result.tiers.entries()){
   const replay=result.replay.tiers[index]!.formation!;
   assert.deepEqual(replay.enemies.map(e=>e.enemyId),formation.enemies.map(e=>e.enemyId));
   assert.equal(tier.formationRemainingHp,replay.enemies.reduce((sum,e)=>sum+e.finalHp,0));
   assert.ok(tier.formationDamage!<=tier.formationMaxHp!&&tier.formationDamage!>=0);
   if(tier.cleared)assert.equal(tier.formationRemainingHp,0);
  }
  assert.ok(JSON.stringify(result).length<120000,'bounded two-lane result size');
 }
 const strongRepo:LoadoutRepository={getOwnedLoadout:(account,character,loadoutId)=>{
  const row=repository.getOwnedLoadout(account,character,loadoutId);return row?{...row,stats:{...row.stats,attackPower:row.stats.attackPower*9,maxHp:row.stats.maxHp*3}}:undefined;
 }};
 const strongFrozen=frozen.slice(0,size).map(row=>freezePartyEventBossLoadout({selection:{accountId:row.accountId,characterId:row.characterId,loadoutId:row.loadoutId,expectedRevision:row.revision},repository:strongRepo,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:end-1}));
 const strongResult=resolvePartyEventDayEightBoss({...input,frozen:strongFrozen,formationStrategy:{formationVersion:PARTY_EVENT_FORMATION_VERSION,targetOrder:'boss_first'}});
 assert.ok(strongResult.tiersCleared>0,'strong '+size+' member roster clears real B tiers');
 for(const tier of strongResult.tiers.filter(t=>t.cleared)){assert.equal(tier.formationRemainingHp,0);assert.equal(tier.formationDamage,tier.formationMaxHp);}
 // A retry can use another battle seed, never a different formation.
 const lockedStrategy={formationVersion:PARTY_EVENT_FORMATION_VERSION,targetOrder:'boss_first' as const,formationSeed:seed};
 const locked=resolvePartyEventDayEightBoss({...input,formationStrategy:lockedStrategy});
 const retried=resolvePartyEventDayEightBoss({...input,seed:seed+100,formationStrategy:lockedStrategy});
 assert.deepEqual(locked.replay.tiers[0]!.formation!.enemies.map(({enemyId,name,role,abilities})=>({enemyId,name,role,abilities})),retried.replay.tiers[0]!.formation!.enemies.map(({enemyId,name,role,abilities})=>({enemyId,name,role,abilities})));
 assert.deepEqual(locked.formationStrategy,{formationVersion:PARTY_EVENT_FORMATION_VERSION,targetOrder:'boss_first'});
 assert.ok(!JSON.stringify(locked.formationStrategy).includes('formationSeed'));
 assert.throws(()=>resolvePartyEventDayEightBoss({...input,formationStrategy:{...lockedStrategy,formationSeed:-1}}),/invalid_strategy/);
 assert.throws(()=>resolvePartyEventDayEightBoss({...input,formationStrategy:{formationVersion:'wrong',targetOrder:'boss_first'} as never}),/invalid_strategy/);
 assert.throws(()=>resolvePartyEventDayEightBoss({...input,formationStrategy:{formationVersion:PARTY_EVENT_FORMATION_VERSION,targetOrder:'boss_first',enemies:[]} as never}),/invalid_strategy/);
}
console.log('PASS party formation: hidden seed variants, progressive reveal, deterministic real 2/4 player engine, heal budget, static targeting, exact sampled replay, frozen ladder and legacy mode.');
