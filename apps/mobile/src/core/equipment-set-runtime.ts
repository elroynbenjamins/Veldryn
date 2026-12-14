import {EQUIPMENT_SETS,equipmentSetDef,equippedSetPieceCount,type EquipmentSetDef} from '../content/equipment-sets';
import {itemDef} from '../content/items';
import {partyEquipmentDefinition23,partyEquipmentSetDefinition23} from '../content/party-event-equipment-catalog-23';
import {equippedCanonicalStatGemBonusesV1} from './equipment-enhancement';
import {normalizeCraftedGearInstances} from './crafted-gear-instances';
import type {GameState,GearSlot} from './types';

export type EquipmentSetStatKey=
  'maxHp'|'armor'|'ward'|'tenacity'|'haste'|'power'|'attack'|'accuracy'|'penetration'|'potency'|'critRate'|'critDamage'|'evasion'|'abilityDamage'|'healingPower';

export type EquipmentSetStats=Record<EquipmentSetStatKey,number>;

const EMPTY_STATS:EquipmentSetStats={
  maxHp:0,armor:0,ward:0,tenacity:0,haste:0,power:0,attack:0,accuracy:0,penetration:0,potency:0,critRate:0,critDamage:0,evasion:0,abilityDamage:0,healingPower:0,
};
const STAT_KEY_BY_LABEL:Record<string,EquipmentSetStatKey>={
  'max hp':'maxHp',armor:'armor',ward:'ward',tenacity:'tenacity',haste:'haste',power:'power',accuracy:'accuracy',
  penetration:'penetration',potency:'potency','crit rate':'critRate','crit damage':'critDamage',evasion:'evasion',
};
const STATIC_BONUS_RE=/\+(\d+(?:\.\d+)?)%\s+(Max HP|Armor|Ward|Tenacity|Haste|Speed|Ability Power|Power|Accuracy|Penetration|Potency|Crit Rate|Crit Damage|Evasion)/gi;

/** T1–T4 have always-on 6pc bonuses; T5+ retain conditional hooks. */
export function isLiveSixPieceBonus(set:Pick<EquipmentSetDef,'tier'|'sixPiece'>):boolean{
  return /^T[1-4]$/.test(set.tier)&&/^\+\d+(?:\.\d+)?% (Max HP|Armor|Ward|Tenacity|Haste|Speed|Ability Power|Power|Accuracy|Penetration|Potency|Crit Rate|Crit Damage|Evasion)$/.test(set.sixPiece);
}
export function emptyEquipmentSetStats():EquipmentSetStats{return {...EMPTY_STATS};}

/** Only the exact equipped weapon receipt grants its persistent rolled bonuses. */
export function equippedWeaponBonusStats(state:GameState):Partial<EquipmentSetStats>{
  const character=state.character,itemId=character?.equipment.weapon,instanceId=character?.equipmentInstanceIds?.weapon;
  if(!character||!itemId||!instanceId)return {};
  // ownerCharacterId identifies the original crafter, not the present holder.
  // A verified account-owned copy may move via the shared Bank to another character.
  // Match the current equipped instance marker and item definition, never the crafter ID.
  const raw=state.account.craftedGearInstances?.find(row=>row?.id===instanceId&&row?.itemId===itemId);
  // Normalize only the selected receipt, not up to 500 other crafted copies
  // on every combat stat read. Invalid bonus payloads still grant nothing.
  const copy=raw?normalizeCraftedGearInstances([raw])[0]:undefined;
  if(!copy?.weaponBonuses?.length)return {};
  const stats:Partial<EquipmentSetStats>={};
  for(const bonus of copy.weaponBonuses)stats[bonus.stat]=(stats[bonus.stat]??0)+bonus.basisPoints/10_000;
  return stats;
}

/** Only exact equipped non-weapon receipts contribute their validated permanent bonuses.
 * No fallback to another owned copy, no automatic backfill for legacy items. */
