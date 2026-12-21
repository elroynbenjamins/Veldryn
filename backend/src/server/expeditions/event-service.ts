import type { CoopRouteGraph, CoopRouteNode } from '../../shared/coop-types';
import type { CombatantDefinition } from '../combat/types';
import { EVENT_EXPEDITIONS, eventTierMinLevel, eventTierRewardMarks, isFrostfallEventExpedition, type EventExpeditionDefinition } from './content/event-expeditions';
import { initialPersistentRunState, resolveCoopNode, type NodeResolutionResult, type PersistentRunState } from './node-resolution';
import { validateCoopRoster, validateUniqueDamageClasses } from '../coop/invariants';
import type { CoopRole } from '../../shared/coop-types';
import { deterministicInt } from './rng';
import { validateCoopRouteGraph } from './route-generation';
import { eventBossMechanicProfile } from './event-boss-mechanics';
import { buildExpeditionEncounter, type ExpeditionStatTreeGrantV2 } from '../combat/expedition-combat-service';
import {FROSTFALL_ENDURANCE_BALANCE_V3,FROSTFALL_ENDURANCE_GENERATOR,frostfallDepthCurveForGraph,frostfallEnemyPacingForGraph,generateFrostfallEnduranceGraph,frostfallRewardMultiplierForBoss,frostfallRewardScale,isFrostfallV4} from './frostfall-endurance';

export interface EventMechanicState {id:string;value:number;}
export interface EventObjectiveState {id:string;count:number;}
export interface EventRun {id:string;requestId:string;accountIds:string[];eventId:string;tier?:number;graph:CoopRouteGraph;players:CombatantDefinition[];/** Each member's keystone grant, frozen with the run so later build edits cannot change it. */statTreeGrants?:ExpeditionStatTreeGrantV2[];persistentState:PersistentRunState;mechanic?:EventMechanicState;objective?:EventObjectiveState;syncLevel?:number;currentNodeId:string;phase:'awaiting_choice'|'completed'|'failed';settlement:'pending'|'claimed';/** Server-frozen daily-limit state. A practice clear never credits currency. */practiceOnly?:boolean;prelaunchPractice?:true;rewardMarks?:number;lastResolution?:{nodeId:string;result:NodeResolutionResult};}
export interface EventRunRepository {get(id:string):EventRun|undefined;getByRequest(accountId:string,requestId:string):EventRun|undefined;save(run:EventRun):void;}
export class MemoryEventRunRepository implements EventRunRepository{private runs=new Map<string,EventRun>();private requests=new Map<string,string>();get(id:string){const run=this.runs.get(id);return run?structuredClone(run):undefined;}getByRequest(accountId:string,requestId:string){const id=this.requests.get(`${accountId}:${requestId}`);return id?this.get(id):undefined;}save(run:EventRun){this.runs.set(run.id,structuredClone(run));this.requests.set(`${run.accountIds[0]}:${run.requestId}`,run.id);}}

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const definitionFor=(eventId:string):EventExpeditionDefinition=>{const definition=EVENT_EXPEDITIONS.find(item=>item.id===eventId);if(!definition)throw new Error('unknown_event_expedition');return definition;};

export function eventMechanicProjection(run:EventRun){
 const definition=definitionFor(run.eventId),config=definition.mechanic,value=clamp(run.mechanic?.value??config.startValue,0,config.maxValue);
 const status=value<=config.lowThreshold?'critical' as const:value>=config.highThreshold?'strong' as const:'steady' as const;
 const strongerWarmth=isFrostfallV4(run.graph)&&(run.tier??1)>=3;
 const bossAttackMultiplier=status==='critical'?(strongerWarmth?1.24:config.lowBossAttackMultiplier):status==='strong'?(strongerWarmth?.88:config.highBossAttackMultiplier):1;
 const rewardBonus=status==='strong'?config.highRewardBonus:0;
 const bossPct=Math.round(Math.abs(bossAttackMultiplier-1)*100);
 const bossEffect=status==='critical'?`Boss attack +${bossPct}% while ${config.label.toLowerCase()} is critical.`:status==='strong'?`Boss attack -${bossPct}% · +${rewardBonus} event currency on clear.`:`Reach ${config.highThreshold}+ for a boss advantage and +${config.highRewardBonus} event currency.`;
 return {id:config.id,label:config.label,description:config.description,value,maxValue:config.maxValue,lowThreshold:config.lowThreshold,highThreshold:config.highThreshold,status,bossAttackMultiplier,rewardBonus,bossEffect};
}

