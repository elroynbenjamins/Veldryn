import {COSMETIC_STORE_SETS} from '../src/content/cosmetic-set-store';
import {WAVE2_SETS} from '../src/core/profile-cosmetic-wave2';
import {PROFILE_EFFECTS} from '../src/core/profile-effects';
import {DELETED_PROFILE_COSMETIC_SET_IDS,isDeletedProfileCosmeticId} from '../src/core/deleted-profile-cosmetics';
import {
 PROFILE_COSMETIC_FORBIDDEN_COMMERCE_IDS,PROFILE_COSMETIC_GRANTS,
 applyProfileCosmeticGrant,assertProfileCosmeticGrantDefinition,profileCosmeticGrantDefinition,
} from '../../../backend/src/shared/profile-cosmetic-commerce';

function fail(message:string):never{throw new Error(message)}
function ok(value:unknown,message:string){if(!value)fail(message)}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)fail(message+': expected '+String(expected)+', got '+String(actual))}
function throws(fn:()=>unknown,message:string){let did=false;try{fn()}catch{did=true}ok(did,message)}

// The ten released sets are sold whole. COSMETIC_STORE_SETS is the catalogue the Store screen
// actually renders, so the drift check is pinned to it rather than to the superseded
// three-entry PROFILE_COSMETIC_STORE_PRODUCTS, which no screen reads any more.
equal(PROFILE_COSMETIC_GRANTS.length,10,'server grant contract has exactly ten set-only SKUs');
equal(new Set(PROFILE_COSMETIC_GRANTS.map(row=>row.sku)).size,PROFILE_COSMETIC_GRANTS.length,'server set SKUs are unique');
equal(new Set(COSMETIC_STORE_SETS.map(row=>row.sku)).size,COSMETIC_STORE_SETS.length,'mobile set SKUs are unique');
equal([...PROFILE_COSMETIC_GRANTS].map(row=>row.sku).sort().join('|'),[...COSMETIC_STORE_SETS].map(row=>row.sku).sort().join('|'),'mobile and server set SKU lists cannot drift');

const fallbackIds=new Set(PROFILE_EFFECTS.map(row=>row.fallbackBorderId).filter(Boolean));
equal(new Set(PROFILE_COSMETIC_FORBIDDEN_COMMERCE_IDS).size,4,'all four fallback reward identities are deny-listed');
for(const id of fallbackIds)ok(PROFILE_COSMETIC_FORBIDDEN_COMMERCE_IDS.includes(id as never),'every visual fallback reward id is explicitly commerce-forbidden');
for(const row of PROFILE_COSMETIC_GRANTS){
 const checked=assertProfileCosmeticGrantDefinition(row.sku);
 equal(checked,row,row.sku+' resolves to its canonical server definition');
 equal(row.kind,'set',row.sku+' is a set-only commerce product');
 ok(row.grants.every(grant=>!fallbackIds.has(grant.id as never)),row.sku+' never grants a reward fallback id');
 const mobile=COSMETIC_STORE_SETS.find(product=>product.sku===row.sku)!;
 equal(row.grants.find(g=>g.kind==='border')?.id,mobile.borderId,row.sku+' set border matches mobile catalog');
 equal(row.grants.find(g=>g.kind==='effect')?.id,mobile.effectId,row.sku+' set effect matches mobile catalog');
 equal(row.grants.find(g=>g.kind==='background')?.id,mobile.backgroundId,row.sku+' set background matches mobile catalog');
 equal(row.grants.filter(g=>g.kind==='icon').map(g=>g.id).join('|'),mobile.portraitIds.join('|'),row.sku+' portrait grants match mobile catalog');
}
for(const retired of [
 'profile_cosmetic_frostbound_border_v1','profile_cosmetic_frostbound_effect_v1','profile_cosmetic_frostbound_bundle_v1',
]){
 throws(()=>assertProfileCosmeticGrantDefinition(retired),retired+' is not a sellable SKU');
}
throws(()=>assertProfileCosmeticGrantDefinition('dungeon:frostmarch:frostbound-chime'),'exclusive reward identity is not accepted as a SKU');
throws(()=>assertProfileCosmeticGrantDefinition('unknown'),'unknown cosmetic SKU fails closed');
for(const id of DELETED_PROFILE_COSMETIC_SET_IDS){
 const sku='profile_cosmetic_'+id+'_set_v1';
 throws(()=>assertProfileCosmeticGrantDefinition(sku),'deleted set SKU can no longer be granted: '+sku);
 throws(()=>applyProfileCosmeticGrant({},sku),'deleted set SKU grants nothing: '+sku);
}
ok(!PROFILE_COSMETIC_GRANTS.some(row=>row.grants.some(grant=>isDeletedProfileCosmeticId(grant.id))),'no SKU grants a deleted cosmetic id');
// Wave 2 sets became sellable when all ten sets were wired to Google Play, so they now resolve
// as whole-set products. They are still never sold piecemeal, and still never reach a deleted id.
for(const set of WAVE2_SETS){
 const sku='profile_cosmetic_'+set.id.replace(/-/g,'_')+'_set_v1';
 equal(assertProfileCosmeticGrantDefinition(sku).kind,'set',set.id+' is sold only as a complete set');
 for(const piece of [set.borderId,set.effectId,...set.iconIds]){
  throws(()=>assertProfileCosmeticGrantDefinition(piece),set.id+' piece '+piece+' is not separately sellable');
 }
}

