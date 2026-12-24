/**
 * World Boss test characters: real game saves wearing the live Equipment 2.0
 * catalogue, compiled into fighters by the production path
 * (`worldBossPartyFromStateV112`). Nothing here is a stand-in stat block.
 */
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {ClassId,GameState} from '../../../apps/mobile/src/core/types';
import {WORLD_BOSS_BANDS_V108} from '../../src/server/combat/v2/world-boss-balance-v108';
import type {WorldBossFighterV112} from '../../src/server/combat/v2/world-boss-fight-v112';
import {worldBossCharacterIdsV112,worldBossPartyFromStateV112} from '../world-boss-live-v112';
import {representativeGear} from './representative-party';

export type WorldBossIdT='hollowroot'|'sunscar'|'frostmarch';
export const WB_BOSSES:readonly WorldBossIdT[]=['hollowroot','sunscar','frostmarch'];
export const WB_PHASES=['armored','exposed','enraged'] as const;
export const WB_ALL_CLASSES:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
export const WB_ROLE:Readonly<Record<ClassId,'tank'|'damage'|'support'>>={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',
 WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const NAMES:Readonly<Record<ClassId,string>>={IRONWARDEN:'Aldric',BASTION:'Maren',DREADGUARD:'Korvin',WAYFINDER:'Sera',RAVAGER:'Brannoc',
 HEXWEAVER:'Vex',KNIFE_DANCER:'Lysa',DAWNKEEPER:'Edda',STONECALLER:'Ilsa'};
export interface WbMember{readonly classId:ClassId;readonly level?:number;readonly bare?:boolean;readonly companionId?:string;}
let serial=0;
const uuid=()=>'00000000-0000-4000-8000-'+(++serial).toString(16).padStart(12,'0');

/** One account save holding these characters, each in on-band live Equipment 2.0 (Common, quality 50). */
export function wbAccountState(bossId:WorldBossIdT,members:readonly WbMember[]):GameState{
 const band=WORLD_BOSS_BANDS_V108[bossId];
 let state:GameState|null=null;
 for(const member of members){
  const level=member.level??band.level;
  const one=createCharacter(newGame(0),member.classId,NAMES[member.classId]);
  const character=one.character!;
  character.id=uuid();character.level=level;character.xp=characterTotalXpAtLevel(level);
  character.equipment=(member.bare?{}:representativeGear(member.classId,level)) as typeof character.equipment;
  if(member.companionId)character.equippedCombatCompanionId=member.companionId;
  if(!state)state=one;
  else state.otherCharacters=[...(state.otherCharacters??[]),{character,inventory:one.inventory,overflow:one.overflow,activity:null,
   skills:one.skills,quests:one.quests,currentRegionId:one.currentRegionId}];
 }
 if(!state)throw Error('wb_fixture_empty_party');
 // Companions are owned by the account; each character equips its own.
 const companions=[...new Set(members.map(m=>m.companionId).filter((c):c is string=>!!c))];
 if(companions.length){
  state.account.unlockedCombatCompanionIds=companions;
  state.account.combatCompanionProgress=Object.fromEntries(companions.map(id=>[id,{level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}]));
 }
 return state;
}
const cache=new Map<string,WorldBossFighterV112[]>();
/** Fighters for an on-band party, compiled exactly as a live attempt compiles them. */
export function wbParty(bossId:WorldBossIdT,members:readonly WbMember[],accountId='00000000-0000-4000-8000-00000000aaaa'):WorldBossFighterV112[]{
 const key=bossId+'|'+accountId+'|'+JSON.stringify(members);
 let hit=cache.get(key);
 if(!hit){
  const state=wbAccountState(bossId,members);
  hit=worldBossPartyFromStateV112(accountId,state,1,worldBossCharacterIdsV112(state));
  cache.set(key,hit);
 }
 return structuredClone(hit);
}
/** The reference party for each size: what the benchmarks are measured with. */
export const WB_REFERENCE_PARTIES:readonly (readonly ClassId[])[]=[
 ['WAYFINDER'],
 ['WAYFINDER','STONECALLER'],
 ['IRONWARDEN','WAYFINDER','STONECALLER'],
 ['IRONWARDEN','WAYFINDER','RAVAGER','STONECALLER'],
 ['IRONWARDEN','WAYFINDER','RAVAGER','STONECALLER','DAWNKEEPER'],
];
