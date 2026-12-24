import {classCombatStyle} from '../core/class-combat';
import {classSkillBonuses} from '../core/class-skill-presentation';
import {statTreeV2} from '../core/stat-tree-concept-v2';
import type {CharacterState,ClassId} from '../core/types';
import {classSkillsFor} from './class-skills';
import {EQUIPMENT_V2_CLASS_ALT_WEAPONS,EQUIPMENT_V2_CLASS_WEAPONS} from './equipment-v2-catalog';
import {EQ2_SHARED_OFFHAND_ARCHETYPES} from './equipment-v2-shared-offhand-contract';
import {EQUIPMENT_SET_ROLE_STATS} from './equipment-v2-sets';
import {gemFamilyV2} from './gems-v2';

/** What the Class Codex tells a player. Numbers and names come from the game; only the advice is written here:
 * which sets, bonus rolls and skills suit each path of the Stat Tree. website/guides/classes.html gives the same
 * advice, so change both together (tests/class-codex.cjs compares them). Advice only: nothing in combat reads this. */
export type CodexStat='Armor'|'Max HP'|'Ward'|'Ability Power'|'Crit Rate'|'Crit Damage'|'Accuracy'|'Speed'|'Penetration';
type SetRole='tank'|'damage'|'support';
type BuildAdvice={sets:SetRole;bonusRolls:readonly CodexStat[];skills:readonly [string,string,string]};

export const CODEX_SET_LABEL={tank:'Tank sets',damage:'Damage sets',support:'Support sets'} as const satisfies Record<SetRole,string>;

/** One entry per path of the class's Stat Tree, in the order of the tree. The first is the recommended build. */
const BUILD_ADVICE:Readonly<Record<ClassId,readonly [BuildAdvice,BuildAdvice,BuildAdvice]>>={
 IRONWARDEN:[
  {sets:'tank',bonusRolls:['Armor','Max HP','Ward','Ability Power'],skills:['Oathwall','Iron Riposte','Shieldline']},
  {sets:'tank',bonusRolls:['Armor','Ability Power','Max HP','Crit Rate'],skills:['Iron Riposte','Runic Judgment','Rune Bash']},
  {sets:'tank',bonusRolls:['Ability Power','Accuracy','Crit Rate','Speed'],skills:['Runic Judgment','Rune Bash','Rune Challenge']},
 ],
 BASTION:[
  {sets:'tank',bonusRolls:['Armor','Max HP','Ward','Ability Power'],skills:['Layered Fortress','Stone Brace','Bulwark Pulse']},
  {sets:'tank',bonusRolls:['Max HP','Armor','Ability Power','Ward'],skills:['Stone Brace','Bastion Challenge','Citadel Slam']},
  {sets:'tank',bonusRolls:['Ward','Max HP','Armor','Ability Power'],skills:['Layered Fortress','Bulwark Pulse','Bastion Challenge']},
 ],
 DREADGUARD:[
  {sets:'tank',bonusRolls:['Max HP','Ability Power','Armor','Ward'],skills:['Grim Resolve','Soul Rend','Dark Mantle']},
  {sets:'damage',bonusRolls:['Ability Power','Penetration','Crit Rate','Crit Damage'],skills:['Soul Rend','Harbinger Strike','Binding Chain']},
  {sets:'tank',bonusRolls:['Max HP','Armor','Penetration','Ability Power'],skills:['Dark Mantle','Dread Challenge','Harbinger Strike']},
 ],
 WAYFINDER:[
  {sets:'damage',bonusRolls:['Accuracy','Crit Rate','Ability Power','Crit Damage'],skills:['Perfect Quarry','Twin Arrows','Heartseeker']},
  {sets:'damage',bonusRolls:['Speed','Ability Power','Max HP','Crit Rate'],skills:['Windshot','Snare Shot','Twin Arrows']},
  {sets:'damage',bonusRolls:['Ability Power','Speed','Accuracy','Crit Rate'],skills:['Windshot','Snare Shot','Heartseeker']},
 ],
 RAVAGER:[
  {sets:'damage',bonusRolls:['Ability Power','Crit Rate','Accuracy','Crit Damage'],skills:['Overpower','Crush Guard','Sunder Blow']},
  {sets:'damage',bonusRolls:['Speed','Ability Power','Crit Rate','Crit Damage'],skills:['Titan Swing','Bloodrush','War Cry']},
  {sets:'damage',bonusRolls:['Max HP','Armor','Ability Power','Speed'],skills:['War Cry','Crush Guard','Titan Swing']},
 ],
 HEXWEAVER:[
  {sets:'damage',bonusRolls:['Ability Power','Penetration','Crit Rate','Accuracy'],skills:['Hex Detonation','Arcane Needle','Null Script']},
  {sets:'damage',bonusRolls:['Speed','Penetration','Ability Power','Crit Rate'],skills:['Black Thread','Curse of Frailty','Arcane Needle']},
  {sets:'support',bonusRolls:['Ward','Max HP','Speed','Ability Power'],skills:['Veil of Ash','Curse of Frailty','Null Script']},
 ],
 KNIFE_DANCER:[
  {sets:'damage',bonusRolls:['Crit Rate','Crit Damage','Accuracy','Ability Power'],skills:['Twin Fang','Final Dance','Shadow Veil']},
  {sets:'damage',bonusRolls:['Speed','Crit Rate','Ability Power','Crit Damage'],skills:['Scarlet Loop','Blade Flurry','Final Dance']},
  {sets:'damage',bonusRolls:['Speed','Ability Power','Max HP','Crit Rate'],skills:['Shadow Veil','Feintstep','Final Dance']},
 ],
 DAWNKEEPER:[
  {sets:'support',bonusRolls:['Ability Power','Speed','Crit Rate','Accuracy'],skills:['Sun Smite','Solar Hymn','Dawn Mend']},
  {sets:'support',bonusRolls:['Ability Power','Speed','Max HP','Ward'],skills:['Dawn Mend','Sunthread','Purifying Light']},
  {sets:'support',bonusRolls:['Ward','Max HP','Armor','Ability Power'],skills:['Beacon of Hope','Dawn Mend','Solar Hymn']},
 ],
 STONECALLER:[
  {sets:'support',bonusRolls:['Armor','Max HP','Ward','Ability Power'],skills:['Resonant Armor','Seismic Shelter','Earthen Grasp']},
  {sets:'support',bonusRolls:['Ability Power','Max HP','Speed','Ward'],skills:['River Stone','Resonance Burst','Seismic Shelter']},
  {sets:'support',bonusRolls:['Ability Power','Speed','Crit Rate','Accuracy'],skills:['Thunder Totem','Earthen Grasp','Resonance Burst']},
 ],
};