export function equippedEquipmentBonusStats(state:GameState):Partial<EquipmentSetStats>{
  const character=state.character;if(!character)return {};
  const stats:Partial<EquipmentSetStats>={};
  for(const [slot,itemId] of Object.entries(character.equipment)){
    if(!itemId||slot==='weapon')continue;
    const instanceId=character.equipmentInstanceIds?.[slot as GearSlot];
    if(!instanceId)continue;
    const raw=state.account.craftedGearInstances?.find(row=>row?.id===instanceId&&row?.itemId===itemId);
    const copy=raw?normalizeCraftedGearInstances([raw])[0]:undefined;
    if(!copy?.equipmentBonuses?.length)continue;
    for(const bonus of copy.equipmentBonuses){
      const value=bonus.basisPoints/10_000;
      stats[bonus.stat]=(stats[bonus.stat]??0)+value;
      // Only new v8 copies use unified Speed and Ability Power. Old receipts
      // retain their original semantics and values.
      if(copy.equipmentBonusRollVersion===8){
        if(bonus.stat==='haste')stats.evasion=(stats.evasion??0)+value*.25;
        if(bonus.stat==='abilityDamage')stats.healingPower=(stats.healingPower??0)+value;
      }
    }
  }
  return stats;
}

export function parseEquipmentSetStaticBonus(text:string):Partial<EquipmentSetStats>{
  const result:Partial<EquipmentSetStats>={};
  for(const match of String(text??'').matchAll(STATIC_BONUS_RE)){
    // Ability Power raises both ability damage and ability healing/shields.
    if(match[2].toLowerCase()==='ability power'){
      const value=Number(match[1])/100;
      if(Number.isFinite(value)){result.abilityDamage=(result.abilityDamage??0)+value;result.healingPower=(result.healingPower??0)+value;}
      continue;
    }
    // Speed is haste plus a quarter as much evasion, as in the simplified Combat 2.0 Speed projection.
    if(match[2].toLowerCase()==='speed'){
      const value=Number(match[1])/100;
      if(Number.isFinite(value)){result.haste=(result.haste??0)+value;result.evasion=(result.evasion??0)+value*.25;}
      continue;
    }
    const key=STAT_KEY_BY_LABEL[match[2].toLowerCase()],value=Number(match[1])/100;
    if(key&&Number.isFinite(value))result[key]=(result[key]??0)+value;
  }
  return result;
}

function addStats(target:EquipmentSetStats,source:Partial<EquipmentSetStats>){
  for(const key of Object.keys(EMPTY_STATS) as EquipmentSetStatKey[])target[key]+=source[key]??0;
}

export interface ActiveEquipmentSetRuntime{
  setId:string;
  setName:string;
  tier:string;
  pieces:number;
  activeThresholds:number[];
  staticStats:EquipmentSetStats;
  sixPieceText?:string;
  sixPieceStatus:'locked'|'active'|'trigger-hook-pending';
}

export interface EquipmentSetRuntimeSummary{
  stats:EquipmentSetStats;
  activeSets:ActiveEquipmentSetRuntime[];
}

export function equipmentSetStaticStatsForCount(set:EquipmentSetDef,pieces:number){
  const stats=emptyEquipmentSetStats();
  if(set.bonusTiers){for(const step of set.bonusTiers)if(pieces>=step.pieces)addStats(stats,parseEquipmentSetStaticBonus(step.text));return stats;}
  if(pieces>=2)addStats(stats,parseEquipmentSetStaticBonus(set.twoPiece));
  if(pieces>=4)addStats(stats,parseEquipmentSetStaticBonus(set.fourPiece));
  if(pieces>=6&&isLiveSixPieceBonus(set))addStats(stats,parseEquipmentSetStaticBonus(set.sixPiece));
  if(pieces>=8)addStats(stats,parseEquipmentSetStaticBonus(set.eightPiece));
  if(pieces>=10)addStats(stats,parseEquipmentSetStaticBonus(set.tenPiece));
  return stats;
}

/** Exact equipped event receipts only. Shared-bank transfer does not
 * change original source ownership. This read model is NOT DB proof.
 * Reject duplicate markers/receipts, mismatched slots and foreign origins.
 * Event sets never fall back to item-ID-only legacy gear counting. */