export function eventObjectiveProjection(run:EventRun){
 const definition=definitionFor(run.eventId),config=definition.objective,count=clamp(run.objective?.count??config.startCount,0,config.maxCount);
 const completed=count>=config.maxCount;
 let bossAttackMultiplier=1,bossHpMultiplier=1,bossDefenseMultiplier=1,rewardBonus=0,preBossHealPct=0,effectText='';
 const points=count;
 switch(config.effect){
  case 'boss_attack_down': bossAttackMultiplier=clamp(1-points*config.perPoint,.5,1);effectText=`Boss attack -${Math.round((1-bossAttackMultiplier)*100)}% from ${count}/${config.maxCount} ${config.label.toLowerCase()}.`;break;
  case 'boss_hp_down': bossHpMultiplier=clamp(1-points*config.perPoint,.5,1);effectText=`Boss maximum health -${Math.round((1-bossHpMultiplier)*100)}% from ${count}/${config.maxCount} ${config.label.toLowerCase()}.`;break;
  case 'boss_defense_down': bossDefenseMultiplier=clamp(1-points*config.perPoint,.5,1);effectText=`Boss defense -${Math.round((1-bossDefenseMultiplier)*100)}% from ${count}/${config.maxCount} ${config.label.toLowerCase()}.`;break;
  case 'reward_bonus': rewardBonus=Math.round(points*config.perPoint);effectText=`+${rewardBonus} event currency if the run clears with ${count}/${config.maxCount} ${config.label.toLowerCase()}.`;break;
  case 'preboss_heal': preBossHealPct=clamp(points*config.perPoint,0,.75);effectText=`Surviving party members recover ${Math.round(preBossHealPct*100)}% max health before the final boss.`;break;
 }
 return {id:config.id,label:config.label,description:config.description,count,maxCount:config.maxCount,effect:config.effect,completed,bossAttackMultiplier,bossHpMultiplier,bossDefenseMultiplier,rewardBonus,preBossHealPct,effectText};
}

function eventSyncLevel(definition:EventExpeditionDefinition,players:readonly CombatantDefinition[]){const range=definition.levelScaling;if(!range)return undefined;const average=Math.round(players.reduce((sum,player)=>sum+player.level,0)/Math.max(1,players.length));return clamp(average,range.minLevel,range.maxLevel);}

const displayId=(value:string)=>value.replace(/^EVENT_[A-Z]+_BOSS_/,'').replace(/_/g,' ').toLowerCase().replace(/\b\w/g,char=>char.toUpperCase());