const setSku='profile_cosmetic_frostbound_set_v1';
let first=applyProfileCosmeticGrant({},setSku);
equal(first.added.length,6,'first set grant adds six independently equipable contents');
ok(first.state.unlockedProfileBackgroundIds?.includes('cosmetic:frostbound:scene'),'set grants product scene');
ok(first.state.unlockedNameStyleIds?.includes('cosmetic:frostbound:name'),'set grants product name style');
ok(first.state.unlockedProfileBorderIds?.includes('cosmetic:frostbound:chime-frame'),'set grants product border');
ok(first.state.unlockedProfileEffectIds?.includes('effect_frostbound_winter_veil'),'set grants product effect');
ok(first.state.unlockedProfileIconIds?.includes('cosmetic:frostbound:portrait-oracle'),'set grants female portrait');
ok(first.state.unlockedProfileIconIds?.includes('cosmetic:frostbound:portrait-warden'),'set grants male portrait');
ok(!first.state.unlockedProfileBorderIds?.includes('dungeon:frostmarch:frostbound-chime'),'set never grants exclusive dungeon fallback');
const second=applyProfileCosmeticGrant(first.state,setSku);
equal(second.added.length,0,'replaying the same set is idempotent');
ok(second.alreadyOwned,'idempotent replay is reported as already owned');
equal(second.state.unlockedProfileBorderIds?.length,1,'idempotent replay does not duplicate border ownership');
equal(second.state.unlockedProfileEffectIds?.length,1,'idempotent replay does not duplicate effect ownership');
equal(second.state.unlockedProfileIconIds?.length,2,'idempotent replay does not duplicate portrait ownership');
const partial=applyProfileCosmeticGrant({unlockedProfileBorderIds:['cosmetic:frostbound:chime-frame'],unlockedProfileEffectIds:['effect_frostbound_winter_veil'],unlockedProfileIconIds:['cosmetic:frostbound:portrait-oracle'],unlockedProfileBackgroundIds:['cosmetic:frostbound:scene'],unlockedNameStyleIds:['cosmetic:frostbound:name']},setSku);
equal(partial.added.length,1,'set grant fills only a missing portrait after partial legacy/ops ownership');
equal(partial.added[0].id,'cosmetic:frostbound:portrait-warden','partial ownership receives only the missing male portrait');

ok(profileCosmeticGrantDefinition('profile_cosmetic_frostbound_set_v1')?.kind==='set','set SKU resolves');
ok(profileCosmeticGrantDefinition('profile_cosmetic_gloamward_set_v1')===undefined,'deleted Gloamward set SKU no longer resolves');
throws(()=>assertProfileCosmeticGrantDefinition('profile_cosmetic_gloamward_set_v1'),'deleted Gloamward set SKU cannot be granted');
ok(profileCosmeticGrantDefinition('not-real')===undefined,'unknown lookup does not invent a grant');
console.log('PASS: profile cosmetic commerce is ten set-only SKUs, exact, idempotent and exclusive-reward safe');