export function equippedPartySetPieces23(state:GameState,setId:string):number{
 const set=partyEquipmentSetDefinition23(setId),character=state.character;
 if(!set||!character)return 0;
 const copies=state.account.craftedGearInstances??[];
 const equipped=Object.entries(character.equipment);
 const chars=[character,...(state.otherCharacters??[]).map(x=>x.character)];
 const allMarkers=chars.flatMap(ch=>Object.values(ch.equipmentInstanceIds??{}));
 const stackMarkers=[state.inventory.stacks,state.bank.stacks,state.overflow.stacks,
  character.equipmentPouch?.stacks??[],...(state.otherCharacters??[]).flatMap(x=>
   [x.inventory.stacks,x.overflow.stacks,x.character.equipmentPouch?.stacks??[]])].flat().map(x=>x.instanceId);
 const seen=new Set<string>();
 for(const [slot,itemId] of equipped){
  if(!itemId||!set.itemIds.includes(itemId))continue;
  const definition=partyEquipmentDefinition23(itemId);
  const marker=character.equipmentInstanceIds?.[slot as GearSlot];
  if(!definition||definition.slot!==slot||!marker||seen.has(itemId)||
   allMarkers.filter(x=>x===marker).length!==1||stackMarkers.includes(marker))continue;
  const raw=copies.filter(x=>x.id===marker);
  if(raw.length!==1||raw[0].itemId!==itemId)continue;
  const copy=normalizeCraftedGearInstances(raw)[0];
  const origin=copy?.partyEventOrigin;
  if(copy?.acquireSource!=='party_event'||!origin||
   origin.templateKey!==definition.templateKey||
   !state.account.longTermAccountScopeId||
   origin.sourceKey.split(':')[2]!==state.account.longTermAccountScopeId||
   copies.filter(x=>x.sourceReceiptKey===copy.sourceReceiptKey).length!==1)continue;
  seen.add(itemId);
 }
 return seen.size;
}

/** Explicit internal review opt-in only. Ordinary released callers retain
 * their old behavior; a later server rollout must bind the option to
 * verified persisted event copies, not a client request. */
export function activeEquipmentSetRuntime(state:GameState,partyEventReview23=false):EquipmentSetRuntimeSummary{
  const total=emptyEquipmentSetStats();
  if(!state.character)return {stats:total,activeSets:[]};
  const setIds=new Set<string>();
  for(const itemId of Object.values(state.character.equipment)){
    if(!itemId)continue;
    // Legacy saved item IDs may outlive catalog entries.
    let setId:string|undefined;
    try{setId=itemDef(itemId).equipmentSetId;}catch{continue;}
    if(setId)setIds.add(setId);
  }
  const activeSets:ActiveEquipmentSetRuntime[]=[];
  for(const setId of setIds){
    const eventSet=partyEquipmentSetDefinition23(setId);
    if(eventSet){
      if(!partyEventReview23)continue;
      const pieces=equippedPartySetPieces23(state,setId);
      if(!pieces)continue;
      const staticStats=emptyEquipmentSetStats();
      if(pieces>=2)addStats(staticStats,eventSet.staticStats);
      addStats(total,staticStats);
      activeSets.push({setId,setName:eventSet.name,tier:'T'+eventSet.tier,pieces,
        activeThresholds:pieces>=2?[2]:[],staticStats,
        sixPieceStatus:'locked'});
      continue;
    }
    const set=equipmentSetDef(setId);if(!set)continue;
    const pieces=equippedSetPieceCount(state.character.equipment,set);
    const staticStats=equipmentSetStaticStatsForCount(set,pieces);
    addStats(total,staticStats);
    activeSets.push({
      setId:set.id,setName:set.name,tier:set.tier,pieces,
      activeThresholds:(set.bonusTiers?set.bonusTiers.map(step=>step.pieces):[2,4,6,8,10]).filter(value=>pieces>=value),
      staticStats,
      sixPieceText:pieces>=6?set.sixPiece:undefined,
      sixPieceStatus:pieces>=6?(set.bonusTiers||isLiveSixPieceBonus(set)?'active':'trigger-hook-pending'):'locked',
    });
  }
  return {stats:total,activeSets:activeSets.sort((a,b)=>b.pieces-a.pieces||a.setId.localeCompare(b.setId))};
}

export function equipmentSetBonusCoverage(){
  const unsupportedStatic:string[]=[];
  for(const set of EQUIPMENT_SETS){
    for(const [threshold,text] of [[2,set.twoPiece],[4,set.fourPiece],[8,set.eightPiece],[10,set.tenPiece]] as const){
      const matches=[...String(text).matchAll(STATIC_BONUS_RE)];
      if(!matches.length)unsupportedStatic.push(`${set.id} ${threshold}pc: ${text}`);
    }
    if(/^T[1-4]$/.test(set.tier)&&!isLiveSixPieceBonus(set))unsupportedStatic.push(`${set.id} 6pc: ${set.sixPiece}`);
  }
  return {setCount:EQUIPMENT_SETS.length,unsupportedStatic};
}

