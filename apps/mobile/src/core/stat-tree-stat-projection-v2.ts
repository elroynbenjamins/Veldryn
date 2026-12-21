/** Shared stat projection for a server-confirmed allocation. This is an
 * explicit calculation argument, never a field read from a client save.
 * The caller must validate the authoritative build revision and active slot.
 * Damage-channel/retaliation effects are kept separate for combat engines. */
import {gemFamilyV2} from '../content/gems-v2';
export type ConfirmedTreeEffectsV2=Readonly<Record<string,number>>;
/** A class has three paths, so three keystones is the entire ceiling. */
export const KEYSTONE_EFFECT_LIMIT_V2=3;
// accuracyBps and evasionBps are what the constellation authors now: both stats
// read as a percentage everywhere, so a rating that had to be divided by 1400 to
// mean anything was a unit nobody could check. The Flat keys stay readable here
// because the cluster progression tree still emits them.
const keys=['attackFlat','defenseFlat','defenseBps','maxHpFlat','maxHpBps','healingPowerFlat','accuracyFlat','accuracyBps','evasionFlat','evasionBps','hasteBps','critChanceBps','critDamageBps','wardBps','shieldStrengthBps','healingPowerBps','penetrationBps','damageReductionBps','retaliationBps','physicalDamageBps','fireDamageBps','iceDamageBps','shadowDamageBps','arcaneDamageBps','natureDamageBps','fireResistanceBps','iceResistanceBps','shadowResistanceBps','arcaneResistanceBps','natureResistanceBps'] as const;
type Key=typeof keys[number];
const known=new Set<string>(keys);
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
export function projectConfirmedTreeEffectsV2(effects?:ConfirmedTreeEffectsV2){
 if(effects!==undefined&&(!effects||typeof effects!=='object'||Array.isArray(effects)||Object.entries(effects).some(([k,v])=>!known.has(k)||!Number.isSafeInteger(v)||Math.abs(v)>10000)))throw Error('invalid_confirmed_tree_effects');
 const get=(k:Key)=>effects?.[k]??0,bps=(k:Key)=>get(k)/10000;
 // Match the existing simplified choice policy's conversion for evasion rating.
 const nominalSpeed=bps('hasteBps')+bps('evasionBps')+get('evasionFlat')/1400;
 const abilityPower=bps('healingPowerBps')+bps('shieldStrengthBps');
 return {attack:get('attackFlat'),defense:get('defenseFlat'),defenseMultiplier:1+bps('defenseBps'),hp:get('maxHpFlat'),hpMultiplier:1+bps('maxHpBps'),
  healingFlat:get('healingPowerFlat'),accuracy:bps('accuracyBps')+get('accuracyFlat')/1400,nominalSpeed,abilityPower,
  critChance:bps('critChanceBps'),critDamage:bps('critDamageBps'),ward:bps('wardBps'),penetration:bps('penetrationBps'),
  damageReduction:bps('damageReductionBps'),retaliation:bps('retaliationBps'),
  elementalDamage:{physical:bps('physicalDamageBps'),fire:bps('fireDamageBps'),ice:bps('iceDamageBps'),shadow:bps('shadowDamageBps'),arcane:bps('arcaneDamageBps'),nature:bps('natureDamageBps')},
  elementalResistance:{fire:bps('fireResistanceBps'),ice:bps('iceResistanceBps'),shadow:bps('shadowResistanceBps'),arcane:bps('arcaneResistanceBps'),nature:bps('natureResistanceBps')}};
}
/** Shared tree-only channel ceilings match the server allocation policy.
 * Do not include gear or generic ability power a second time here. */
