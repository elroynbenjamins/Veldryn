/** Private proposed material reward pools for discovered elite victories.
 * Uses existing canonical material identities; not a new material registry.
 * Caller must load a committed verified victory and pinned secret from the
 * real encounter store, then persist outcome once, including no-drop.
 * No live reward grant or exclusive item identity is introduced here. */
import {createHmac} from 'node:crypto';
import {SCOUTING_ELITES} from './scouting-elite-review';
import {isCoreCombatMaterial,type CoreCombatMaterialId} from '../equipment/equipment-crafting-v2-core-combat-materials';
export const SCOUT_ELITE_MATERIALS_RELEASED=false as const;
export const SCOUT_ELITE_MATERIAL_POLICY='scout-elite-material-v1' as const;
type Pool={eliteId:string;itemId:CoreCombatMaterialId;chanceBps:number;quantity:1};
export const SCOUT_ELITE_MATERIAL_POOLS:readonly Readonly<Pool>[]=Object.freeze(([
 {eliteId:'SCOUT_ELITE_IRONWOOD',itemId:'IRONWOOD_FANG',chanceBps:1000,quantity:1},
 {eliteId:'SCOUT_ELITE_MINES',itemId:'WISP_DUST',chanceBps:800,quantity:1},
 {eliteId:'SCOUT_ELITE_SUNSPINE',itemId:'SCORPION_VENOM',chanceBps:700,quantity:1},
 {eliteId:'SCOUT_ELITE_MIRAGE',itemId:'EQ2_MIRAGE_ESSENCE',chanceBps:600,quantity:1},
 {eliteId:'SCOUT_ELITE_WHITEPINE',itemId:'EQ2_NEEDLEFANG_PELT',chanceBps:500,quantity:1},
 {eliteId:'SCOUT_ELITE_WYRMSPINE',itemId:'EQ2_FROSTBOUND_INSIGNIA',chanceBps:400,quantity:1},
] satisfies Pool[]).map(x=>Object.freeze(x)));
if(SCOUTING_ELITES.length!==SCOUT_ELITE_MATERIAL_POOLS.length||SCOUTING_ELITES.some(e=>SCOUT_ELITE_MATERIAL_POOLS.filter(p=>p.eliteId===e.id).length!==1)||SCOUT_ELITE_MATERIAL_POOLS.some(p=>!isCoreCombatMaterial(p.itemId)))throw Error('scout_elite_material_catalogue_drift');
export type FrozenEliteVictory={accountId:string;characterId:string;encounterId:string;eliteId:string;committed:boolean;victory:boolean;policyVersion:typeof SCOUT_ELITE_MATERIAL_POLICY};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
export function decideScoutEliteMaterialReview(v:FrozenEliteVictory,serverKey:string){
 const pool=SCOUT_ELITE_MATERIAL_POOLS.find(p=>p.eliteId===v.eliteId);
 if(!pool||!id(v.accountId)||!id(v.characterId)||!id(v.encounterId)||v.committed!==true||typeof v.victory!=='boolean'||v.policyVersion!==SCOUT_ELITE_MATERIAL_POLICY||typeof serverKey!=='string'||serverKey.length<32)throw Error('invalid_scout_elite_victory');
 if(!v.victory)return {material:null,released:SCOUT_ELITE_MATERIALS_RELEASED};
 const draw=createHmac('sha256',serverKey).update(JSON.stringify([v.policyVersion,v.accountId,v.characterId,v.encounterId,v.eliteId])).digest().readUInt32BE(0);
 return {material:draw<Math.floor(pool.chanceBps*0x100000000/10000)?{itemId:pool.itemId,quantity:pool.quantity}:null,released:SCOUT_ELITE_MATERIALS_RELEASED};
}
