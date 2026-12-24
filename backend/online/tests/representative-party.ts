import {strict as assert} from 'node:assert';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../../apps/mobile/src/core/combat-power';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../../../apps/mobile/src/content/equipment-v2-items';
import {equipmentClassCompatible} from '../../../apps/mobile/src/core/equipment-class-compatibility';
import type {ClassId,GearSlot} from '../../../apps/mobile/src/core/types';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {EXPEDITIONS} from '../../src/server/expeditions/content/launch-content';
import type {CoopTier} from '../../src/server/coop/config';
import {regularDungeonTierRequiredLevel,regularDungeonTierCalibrationPower} from '../../src/server/coop/dungeon-entry-policy';

/** The one authoring of what a party entering a regional dungeon is actually wearing.
 *
 * Every balance harness needs this and they used to each answer it for themselves, which
 * is how Frostmarch came to be measured by two harnesses that disagreed by 70 points of
 * clear rate. coop-published-balance equipped noviceSetFor(), and novice equipment is
 * legacy: game.ts refuses to craft it ("Legacy novice equipment can no longer be crafted.
 * Use the Equipment Workshop.") and keeps it only for custody of pieces players already
 * own. A character reaching a dungeon gate in 2.0 cannot obtain a novice set at all, so a
 * party wearing one is not a conservative measurement, it is an unfieldable one -- and at
 * Frostmarch's gate it needs about 7x raw-stat scaling to reach the Combat Power floor,
 * which flattens every composition to a similar low rate and hides real differences
 * between them.
 *
 * So the representative party wears the live Equipment 2.0 catalogue. Harnesses import
 * this rather than restating it; when the catalogue or the gates move, they all move with
 * it. */

export const GEAR_SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
export const TANK_CLASSES:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD'];
export const SUPPORT_CLASSES:readonly ClassId[]=['DAWNKEEPER','STONECALLER'];
/** The four damage classes as the two pairs a role-valid party can field. */
export const DAMAGE_PAIRS:readonly (readonly ClassId[])[]=[['WAYFINDER','RAVAGER'],['WAYFINDER','KNIFE_DANCER'],['HEXWEAVER','RAVAGER'],['HEXWEAVER','KNIFE_DANCER']];

export const roleOfClass=(classId:ClassId):'tank'|'support'|'damage'=>
 TANK_CLASSES.includes(classId)?'tank':SUPPORT_CLASSES.includes(classId)?'support':'damage';
const score=(role:string,item:{attack:number;defense:number;hp:number})=>role==='tank'
 ?item.defense*11+item.hp*.7+item.attack*6:item.attack*18+item.defense*4+item.hp*.3;

/** Best wearable 2.0 piece per slot for the role, by an attack- or defense-weighted score.
 *
 * For a class whose primary weapon is not a pure-attack archetype this picks the alternate
 * weapon, which is the higher-attack of the two. That is the favourable reading for such a
 * class, so a composition that still fails here is not failing on gear choice. */
export function representativeGear(classId:ClassId,level:number):Partial<Record<GearSlot,string>>{
 const role=roleOfClass(classId),equipment:Partial<Record<GearSlot,string>>={};
 for(const slot of GEAR_SLOTS){
  // The game's own rule for who may wear a piece. Reading only `classRestriction` let a shared-list piece
  // (`classRestrictions`) through, so four classes were measured in an offhand the game refuses to equip.
  const options=EQ2_GEAR_ITEMS.filter(item=>!item.id.startsWith('EQ2_PARTY_')&&item.slot===slot&&item.requiredLevel<=level&&equipmentClassCompatible(item,classId));
  if(!options.length)continue;
  options.sort((a,b)=>score(role,b)-score(role,a)||a.id.localeCompare(b.id));
  equipment[slot]=options[0].id;
 }
 return equipment;
}

/** One frozen party member at 105% of the tier's calibration Combat Power.
 *
 * Raw stats are scaled to hit the rating because the gear catalogue alone does not reach
 * it; that keeps parties comparable across tiers and dungeons. It is not a model of how a
 * real character reaches that Combat Power, and `level` is deliberately caller-supplied so
 * a harness can hold the roster level fixed across tiers. */
export function representativePartyMember(options:{
 dungeonId:string;classId:ClassId;index:number;tier:CoopTier;
 level?:number;accountPrefix?:string;characterName?:string;
}){
 const def=EXPEDITIONS[options.dungeonId];
 const level=options.level??regularDungeonTierRequiredLevel(def,options.tier);
 const required=regularDungeonTierCalibrationPower(def,options.tier);
 assert.ok(required>0,`${options.dungeonId} tier ${options.tier} must have a calibration power`);
 const state=createCharacter(newGame(0),options.classId,options.characterName??'Balance '+String.fromCharCode(65+options.index));
 const character=state.character!;
 character.id=options.dungeonId+'-'+options.tier+'-'+options.index;
 character.level=level;
 character.xp=characterTotalXpAtLevel(level);
 character.equipment=representativeGear(options.classId,level) as typeof character.equipment;
 // Sunscar entry is chapter-gated; the gate is not what this harness measures.
 if(def.region==='Sunscar')state.defeatedBossIds.push('FALLEN_KNIGHT');
 const base={attack:character.attack,defense:character.defense,hp:character.hp};
 const target=required*1.05;
 let low=.01,high=80;
 for(let attempt=0;attempt<22;attempt++){
  const scale=(low+high)/2;
  character.attack=Math.max(1,Math.round(base.attack*scale));
  character.defense=Math.max(1,Math.round(base.defense*scale));
  character.hp=Math.max(1,Math.round(base.hp*scale));
  if(combatPowerRating(state).total<target)low=scale;else high=scale;
 }
 character.attack=Math.max(1,Math.round(base.attack*high));
 character.defense=Math.max(1,Math.round(base.defense*high));
 character.hp=Math.max(1,Math.round(base.hp*high));
 const cp=combatPowerRating(state).total;
 if(cp<required)throw new Error('Cannot calibrate '+options.dungeonId+' tier '+options.tier+' '+options.classId+': '+cp+' < '+required);
 const record=deriveOnlineCoopLoadout((options.accountPrefix??'balance-account-')+options.index,state,1);
 const snapshot=resolveAndFreezeLoadout({
  accountId:record.accountId,characterId:record.characterId,loadoutId:'current',
  expectedRevision:1,minLevel:level,minCombatPower:required,syncLevel:def.recommendedLevel,
  repository:{getOwnedLoadout:()=>record},
 });
 return {snapshot,cp,level,ready:snapshot.readiness.normalizedScore};
}