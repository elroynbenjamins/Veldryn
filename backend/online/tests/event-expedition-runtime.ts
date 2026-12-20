import assert from 'node:assert/strict';
import {noviceItemId,noviceSetFor} from '../../../apps/mobile/src/content/novice-sets';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {ClassId,GameState} from '../../../apps/mobile/src/core/types';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {OnlineEventExpeditionRuntime,projectOnlineEventRun} from '../event-expedition-runtime';
import {EVENT_EXPEDITIONS} from '../../src/server/expeditions/content/event-expeditions';
import {seasonalEventExpeditionInfo,presentEventExpeditionRun} from '../../../apps/mobile/src/core/coop-event-expeditions';
import {EventExpeditionService,MemoryEventRunRepository,effectiveEventNode,eventBossMechanicProjection} from '../../src/server/expeditions/event-service';
import {FROSTFALL_ENDURANCE_GENERATOR} from '../../src/server/expeditions/frostfall-endurance';
import {launchPlayer} from '../../src/server/combat/content/launch-combat';

function preparedState(classId:ClassId,name:string,level:number,characterId:string):GameState{
 const state=createCharacter(newGame(0),classId,name);state.character!.xp=characterTotalXpAtLevel(level);state.character!.level=level;state.character!.id=characterId;
 state.character!.equipment=Object.fromEntries(noviceSetFor(classId).slots.map(slot=>[slot,noviceItemId(classId,slot)]));
 return state;
}