export type TreeDamageChannelV2=keyof ReturnType<typeof projectConfirmedTreeEffectsV2>['elementalDamage'];
export type TreeDamageChannelsV2=ReturnType<typeof projectConfirmedTreeEffectsV2>['elementalDamage'];
export type TreeResistanceChannelsV2=ReturnType<typeof projectConfirmedTreeEffectsV2>['elementalResistance'];
export function treeDamageMultiplierV2(channels:TreeDamageChannelsV2|undefined,channel:TreeDamageChannelV2){
 return 1+clamp(channels?.[channel]??0,0,.15);
}
export function treeResistanceMultiplierV2(channels:TreeResistanceChannelsV2|undefined,channel:TreeDamageChannelV2){
 return channel==='physical'?1:1-clamp(channels?.[channel]??0,0,.12);
}
/** Legacy launch-kit channel identities. V2 selected abilities must use their
 * own authored damage effects, not infer their element from the class name. */
export function legacyTechniqueChannelV2(id:string|undefined):TreeDamageChannelV2{
 return id==='HX_CURSE'?'shadow':id==='SC_THUNDER'?'nature':'physical';
}
/** Ordinary hunts already use a budgeted skill share for their aggregate
 * damage-led cadence. Apply typed bonuses to that share, without stacking
 * physical and elemental multipliers on the same budget. */
export function treeHuntOutputMultiplierV2(channels:TreeDamageChannelsV2,techniqueId:string|undefined,skillShare:number){
 const share=clamp(skillShare,0,1);
 return (1-share)*treeDamageMultiplierV2(channels,'physical')+share*treeDamageMultiplierV2(channels,legacyTechniqueChannelV2(techniqueId));
}
/** Actual-health-loss retaliation, shared by compact hunts and story bosses.
 * Retain the existing V2 passive lane's 12% ceiling, health-scaled strike
 * and rolling per-enemy five-second budget. No RNG or cooldown reset. */
export type TreeRetaliationEntryV2={atMs:number;amount:number};
export function treeRetaliationDamageV2(input:{fraction:number;actualHpLost:number;defenderMaxHp:number;attackerMaxHp:number;attackerHp:number;atMs:number;history:readonly TreeRetaliationEntryV2[];regionalBoss?:boolean}){
 const {actualHpLost,defenderMaxHp,attackerMaxHp,attackerHp,atMs}=input;
 const fraction=clamp(input.fraction,0,.12);
 if(![fraction,actualHpLost,defenderMaxHp,attackerMaxHp,attackerHp,atMs].every(Number.isFinite)||fraction<=0||actualHpLost<=0||defenderMaxHp<=0||attackerMaxHp<=0||attackerHp<=0)return 0;
 const strike=defenderMaxHp*fraction*.3;
 const budget=attackerMaxHp*(input.regionalBoss ? .001 : .002)*(1+fraction*10000/60);
 const spent=input.history.filter(e=>atMs-e.atMs<5000&&e.atMs<=atMs+1e-3).reduce((sum,e)=>sum+e.amount,0);
 return Math.max(0,Math.min(actualHpLost*fraction+strike,defenderMaxHp*.015+strike,budget-spent,attackerHp));
}
/** Provisional compatibility: only the incremental tree Speed is projected
 * against existing haste. Existing unallocated characters are unchanged.
 * Above 20% nominal speed, gains diminish by half; effective gain capped 50%. */
export function treeSpeedDeltaV2(existing:number,increment:number){
 if(!Number.isFinite(existing)||!Number.isFinite(increment))throw Error('invalid_tree_speed');
 return speedFromNominalV2(Math.max(0,existing+increment))-speedFromNominalV2(Math.max(0,existing));
}
/** The one Speed curve. Nominal Speed from every source (rolled gear bonuses, set bonuses,
 * class mastery, the Stat Tree, skills and gems) is added up and read through it: full
 * value up to 20%, half value above, never more than 50%. */
export function speedFromNominalV2(nominal:number){
 if(!Number.isFinite(nominal))throw Error('invalid_tree_speed');
 return clamp(Math.min(nominal,.2)+Math.max(0,nominal-.2)*.5,0,.5);
}

/** Display-only metadata from the authenticated gameplay response. It never
 * becomes part of the save or a source of server combat effects. */
