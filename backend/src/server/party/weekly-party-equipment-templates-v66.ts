/**
 * V66 — 180 candidate Party Event template keys: 20 original V51 pieces x 9
 * account-earned tiers. UNRELEASED descriptors, NOT a new EQ2 item issuer.
 *
 * Existing Equipment 2.0 craft manifest is EQ2_ recipe-bound, T1–T4.
 * PE_ templates are event-only, no crafting costs, recipes or class locks.
 * Their numeric base stats, RNG, rarity/quality and socket behavior MUST
 * be finalized by the unified server-authoritative EQ2 item system.
 */
import {
 PARTY_EVENT_GEAR_SETS_V51,PARTY_EVENT_GEAR_PIECES_V51,
 partyEventGearPieceV51,type PartyGearPieceV51,
} from './weekly-party-event-gear-v51';
import type {PartyChestTierV51} from './weekly-party-event-chests-v51';
import {isPartyGearTierOffered23} from './weekly-party-gear-tier-policy-23';

export const PARTY_EVENT_TEMPLATES_V66_RELEASED=false;
export const PARTY_EVENT_TEMPLATES_V66_VERSION='party-event-templates-v66' as const;
export type PartyBaseProfileV66='attack'|'defense'|'health'|
 'attack_defense'|'attack_health'|'defense_health';
export interface PartyEventTemplateV66 {
 readonly templateKey:string;
 readonly pieceId:string;
 readonly tier:PartyChestTierV51;
 readonly name:string;
 readonly slot:PartyGearPieceV51['slot'];
 readonly setId:string;
 readonly family:PartyGearPieceV51['family'];
 readonly profile:PartyBaseProfileV66;
 readonly classRestriction:null;
 readonly craftingRecipeId:null;
 readonly source:'party_event_chest_or_exchange';
 readonly rarityAndQuality:'unified_eq2_server_roll_required';
 readonly numericStats:'pending_eq2_v2_tier_budget_approval';
 readonly statAffixes:'pending_equipment_v2_authoritative_affix_policy';
 readonly physicalCustody:'pending_same_transaction_inventory_writer';
 readonly setBonusCatalog:'party-event-gear-v51';
}
const tierList:readonly PartyChestTierV51[]=[1,2,3,4,5,6,7,8,9];
const profiles:Readonly<Record<PartyGearPieceV51['family'],
 Readonly<Record<PartyGearPieceV51['slot'],PartyBaseProfileV66>>>>={
 broken_caravan:{
  boots:'attack_health',gloves:'attack',cape:'defense_health',
  ring:'attack',amulet:'attack_health',
 },
 nightfall_hunt:{
  boots:'attack_health',gloves:'attack',cape:'attack_defense',
  ring:'attack',amulet:'attack_health',
 },
 broken_wards:{
  boots:'defense_health',gloves:'defense',cape:'health',
  ring:'health',amulet:'defense_health',
 },
 lost_reliquary:{
  boots:'attack_health',gloves:'attack',cape:'attack_health',
  ring:'attack',amulet:'attack_health',
 },
};
const templates:readonly PartyEventTemplateV66[]=
 PARTY_EVENT_GEAR_PIECES_V51.flatMap(piece=>tierList.map(tier=>({
  templateKey:piece.id+':T'+tier,pieceId:piece.id,tier,
  name:piece.name,slot:piece.slot,setId:piece.setId,
  family:piece.family,profile:profiles[piece.family][piece.slot],
  classRestriction:null,craftingRecipeId:null,
  source:'party_event_chest_or_exchange' as const,
  rarityAndQuality:'unified_eq2_server_roll_required' as const,
  numericStats:'pending_eq2_v2_tier_budget_approval' as const,
  statAffixes:'pending_equipment_v2_authoritative_affix_policy' as const,
  physicalCustody:'pending_same_transaction_inventory_writer' as const,
  setBonusCatalog:'party-event-gear-v51' as const,
 })));
export const PARTY_EVENT_TEMPLATES_V66=templates;
export function partyEventTemplateV66(
 pieceId:string,tier:PartyChestTierV51,
):PartyEventTemplateV66{
 const piece=partyEventGearPieceV51(pieceId);
 if(!piece||!tierList.includes(tier))
  throw Error('party_event_v66_unknown_piece_or_tier');
 const result=templates.find(item=>item.pieceId===piece.id&&item.tier===tier);
 if(!result)throw Error('party_event_v66_missing_frozen_template');
 return result;
}
export function assertPartyEventTemplatesV66():true{
 if(PARTY_EVENT_TEMPLATES_V66.length!==180||
  PARTY_EVENT_GEAR_SETS_V51.length!==8||
  new Set(PARTY_EVENT_TEMPLATES_V66.map(x=>x.templateKey)).size!==180)
  throw Error('party_event_v66_catalog_parity');
 for(const piece of PARTY_EVENT_GEAR_PIECES_V51){
  const variants=templates.filter(row=>row.pieceId===piece.id);
  if(variants.length!==9||
   new Set(variants.map(row=>row.tier)).size!==9||
   variants.some(row=>row.setId!==piece.setId||row.slot!==piece.slot||
    row.family!==piece.family||row.classRestriction!==null||
    row.craftingRecipeId!==null||row.templateKey!==piece.id+':T'+row.tier||
    !['attack','defense','health','attack_defense','attack_health',
      'defense_health'].includes(row.profile)||
    !['boots','gloves','cape','ring','amulet'].includes(row.slot)))
   throw Error('party_event_v66_invalid_item_variants');
 }
 return true;
}

