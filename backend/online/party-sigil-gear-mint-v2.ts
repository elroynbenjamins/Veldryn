import {createHmac} from 'node:crypto';
import {partyEventPiecesOfTier} from '../../apps/mobile/src/content/party-event-equipment';
import {PARTY_EVENT_GEAR_MINT_VERSION,partyEventPreferredAffixV1} from '../../apps/mobile/src/content/party-event-gear-affix-v1';
import {draftCraftedGearInstance} from '../../apps/mobile/src/core/crafted-gear-instances';
import {normalizeEquipmentBonuses} from '../../apps/mobile/src/core/equipment-bonus-rolls';
import {normalizeWeaponBonuses} from '../../apps/mobile/src/core/weapon-bonus-rolls';
import type {CraftedGearInstance} from '../../apps/mobile/src/core/types';
import type {PartySigilGearTier} from '../src/server/party/party-sigil-shop-v1';

export const partySigilGearSecretValidV2=(secret:unknown):secret is string=>typeof secret==='string'&&/^[0-9a-f]{64}$/i.test(secret);
const id=/^[a-zA-Z0-9_-]{8,128}$/;
/** Server-private domain-separated unit rolls. A client cannot infer an item's
 * rarity, quality, first/second affix, or pool index from their chosen request
 * ID. One request remains deterministic across retries, even before commit.
 * Keep the secret stable until all pending requests have resolved. */
function unit(secret:string,domain:string):number{
 return createHmac('sha256',Uint8Array.from(secret.match(/.{2}/g)!,(byte)=>parseInt(byte,16))).update(domain).digest().readUIntBE(0,6)/281474976710656;
}
export function mintPartySigilGearV2(input:{accountId:string;ownerCharacterId:string;offerId:string;requestId:string;tier:PartySigilGearTier;secret:string}):{itemRoll:number;copy:CraftedGearInstance}{
 const {accountId,ownerCharacterId,offerId,requestId,tier,secret}=input;
 if(!partySigilGearSecretValidV2(secret)||!id.test(requestId)||!accountId||!ownerCharacterId||offerId!==`psigil_gear_chest_t${tier}`)throw Error('party_sigil_gear_mint_invalid');
 const pieces=partyEventPiecesOfTier(tier).map(p=>p.id).sort(),domain=`${PARTY_EVENT_GEAR_MINT_VERSION}:${accountId.toLowerCase()}:${offerId}:${requestId}`;
 if(!pieces.length)throw Error('party_sigil_gear_pool_empty');
 const itemRoll=unit(secret,domain+':item'),itemId=pieces[Math.min(pieces.length-1,Math.floor(itemRoll*pieces.length))],preferred=partyEventPreferredAffixV1(itemId);
 if(!preferred)throw Error('party_sigil_gear_missing_affix');
 const jobId=`party-chest:${accountId.toLowerCase()}:${requestId}`;
 // Same Forge rarity, quality, stat variance, existing roll count and v11
 // ranges. The chosen thematic stat replaces only slot one; no additional roll.
 const mintEntropy=createHmac('sha256',Uint8Array.from(secret.match(/.{2}/g)!,(byte)=>parseInt(byte,16))).update(domain+':craft-job').digest('hex');
 const original=draftCraftedGearInstance({itemId,ownerCharacterId,jobId:mintEntropy,createdAtMs:0,roll:unit(secret,domain+':mint'),preferredBonusStat:preferred});
 const valid=original.weaponBonuses?normalizeWeaponBonuses(itemId,original.rarity,original.weaponBonuses,original.weaponBonusRollVersion):normalizeEquipmentBonuses(itemId,original.rarity,original.equipmentBonuses,original.equipmentBonusRollVersion);
 if(!valid?.length||valid[0].stat!==preferred)throw Error('party_sigil_gear_invalid_affix');
 const copy:CraftedGearInstance={...original,id:`gear:party:${accountId.toLowerCase()}:${requestId}`,acquireSource:'party_event_chest',sourceReceiptKey:jobId,partyGearMintVersion:PARTY_EVENT_GEAR_MINT_VERSION};
 return {itemRoll,copy};
}
