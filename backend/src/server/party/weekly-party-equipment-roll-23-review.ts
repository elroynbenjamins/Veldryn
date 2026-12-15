/** Party Events 2.3 — event-only EQ2 exact roll candidate.
 * Uses a frozen earned chest and its actual selected gear drop, not a
 * fabricated EQ2 craft recipe. This module cannot mint or equip an item.
 * The current branch's Workshop rarity and armor-affix v9 rules are reused
 * for the proposal; release balance and physical inventory are separate.
 */
import {createHmac} from 'node:crypto';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {planFrozenEarnedChestGearV82} from '../loot/chest-eq2-earned-bridge-v82';
import type {EarnedChestEntitlementV80} from '../loot/chest-earned-entitlement-v80';
import type {FrozenChestReceiptV69} from '../loot/chest-reward-settlement-v69';
import {previewPartyEventEquipment23,partyEquipmentBaseStats23} from './weekly-party-equipment-templates-v66';
import {partyEventGearPieceV51,type PartyGearSlotV51} from './weekly-party-event-gear-v51';
import {deriveVerifiedPartyChestEvidenceV61,type PrivatePartyRewardProofV61} from './weekly-party-event-proof-v61';
import {previewVerifiedPartyChestsV51} from './weekly-party-event-chests-v51';
import {V2_SERVER_RARITY_BANDS,V2_SERVER_RARITY_BASE_MULTIPLIER,type V2Rarity} from '../equipment/equipment-crafting-v2-rolls';

/** Pinned Workshop v9 armor/accessory ranges. Avoid importing the mobile
 * item catalogue into the standalone event-chest server build. These are
 * the branch's existing 2.0 values, not an approved new event balance. */
const EQ2_RARITY_ROLLS=V2_SERVER_RARITY_BANDS.map(b=>({
 rarity:b.rarity,chance:b.buckets/1_000_000,statMultiplier:V2_SERVER_RARITY_BASE_MULTIPLIER[b.rarity],
}));
const BONUS_RANGES={
 maxHp:[[100,250],[200,400],[300,550]],
 armor:[[80,180],[150,300],[200,400]],
 critRate:[[30,80],[50,150],[80,200]],
 critDamage:[[100,280],[200,450],[300,700]],
 accuracy:[[30,90],[50,150],[80,200]],
 evasion:[[20,70],[40,120],[60,150]],
 haste:[[40,110],[80,200],[120,250]],
 abilityDamage:[[120,330],[240,600],[360,750]],
 healingPower:[[120,330],[240,600],[360,750]],
 ward:[[30,90],[50,150],[80,200]],
 penetration:[[50,130],[100,250],[150,300]],
} as const;
type BonusStat=keyof typeof BONUS_RANGES;
interface EquipmentBonusRoll{readonly stat:BonusStat;readonly basisPoints:number}
const BONUS_POOL=Object.keys(BONUS_RANGES) as BonusStat[];
const rarityScale:Readonly<Record<V2Rarity,number>>={
 common:.85,uncommon:1,rare:1.2,epic:1.35,legendary:1.45,mythic:1.5,
};
function adjustRange(base:readonly [number,number],rarity:V2Rarity):readonly [number,number]{
 const low=Math.max(10,Math.round(base[0]*rarityScale[rarity]/10)*10);
 return [low,Math.max(low+10,Math.round(base[1]*rarityScale[rarity]/10)*10)];
}
function equipmentBonusRange(tier:number,stat:BonusStat,slot:PartyGearSlotV51,rarity:V2Rarity,version:9){
 if(version!==9||!Number.isSafeInteger(tier)||tier<1||tier>5)return undefined;
 const raw=BONUS_RANGES[stat][tier<=2?0:tier<=4?1:2];
 const low=tier===1?Math.max(10,Math.round(raw[0]/20)*10):raw[0];
 const high=tier===1?Math.max(low+10,Math.round(raw[1]/20)*10):raw[1];
 const factor=slot==='ring'||slot==='amulet'?.7:.55;
 const min=Math.max(10,Math.ceil(low*factor/10)*10);
 return adjustRange([min,Math.max(min+10,Math.floor(high*factor/10)*10)],rarity);
}