export type ConfirmedTreeDisplayV2={accountId:string;characterId:string;gameRevision:number;buildRevision:number;effects:ConfirmedTreeEffectsV2;effectFamilies?:readonly string[];compactSkills?:import('./compact-skill-runtime-v2').CompactSkillProfileV2;
 /** Combat authority only, never rendered: the exact allocation the 2.0.6
  * ordinary-hunt talent runtime may compile. See SoloTalentAllocationV2. */
 talentAllocation?:SoloTalentAllocationV2};
/** Effect families the committed build's keystones grant. Validated exactly
 * like the stat map: an unknown or malformed entry yields none rather than a
 * partial grant, so a bad read can never hand out an effect. */
export function confirmedTreeKeystoneEffectsV2(projection:unknown):readonly string[]{
 if(!projection||typeof projection!=='object'||Array.isArray(projection))return [];
 const raw=(projection as {effectFamilies?:unknown}).effectFamilies;
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>KEYSTONE_EFFECT_LIMIT_V2||new Set(raw).size!==raw.length||raw.some(id=>typeof id!=='string'||!id.startsWith('effect2_')||gemFamilyV2(id)?.kind!=='effect'))return [];
 return Object.freeze([...raw].sort() as string[]);
}
export function confirmedTreeDisplayEffectsV2(projection:unknown,scope:{accountId:string|undefined;characterId:string|undefined;gameRevision:number|undefined}):ConfirmedTreeEffectsV2|undefined{
 if(!projection||typeof projection!=='object'||Array.isArray(projection)||!scope.accountId||!scope.characterId)return undefined;
 const p=projection as Partial<ConfirmedTreeDisplayV2>;
 if(p.accountId!==scope.accountId||p.characterId!==scope.characterId||p.gameRevision!==scope.gameRevision||!Number.isSafeInteger(p.gameRevision)||p.gameRevision!<1||!Number.isSafeInteger(p.buildRevision)||p.buildRevision!<1||!p.effects)return undefined;
 try{projectConfirmedTreeEffectsV2(p.effects);return Object.freeze({...p.effects});}catch{return undefined;}
}

/** The character sheet's tree bonuses, held across the moments the gameplay
 * snapshot cannot answer for this character.
 *
 * App start, a character switch, an unsent pending command and a failed read
 * all leave the snapshot unusable for a moment. Reading that as "no tree" made
 * the sheet fall back to base stats, so a player who had just spent points saw
 * them vanish on every restart and every switch. Hold the last tree read for
 * the same account and character instead.
 *
 * The hold is display only; combat and Combat Power still read the server. It
 * is dropped as soon as the account or character changes, and as soon as a
 * trusted snapshot carries no projection at all, so clearing a build or
 * unequipping its loadout still empties the list rather than freezing it. */
export type ConfirmedTreeHoldV2={scope:string;effects:ConfirmedTreeEffectsV2};
export function confirmedTreeHoldV2(held:ConfirmedTreeHoldV2|null,input:{scope:string|undefined;live:ConfirmedTreeEffectsV2|undefined;trusted:boolean;hasProjection:boolean}):ConfirmedTreeHoldV2|null{
 if(!input.scope)return null;
 if(input.live)return held&&held.scope===input.scope&&held.effects===input.live?held:{scope:input.scope,effects:input.live};
 if(!held||held.scope!==input.scope)return null;
 return input.trusted&&!input.hasProjection?null:held;
}
export function confirmedTreeHeldEffectsV2(held:ConfirmedTreeHoldV2|null,scope:string|undefined):ConfirmedTreeEffectsV2|undefined{
 return held&&scope&&held.scope===scope?held.effects:undefined;
}

/** A new solo hunt freezes only the tree allocation. Equipment, meals, food,
 * mastery and normal progression retain their existing settlement behavior. */
/** An invalid current build can prevent a new queue launch without invalidating
 * the already frozen activity being settled. This context is never persisted. */
