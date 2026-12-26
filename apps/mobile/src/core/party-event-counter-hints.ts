/** Read-only advice for already-revealed, exact Party Event formation signatures.
 * Never predicts unseen foes, grants a skill/companion, or changes the selected loadout.
 * Compiled facts come from the caller's frozen actor only; unlocked alternatives are catalog advice. */
import {SKILLS_V2_CLASS_NAMES,SKILLS_V2_DESIGN_CATALOGUE} from '../content/skills-v2-preview';
import type {ClassId} from './types';
import {partyEventCanonicalClassId,partyEventCompanionOwners,type PartyEventIntelEnemy,type PartyEventLoadoutOptions,type PartyEventMember} from './party-events-live';

type Kind='interrupt'|'cleanse_dot'|'cleanse_debuff'|'party_protect'|'protect'|'heal'|'weaken'|'expose';
type GuardRule={role:PartyEventIntelEnemy['role'];advice:string;kinds:readonly Kind[]};
const heal:GuardRule={role:'healer',advice:'Focus healers and interrupt their restoration casts.',kinds:['interrupt','expose']};
const buffer:GuardRule={role:'buffer',advice:'Focus buffers before their buffs or barriers build up.',kinds:['interrupt','expose']};
const poison:GuardRule={role:'ranger',advice:'Prioritize damage dealers; cleanse harmful effects and protect exposed allies.',kinds:['cleanse_dot','interrupt','protect','heal','weaken']};
const fracture:GuardRule={role:'fighter',advice:'Protect the threatened ally and cleanse harmful effects.',kinds:['cleanse_debuff','protect','heal','weaken','interrupt']};
const RULES:Readonly<Record<string,GuardRule>>={
 FIELD_DRESSING:heal,MOONMEND:heal,RUNIC_STITCH:heal,SHARED_RELIQUARY:heal,
 RALLYING_BANNER:buffer,PACK_HOWL:buffer,SENTINEL_WARD:buffer,MIRROR_WARD:buffer,
 COVERING_VOLLEY:{role:'ranger',advice:'Interrupt the volley or protect the whole party.',kinds:['party_protect','interrupt','heal','weaken']},
 MOONSHOT:poison,BLIGHT_BOLT:poison,ECHO_DART:{...poison,kinds:['cleanse_debuff','interrupt','protect','heal','weaken']},
 SUNDERING_CLEAVE:fracture,RENDING_LUNGE:{...fracture,kinds:['cleanse_dot','protect','heal','weaken','interrupt']},FRACTURING_SLAM:fracture,
 VAULT_HAMMER:{role:'fighter',advice:'Protect the threatened ally and interrupt the hammer strike.',kinds:['protect','interrupt','heal','weaken']},
};
/** Conservative, source-checked options from the actual compiler; variant indexes are authored
 * order, not button positions. Non-default variants unlock at level 20. */