/** Pinned Workshop projection for event gear, isolated from mobile content
 * imports so backend rootDir and the existing V66 consumers remain intact.
 * Source: mobile equipment-crafting-v2-foundation / equipment-v2-base-stats.
 * Release requires a parity audit against the then-current Workshop policy. */
const EVENT_SLOT_PROFILES23:Readonly<Record<PartyGearPieceV51['slot'],readonly PartyBaseProfileV66[]>>={
 boots:['attack','defense','attack_health','defense_health'],
 gloves:['attack','attack_defense'],cape:['health','attack_health','defense_health'],
 ring:['attack','health','attack_health'],amulet:['attack','health','attack_health'],
};
const EVENT_SLOT_POINTS23:Readonly<Record<PartyGearPieceV51['slot'],number>>={
 boots:5.75,gloves:5.5,cape:6.25,ring:5.5,amulet:6,
};
export function partyEquipmentBaseStats23(
 slot:PartyGearPieceV51['slot'],tier:number,profile:PartyBaseProfileV66,quality:number,
){
 if(!Number.isSafeInteger(tier)||tier<1||tier>5||!Number.isSafeInteger(quality)||quality<0||quality>100||
  !EVENT_SLOT_PROFILES23[slot]?.includes(profile))throw Error('party_event_23_invalid_stat_projection');
 const total=EVENT_SLOT_POINTS23[slot]*tier*1.08*(.75+quality*.005);
 const split=profile==='attack'?[1,0,0]:profile==='defense'?[0,1,0]:
  profile==='health'?[0,0,1]:profile==='attack_defense'?[.6,.4,0]:
  profile==='attack_health'?[.6,0,.4]:[0,2/3,1/3];
 return {attack:total*split[0],defense:total*split[1],hp:total*split[2]*4};
}

/** 2.3 design candidate, independent of the historical V66 template identity.
 * The current mobile Workshop budget supports a 1–5 preview. Reconcile
 * older event descriptors with its actual legal slot profiles, without
 * rewriting earned T6–T9 entitlements or granting a crafted EQ2 substitute.
 * Common Q50 only: no rarity roll, affixes, sockets, equip or mint authority.
 */
export function previewPartyEventEquipment23(pieceId:string,tier:PartyChestTierV51,qaEnabled=false){
 if(!qaEnabled||PARTY_EVENT_TEMPLATES_V66_RELEASED||process.env.NODE_ENV==='production')
  throw Error('party_event_equipment_23_unreleased');
 const template=partyEventTemplateV66(pieceId,tier);
 const set=PARTY_EVENT_GEAR_SETS_V51.find(s=>s.id===template.setId);
 if(!set)throw Error('party_event_equipment_23_missing_set');
 const allowed=EVENT_SLOT_PROFILES23[template.slot];
 const original=template.profile;
 // Only three existing descriptors conflict with the current Workshop
 // slot profiles. Preserve their identity; propose the closest legal
 // alternative for review rather than silently accepting an illegal roll.
 const profile=allowed.includes(original)?original:
  template.slot==='gloves'&&original==='defense'?'attack_defense':
  template.slot==='amulet'&&original==='defense_health'?'health':
  template.slot==='cape'&&original==='attack_defense'?'attack_health':null;
 if(profile===null||!allowed.includes(profile))
  throw Error('party_event_equipment_23_unresolved_profile');
 const supported=isPartyGearTierOffered23(template.family,tier);
 const baseline=supported?partyEquipmentBaseStats23(template.slot,tier,profile,50):null;
 if(baseline&&Object.values(baseline).some(n=>!Number.isFinite(n)||n<0))
  throw Error('party_event_equipment_23_invalid_budget');
 return {
  version:'party-event-equipment-23-review' as const,
  templateKey:template.templateKey,pieceId:template.pieceId,name:template.name,
  family:template.family,setId:set.id,setName:set.name,slot:template.slot,tier,
  originalProfile:original,proposedProfile:profile,profileChanged:profile!==original,
  commonQuality50BaseStats:baseline,
  setBonuses:structuredClone(set.bonuses),
  status:supported?'candidate_stats_only' as const:tier<=5?'skipped_family_tier' as const:'waiting_for_future_tier' as const,
  classRestriction:null,affixes:null,readyForIssuance:false as const,
  setEffectsEnabled:false as const,claimable:false as const,
 };
}