export type SoloHuntTreeContextV2={activeFromMs:number;projection:ConfirmedTreeDisplayV2;guardCheckpointReview?:true;liveStatRefresh?:true}|{activeFromMs:number;blockedReason:string};
export type SoloHuntTreeSnapshotV2={accountId:string;characterId:string;buildRevision:number;effects:ConfirmedTreeEffectsV2;
 /** Effect families this frozen build's keystones grant. */
 effectFamilies?:readonly string[];compactSkills?:import('./compact-skill-runtime-v2').CompactSkillProfileV2;
 /** Authored parts of the saved build this lane cannot execute yet, recorded
  * when the profile was frozen so the encounter can say what is not applied
  * instead of leaving the player to infer it from the numbers. */
 omittedEffects?:readonly string[];
 /** Frozen 2.0.6 talent allocation for this hunt. Absent on hunts started
  * before the gate, and on reads that carried no valid allocation. */
 talentAllocation?:SoloTalentAllocationV2};
/** Optional on historical pending snapshots. New projections always carry an
 * explicit list (including [] for refunds) from the same authoritative read. */
export type PendingSoloHuntTreeV2=Pick<SoloHuntTreeSnapshotV2,'accountId'|'characterId'|'buildRevision'|'effects'|'effectFamilies'|'talentAllocation'>;
export function sameTreeKeystoneEffectsV2(a:unknown,b:unknown){
 const left=confirmedTreeKeystoneEffectsV2(a),right=confirmedTreeKeystoneEffectsV2(b);
 return left.length===right.length&&left.every((id,i)=>id===right[i]);
}
export function freezeSoloHuntTreeV2(state:import('./types').GameState,nowMs:number,context?:SoloHuntTreeContextV2):SoloHuntTreeSnapshotV2|undefined{
 if(!context||!Number.isSafeInteger(context.activeFromMs)||context.activeFromMs<=0||!Number.isSafeInteger(nowMs)||nowMs<context.activeFromMs||!state.character)return undefined;
 if('blockedReason' in context)throw Error(context.blockedReason);
 const {projection:p}=context;
 const effects=confirmedTreeDisplayEffectsV2(p,{accountId:state.account.longTermAccountScopeId,characterId:state.character.id,gameRevision:p.gameRevision});
 if(!effects)throw Error('invalid_solo_tree_scope');
 const effectFamilies=confirmedTreeKeystoneEffectsV2(p);
 const talentAllocation=confirmedTreeTalentAllocationV2(p);
 if(Object.values(effects).every(value=>value===0)&&!p.compactSkills&&!effectFamilies.length&&!talentAllocation)return undefined;
 return {accountId:p.accountId,characterId:p.characterId,buildRevision:p.buildRevision,effects,...(effectFamilies.length?{effectFamilies}:{}),...(talentAllocation?{talentAllocation}:{}),...(p.compactSkills?{compactSkills:JSON.parse(JSON.stringify(p.compactSkills)) as NonNullable<SoloHuntTreeSnapshotV2['compactSkills']>}:{})};
}
/** Keystone effect families of the active solo hunt's frozen build. Scope is
 * checked the same way the stat lane checks it, so a snapshot belonging to
 * another character or account grants nothing. */
export function soloHuntKeystoneEffectsV2(state:import('./types').GameState):readonly string[]{
 const p=state.activity?.kind==='combat'?state.activity.soloHuntTreeV2:undefined;
 if(!p||!state.character||p.accountId!==state.account.longTermAccountScopeId||p.characterId!==state.character.id)return [];
 return confirmedTreeKeystoneEffectsV2(p);
}
export function soloHuntTreeEffectsV2(state:import('./types').GameState):ConfirmedTreeEffectsV2|undefined{
 const p=state.activity?.kind==='combat'?state.activity.soloHuntTreeV2:undefined;
 if(!p)return undefined;
 if(!state.character||p.accountId!==state.account.longTermAccountScopeId||p.characterId!==state.character.id||!Number.isSafeInteger(p.buildRevision)||p.buildRevision<1||!p.effects)throw Error('invalid_solo_tree_scope');
 projectConfirmedTreeEffectsV2(p.effects);
 return p.effects;
}