export function eventBossMechanicProjection(run:EventRun){
 if(run.graph.generatorVersion!=='event-route-v5'&&run.graph.generatorVersion!==FROSTFALL_ENDURANCE_GENERATOR)return undefined;
 const definition=definitionFor(run.eventId),mechanic=eventMechanicProjection(run),objective=eventObjectiveProjection(run);
 const profile=eventBossMechanicProfile({eventId:run.eventId,objectiveCount:objective.count,objectiveMax:objective.maxCount,mechanicStatus:mechanic.status});
 const baseBoss=buildExpeditionEncounter({encounterId:definition.bossEncounterId,enemyLevel:run.syncLevel}).find(enemy=>enemy.boss);
 const tunedBoss=buildExpeditionEncounter({encounterId:definition.bossEncounterId,enemyLevel:run.syncLevel,bossTuning:profile.tuning}).find(enemy=>enemy.boss);
 const baseAbilityIds=new Set(baseBoss?.abilities.map(ability=>ability.id)??[]),activeAbilityIds=new Set(tunedBoss?.abilities.map(ability=>ability.id)??[]);
 const suppressedAbilities=(baseBoss?.abilities??[]).filter(ability=>baseAbilityIds.has(ability.id)&&!activeAbilityIds.has(ability.id)).map(ability=>({id:ability.id,label:ability.name}));
 const phases=[...(tunedBoss?.phases??[])].sort((a,b)=>b.hpPct-a.hpPct).map(phase=>({id:phase.id,label:phase.name?.trim()||displayId(phase.id),hpPct:Math.round(phase.hpPct*100),objectiveSensitive:!(baseBoss?.phases??[]).some(base=>base.id===phase.id)}));
 const castAbilities=(tunedBoss?.abilities??[]).filter(ability=>ability.castTimeMs>0).sort((a,b)=>b.priority-a.priority).map(ability=>({id:ability.id,label:ability.name,castMs:ability.castTimeMs,cooldownMs:ability.cooldownMs,interruptible:Boolean(ability.interruptible),objectiveSensitive:!baseAbilityIds.has(ability.id)}));
 return {profileId:profile.profileId,label:profile.label,summary:profile.summary,tone:profile.tone,tuning:profile.tuning,telegraph:{bossName:tunedBoss?.name??definition.finalBoss,phases,castAbilities,suppressedAbilities}};
}

export interface EffectiveEventNode extends CoopRouteNode {encounterAttackMultiplier?:number;reactionLabel?:string;}