export const PARTY_EVENT_ROLL_23_RELEASED=false;
export const PARTY_EVENT_ROLL_23_VERSION='party-event-eq2-roll-23-review' as const;
function fail(why:string):never{throw Error('party_event_roll_23_'+why);}
function gate(qaEnabled:boolean){
 if(!qaEnabled||PARTY_EVENT_ROLL_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
}
type Rarity=typeof EQ2_RARITY_ROLLS[number]['rarity'];
type Candidate=ReturnType<typeof previewPartyEventEquipment23>;
type Stats=ReturnType<typeof partyEquipmentBaseStats23>;
export interface PartyExactRollReview23{
 readonly version:typeof PARTY_EVENT_ROLL_23_VERSION;
 readonly sourceKey:string;
 readonly accountId:string;
 readonly recipientCharacterId:string;
 readonly dropIndex:number;
 readonly sourceDigest:string;
 readonly templateKey:string;
 readonly pieceId:string;
 readonly setId:string;
 readonly tier:number;
 readonly profile:Candidate['proposedProfile'];
 readonly rarity:Rarity;
 readonly quality:number;
 readonly baseStats:Stats;
 readonly affixVersion:9;
 readonly affixes:readonly EquipmentBonusRoll[];
 readonly classRestriction:null;
 readonly gemSockets:readonly [];
 readonly snapshotDigest:string;
 readonly wearable:false;
 readonly claimable:false;
 readonly readyForIssuance:false;
}
export interface PartyRollSource23{
 readonly earned:EarnedChestEntitlementV80;
 readonly receipt:FrozenChestReceiptV69;
 readonly dropIndex:number;
 /** Immutable key version chosen by the trusted private worker. */
 readonly entropyKeyVersion:string;
 readonly verifyPersistedSource:(digest:string)=>boolean;
}
function inspectSource(source:Omit<PartyRollSource23,'verifyPersistedSource'>){
 if(!source||source.earned?.family!=='party_event'||
  source.receipt?.tableId!=='party_event_chest'||
  typeof source.entropyKeyVersion!=='string'||!/^[-a-zA-Z0-9_]{1,64}$/.test(source.entropyKeyVersion))
  fail('invalid_source');
 const frozen=planFrozenEarnedChestGearV82(source.receipt,source.dropIndex,source.earned);
 if(!frozen||frozen.item.family!=='party_combat'||frozen.phase!=='unissued_t1_to_t5'||
  !frozen.item.recipientCharacterId)throw Error('party_event_roll_23_missing_supported_gear_hit');
 const item=frozen.item;
 const recipientCharacterId=item.recipientCharacterId!;
 const template=previewPartyEventEquipment23(item.pieceId,item.tier,true);
 if(template.status!=='candidate_stats_only'||template.templateKey!==item.templateKey||
  template.slot!==item.slot||template.setId!==item.setId)fail('template_mismatch');
 const sourceDigest=enemyV2SnapshotDigest({version:PARTY_EVENT_ROLL_23_VERSION,
  receipt:source.receipt,earned:{sourceKey:source.earned.sourceKey,
   accountId:source.earned.accountId,tier:source.earned.tier,proofVersion:source.earned.proofVersion,
   tableId:source.earned.tableId,tableVersion:source.earned.tableVersion,
   frozenLootTable:source.earned.frozenLootTable},dropIndex:source.dropIndex,
  entropyKeyVersion:source.entropyKeyVersion,template});
 return {item,recipientCharacterId,template,sourceDigest};
}
/** Pure source fingerprint, not a grant or an approval. A private worker
 * must independently prove the canonical source before inserting approval. */
export function fingerprintPartyExactRollSource23(source:Omit<PartyRollSource23,'verifyPersistedSource'>,qaEnabled=false){
 gate(qaEnabled);return inspectSource(source).sourceDigest;
}
function prepare(source:PartyRollSource23){
 const inspected=inspectSource(source);
 if(typeof source.verifyPersistedSource!=='function'||source.verifyPersistedSource(inspected.sourceDigest)!==true)
  fail('unverified_frozen_source');
 return inspected;
}
function draw(secret:Uint8Array,digest:string,label:string,max:number):number{
 if(!Number.isSafeInteger(max)||max<1||max>1_000_000)fail('invalid_draw_range');
 const limit=Math.floor(0x100000000/max)*max;
 for(let retry=0;retry<32;retry++){
  const bytes=createHmac('sha256',Buffer.from(secret) as unknown as string)
   .update('veldryn:party-event-eq2:23\0').update(digest).update('\0')
   .update(label).update('\0').update(String(retry)).digest();
  const word=bytes.readUInt32BE(0);
  if(word<limit)return word%max;
 }
 return fail('entropy_unavailable');
}
type PreparedRoll23=Pick<ReturnType<typeof prepare>,'recipientCharacterId'|'template'|'sourceDigest'>&{
 item:Pick<ReturnType<typeof prepare>['item'],'sourceKey'|'accountId'|'dropIndex'|'templateKey'|'pieceId'|'setId'|'tier'>
};
function rollPrepared23({item,recipientCharacterId,template,sourceDigest}:PreparedRoll23,secret:Uint8Array):PartyExactRollReview23{
 if(!(secret instanceof Uint8Array)||secret.byteLength<32||secret.byteLength>512)fail('invalid_private_entropy');
 const rng=(label:string,max:number)=>draw(secret,sourceDigest,label,max);
 const sample=rng('rarity',1_000_000);
 let cutoff=0;
 const rarity=EQ2_RARITY_ROLLS.find(r=>{cutoff+=Math.round(r.chance*1_000_000);return sample<cutoff;});
 if(!rarity)throw Error('party_event_roll_23_invalid_rarity_table');
 // Same nonuniform Q0–100 curve as the existing EQ2 server draft.
 const quality=Math.min(100,Math.floor(Math.pow(rng('quality',1_000_000)/1_000_000,1.25)*101));
 const baseline=partyEquipmentBaseStats23(template.slot,item.tier,template.proposedProfile,quality);
 const baseStats={attack:baseline.attack*rarity.statMultiplier,
  defense:baseline.defense*rarity.statMultiplier,hp:baseline.hp*rarity.statMultiplier};
 if(Object.values(baseStats).some(n=>!Number.isFinite(n)||n<0))fail('invalid_base_stats');
 // V9 armor/accessory policy: T5 or Epic+ gets two unique lines.
 // Exclude unavailable tier/slot combinations, never create invalid rolls.
 const pool=[...BONUS_POOL]
  .filter(stat=>equipmentBonusRange(item.tier,stat,template.slot,rarity.rarity,9)!==undefined);
 const count=item.tier>=5||['epic','legendary','mythic'].includes(rarity.rarity)?2:1;
 if(pool.length<count)fail('insufficient_legal_affix_pool');
 const affixes:EquipmentBonusRoll[]=[];
 for(let i=0;i<count;i++){
  const [stat]=pool.splice(rng('affix-stat-'+i,pool.length),1);
  const range=equipmentBonusRange(item.tier,stat,template.slot,rarity.rarity,9);
  if(!range||range[0]%10||range[1]%10||range[1]<range[0])
   throw Error('party_event_roll_23_invalid_affix_range');
  affixes.push({stat,basisPoints:range[0]+10*rng('affix-value-'+i,(range[1]-range[0])/10+1)});
 }
 const body:Omit<PartyExactRollReview23,'snapshotDigest'>={
  version:PARTY_EVENT_ROLL_23_VERSION,sourceKey:item.sourceKey,accountId:item.accountId,
  recipientCharacterId,dropIndex:item.dropIndex,sourceDigest,templateKey:item.templateKey,
  pieceId:item.pieceId,setId:item.setId,tier:item.tier,profile:template.proposedProfile,
  rarity:rarity.rarity,quality,baseStats,affixVersion:9,affixes,classRestriction:null,
  gemSockets:[],wearable:false,claimable:false,readyForIssuance:false,
 };
 return {...body,snapshotDigest:enemyV2SnapshotDigest(body)};
}
function roll(source:PartyRollSource23,secret:Uint8Array):PartyExactRollReview23{
 const prepared=prepare(source);
 const result=rollPrepared23(prepared,secret);
 if(prepare(source).sourceDigest!==prepared.sourceDigest)fail('frozen_source_modified');
 return result;
}

/** Separate targeted exchange provenance. Never manufacture a chest hit or
 * V80 entitlement for a purchase. The frozen V61 proof and selected piece
 * determine the item; the caller must lock/recheck missing ownership and
 * the weekly limit, and debit V65 in the same transaction as delivery. */
export interface PartyExchangeRollSource23{
 readonly accountId:string;
 readonly proof:PrivatePartyRewardProofV61;
 readonly pieceId:string;
 readonly entropyKeyVersion:string;
 readonly verifyPersistedSource:(digest:string)=>boolean;
}
function inspectExchange23(source:Omit<PartyExchangeRollSource23,'verifyPersistedSource'>):PreparedRoll23{
 const e=deriveVerifiedPartyChestEvidenceV61(source.proof,source.accountId);
 const piece=partyEventGearPieceV51(source.pieceId);
 if(e.accountId!==source.accountId||!piece||piece.family!==e.family||
  e.eligibleGearTier>5||!previewVerifiedPartyChestsV51(e).some(c=>c.kind==='participation')||
  !/^[-a-zA-Z0-9_]{1,64}$/.test(source.entropyKeyVersion))fail('exchange_not_eligible');
 const template=previewPartyEventEquipment23(piece.id,e.eligibleGearTier,true);
 if(template.status!=='candidate_stats_only')fail('exchange_template_unavailable');
 const recipientCharacterId=source.proof.roster.frozenCharacterId;
 const item={sourceKey:'party-event:'+e.eventStartsAtUtcMs+':'+e.accountId+':exchange',
  accountId:e.accountId,dropIndex:0,templateKey:template.templateKey,pieceId:piece.id,setId:piece.setId,tier:e.eligibleGearTier};
 const sourceDigest=enemyV2SnapshotDigest({version:'party-event-exchange-roll-23-review',item,
  recipientCharacterId,proof:source.proof,entropyKeyVersion:source.entropyKeyVersion,template,cost:60});
 return {item,recipientCharacterId,template,sourceDigest};
}
export function fingerprintPartyExchangeRoll23(source:Omit<PartyExchangeRollSource23,'verifyPersistedSource'>,qaEnabled=false){
 gate(qaEnabled);return inspectExchange23(source).sourceDigest;
}
export function reviewPartyExchangeRoll23(source:PartyExchangeRollSource23,secret:Uint8Array,qaEnabled=false){
 gate(qaEnabled);
 const prepared=inspectExchange23(source);
 if(typeof source.verifyPersistedSource!=='function'||source.verifyPersistedSource(prepared.sourceDigest)!==true)
  fail('unverified_exchange_source');
 const result=rollPrepared23(prepared,secret);
 if(inspectExchange23(source).sourceDigest!==prepared.sourceDigest)fail('exchange_source_modified');
 return result;
}
export function reviewPartyExactRoll23(source:PartyRollSource23,secret:Uint8Array,qaEnabled=false){
 gate(qaEnabled);return roll(source,secret);
}
/** Exact deterministic verification requires the original pinned secret.
 * Never reinterpret old roll receipts using a newer policy/key. */
export function verifyPartyExactRoll23(source:PartyRollSource23,secret:Uint8Array,
 existing:PartyExactRollReview23,qaEnabled=false):boolean{
 gate(qaEnabled);
 if(!existing||existing.version!==PARTY_EVENT_ROLL_23_VERSION)return false;
 return enemyV2SnapshotDigest(existing)===enemyV2SnapshotDigest(roll(source,secret));
}