/** 2.0.6 ordinary-hunt talents.
 *
 * The frozen hunt carries the exact allocation the server-side talent runtime
 * is allowed to compile, so a settlement can never be re-derived from whatever
 * build the character happens to hold when a late claim arrives. Display code
 * must not read this: it is a combat-authority record, not a projection. */
export type SoloTalentAllocationV2={classId:import('./types').ClassId;level:number;policyVersion:string;selectedNodeIds:readonly string[]};
export const SOLO_TALENT_CHECKPOINT_SCHEMA_V2='solo-talent-checkpoint-v2.0.6-1';
export type SoloTalentCheckpointNodeV2={nodeId:string;remainingMs:number;used:boolean};
/** Server-owned mid-hunt talent state, persisted beside the native Gem and
 * support checkpoints. Bound to account, character, frozen build revision,
 * hunt start and the exact selected node IDs: any drift clears it rather than
 * carrying cooldowns or a consumed survival across a different build. */
export type SoloTalentCheckpointV2={schema:typeof SOLO_TALENT_CHECKPOINT_SCHEMA_V2;accountId:string;characterId:string;
 buildRevision:number;sessionStartedAtMs:number;claimAtMs:number;nextEncounter:number;
 selectedNodeIds:readonly string[];nodes:readonly SoloTalentCheckpointNodeV2[]};
const talentId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=160&&v.trim()===v;
/** Validate a frozen allocation exactly like the stat map: a malformed entry
 * yields none, so a bad read runs the hunt without talents instead of
 * compiling an allocation nobody authorised. */
export function confirmedTreeTalentAllocationV2(source:unknown):SoloTalentAllocationV2|undefined{
 if(!source||typeof source!=='object'||Array.isArray(source))return undefined;
 const raw=(source as {talentAllocation?:unknown}).talentAllocation;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
 const a=raw as Partial<SoloTalentAllocationV2>;
 if(!talentId(a.classId)||!Number.isSafeInteger(a.level)||a.level!<1||a.level!>60||!talentId(a.policyVersion)||
  !Array.isArray(a.selectedNodeIds)||a.selectedNodeIds.length>200||a.selectedNodeIds.some(id=>!talentId(id))||
  new Set(a.selectedNodeIds).size!==a.selectedNodeIds.length)return undefined;
 return Object.freeze({classId:a.classId as import('./types').ClassId,level:a.level!,policyVersion:a.policyVersion,
  selectedNodeIds:Object.freeze([...a.selectedNodeIds].sort())});
}
/** Two allocations are the same only when every field matches, node IDs
 * included. Same revision with a different selection is a conflict. */
export function sameTalentAllocationV2(a:SoloTalentAllocationV2|undefined,b:SoloTalentAllocationV2|undefined){
 if(!a||!b)return a===b||(!a&&!b);
 return a.classId===b.classId&&a.level===b.level&&a.policyVersion===b.policyVersion&&
  a.selectedNodeIds.length===b.selectedNodeIds.length&&a.selectedNodeIds.every((id,i)=>id===b.selectedNodeIds[i]);
}
/** Carry a checkpoint only onto the hunt that produced it. */
export function soloTalentCheckpointMatchesV2(checkpoint:SoloTalentCheckpointV2|undefined,scope:Readonly<{accountId:string|undefined;characterId:string|undefined;buildRevision:number|undefined;sessionStartedAtMs:number|undefined;selectedNodeIds:readonly string[]|undefined}>){
 if(!checkpoint||checkpoint.schema!==SOLO_TALENT_CHECKPOINT_SCHEMA_V2||!scope.accountId||!scope.characterId||!scope.selectedNodeIds)return false;
 return checkpoint.accountId===scope.accountId&&checkpoint.characterId===scope.characterId&&
  checkpoint.buildRevision===scope.buildRevision&&checkpoint.sessionStartedAtMs===scope.sessionStartedAtMs&&
  checkpoint.selectedNodeIds.length===scope.selectedNodeIds.length&&
  checkpoint.selectedNodeIds.every((id,i)=>id===scope.selectedNodeIds![i]);
}