async function main(){
 for(const definition of EVENT_EXPEDITIONS){
  const mobile=seasonalEventExpeditionInfo(definition.liveEventSeriesId+'_2026');
  if(definition.id==='EVENT_TURNING_CHRONICLE_VAULT'){assert.equal(mobile,undefined,'Archived Turning route must not appear in live identity lookup');continue;}
  assert.ok(mobile,`mobile identity missing for ${definition.id}`);
  assert.deepEqual({
   expeditionId:mobile!.expeditionId,eventName:mobile!.eventName,name:mobile!.name,description:mobile!.description,
   routeHighlights:[...mobile!.routeHighlights],finalBoss:mobile!.finalBoss,minLevel:mobile!.minLevel,rewardMarks:mobile!.rewardMarks,
  },{
   expeditionId:definition.id,eventName:definition.eventName,name:definition.name,description:definition.description,
   routeHighlights:definition.routeHighlights,finalBoss:definition.finalBoss,minLevel:definition.minLevel,rewardMarks:definition.rewardMarks,
  },`mobile/server expedition identity drifted for ${definition.id}`);
 }
 const domainPlayers=['Ironwarden','Wayfinder','Ravager','Dawnkeeper'].map(classId=>launchPlayer(classId,80));
 const duplicateDpsPlayers=['Ironwarden','Wayfinder','Wayfinder','Dawnkeeper'].map(classId=>launchPlayer(classId,80));
 const domainMembers=[['domain-a','domain-c1','tank'],['domain-b','domain-c2','damage'],['domain-c','domain-c3','damage'],['domain-d','domain-c4','support']].map(([accountId,characterId,role])=>({accountId,characterId,role:role as 'tank'|'damage'|'support'}));
 {
  const service=new EventExpeditionService(new MemoryEventRunRepository(),'duplicate-dps-event-secret'),definition=EVENT_EXPEDITIONS[0];
  assert.throws(()=>service.start({requestId:'duplicate-dps-request',runId:'duplicate-dps-run',accountId:'domain-a',eventId:definition.id,activeLiveEventId:`${definition.liveEventSeriesId}_2026`,members:domainMembers,players:duplicateDpsPlayers,nowMs:Date.UTC(2026,6,15)}),/duplicate_damage_class/);
 }
 for(const [index,definition] of EVENT_EXPEDITIONS.entries()){
  const service=new EventExpeditionService(new MemoryEventRunRepository(),`online-route-preflight-${index}`);
  const run=service.start({requestId:`event-preflight-${index}`,runId:`event-route-${index}`,accountId:'domain-a',eventId:definition.id,activeLiveEventId:`${definition.liveEventSeriesId}_2026`,members:domainMembers,players:domainPlayers,nowMs:Date.UTC(2026,6,15)});
  assert.equal(run.graph.preBossNodeCount,definition.id==='EVENT_FROSTFALL_AURORA_HOLLOW'?42:definition.routeNodeCount,`route length failed for ${definition.id}`);
  assert.equal(run.graph.generatorVersion,definition.id==='EVENT_FROSTFALL_AURORA_HOLLOW'?FROSTFALL_ENDURANCE_GENERATOR:'event-route-v5');
  assert.equal(run.mechanic?.id,definition.mechanic.id);
  assert.equal(run.objective?.id,definition.objective.id);
  assert.equal(run.objective?.count,definition.objective.startCount);
  assert.ok(run.graph.nodes.some(node=>(node.mechanicDelta??0)>0),`missing positive mechanic route for ${definition.id}`);
  assert.ok(run.graph.nodes.some(node=>(node.objectiveDelta??0)>0)||definition.objective.startCount>0,`missing objective route for ${definition.id}`);
  assert.ok(run.graph.nodes.some(node=>!['entry','battle','boss'].includes(node.kind)),`missing themed room variety for ${definition.id}`);
  const bossProfile=eventBossMechanicProjection(run);assert.ok(bossProfile?.label.trim());assert.ok(bossProfile?.summary.trim());
  const altCount=definition.objective.startCount===definition.objective.maxCount?0:definition.objective.maxCount;
  const alternateBoss=eventBossMechanicProjection({...run,objective:{id:definition.objective.id,count:altCount}});assert.ok(alternateBoss);assert.notEqual(alternateBoss!.profileId,bossProfile!.profileId);
  const byId=(id:string)=>run.graph.nodes.find(node=>node.nodeId===id)!;
  if(definition.id==='EVENT_TURNING_CHRONICLE_VAULT'){const reacted=effectiveEventNode({...run,objective:{id:definition.objective.id,count:2}},byId('d5-c0'));assert.equal(reacted.kind,'echo');assert.match(reacted.title??'',/Stable Timeline/);}
  if(definition.id==='EVENT_HEARTBOND_VOW_GARDEN'){const reacted=effectiveEventNode({...run,objective:{id:definition.objective.id,count:2}},byId('d5-c0'));assert.equal(reacted.kind,'camp');assert.match(reacted.title??'',/Vowkeeper/);}
  if(definition.id==='EVENT_BLOOMWAKE_THORNHEART_GROVE'){const reacted=effectiveEventNode({...run,mechanic:{id:definition.mechanic.id,value:0}},byId('d4-c0'));assert.equal(reacted.kind,'elite');assert.ok((reacted.encounterAttackMultiplier??1)>1);}
  if(definition.id==='EVENT_SUNCREST_SHATTERED_ISLES'){const base=byId('d4-c2'),reacted=effectiveEventNode({...run,mechanic:{id:definition.mechanic.id,value:100}},base);assert.ok((reacted.objectiveDelta??0)>(base.objectiveDelta??0));assert.match(reacted.title??'',/Crowd-Favorite/);}
  if(definition.id==='EVENT_STARFALL_ASTRAL_RIFT'){const base=byId('d5-c2'),reacted=effectiveEventNode({...run,objective:{id:definition.objective.id,count:2}},base);assert.ok((reacted.mechanicDelta??0)>(base.mechanicDelta??0));assert.ok(reacted.risk<base.risk);}
  if(definition.id==='EVENT_VEILBREAK_GLOAM_BREACH'){
   const base=byId('d4-c0'),critical={...run,mechanic:{id:definition.mechanic.id,value:0}};
   const reacted=effectiveEventNode(critical,base);assert.equal(reacted.kind,'elite');assert.match(reacted.title??'',/Blackout Assault/);
   const v4=effectiveEventNode({...critical,graph:{...run.graph,generatorVersion:'event-route-v4'}},base);assert.equal(v4.kind,'elite');assert.match(v4.title??'',/Blackout Assault/);
   const v3=effectiveEventNode({...critical,graph:{...run.graph,generatorVersion:'event-route-v3'}},base);assert.equal(v3.kind,base.kind);assert.equal(v3.title,base.title);
  }
  if(definition.id==='EVENT_MERCHANT_GILDED_ROAD'){const reacted=effectiveEventNode({...run,objective:{id:definition.objective.id,count:1}},byId('d3-c2'));assert.ok((reacted.objectiveDelta??0)>0);assert.match(reacted.title??'',/Emergency Cargo/);}
  if(definition.id==='EVENT_FROSTFALL_AURORA_HOLLOW'){const base=byId('d4-c0'),reacted=effectiveEventNode({...run,objective:{id:definition.objective.id,count:2}},base);assert.ok((reacted.mechanicDelta??0)>(base.mechanicDelta??0));assert.match(reacted.title??'',/Hearthlit/);}

  if(definition.id==='EVENT_VEILBREAK_GLOAM_BREACH'){
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==='Lanterns Dim'));
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==="Regent's Decree"));
   assert.ok(bossProfile!.telegraph.castAbilities.some(ability=>ability.id==='EVENT_VEILBREAK_BOSS_NOVA'&&ability.label==='Lantern Extinction'));
  }
  if(definition.id==='EVENT_MERCHANT_GILDED_ROAD'){
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==='Toll Is Due'));
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==="Captain's Share"));
   assert.ok(bossProfile!.telegraph.castAbilities.some(ability=>ability.id==='EVENT_MERCHANT_BOSS_NOVA'&&ability.label==='Caravan Breaker'));
  }
  if(definition.id==='EVENT_FROSTFALL_AURORA_HOLLOW'){
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==='Frozen Carapace'));
   assert.ok(bossProfile!.telegraph.phases.some(phase=>phase.label==='Last Toll'));
   assert.ok(bossProfile!.telegraph.castAbilities.some(ability=>ability.id==='EVENT_FROSTFALL_BOSS_NOVA'&&ability.label==='Aurora Shatter'));
  }
 }
 const seasonal=EVENT_EXPEDITIONS.find(item=>item.id==='EVENT_FROSTFALL_AURORA_HOLLOW')!;
 const checkpointRepository=new MemoryEventRunRepository(),checkpointService=new EventExpeditionService(checkpointRepository,'event-checkpoint-recap-secret');
 let checkpointRun=checkpointService.start({requestId:'event-checkpoint-start',runId:'event-checkpoint-run',accountId:'domain-a',eventId:seasonal.id,activeLiveEventId:'EVT_ANNUAL_012_2026',members:domainMembers,players:domainPlayers,nowMs:Date.UTC(2026,11,10)});
 for(let depth=1;depth<=7;depth++){
  const source=checkpointRun.graph.nodes.find(node=>node.nodeId===checkpointRun.currentNodeId)!;
  const combat=source.nextNodeIds.map(id=>checkpointRun.graph.nodes.find(node=>node.nodeId===id)!).find(node=>node.kind==='battle')!;
  checkpointRun=checkpointService.choose({runId:checkpointRun.id,accountId:'domain-a',optionNodeId:combat.nodeId,requestId:'checkpoint-combat-'+depth});
  assert.equal(checkpointRun.phase,'awaiting_choice');
 }
 checkpointRun=checkpointService.choose({runId:checkpointRun.id,accountId:'domain-a',optionNodeId:'d8-c2',requestId:'checkpoint-exit'});
 assert.equal(checkpointRun.phase,'completed');
 const checkpointProjection=projectOnlineEventRun(checkpointRun,9,'EVT_ANNUAL_012_2026',Date.UTC(2026,11,10)) as any;
 assert.deepEqual(checkpointProjection.endurance,{normalRoomsCleared:7,maxNormalRooms:42},'checkpoint boss does not count as a normal room');
 assert.equal(checkpointProjection.practiceOnly,false);
 const failedRoom=structuredClone(checkpointRun);failedRoom.phase='failed';failedRoom.currentNodeId='d7-c0';
 assert.deepEqual(projectOnlineEventRun(failedRoom,10,'EVT_ANNUAL_012_2026').endurance,{normalRoomsCleared:6,maxNormalRooms:42},'failed normal room must not count as cleared');
 const failedBoss=structuredClone(checkpointRun);failedBoss.phase='failed';
 assert.deepEqual(projectOnlineEventRun(failedBoss,10,'EVT_ANNUAL_012_2026').endurance,{normalRoomsCleared:7,maxNormalRooms:42},'failed optional boss retains the seven cleared rooms');
 assert.ok(checkpointProjection.bossRecap,'optional seasonal boss exit must preserve boss recap');
 assert.ok(checkpointProjection.lastCombat?.cues.length,'optional seasonal boss exit must show the combat replay');

 const bossRepo=new MemoryEventRunRepository(),bossService=new EventExpeditionService(bossRepo,'boss-tuning-integration-secret'),suncrest=EVENT_EXPEDITIONS.find(row=>row.id==='EVENT_SUNCREST_SHATTERED_ISLES')!;
 let bossRun=bossService.start({requestId:'boss-profile-request',runId:'boss-profile-run',accountId:'domain-a',eventId:suncrest.id,activeLiveEventId:'EVT_ANNUAL_006_2026',members:domainMembers,players:domainPlayers,nowMs:Date.UTC(2026,6,15)});
 bossRun.currentNodeId=`d${bossRun.graph.preBossNodeCount}-c0`;bossRun.objective={id:suncrest.objective.id,count:suncrest.objective.maxCount};bossRun.mechanic={id:suncrest.mechanic.id,value:suncrest.mechanic.maxValue};bossRepo.save(bossRun);
 const expectedBossProfile=eventBossMechanicProjection(bossRun)!;
 bossRun=bossService.choose({runId:bossRun.id,accountId:'domain-a',optionNodeId:'boss',requestId:'boss-profile-choice'});
 assert.equal(bossRun.phase,'completed');assert.equal(bossRun.lastResolution?.result.summary.bossTuningProfile,expectedBossProfile.tuning.profileId);
 assert.ok(expectedBossProfile.telegraph.suppressedAbilities.some(ability=>ability.label==='Solar Nova'));
 const projectedBoss=projectOnlineEventRun(bossRun,99,'EVT_ANNUAL_006_2026') as any,bossSummary=bossRun.lastResolution!.result.summary as any;
 assert.equal(projectedBoss.endurance,undefined,'ordinary seasonal routes do not show Frostfall depth');
 assert.equal(projectedBoss.practiceOnly,undefined);
 assert.equal(bossSummary.pveTelemetry.schemaVersion,2);assert.equal(bossSummary.pveTelemetry.encounterId,suncrest.bossEncounterId);assert.equal(bossSummary.pveTelemetry.reason,bossSummary.reason);assert.equal(bossSummary.pveTelemetry.durationMs,bossSummary.durationMs);assert.equal(bossSummary.pveTelemetry.players.length,4);assert.ok(Array.isArray(bossSummary.pveTelemetry.bossCasts));assert.ok(Array.isArray(bossSummary.pveTelemetry.enemyCasts));assert.ok(Array.isArray(bossSummary.pveTelemetry.bossPhases));assert.ok(Array.isArray(bossSummary.pveTelemetry.encounterArchetypes));assert.ok(Array.isArray(bossSummary.pveTelemetry.encounterMechanics));assert.ok(typeof bossSummary.pveTelemetry.enemyEndHpPctAvg==='number');assert.ok(bossSummary.pveTelemetry.partyDamageByAbility&&typeof bossSummary.pveTelemetry.partyDamageByAbility==='object');assert.ok(bossSummary.pveTelemetry.enemyHealingByAbility&&typeof bossSummary.pveTelemetry.enemyHealingByAbility==='object');
 assert.equal(projectedBoss.bossMechanic.telegraph.bossName,'Aureon, First Champion');assert.ok(projectedBoss.bossMechanic.telegraph.phases.some((phase:any)=>phase.label==='Pressure Break'));assert.ok(projectedBoss.bossRecap);
 assert.equal(projectedBoss.bossRecap.durationMs,bossSummary.durationMs);assert.equal(projectedBoss.bossRecap.downs,bossSummary.downs.length);assert.equal(projectedBoss.bossRecap.phasesTriggered.length,bossSummary.bossPhaseIds.length);assert.equal(projectedBoss.bossRecap.abilitiesCast.length,bossSummary.bossCastAbilityIds.length);
 assert.equal(projectedBoss.lastCombat.nodeId,'boss');assert.equal(projectedBoss.lastCombat.durationMs,bossSummary.durationMs);assert.equal(projectedBoss.lastCombat.reason,bossSummary.reason);assert.ok(projectedBoss.lastCombat.cues.length>0);assert.equal(projectedBoss.lastCombat.cues.at(-1)?.type,bossSummary.reason);
 const replayBoss=projectedBoss.lastCombat.combatants.find((combatant:any)=>combatant.boss);assert.ok(replayBoss);assert.ok(replayBoss.maxHp>0);const finalBossHealth=projectedBoss.lastCombat.cues.at(-1)?.states?.find((state:any)=>state.id===replayBoss.id);assert.ok(finalBossHealth);assert.equal(finalBossHealth.hp,bossSummary.enemyHp[replayBoss.id]);assert.ok(projectedBoss.lastCombat.cues.some((cue:any)=>cue.states?.some((state:any)=>state.shield>0))||projectedBoss.lastCombat.cues.every((cue:any)=>Array.isArray(cue.states)),'every modern replay cue should carry a sanitized health snapshot');assert.ok(Array.isArray(projectedBoss.lastCombat.statuses));assert.equal(projectedBoss.lastCombat.statuses.length,(bossSummary.replayStatuses??[]).filter((status:any)=>status.startsAtMs<bossSummary.durationMs).length);assert.ok(projectedBoss.lastCombat.statuses.every((status:any)=>['buff','debuff','dot','hot'].includes(status.kind)&&status.expiresAtMs>status.startsAtMs));assert.ok(Array.isArray(projectedBoss.lastCombat.gemStates));assert.ok(projectedBoss.lastCombat.gemStates.every((snapshot:any)=>snapshot.states.every((state:any)=>state.tag.startsWith('gem:')&&!/_cd$|_last:|_used$|_started:/.test(state.tag))));assert.equal(projectedBoss.lastCombat.contributions.length,4);assert.ok(projectedBoss.lastCombat.contributions.every((row:any)=>row.damage>=0&&row.healing>=0&&row.damageTaken>=0&&Number.isInteger(row.interrupts)&&row.interrupts>=0));
 assert.equal(JSON.stringify(projectedBoss.lastCombat).includes('eventDigest'),false,'combat replay must not expose the full authoritative trace digest');assert.equal(JSON.stringify(projectedBoss.lastCombat).includes('pveTelemetry'),false,'simulation telemetry must remain server-side');assert.equal(JSON.stringify(projectedBoss).includes('incomingDamageByAbility'),false,'simulation mechanic aggregates must not leak into normal client projection');assert.equal(JSON.stringify(projectedBoss).includes('partyDamageByAbility'),false);assert.equal(JSON.stringify(projectedBoss).includes('enemyHealingByAbility'),false);assert.equal(JSON.stringify(projectedBoss).includes('enemyCasts'),false,'balance-only telemetry must not leak into normal client projection');
 const now=Date.UTC(2026,6,15),controllerState=preparedState('IRONWARDEN','Event Tank',50,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1');
 const echoStates=[preparedState('WAYFINDER','Echo Archer',50,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'),preparedState('RAVAGER','Echo Ravager',50,'cccccccc-cccc-4ccc-8ccc-ccccccccccc3'),preparedState('DAWNKEEPER','Echo Keeper',50,'dddddddd-dddd-4ddd-8ddd-ddddddddddd4')];
 const controllerRecord=deriveOnlineCoopLoadout('00000000-0000-4000-8000-000000000001',controllerState,7);
 const echoRecords=echoStates.map((state,index)=>deriveOnlineCoopLoadout(`00000000-0000-4000-8000-00000000000${index+2}`,state,3));
 let liveEvent:{eventId:string;enabled:boolean;startsAtMs:number;endsAtMs:number;modules?:string[]}={eventId:'EVT_ANNUAL_006_2026',enabled:true,startsAtMs:now-60_000,endsAtMs:now+60_000};
 let previewGrant:unknown=null,previewRpcUnavailable=false,budgetReads=0,availableEchoes=echoRecords,dailyBudget=0;
 let stored:{stateVersion:number;eventCursor:number;privateState:any;clientProjection:any;serverNow:number}|undefined;
 let frozenControllerSnapshot:{revision:number;characterId:string;accountId:string;snapshotHash:string}|undefined;
 const randomIds=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
 const services={
  randomId:()=>randomIds.shift()??'44444444-4444-4444-8444-444444444444',
  rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name==='read_online_coop_receipt_server_v1')return null as T;
   if(name==='frostfall_prelaunch_practice_event_server_v1'){assert.equal(args.p_account_id,controllerRecord.accountId);if(previewRpcUnavailable)throw new Error('missing_rpc');return previewGrant as T;}
   if(name==='online_event_expedition_daily_budget_server_v1'){budgetReads++;return dailyBudget as T;}
   if(name==='load_online_game_server_v1')return {state:controllerState,version:7,serverNow:now,liveEvent} as T;
   if(name==='eligible_online_coop_echoes_server_v1')return availableEchoes.map((record,index)=>({profileId:`55555555-5555-4555-8555-55555555555${index}`,sourceAccountId:record.accountId,publishedAtMs:now-1000,record})) as T;
   if(name==='start_online_event_expedition_server_v1'){
    const members=args.p_members as Array<{snapshot:{revision:number;characterId:string;accountId:string;snapshotHash:string}}>;
    assert.equal(members.length,4,'event roster must commit four frozen loadout snapshots');
    frozenControllerSnapshot=members[0]?.snapshot;
    stored={stateVersion:1,eventCursor:1,privateState:args.p_private_state,clientProjection:args.p_client_projection,serverNow:now};return args.p_client_projection as T;
   }
   if(name==='load_online_event_expedition_server_v1'){if(!stored)throw new Error('missing_store');return stored as T;}
   if(name==='advance_online_event_expedition_server_v1'||name==='claim_online_event_expedition_server_v1'){
    if(!stored)throw new Error('missing_store');stored={...stored,stateVersion:stored.stateVersion+1,eventCursor:stored.eventCursor+1,privateState:args.p_private_state,clientProjection:args.p_client_projection};return args.p_client_projection as T;
   }
   throw new Error(`unexpected_rpc:${name}`);
  },
 };
 const runtime=new OnlineEventExpeditionRuntime(services);
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,{requestId:'retired-turning-0001',eventExpeditionId:'EVENT_TURNING_CHRONICLE_VAULT',characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}),/unknown_event_expedition/);
 assert.equal(Boolean(stored),false,'Retired expedition must not persist a run');
 const start=await runtime.start(controllerRecord.accountId,{requestId:'event-start-0001',eventExpeditionId:'EVENT_SUNCREST_SHATTERED_ISLES',characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:6}) as any;
 assert.ok(stored,'an older UI revision must still start an eligible seasonal dungeon from authoritative server gear');
 assert.equal(frozenControllerSnapshot?.revision,7,'event controller must be frozen from current server revision');
 assert.equal(frozenControllerSnapshot?.characterId,controllerRecord.characterId,'event controller snapshot must belong to the authenticated character');
 assert.equal(frozenControllerSnapshot?.accountId,controllerRecord.accountId,'event controller snapshot must belong to the authenticated account');
 assert.ok(frozenControllerSnapshot?.snapshotHash,'event controller must commit an immutable server-derived snapshot hash');
 assert.equal(start.eventExpeditionId,'EVENT_SUNCREST_SHATTERED_ISLES');assert.equal(start.liveEventId,'EVT_ANNUAL_006_2026');assert.equal(start.team.length,4);assert.equal(start.options.length,3);assert.equal(start.stateVersion,1);
 assert.equal(start.mechanic.label,'Champion Favor');assert.equal(start.mechanic.value,50);assert.equal(start.objective.label,'Champion Laurels');assert.equal(start.objective.count,0);assert.equal(start.bossMechanic.label,'Champion’s Reception');assert.match(start.bossMechanic.summary,/Laurels|crowd/i);assert.ok(start.bossMechanic.telegraph.phases.some((phase:any)=>phase.label==='Pressure Break'));assert.ok(start.bossMechanic.telegraph.castAbilities.some((ability:any)=>ability.label==='Solar Nova'&&ability.interruptible));assert.equal(start.bossRecap,undefined);assert.ok(start.options.every((option:any)=>option.title&&Number.isFinite(option.mechanicDelta)&&Number.isFinite(option.objectiveDelta)));assert.ok(start.options.filter((option:any)=>['battle','elite','boss'].includes(option.kind)).every((option:any)=>option.encounterPreview?.summary));assert.equal(JSON.stringify(start.options).includes('attackPower'),false);assert.equal(JSON.stringify(start.options).includes('coeff'),false);
 const chosen=await runtime.choose(controllerRecord.accountId,start.runId,{requestId:'event-choice-0001',decisionId:start.decisionId,decisionRevision:start.decisionRevision,optionId:start.options[0].nodeId}) as any;
 assert.equal(chosen.stateVersion,2);assert.equal(chosen.mechanic.value,48);assert.equal(chosen.objective.count,0);assert.equal(stored?.stateVersion,2);assert.ok(stored?.privateState.run.lastResolution,'resolved event node is persisted');
 stored!.privateState.run.phase='completed';stored!.privateState.run.settlement='pending';stored!.privateState.run.rewardMarks=96;
 const claimed=await runtime.claim(controllerRecord.accountId,start.runId,'event-claim-0001') as any;
 assert.equal(claimed.stateVersion,3);assert.equal(claimed.settlement.status,'claimed');assert.equal(claimed.settlement.rewardMarks,96);
 liveEvent={eventId:'EVT_ANNUAL_012_2026',enabled:true,startsAtMs:now-60_000,endsAtMs:now+60_000,modules:['overview','shop']};
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,{requestId:'frost-module-off-0001',eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier:1,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}),/event_not_live/);
 liveEvent={...liveEvent,modules:['overview','shop','expedition']};
 const frostPractice=await runtime.start(controllerRecord.accountId,{requestId:'frost-practice-0001',eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier:1,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}) as any;
 assert.equal(frostPractice.eventExpeditionId,'EVENT_FROSTFALL_AURORA_HOLLOW');
 assert.equal(frostPractice.settlement.status,'pending');
 assert.equal(frostPractice.settlement.rewardMarks,0);
 assert.equal(frostPractice.practiceOnly,true);
 assert.deepEqual(frostPractice.endurance,{normalRoomsCleared:0,maxNormalRooms:42});
 assert.equal(stored?.privateState.run.practiceOnly,true,'no daily reward slots makes the next Frostfall attempt practice-only');
 assert.equal(stored?.privateState.run.graph.preBossNodeCount,42);
 // A player with no friends or guild Echoes can still enter every unlocked tier.
 availableEchoes=[];
 for(const tier of [1,2,3,4,5]){
  const solo=await runtime.start(controllerRecord.accountId,{requestId:'frost-npc-tier-'+tier,eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}) as any;
  assert.equal(solo.team.filter((member:any)=>member.kind==='npc').length,3);
  assert.deepEqual(solo.team.map((member:any)=>member.role).sort(),['damage','damage','support','tank']);
  assert.equal(new Set(solo.team.filter((member:any)=>member.role==='damage').map((member:any)=>member.classId)).size,2);
  assert.equal(solo.team.find((member:any)=>member.kind==='controller')?.effectiveLevel,50,'event controller level must remain visible at its actual level');
  assert.ok(solo.team.filter((member:any)=>member.kind==='npc').every((member:any)=>member.effectiveLevel===10+(tier-1)*5),'NPC companions should still match the selected event difficulty');
  assert.equal(solo.settlement.rewardMarks,0);
  assert.equal((await runtime.load(controllerRecord.accountId,solo.runId) as any).team.length,4);
 }
 // A reward-eligible solo account can start with the unchanged reward projection.
 dailyBudget=2;
 const paidSolo=await runtime.start(controllerRecord.accountId,{requestId:'frost-npc-paid-entry',eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier:1,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}) as any;
 assert.equal(paidSolo.practiceOnly,false);
 assert.equal(paidSolo.team.filter((member:any)=>member.kind==='npc').length,3);
 assert.ok(paidSolo.settlement.rewardMarks>0);
 const paidChoice=await runtime.choose(controllerRecord.accountId,paidSolo.runId,{requestId:'frost-npc-paid-choice',decisionId:paidSolo.decisionId,decisionRevision:paidSolo.decisionRevision,optionId:paidSolo.options[0].nodeId}) as any;
 assert.equal(paidChoice.stateVersion,2);
 assert.equal(paidChoice.team.filter((member:any)=>member.kind==='npc').length,3);
 assert.equal(paidChoice.practiceOnly,false);
 dailyBudget=0;
 availableEchoes=echoRecords.slice(0,1);
 const mixed=await runtime.start(controllerRecord.accountId,{requestId:'frost-mixed-roster',eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier:1,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}) as any;
 assert.equal(mixed.team.filter((member:any)=>member.kind==='echo').length,1);
 assert.equal(mixed.team.filter((member:any)=>member.kind==='npc').length,2);
 const mixedView=presentEventExpeditionRun(mixed);
 assert.equal(mixedView.roleSlots.filter(member=>member.npc===true).length,2);
 assert.equal(mixedView.roleSlots.filter(member=>member.echo).length,1);
 assert.ok(mixedView.roleSlots.filter(member=>member.npc).every(member=>!member.echo));
 availableEchoes=echoRecords;
 // Explicit rehearsal intent never uses the paid daily budget and fails closed at the grant boundary.
 const rehearsalRequest={requestId:'frost-preview-0001',eventExpeditionId:'EVENT_FROSTFALL_AURORA_HOLLOW',tier:1,characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7,prelaunchPractice:true as const};
 liveEvent={...liveEvent,enabled:false,startsAtMs:now+60_000,endsAtMs:now+120_000};
 const readsBefore=budgetReads;
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,rehearsalRequest),/event_not_live/);
 previewRpcUnavailable=true;
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,rehearsalRequest),/event_not_live/);
 previewRpcUnavailable=false;previewGrant='EVT_ANNUAL_010_2026';
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,rehearsalRequest),/event_not_live/);
 previewGrant='EVT_ANNUAL_012_2026';
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,{...rehearsalRequest,eventExpeditionId:'EVENT_SUNCREST_SHATTERED_ISLES'}),/event_not_live/);
 const rehearsal=await runtime.start(controllerRecord.accountId,rehearsalRequest) as any;
 assert.equal(rehearsal.prelaunchPractice,true);
 assert.equal(rehearsal.practiceOnly,true);
 assert.equal(rehearsal.settlement.rewardMarks,0);
 assert.equal(stored?.privateState.run.prelaunchPractice,true);
 assert.equal(budgetReads,readsBefore);
 const nextRehearsal=await runtime.choose(controllerRecord.accountId,rehearsal.runId,{requestId:'frost-preview-choice',decisionId:rehearsal.decisionId,decisionRevision:rehearsal.decisionRevision,optionId:rehearsal.options[0].nodeId}) as any;
 assert.equal(nextRehearsal.prelaunchPractice,true);
 assert.equal(nextRehearsal.settlement.rewardMarks,0);
 liveEvent={...liveEvent,enabled:true,startsAtMs:now-60_000,endsAtMs:now+60_000};
 previewGrant=null; // trusted SQL stops granting rehearsals at the official start
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,{...rehearsalRequest,requestId:'frost-preview-cutoff'}),/event_not_live/);
 await assert.rejects(()=>runtime.claim(controllerRecord.accountId,rehearsal.runId,'frost-preview-claim'),/event_practice_not_claimable/);
 assert.equal(budgetReads,readsBefore);
 liveEvent={eventId:'EVT_ANNUAL_010_2026',enabled:true,startsAtMs:now-60_000,endsAtMs:now+60_000};
 await assert.rejects(()=>runtime.start(controllerRecord.accountId,{requestId:'event-start-0002',eventExpeditionId:'EVENT_SUNCREST_SHATTERED_ISLES',characterId:controllerRecord.characterId,loadoutId:'current',loadoutRevision:7}),/event_not_live/);
 console.log('PASS persistent seasonal expedition start, choice, settlement and LiveOps gating');
}
void main();