export function effectiveEventNode(run:EventRun,node:CoopRouteNode):EffectiveEventNode{
 const next:EffectiveEventNode={...node};
 if(!['event-route-v4','event-route-v5',FROSTFALL_ENDURANCE_GENERATOR].includes(run.graph.generatorVersion)||node.kind==='entry'||node.kind==='boss')return next;
 const mechanic=eventMechanicProjection(run),objective=eventObjectiveProjection(run),battleLike=node.kind==='battle'||node.kind==='elite';
 const title=()=>next.title??next.kind.charAt(0).toUpperCase()+next.kind.slice(1);
 const prefix=(label:string)=>{next.title=`${label}: ${title()}`;next.reactionLabel=label;};
 switch(run.eventId){
  case 'EVENT_TURNING_CHRONICLE_VAULT':
   if(objective.count>=2&&node.depth>=5&&node.kind==='battle'&&node.nodeId.endsWith('c0')){next.kind='echo';next.risk=.92;next.mechanicDelta=(next.mechanicDelta??0)+8;next.title='Stable Timeline Echo';next.reactionLabel='Chronicle Seals stabilized this route';}
   else if(mechanic.status==='critical'&&battleLike){next.kind='elite';next.risk=clamp(next.risk+.12,.75,1.4);next.mechanicDelta=(next.mechanicDelta??0)-2;next.encounterAttackMultiplier=1.08;prefix('Temporal Fracture');}
   break;
  case 'EVENT_HEARTBOND_VOW_GARDEN':
   if(objective.count>=2&&node.depth===5&&node.kind==='battle'&&node.nodeId.endsWith('c0')){next.kind='camp';next.risk=.9;next.mechanicDelta=(next.mechanicDelta??0)+6;next.title="Vowkeeper's Respite";next.reactionLabel='Restored vows opened a safe refuge';}
   else if(mechanic.status==='critical'&&node.kind==='risk'){next.mechanicDelta=(next.mechanicDelta??0)-4;next.risk=clamp(next.risk+.08,.75,1.4);prefix('Fractured Vow');}
   break;
  case 'EVENT_BLOOMWAKE_THORNHEART_GROVE':
   if(objective.count>=2&&node.kind==='risk'){next.mechanicDelta=Math.min(-1,(next.mechanicDelta??0)+5);next.risk=clamp(next.risk-.08,.75,1.4);prefix('Heartroot-Guided');}
   if(mechanic.status==='critical'&&battleLike){next.kind='elite';next.risk=clamp(next.risk+.1,.75,1.4);next.encounterAttackMultiplier=1.08;prefix('Feral Bloom');}
   break;
  case 'EVENT_SUNCREST_SHATTERED_ISLES':
   if(mechanic.status==='strong'&&node.kind==='risk'){next.objectiveDelta=(next.objectiveDelta??0)+1;next.mechanicDelta=(next.mechanicDelta??0)+4;prefix('Crowd-Favorite Dare');}
   if(objective.completed&&node.depth===5&&node.kind==='battle'&&node.nodeId.endsWith('c0')){next.kind='elite';next.risk=1.1;next.encounterAttackMultiplier=1.04;next.mechanicDelta=(next.mechanicDelta??0)+4;next.title='Laurel Exhibition Match';next.reactionLabel='Full laurels unlocked an exhibition challenge';}
   break;
  case 'EVENT_STARFALL_ASTRAL_RIFT':
   if(objective.count>=2&&node.kind==='risk'){const delta=next.mechanicDelta??0;next.mechanicDelta=delta<0?Math.ceil(delta/2):delta;next.risk=clamp(next.risk-.08,.75,1.4);prefix('Anchored Route');}
   if(mechanic.status==='critical'&&battleLike){next.kind='elite';next.risk=clamp(next.risk+.12,.75,1.4);next.encounterAttackMultiplier=1.1;prefix('Rift Surge');}
   break;
  case 'EVENT_VEILBREAK_GLOAM_BREACH':
   if(objective.count>=2&&['event','shrine','camp'].includes(node.kind)){next.mechanicDelta=(next.mechanicDelta??0)+4;prefix('Wardlit');}
   if(mechanic.status==='critical'&&battleLike){next.kind='elite';next.risk=clamp(next.risk+.12,.75,1.4);next.encounterAttackMultiplier=1.1;prefix('Blackout Assault');}
   break;
  case 'EVENT_MERCHANT_GILDED_ROAD':
   if(objective.count<=1&&node.kind==='merchant'){next.objectiveDelta=(next.objectiveDelta??0)+1;next.mechanicDelta=(next.mechanicDelta??0)+4;next.title='Emergency Cargo Restock';next.reactionLabel='Low cargo unlocked a recovery stop';}
   if(objective.count===0&&node.kind==='risk'){next.mechanicDelta=(next.mechanicDelta??0)-3;next.risk=clamp(next.risk+.08,.75,1.4);prefix('Empty-Wagon Gamble');}
   break;
  case 'EVENT_FROSTFALL_AURORA_HOLLOW':
   if(objective.count>=2&&battleLike){next.mechanicDelta=(next.mechanicDelta??0)+3;prefix('Hearthlit');}
   if(mechanic.status==='critical'&&battleLike){next.kind='elite';next.risk=clamp(next.risk+.1,.75,1.4);next.encounterAttackMultiplier=isFrostfallV4(run.graph)&&(run.tier??1)>=3?1.16:1.08;prefix('Deep Freeze');}
   if(isFrostfallV4(run.graph)&&node.modifierId==='frostfall-frostburst')next.reactionLabel='Elite · interrupt Frostburst; victory restores Warmth';
   break;
 }
 return next;
}

function healBeforeBoss(state:PersistentRunState,players:readonly CombatantDefinition[],pct:number):PersistentRunState{
 if(pct<=0)return state;
 const actors={...state.actors};
 for(const player of players){
  const current=actors[player.id];
  if(!current||current.downed||current.hp<=0)continue;
  actors[player.id]={...current,hp:Math.min(player.stats.maxHp,current.hp+player.stats.maxHp*pct)};
 }
 return {...state,actors};
}

