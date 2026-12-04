/** Disabled boss-specific adapter for already authorized ordinary grants.
 * No public entry point, no loot roll, no settlement authority. This must run
 * inside the existing pinned reward transaction after verified boss eligibility.
 * Keep the legacy inventory and starter-fixture credit routes out of this path.
 */
import type {CombatV2RewardWriters} from './solo-reward-transactional-store';
import {isCoreCombatMaterial} from '../../equipment/equipment-crafting-v2-core-combat-materials';
import {applySaveCombatMaterialGrantQA} from '../../equipment/equipment-crafting-v2-core-combat-material-save-sql';
export const WEEKLY_BOSS_MATERIAL_CUSTODY_RELEASED=false as const;
export type WeeklyBossMaterialScope='FALLEN_KNIGHT'|'BOSS_002'|'BOSS_003';
const ordinary={
 FALLEN_KNIGHT:['WOLF_PELT','IRONWOOD_FANG'],
 BOSS_002:['EQ2_GLASSBOUND_PLATE','EQ2_MIRAGE_ESSENCE'],
 BOSS_003:['EQ2_FROSTCLOTH','EQ2_RIMEWOLF_HIDE'],
} as const;
const rare={
 FALLEN_KNIGHT:['RUNEBOUND_CORE'],
 BOSS_002:['ASTRAL_SCRIPT'],
 BOSS_003:['EQ2_FROSTBOUND_INSIGNIA','EQ2_RIME_FANG'],
} as const;
export function weeklyBossMaterialRoute(bossId:WeeklyBossMaterialScope,resourceId:string){
 if(!Object.prototype.hasOwnProperty.call(ordinary,bossId))throw Error('weekly_boss_unknown_scope');
 const normal:readonly string[]=ordinary[bossId],rareIds:readonly string[]=rare[bossId];
 if(!normal.includes(resourceId)&&!rareIds.includes(resourceId))return 'wrong_boss' as const;
 if(resourceId==='RUNEBOUND_CORE'||!isCoreCombatMaterial(resourceId))return 'blocked_unregistered' as const;
 return 'saved_eq2_only' as const;
}
type SavedSink=typeof applySaveCombatMaterialGrantQA;
/** Explicit QA adapter; identity of boss is fixed by trusted reservation, not
 * a grant or client argument. Existing nonmaterial and Inbox writers are
 * delegated; every material must go through the sole saved EQ2 sink.
 * This is not compatible with canonicalMixedReviewOnly mode which bypasses
 * injected writers: the integrating owner must select the correct mode.
 */
export function weeklyBossSavedMaterialWritersQA(
 bossId:WeeklyBossMaterialScope,ordinaryWriters:CombatV2RewardWriters,
 allowDisposableQa=false,savedSink:SavedSink=applySaveCombatMaterialGrantQA,
):CombatV2RewardWriters{
 if(!allowDisposableQa||!Object.prototype.hasOwnProperty.call(ordinary,bossId))throw Error('weekly_boss_custody_disabled');
 return {
  async applyGrant(tx,scope,grant){
   if(grant.kind!=='material'){
    if(!((grant.kind==='gold'&&grant.resourceId==='gold')||(grant.kind==='skill_xp'&&grant.resourceId==='class_combat')))throw Error('weekly_boss_unsupported_grant');
    return ordinaryWriters.applyGrant(tx,scope,grant);
   }
   const route=weeklyBossMaterialRoute(bossId,grant.resourceId);
   if(route!=='saved_eq2_only')throw Error('weekly_boss_material_'+route);
   if(grant.amount!==1)throw Error('weekly_boss_material_invalid_amount');
   const adapter={async query<Row>(sql:string,params?:unknown[]){const result=await tx.query<Row>(sql,params);return {rows:[...result.rows]};}};
   return savedSink(adapter,scope,{...grant,kind:'material'});
  },
  appendInbox(tx,scope,receipt){return ordinaryWriters.appendInbox(tx,scope,receipt);},
 };
}