export function codexBuilds(classId:ClassId){
 const tree=statTreeV2(classId);
 return BUILD_ADVICE[classId].map((advice,path)=>{
  const keystoneId=tree.nodes.find(node=>node.path===path&&node.kind==='keystone')!.effect!;
  return {...advice,name:tree.paths[path],keystoneId,keystone:gemFamilyV2(keystoneId)!.name,setStats:EQUIPMENT_SET_ROLE_STATS[advice.sets]};
 });
}

const PROFILE_STATS=(profile:string)=>(['attack','defense','health'] as const).filter(stat=>profile.split('_').includes(stat)).map(stat=>({attack:'Attack',defense:'Defense',health:'HP'} as const)[stat]);
/** The weapons and craftable off-hands of a class. `itemId` is a copy of the third tier and only lends its icon. */
export function codexEquipment(classId:ClassId){
 const weapon=(rows:typeof EQUIPMENT_V2_CLASS_WEAPONS,prefix:string)=>rows.filter(row=>row.classId===classId).map(row=>({itemId:prefix+classId,name:row.name,stats:PROFILE_STATS(row.profile)}));
 return {
  weapons:[...weapon(EQUIPMENT_V2_CLASS_WEAPONS,'EQ2_WEAPON_T3_'),...weapon(EQUIPMENT_V2_CLASS_ALT_WEAPONS,'EQ2_ALT_WEAPON_T3_')],
  // The off-hand made for the class first, the one every class can use last.
  offhands:EQ2_SHARED_OFFHAND_ARCHETYPES.filter(row=>(row.classes as readonly ClassId[]).includes(classId))
   .sort((a,b)=>a.classes.length-b.classes.length).map(row=>({itemId:'EQ2_OFFHAND_T3_'+row.key,name:row.name,stats:PROFILE_STATS(row.profile)})),
 };
}

/** Speed of an ordinary hunt compared with a neutral class: the style's own pace and the role's hunting pace. */
export function codexHuntSpeedPercent(classId:ClassId){
 const style=classCombatStyle(classId);
 return Math.round((style.speedMultiplier*style.soloHuntTempoMultiplier-1)*100);
}

const BONUS_LABEL={attack:'Attack',hp:'Max HP',defense:'Defense',accuracy:'Accuracy',evasion:'Dodge chance',haste:'Speed',ward:'Ward',penetration:'Penetration',potency:'Hunt damage',classHealing:'Healing'} as const;
/** Both class skills with what they add at their highest level. */
export function codexClassSkills(classId:ClassId){
 const untrained={classId,classSkills:[]} as unknown as CharacterState;
 return classSkillsFor(classId).map(({id,name})=>({id,name,bonuses:classSkillBonuses(untrained,id).map(row=>({label:BONUS_LABEL[row.stat],percent:Math.round(row.maxPercent)}))}));
}