function graph(eventId:string,runId:string,serverSecret:string):CoopRouteGraph{
 const definition=definitionFor(eventId),prefix=definition.encounterPrefix,boss=definition.bossEncounterId,count=definition.routeNodeCount;
 if(isFrostfallEventExpedition(eventId))return generateFrostfallEnduranceGraph(definition,runId,serverSecret);
 const idsAt=(depth:number)=>[0,1,2].map(choice=>`d${depth}-c${choice}`);
 const nodes:CoopRouteNode[]=[{nodeId:'entry',depth:0,kind:'entry',contentId:'COOP_ENTRY',modifierId:'none',risk:1,rewardTag:'none',nextNodeIds:idsAt(1)}];
 for(let depth=1;depth<=count;depth++){
  const next=depth===count?['boss']:idsAt(depth+1);
  const base=deterministicInt(serverSecret,1,3,'event-route-v5',eventId,runId,depth);
  for(const choice of [0,1,2]){
   const special=definition.specialNodes.find(item=>item.depth===depth&&item.choice===choice);
   if(special){
    nodes.push({nodeId:`d${depth}-c${choice}`,depth,kind:special.kind,contentId:special.contentId,modifierId:`event-${choice}`,risk:special.risk??(special.kind==='risk'?1.18:special.kind==='elite'?1.10:1),rewardTag:special.rewardTag,nextNodeIds:next,title:special.title,mechanicDelta:special.mechanicDelta,objectiveDelta:special.objectiveDelta??0});
    continue;
   }
   const contentIndex=((base+choice-1)%3)+1;
   const highlight=definition.routeHighlights[(depth-1)%definition.routeHighlights.length];
   nodes.push({nodeId:`d${depth}-c${choice}`,depth,kind:'battle',contentId:`${prefix}_BATTLE_0${contentIndex}`,modifierId:`event-${choice}`,risk:1,rewardTag:'battle',nextNodeIds:next,title:`Battle through ${highlight}`,mechanicDelta:definition.mechanic.battleDelta,objectiveDelta:0});
  }
 }
 nodes.push({nodeId:'boss',depth:count+1,kind:'boss',contentId:boss,modifierId:'final',risk:1.25,rewardTag:'boss',nextNodeIds:[],title:definition.finalBoss,mechanicDelta:0,objectiveDelta:0});
 const result:CoopRouteGraph={schemaVersion:1,generatorVersion:'event-route-v5',runId,expeditionId:eventId,contentVersion:'event-v5',balanceVersion:'event-balance-v5',preBossNodeCount:count,entryNodeId:'entry',bossNodeId:'boss',nodes};validateCoopRouteGraph(result,{preBossNodeMin:5,preBossNodeMax:7});return result;
}

