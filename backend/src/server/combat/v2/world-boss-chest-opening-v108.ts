/**
 * Hidden World Boss V108 — server-side chest entropy and opening.
 *
 * Earning a damage chest and opening any World Boss chest both draw from
 * secret-keyed, per-source HMAC entropy (the V67 chest engine and a
 * separate equipment-roll stream), so a result is fixed the moment its source exists and can be
 * replayed but never re-rolled. Loot follows the V96 policy: one universal
 * table per boss, guaranteed resources, a 10% chance of one gathering-only
 * equipment piece that prefers slots the account does not own yet.
 *
 * Nothing is granted here: the receipt is what a future transaction commits.
 */
import {defineChestLootTableV67,deriveChestGroupRollsV67,resolveChestLootV67} from '../../loot/chest-loot-engine-v67';
import {createHmac} from 'node:crypto';
import {rollWorldBossGatheringSlotV96,worldBossChestLootTableV96} from '../world-boss-chest-policy-v96';
import {WORLD_BOSS_GATHERING_SLOTS,worldBossGatheringPiecesV64,type GatheringGearSlotV64} from '../world-boss-gathering-loot-v64';
import {WORLD_BOSS_CHESTS_V108,type WorldBossChestKindV108,type WorldBossChestRollV108,type WorldBossIdV108} from './world-boss-season-v108';

export const WORLD_BOSS_CHEST_OPENING_V108_LIVE=false as const;
export const WORLD_BOSS_CHEST_ENTROPY_VERSION_V108='wb108' as const;
const key=(sourceKey:string)=>sourceKey.toLowerCase();

/** The injected roll the season runtime uses to decide whether a damage slice earns a chest. */
export function worldBossDamageChestRollV108(secret:Uint8Array):WorldBossChestRollV108{
 const table=defineChestLootTableV67({tableId:'world_boss_damage_chest_earning',version:'wb108_damage',guarantees:[],
  groups:[{id:'chest',type:'material',chanceBps:WORLD_BOSS_CHESTS_V108.damageChestChanceBps,duplicatePolicy:'allow_duplicates',
   entries:[{id:'personal_damage_chest',weight:1}]}]});
 return sourceKey=>deriveChestGroupRollsV67({table,sourceKey:key(sourceKey),secret,ownedDropIds:[]})[0].hitRoll;
}
/** Per-source equipment roll stream, in its own HMAC domain; rejection sampling avoids modulo bias. */
function gearEntropy(secret:Uint8Array,sourceKey:string){
 let draw=0;
 return (max:number)=>{
  if(!Number.isSafeInteger(max)||max<1||max>1_000_000)throw Error('world_boss_v108_invalid_range');
  const bound=Math.floor(0x100000000/max)*max,ordinal=draw++;
  for(let retry=0;retry<64;retry++){
   const word=createHmac('sha256',Buffer.from(secret) as unknown as string)
    .update('veldryn:world-boss:chest-gear:'+WORLD_BOSS_CHEST_ENTROPY_VERSION_V108+'\0').update(sourceKey)
    .update('\0').update(String(ordinal)).update('\0').update(String(retry)).digest().readUInt32BE(0);
   if(word<bound)return word%max;
  }
  throw Error('world_boss_v108_entropy_exhausted');
 };
}
const RESOURCE_NAMES:Readonly<Record<string,string>>={gold:'Gold',companion_essence:'Companion Essence',gem_dust:'Gem Dust',
 tempering_dust:'Tempering Dust',IRONWOOD_LOG:'Ironwood Log',SUNSTONE_ORE:'Sunstone Ore',ICEFIN:'Icefin'};
export interface WorldBossChestReceiptV108{
 readonly sourceKey:string;readonly bossId:WorldBossIdV108;readonly kind:WorldBossChestKindV108;
 readonly tableVersion:string;
 readonly resources:readonly {itemId:string;name:string;quantity:number}[];
 readonly gear:null|(ReturnType<typeof rollWorldBossGatheringSlotV96>&{readonly instanceId:string;readonly name:string});
 readonly granted:false;
}
/**
 * Resolve one earned chest. `ownedSlots` are the gathering slots of this
 * boss's set the account already owns; a hit prefers a missing slot.
 */
export function openWorldBossChestV108(input:{secret:Uint8Array;sourceKey:string;bossId:WorldBossIdV108;
 kind:WorldBossChestKindV108;ownedSlots:readonly GatheringGearSlotV64[]}):WorldBossChestReceiptV108{
 const {secret,bossId,kind}=input;
 if(!Array.isArray(input.ownedSlots)||input.ownedSlots.some(s=>!WORLD_BOSS_GATHERING_SLOTS.includes(s)))
  throw Error('world_boss_v108_invalid_owned_slots');
 const sourceKey=key(input.sourceKey);
 const table=worldBossChestLootTableV96(bossId,kind);
 const owned=[...new Set(input.ownedSlots)];
 const loot=resolveChestLootV67(table,{rolls:deriveChestGroupRollsV67({table,sourceKey,secret,ownedDropIds:owned}),ownedDropIds:owned});
 const resources=loot.guarantees.map(g=>({itemId:g.id,name:RESOURCE_NAMES[g.id]??g.id,quantity:g.quantity}));
 const slot=loot.groups[0]?.entryId??null;
 if(slot===null)return {sourceKey,bossId,kind,tableVersion:table.version,resources,gear:null,granted:false};
 const piece=worldBossGatheringPiecesV64(bossId).find(p=>p.slot===slot);
 if(!piece)throw Error('world_boss_v108_invalid_piece');
 const roll=rollWorldBossGatheringSlotV96(bossId,piece.slot,gearEntropy(secret,sourceKey));
 return {sourceKey,bossId,kind,tableVersion:table.version,resources,
  gear:{...roll,instanceId:'wbgear:'+sourceKey,name:piece.name},granted:false};
}
