/** Test-only source-linked candidate, never a gameplay catalogue or mint authority.
 * Pinned original design: equipment-crafting-v2-foundation.ts blob
 * 0bb0677e55e4fb06c9017aca2bdce5cca7b0fc66. T5 extrapolation provisional.
 * No generated primary stat comes from a live item or pre-scaled receipt. */
import type {ClassIdV2,GearSlotV2,RoleV2} from '../build-contract';
import type {EquipmentBaseDefinitionV2} from '../equipment-base-stats';
const slots:readonly GearSlotV2[]=['helmet','chest','gloves','legs','boots','cape','weapon','offhand','amulet','ring'];
const slotBudget:Record<GearSlotV2,number>={helmet:6,chest:11,gloves:5.5,legs:8,boots:5.75,cape:6.25,weapon:9,offhand:10,amulet:6,ring:5.5};
const splits={attack:[1,0,0],defense:[0,1,0],health:[0,0,1],attack_defense:[.6,.4,0],attack_health:[.6,0,.4],defense_health:[0,2/3,1/3]} as const;
type Profile=keyof typeof splits;
const allowed:Readonly<Record<GearSlotV2,readonly Profile[]>>={
 helmet:['defense','health','defense_health'],chest:['defense','health','defense_health'],gloves:['attack','attack_defense'],
 legs:['defense','health','defense_health'],boots:['attack','defense','attack_health','defense_health'],
 cape:['health','attack_health','defense_health'],weapon:['attack','attack_defense','attack_health'],
 offhand:['attack','defense','attack_defense','defense_health'],amulet:['attack','health','attack_health'],ring:['attack','health','attack_health']};
const roles:Readonly<Record<ClassIdV2,RoleV2>>={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const handProfiles:Readonly<Record<ClassIdV2,'one'>>={IRONWARDEN:'one',BASTION:'one',DREADGUARD:'one',WAYFINDER:'one',RAVAGER:'one',HEXWEAVER:'one',KNIFE_DANCER:'one',DAWNKEEPER:'one',STONECALLER:'one'};
export type CandidatePieceV2={id:string;tier:number;slot:GearSlotV2;role:RoleV2;profile:Profile;classRestriction?:ClassIdV2;hands?:'one';setId?:string;profileSource?:string;combatEnabled?:false};
export const CANDIDATE_RARITY_MULTIPLIERS={common:1,uncommon:1.10,rare:1.25,epic:1.42,legendary:1.65,mythic:1.85} as const; // original Forge draft, NOT approved
export function candidateBudgetV2(piece:CandidatePieceV2){
 if(!/^EQ2_[A-Z0-9_]+$/.test(piece.id)||!Number.isSafeInteger(piece.tier)||piece.tier<1||piece.tier>5||!Object.hasOwn(slotBudget,piece.slot)||!Object.hasOwn(splits,piece.profile))throw Error('choice_budget_invalid_piece');
 if(!Object.values(roles).includes(piece.role))throw Error('choice_budget_invalid_role');
 if(piece.tier===5&&piece.combatEnabled!==false)throw Error('choice_budget_t5_not_hidden');
 const armament=piece.slot==='weapon'||piece.slot==='offhand';
 if(armament){
  if(!piece.classRestriction||roles[piece.classRestriction]!==piece.role)throw Error('choice_budget_armament_class');
  if(piece.slot==='weapon'&&piece.hands!==handProfiles[piece.classRestriction]||piece.slot==='offhand'&&handProfiles[piece.classRestriction]!=='one')throw Error('choice_budget_hands');
 }
 const expandedProfile=!allowed[piece.slot].includes(piece.profile);
 if(expandedProfile&&(piece.tier!==5||piece.profileSource!=='exact_t5_standard_draft'))throw Error('choice_budget_slot_profile');
 const budget=(piece.slot==='weapon'&&piece.hands!=='one'?slotBudget.weapon+slotBudget.offhand:slotBudget[piece.slot])*piece.tier*1.08;
 const [attack,defense,health]=splits[piece.profile];
 const stats:EquipmentBaseDefinitionV2['primaryStats']={...(attack?{attackPower:budget*attack}:{}),...(defense?{defense:budget*defense}:{}),...(health?{maxHp:budget*health*4}:{})};
 const definition:EquipmentBaseDefinitionV2={itemId:piece.id,tier:`T${piece.tier}` as EquipmentBaseDefinitionV2['tier'],slot:piece.slot,primaryStats:stats};
 return {definition,budget,expandedProfile,releaseActivation:false as const};
}
export function candidateLoadoutV2(pieces:readonly CandidatePieceV2[],classId:ClassIdV2,tier:number){
 if(!Object.hasOwn(roles,classId)||!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('choice_budget_scope');
 const role=roles[classId],hands=handProfiles[classId];
 const selected=slots.filter(s=>s!=='offhand'||hands==='one').flatMap(slot=>{
  const options=pieces.filter(p=>p.tier===tier&&p.slot===slot&&p.role===role&&(!p.classRestriction||p.classRestriction===classId)).sort((a,b)=>a.id.localeCompare(b.id));
  const piece=options[0];
  if(!piece){if(slot==='offhand')return [];throw Error('choice_budget_missing_slot:'+classId+':'+tier+':'+slot);}
  return [{piece,...candidateBudgetV2(piece)}];
 });
 if(new Set(selected.map(x=>x.piece.id)).size!==selected.length)throw Error('choice_budget_duplicate');
 return selected;
}