/** All event expeditions: per-account UTC-day reward cap, not a weekly attempt cap. */
export const EVENT_EXPEDITION_DAILY_REWARDED_CLEARS=2;
export class EventExpeditionService{
 private commandReceipts=new Map<string,{hash:string;run:EventRun}>();private claims=new Map<string,{marks:number}>();private dailyClears=new Map<string,number>();
 constructor(private repository:EventRunRepository,private serverSecret:string){}
 start(input:{requestId:string;runId:string;accountId:string;eventId:string;tier?:number;practiceOnly?:boolean;prelaunchPractice?:boolean;activeLiveEventId?:string;members:Array<{accountId:string;characterId:string;role:CoopRole}>;players:CombatantDefinition[];statTreeGrants?:readonly ExpeditionStatTreeGrantV2[];nowMs:number}):EventRun{
  const prior=this.repository.getByRequest(input.accountId,input.requestId);if(prior)return prior;
  const definition=definitionFor(input.eventId);
  if(!input.activeLiveEventId||!input.activeLiveEventId.startsWith(`${definition.liveEventSeriesId}_`))throw new Error('event_not_live');
  if(input.prelaunchPractice&&(!isFrostfallEventExpedition(definition.id)||!input.practiceOnly))throw new Error('invalid_event_practice');
  const tier=input.tier??1,requiredLevel=eventTierMinLevel(definition,tier);
  validateCoopRoster(input.members);if(input.players.length!==4||input.players.some(player=>player.level<requiredLevel))throw new Error('event_level_requirement');
  validateUniqueDamageClasses(input.players.map(player=>({role:player.role as CoopRole,classId:player.classId??''})));
  if(!/^[-a-zA-Z0-9_]{8,128}$/.test(input.requestId)||!/^[-a-zA-Z0-9_]{8,128}$/.test(input.runId))throw new Error('invalid_event_identity');
  const syncLevel=isFrostfallEventExpedition(definition.id)?requiredLevel:eventSyncLevel(definition,input.players),run:EventRun={id:input.runId,requestId:input.requestId,accountIds:input.members.map(member=>member.accountId),eventId:input.eventId,tier,graph:graph(input.eventId,input.runId,this.serverSecret),players:input.players,...(input.statTreeGrants?.length?{statTreeGrants:structuredClone(input.statTreeGrants) as ExpeditionStatTreeGrantV2[]}:{}),persistentState:initialPersistentRunState(input.players),mechanic:{id:definition.mechanic.id,value:definition.mechanic.startValue},objective:{id:definition.objective.id,count:definition.objective.startCount},...(syncLevel===undefined?{}:{syncLevel}),currentNodeId:'entry',phase:'awaiting_choice',settlement:'pending',...(input.practiceOnly?{practiceOnly:true}:{}),...(input.prelaunchPractice?{prelaunchPractice:true as const}:{})};this.repository.save(run);return structuredClone(run);
 }
 choose(input:{runId:string;accountId:string;optionNodeId:string;requestId:string}):EventRun{
  const hash=`${input.runId}:${input.accountId}:${input.optionNodeId}`,receiptKey=`${input.runId}:${input.requestId}`,prior=this.commandReceipts.get(receiptKey);if(prior){if(prior.hash!==hash)throw new Error('event_idempotency_conflict');return structuredClone(prior.run);}
  const run=this.repository.get(input.runId);if(!run)throw new Error('event_run_not_found');if(!run.accountIds.includes(input.accountId))throw new Error('not_participant');if(run.phase!=='awaiting_choice')throw new Error('event_run_not_awaiting_choice');
  const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId);if(!current||!current.nextNodeIds.includes(input.optionNodeId))throw new Error('invalid_event_option');const baseSelected=run.graph.nodes.find(node=>node.nodeId===input.optionNodeId);if(!baseSelected)throw new Error('invalid_event_option');const selected=effectiveEventNode(run,baseSelected);
  const beforeMechanic=eventMechanicProjection(run),beforeObjective=eventObjectiveProjection(run),bossMechanic=selected.kind==='boss'?eventBossMechanicProjection(run):undefined;
  const isFrostfallEndurance=run.graph.generatorVersion===FROSTFALL_ENDURANCE_GENERATOR;
  // Only new seasonal graphs receive depth attrition. Saved short events stay numerically identical.
  const depthBeyondOpening=isFrostfallEndurance&&['battle','elite','boss'].includes(selected.kind)?Math.max(0,selected.depth-8):0;
  const curve=frostfallDepthCurveForGraph(run.graph,run.tier??1);
  const depthAttack=Math.pow(curve.attack,depthBeyondOpening),depthHp=Math.pow(curve.hp,depthBeyondOpening),depthDefense=Math.pow(curve.defense,depthBeyondOpening);
  const seasonalPacing=frostfallEnemyPacingForGraph(run.graph,run.tier??1);
  // Event boss ward/carpace originally kept level-35 flat shield values at
  // tier-1 sync level 10. Scale only new v3 boss barriers to their actual HP
  // bracket; retain v2, saved legacy and every other dungeon unchanged.
  const eventBossShieldMultiplier=selected.kind==='boss'&&(run.graph.balanceVersion===FROSTFALL_ENDURANCE_BALANCE_V3||isFrostfallV4(run.graph))&&isFrostfallEndurance
   ?Math.min(1,seasonalPacing.hp*Math.max(.25,(run.syncLevel??35)/35)):undefined;
  let startingState=run.persistentState;
  if(selected.kind==='boss'&&beforeObjective.preBossHealPct>0)startingState=healBeforeBoss(startingState,run.players,beforeObjective.preBossHealPct);
  const result=resolveCoopNode({runId:run.id,serverSecret:this.serverSecret,node:selected,players:run.players,statTreeGrants:run.statTreeGrants,state:startingState,enemyLevel:run.syncLevel,enemyAttackMultiplier:seasonalPacing.attack*depthAttack*(isFrostfallV4(run.graph)&&(run.tier??1)===1&&selected.kind==='boss'?(.90/.95):1)*(selected.kind==='boss'?beforeMechanic.bossAttackMultiplier*beforeObjective.bossAttackMultiplier:(selected.encounterAttackMultiplier??1)),enemyHpMultiplier:seasonalPacing.hp*depthHp*(selected.kind==='boss'?beforeObjective.bossHpMultiplier:1),enemyDefenseMultiplier:seasonalPacing.defense*depthDefense*(selected.kind==='boss'?beforeObjective.bossDefenseMultiplier:1),enemyShieldMultiplier:eventBossShieldMultiplier,bossTuning:bossMechanic?.tuning,...(isFrostfallEndurance?{enduranceLootVersion:1 as const,campfireBalanceVersion:2 as const}:{})});
  run.lastResolution={nodeId:selected.nodeId,result:structuredClone(result)};run.persistentState=result.state;run.currentNodeId=selected.nodeId;
  if(result.success&&selected.kind!=='boss'){
   const definition=definitionFor(run.eventId);
   if(selected.mechanicDelta){const currentValue=run.mechanic?.value??definition.mechanic.startValue;run.mechanic={id:definition.mechanic.id,value:clamp(currentValue+selected.mechanicDelta,0,definition.mechanic.maxValue)};}
   if(selected.objectiveDelta){const currentCount=run.objective?.count??definition.objective.startCount;run.objective={id:definition.objective.id,count:clamp(currentCount+selected.objectiveDelta,0,definition.objective.maxCount)};}
  }
  if(!result.success)run.phase='failed';
  if(selected.kind==='boss'&&result.success){run.phase='completed';const definition=definitionFor(run.eventId),mechanic=eventMechanicProjection(run),objective=eventObjectiveProjection(run);const tierBase=eventTierRewardMarks(definition,run.tier??1),depthMultiplier=isFrostfallEndurance?frostfallRewardMultiplierForBoss(run.graph,baseSelected):1;run.rewardMarks=run.practiceOnly?0:Math.round((Math.round(tierBase*depthMultiplier)+mechanic.rewardBonus+objective.rewardBonus)*frostfallRewardScale(run.graph));if(run.practiceOnly)run.settlement='claimed';}
  this.repository.save(run);this.commandReceipts.set(receiptKey,{hash,run:structuredClone(run)});return structuredClone(run);
 }
 claimReward(input:{runId:string;accountId:string;requestId:string;nowMs?:number}):{marks:number;idempotentReplay:boolean}{const key=`${input.accountId}:${input.runId}:${input.requestId}`,prior=this.claims.get(key);if(prior)return{marks:prior.marks,idempotentReplay:true};const run=this.repository.get(input.runId);if(!run)throw new Error('event_run_not_found');if(!run.accountIds.includes(input.accountId))throw new Error('not_participant');if(run.prelaunchPractice)throw new Error('event_practice_not_claimable');if(run.phase!=='completed'||!run.rewardMarks)throw new Error('event_reward_not_ready');if(run.settlement==='claimed')return{marks:run.rewardMarks,idempotentReplay:true};const day=new Date(input.nowMs??Date.now()).toISOString().slice(0,10),dailyKey=`${input.accountId}:${run.eventId}:${day}`,used=this.dailyClears.get(dailyKey)??0;if(used>=EVENT_EXPEDITION_DAILY_REWARDED_CLEARS)throw new Error('event_daily_clear_limit');this.dailyClears.set(dailyKey,used+1);run.settlement='claimed';this.repository.save(run);const result={marks:run.rewardMarks,idempotentReplay:false};this.claims.set(key,{marks:result.marks});return result;}
}
