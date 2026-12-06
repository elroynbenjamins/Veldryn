import {characterLevelFromXp} from './progression';
import {marketAcquisitionRequirementV16,
  type MarketAcquisitionBlockerV16} from './market-acquisition-policy-v16';
import type {ClassId} from './types';
import type {ItemRarity} from './item-rarity';

/**
 * Which of the buyer's characters can receive a market-acquired exact Forge
 * item, and why one cannot (docs/roadmap/player-market-progression-v16.md).
 *
 * A CLAIM IS NOT A PURCHASE, and this module deliberately fails in the
 * opposite direction to the purchase preview. The player already owns a
 * claimed delivery, so withholding the claim control on a client-side guess
 * would strand their property. `private.market_claim_equipment_purchase_v9`
 * is the only authority: it re-derives the requirement from authenticated XP
 * inside the locked transaction and, on refusal, leaves the delivery pending
 * with nothing granted. So every target here stays attemptable, and this
 * module only ever predicts and explains.
 *
 * It mirrors exactly what the server gate checks, and nothing more:
 *  - the server compares the requirement against the holder's level derived
 *    from TOTAL XP (`market_character_level_from_xp_v16`), never a stored
 *    `level` field, so this module derives it the same way;
 *  - the server checks level only, so a class restriction is surfaced as
 *    advice and never as an expected refusal.
 */

export type MarketClaimExpectationV16=
 |'eligible'          // the holder's XP level meets the known requirement
 |'needs_level'       // known requirement, holder is short
 |'requirement_unknown'; // rarity or policy incomplete; the server decides

export interface MarketClaimRosterCharacterV16{
 id:string;
 name:string;
 classId?:ClassId;
 /** Authoritative TOTAL character XP, as persisted. Not a level field. */
 totalXp:number;
}

export interface MarketClaimTargetV16{
 characterId:string;
 name:string;
 level:number;
 expectation:MarketClaimExpectationV16;
 /** The requirement when it is known exactly, else the rarity-independent
  * minimum, else null. `requiredLevelIsMinimum` says which. */
 requiredLevel:number|null;
 requiredLevelIsMinimum:boolean;
 shortfall:number|null;
 /** Advisory only: the item is restricted to another class. Never blocking. */
 classMismatch:boolean;
 blockers:readonly MarketAcquisitionBlockerV16[];
 /** Always true. The server, not this preview, refuses a claim. */
 attemptable:true;
}

export interface MarketEquipmentClaimPlanV16{
 itemId:string;
 rarity:ItemRarity|null;
 targets:readonly MarketClaimTargetV16[];
 /** Highest-level character expected to pass, else null. Highest rather than
  * active, because under an unknown rarity it has the best chance of clearing
  * the premium the server will apply. */
 recommendedCharacterId:string|null;
 eligibleCount:number;
 /** No character is expected to pass. The delivery stays safe and pending
  * until one levels up; the claim control must still be offered. */
 noneExpectedEligible:boolean;
 requirementKnown:boolean;
}

/** Every destination the server accepts for exact gear. All of them bind the
 * item to the chosen character, so none of them bypasses the level gate -
 * `bank` included. A UI that offers Bank as an escape hatch would lie. */
export const MARKET_EQUIPMENT_CLAIM_DESTINATIONS_V16=
 ['inventory','bank','equipment_pouch'] as const;
export type MarketEquipmentClaimDestinationV16=
 typeof MARKET_EQUIPMENT_CLAIM_DESTINATIONS_V16[number];

function safeXp(totalXp:number):number{
 return Number.isFinite(totalXp)&&totalXp>0?Math.floor(totalXp):0;
}

/** `rarity` must be the delivery's persisted rolled rarity. Omit it when the
 * inbox projection does not carry one: the plan then reports the
 * rarity-independent minimum and marks the requirement as not known. */
export function planMarketEquipmentClaimV16(input:{
 itemId:string;
 roster:readonly MarketClaimRosterCharacterV16[];
 rarity?:ItemRarity;
}):MarketEquipmentClaimPlanV16{
 const {itemId,roster}=input;
 const exact=input.rarity===undefined
  ?undefined:marketAcquisitionRequirementV16({itemId,rarity:input.rarity});
 // Without a rarity the equipment branch fails closed on
 // `instance_rarity_required`, which is correct for a purchase and useless
 // for a claim. Common carries a zero premium, so resolving with it yields
 // the rarity-independent floor: the lowest level any roll could require.
 const minimum=exact??marketAcquisitionRequirementV16({itemId,rarity:'common'});
 const requirementKnown=exact!==undefined&&exact.requiredCharacterLevel!==null;
 const required=requirementKnown
  ?exact!.requiredCharacterLevel
  :minimum.requiredCharacterLevel;
 const blockers=requirementKnown?exact!.blockers:minimum.blockers;
 const restriction=minimum.assetKind==='equipment'?minimum:null;

 const targets=roster.map<MarketClaimTargetV16>(member=>{
  const level=characterLevelFromXp(safeXp(member.totalXp));
  const classMismatch=restriction!==null&&member.classId!==undefined
   &&requirementClassRestricted(itemId,member.classId);
  const expectation:MarketClaimExpectationV16=required===null
   ?'requirement_unknown'
   :level>=required?'eligible':'needs_level';
  return {characterId:member.id,name:member.name,level,expectation,
   requiredLevel:required,requiredLevelIsMinimum:!requirementKnown&&required!==null,
   shortfall:required===null?null:Math.max(0,required-level),
   classMismatch,blockers,attemptable:true};
 });
 const eligible=targets.filter(target=>target.expectation==='eligible');
 // Highest level first; a stable tie-break keeps the chooser from reordering.
 const ranked=[...eligible].sort((a,b)=>
  b.level-a.level||a.name.localeCompare(b.name)||a.characterId.localeCompare(b.characterId));
 return {itemId,rarity:input.rarity??null,targets,
  recommendedCharacterId:ranked[0]?.characterId??null,
  eligibleCount:eligible.length,
  noneExpectedEligible:eligible.length===0,
  requirementKnown};
}

/** Class restriction is read from the policy resolution for the item itself,
 * so a restricted piece reports a mismatch for every other class. */
function requirementClassRestricted(itemId:string,classId:ClassId):boolean{
 const resolved=marketAcquisitionRequirementV16({itemId,rarity:'common',classId});
 return resolved.blockers.includes('class_restricted');
}

/** Roster in the order a chooser should list it: the active character first,
 * then the rest as persisted. Shape-tolerant, because it reads a saved state. */
export function marketClaimRosterV16(state:{
 character?:{id?:unknown;name?:unknown;classId?:unknown;xp?:unknown}|null;
 otherCharacters?:ReadonlyArray<{character?:{id?:unknown;name?:unknown;classId?:unknown;xp?:unknown}}>;
}):MarketClaimRosterCharacterV16[]{
 const rows:MarketClaimRosterCharacterV16[]=[];
 const push=(entry:{id?:unknown;name?:unknown;classId?:unknown;xp?:unknown}|null|undefined)=>{
  if(!entry||typeof entry.id!=='string'||entry.id.length===0)return;
  if(rows.some(row=>row.id===entry.id))return;
  rows.push({id:entry.id,
   name:typeof entry.name==='string'&&entry.name.length>0?entry.name:entry.id,
   classId:typeof entry.classId==='string'?entry.classId as ClassId:undefined,
   totalXp:typeof entry.xp==='number'?entry.xp:0});
 };
 push(state.character);
 for(const other of state.otherCharacters??[])push(other?.character);
 return rows;
}