type SkillOption={name:string;level:number;variants:readonly number[];kinds:readonly Kind[]};
const option=(name:string,level:number,variants:readonly number[],...kinds:Kind[]):SkillOption=>({name,level,variants,kinds});
const SKILLS:Readonly<Record<ClassId,readonly SkillOption[]>>={
 IRONWARDEN:[option('Rune Bash',10,[0,1,2],'interrupt'),option('Shieldline',30,[1],'party_protect','protect'),option('Oathwall',1,[0,1,2],'protect')],
 BASTION:[option('Fortress Rebuff',10,[0,1,2],'interrupt'),option('Bulwark Pulse',30,[1,2],'party_protect','protect'),option('Layered Fortress',1,[0,1,2],'protect')],
 DREADGUARD:[option('Binding Chain',10,[0,1,2],'interrupt'),option('Grim Resolve',1,[0,1,2],'heal'),option('Dread Challenge',1,[2],'weaken')],
 WAYFINDER:[option('Hunter Mark',10,[0,1,2],'expose'),option('Hunter Mark',10,[1],'weaken'),option('Snare Shot',30,[0,1,2],'weaken'),option('Perfect Quarry',1,[2],'expose')],
 RAVAGER:[option('Crush Guard',1,[0,2],'expose'),option('Titan Swing',1,[2],'protect'),option('War Cry',40,[1],'protect')],
 HEXWEAVER:[option('Null Script',1,[0,1,2],'interrupt'),option('Black Thread',1,[0],'weaken'),option('Curse of Frailty',10,[1],'expose')],
 KNIFE_DANCER:[option('Feintstep',1,[2],'protect'),option('Scarlet Loop',1,[2],'protect')],
 DAWNKEEPER:[option('Purifying Light',30,[0,1,2],'cleanse_dot','cleanse_debuff'),option('Beacon of Hope',20,[1,2],'party_protect','protect'),option('Dawn Mend',10,[0,1,2],'heal')],
 STONECALLER:[option('River Stone',1,[1],'cleanse_dot','cleanse_debuff'),option('Resonant Armor',10,[0,1,2],'protect'),option('Seismic Shelter',30,[1,2],'party_protect','protect'),option('River Stone',1,[0,1,2],'heal')],
};
const COMPANIONS:readonly {id:string;kinds:readonly Kind[]}[]=[
 {id:'UNIT_005',kinds:['interrupt']},{id:'UNIT_008',kinds:['cleanse_dot','cleanse_debuff','protect']},
 {id:'UNIT_003',kinds:['heal']},{id:'UNIT_014',kinds:['heal']},
 {id:'UNIT_002',kinds:['protect']},{id:'UNIT_006',kinds:['protect']},
 {id:'GUILD_UNIT_001',kinds:['protect']},{id:'UNIT_004',kinds:['expose']},
 {id:'UNIT_001',kinds:['weaken']},
];
export interface PartyCounterChoice{type:'skill'|'companion';name:string;variant?:string;state:'saved'|'unlocked';kind:Kind;}
export interface PartyGuardCounterHint{advice:string;characterName?:string;loadoutName?:string|null;choices:PartyCounterChoice[];}
const bestKind=(kinds:readonly string[],rule:GuardRule)=>rule.kinds.find(kind=>kinds.includes(kind));
function variantName(classId:ClassId,name:string,index:number|undefined){
 if(index===undefined||!Number.isInteger(index)||index<0||index>2)return undefined;
 const catalogue=SKILLS_V2_DESIGN_CATALOGUE[SKILLS_V2_CLASS_NAMES[classId] as keyof typeof SKILLS_V2_DESIGN_CATALOGUE];
 return catalogue.a.find(skill=>skill[0]===name)?.[2][index];
}
export function partyEventGuardCounterHint(enemy:PartyEventIntelEnemy,members:readonly PartyEventMember[],options:PartyEventLoadoutOptions|undefined):PartyGuardCounterHint|undefined{
 if(enemy.role==='boss'||!enemy.abilities?.length)return undefined;
 const matched=enemy.abilities.map(ability=>ability.castTimeMs>0&&ability.abilityId.startsWith(enemy.enemyId+'_')?RULES[ability.abilityId.slice(enemy.enemyId.length+1)]:undefined).find(rule=>rule?.role===enemy.role);
 if(!matched)return undefined;
 const result:PartyGuardCounterHint={advice:matched.advice,choices:[]};
 if(!options)return result;
 const own=members.find(member=>member.accountId===options.accountId)?.selection;
 const classId=partyEventCanonicalClassId(own?.classId),owned=own&&options.characters.find(row=>row.characterId===own.characterId&&partyEventCanonicalClassId(row.classId)===classId&&row.level===own.level);
 if(!own||!owned||!classId||!Number.isInteger(own.level)||own.level<1||own.loadoutId!==null&&!owned.loadouts.some(row=>row.id===own.loadoutId))return result;
 result.characterName=own.name;result.loadoutName=own.loadoutName;
 const saved=own.counterSetup?.skills??[];
 // A frozen class kit can have a real counter without an authored variant; only show
 // metadata included in the server response, never guess from the selected class.
 const actual=saved.flatMap(skill=>{
  const kind=bestKind(skill.kinds,matched);if(!kind)return [];
  return [{type:'skill',name:skill.name,variant:variantName(classId,skill.name,skill.variantIndex),state:'saved',kind} as const];
 }).sort((a,b)=>matched.kinds.indexOf(a.kind)-matched.kinds.indexOf(b.kind));
 result.choices.push(...actual.slice(0,2));
 // Only suggest a replacement if the user can edit the verified selection and the
 // real compiler is available. If a counter variant is not the selected one, it is
 // explicitly an alternative, not a silently equipped ability.
 if(!options.locked&&options.skillMode==='selected'){
  const alternatives:PartyCounterChoice[]=[];
  for(const skill of SKILLS[classId]){
   const kind=bestKind(skill.kinds,matched);if(!kind||own.level<skill.level)continue;
   const variant=skill.variants.find(index=>index===0||own.level>=20);if(variant===undefined)continue;
   if(saved.some(row=>row.name===skill.name&&bestKind(row.kinds,matched)===kind)||alternatives.some(row=>row.name===skill.name))continue;
   alternatives.push({type:'skill',name:skill.name,variant:variantName(classId,skill.name,variant),state:'unlocked',kind});
  }
  alternatives.sort((a,b)=>matched.kinds.indexOf(a.kind)-matched.kinds.indexOf(b.kind));
  result.choices.push(...alternatives.slice(0,Math.max(0,2-result.choices.length)));
 }
 const occupied=partyEventCompanionOwners(members,options.accountId),available=new Set(options.companions.map(row=>row.id));
 if(own.companionId&&available.has(own.companionId)&&!occupied.has(own.companionId)){
  const kind=bestKind(own.counterSetup?.companionKinds??[],matched);
  if(kind)result.choices.push({type:'companion',name:own.companionId,state:'saved',kind});
 }
 if(!options.locked&&!result.choices.some(row=>row.type==='companion')){
  const candidate=COMPANIONS.flatMap(option=>{
   const kind=bestKind(option.kinds.filter(kind=>kind!=='cleanse_debuff'||own.skillMode==='selected'),matched);return kind&&option.id!==own.companionId&&available.has(option.id)&&!occupied.has(option.id)?[{id:option.id,kind}]:[];
  }).sort((a,b)=>matched.kinds.indexOf(a.kind)-matched.kinds.indexOf(b.kind))[0];
  if(candidate)result.choices.push({type:'companion',name:candidate.id,state:'unlocked',kind:candidate.kind});
 }
 return result;
}
