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
import {previewPartyEventEquipment23} from './weekly-party-equipment-templates-v66';
import {EQ2_RARITY_ROLLS} from '../../../../apps/mobile/src/core/crafted-gear-rarity';
import {equipmentBonusRange,type EquipmentBonusRoll} from '../../../../apps/mobile/src/core/equipment-bonus-rolls';
import {ABILITY_POWER_BONUS_STATS} from '../../../../apps/mobile/src/core/weapon-bonus-rolls';
import {workshopStatsV2} from '../../../../apps/mobile/src/core/equipment-v2-base-stats';

export const PARTY_EVENT_ROLL_23_RELEASED=false;
export const PARTY_EVENT_ROLL_23_VERSION='party-event-eq2-roll-23-review' as const;
const fail=(why:string):never=>{throw Error('party_event_roll_23_'+why);};
function gate(qaEnabled:boolean){
 if(!qaEnabled||PARTY_EVENT_ROLL_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
}
type Rarity=typeof EQ2_RARITY_ROLLS[number]['rarity'];
type Candidate=ReturnType<typeof previewPartyEventEquipment23>;
type Stats=ReturnType<typeof workshopStatsV2>;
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
function prepare(source:PartyRollSource23){
 if(!source||source.earned?.family!=='party_event'||
  source.receipt?.tableId!=='party_event_chest'||
  typeof source.verifyPersistedSource!=='function'||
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
 if(source.verifyPersistedSource(sourceDigest)!==true)fail('unverified_frozen_source');
 return {item,recipientCharacterId,template,sourceDigest};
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
function roll(source:PartyRollSource23,secret:Uint8Array):PartyExactRollReview23{
 if(!(secret instanceof Uint8Array)||secret.byteLength<32||secret.byteLength>512)fail('invalid_private_entropy');
 const {item,recipientCharacterId,template,sourceDigest}=prepare(source);
 const rng=(label:string,max:number)=>draw(secret,sourceDigest,label,max);
 const sample=rng('rarity',1_000_000);
 let cutoff=0;
 const rarity=EQ2_RARITY_ROLLS.find(r=>{cutoff+=Math.round(r.chance*1_000_000);return sample<cutoff;});
 if(!rarity)throw Error('party_event_roll_23_invalid_rarity_table');
 // Same nonuniform Q0–100 curve as the existing EQ2 server draft.
 const quality=Math.min(100,Math.floor(Math.pow(rng('quality',1_000_000)/1_000_000,1.25)*101));
 const baseline=workshopStatsV2({id:item.pieceId,tier:item.tier,slot:template.slot,
  profile:template.proposedProfile},quality);
 const baseStats={attack:baseline.attack*rarity.statMultiplier,
  defense:baseline.defense*rarity.statMultiplier,hp:baseline.hp*rarity.statMultiplier};
 if(Object.values(baseStats).some(n=>!Number.isFinite(n)||n<0))fail('invalid_base_stats');
 // V9 armor/accessory policy: T5 or Epic+ gets two unique lines.
 // Exclude unavailable tier/slot combinations, never create invalid rolls.
 const pool=[...new Set([...ABILITY_POWER_BONUS_STATS,'ward','penetration'] as const)]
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
 // Detect a source callback changing the trusted records while we roll.
 if(prepare(source).sourceDigest!==sourceDigest)fail('frozen_source_modified');
 return {...body,snapshotDigest:enemyV2SnapshotDigest(body)};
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