/**
 * Full always-on secondary-stat bonuses from sets and equipped canonical
 * Stat Gems. The server's gem catalog defines which values are percent
 * multipliers vs. additive percentage points. The mobile character model
 * represents most of those stats as bonus ratios (base = 0), so percent
 * multipliers apply to 1 + existing bonus; otherwise gems on a character
 * without a matching set would incorrectly have no effect.
 *
 * Critical Damage is special: its underlying base is the 0.50 critical
 * damage bonus above a 1.0 normal hit (displayed as a 1.5x crit).
 */
export function activeEquipmentBuildStats(state:GameState,partyEventReview23=false):EquipmentSetStats{
  const sets=activeEquipmentSetRuntime(state,partyEventReview23).stats;
  const gems=equippedCanonicalStatGemBonusesV1(state);
  const weapon=equippedWeaponBonusStats(state);
  const equipment=equippedEquipmentBonusStats(state);
  const rolled=(stat:EquipmentSetStatKey)=>(weapon[stat]??0)+(equipment[stat]??0);
  const p=gems.statPercent,pp=gems.statPercentagePoints;
  const multiplied=(bonus:number,percent:number|undefined)=>(1+bonus)*(1+(percent??0))-1;
  return {
    maxHp:multiplied(sets.maxHp,p.maxHp)+rolled('maxHp'),
    armor:multiplied(sets.armor,p.armor)+rolled('armor'),
    ward:multiplied(sets.ward,p.ward)+rolled('ward'),
    tenacity:multiplied(sets.tenacity,p.tenacity)+rolled('tenacity'),
    haste:multiplied(sets.haste,p.haste)+rolled('haste'),
    power:sets.power+rolled('power'), // Power still belongs to sets/affixes; there is no Power Stat Gem in 2.0.
    attack:multiplied(sets.attack,p.attack)+rolled('attack'),
    accuracy:sets.accuracy+(pp.accuracy??0)+rolled('accuracy'),
    penetration:sets.penetration+(pp.penetration??0)+rolled('penetration'),
    potency:multiplied(sets.potency,p.potency)+rolled('potency'),
    critRate:sets.critRate+(pp.critRate??0)+rolled('critRate'),
    critDamage:(.5+sets.critDamage)*(1+(p.critDamage??0))-.5+rolled('critDamage'),
    evasion:sets.evasion+(pp.evasion??0)+rolled('evasion'),
    // Ability power stats only scale the class-skill share of output; cap each at +50%.
    abilityDamage:Math.min(.5,sets.abilityDamage+rolled('abilityDamage')),
    healingPower:Math.min(.5,sets.healingPower+rolled('healingPower')),
  };
}

/**
 * Maps authored always-on V33 stats into the current idle combat simulator.
 * T1–T4 six-piece bonuses are always-on stats. T5+ conditional mechanics
 * remain event hooks until their actual skill/ally/barrier triggers exist.
 */
export function equipmentSetCombatModifiers(state:GameState,baseCritChance=.05,baseAccuracy=.84,partyEventReview23=false){
  const stats=activeEquipmentBuildStats(state,partyEventReview23);
  const baseCritDamage=0.50;
  const accuracyMultiplier=Math.min(.99,baseAccuracy+stats.accuracy)/baseAccuracy;
  const baseCritExpected=1+baseCritChance*baseCritDamage;
  // Crit chance must remain a probability even after rolled affixes and sets.
  const critChance=Math.max(0,Math.min(1,baseCritChance+stats.critRate));
  const setCritExpected=1+critChance*(baseCritDamage+stats.critDamage);
  return {
    maxHpMultiplier:1+stats.maxHp,
    defenseMultiplier:1+stats.armor,
    incomingDamageMultiplier:Math.max(.5,(1-stats.ward)*(1-stats.evasion)),
    speedMultiplier:1+stats.haste,
    powerMultiplier:1+stats.power,
    attackMultiplier:1+stats.attack,
    accuracyMultiplier,
    critExpectedMultiplier:setCritExpected/baseCritExpected,
    penetrationMultiplier:1+stats.penetration,
    recoveryMultiplier:1+stats.potency,
    abilityDamageMultiplier:1+stats.abilityDamage,
    healingPowerMultiplier:1+stats.healingPower,
    tenacity:stats.tenacity,
    stats,
  };
}
