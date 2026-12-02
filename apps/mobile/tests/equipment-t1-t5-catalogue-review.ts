import assert from 'node:assert/strict';
import {EQUIPMENT_V2_ALL_CRAFTABLE_PIECES} from '../src/content/equipment-v2-recipes';
import {EQUIPMENT_V2_T5_REVIEW_ITEMS,equipmentT5ReviewAudit,EQUIPMENT_V2_T5_REVIEW_SOURCE} from '../src/content/equipment-v2-t5-review';
import {
 EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS,defaultEquipmentCatalogueFiltersV2 as defaults,
 equipmentCatalogueItemsV2 as browse,equipmentCatalogueSummaryV2 as summary,equipmentCatalogueTiersV2 as tiers,
} from '../src/core/equipment-catalogue-v2-review';

const audit=equipmentT5ReviewAudit();
assert.equal(audit.itemCount,125);
assert.equal(audit.uniqueIds,true);
assert.deepEqual(audit.tiers,[5]);
assert.equal(audit.releaseActivation,false);
assert.equal(EQUIPMENT_V2_T5_REVIEW_SOURCE.canMint,false);
assert.equal(EQUIPMENT_V2_T5_REVIEW_SOURCE.canCraft,false);
assert.equal(EQUIPMENT_V2_T5_REVIEW_SOURCE.canDrop,false);
assert.equal(EQUIPMENT_V2_T5_REVIEW_SOURCE.canEquip,false);
assert.equal(EQUIPMENT_V2_T5_REVIEW_SOURCE.canTrade,false);

assert.equal(EQUIPMENT_V2_T5_REVIEW_ITEMS.filter(row=>row.acquisition==='dungeon_drop_candidate').length,29);
assert.equal(EQUIPMENT_V2_T5_REVIEW_ITEMS.filter(row=>row.acquisition==='rare_blueprint_craft_candidate').length,20);
assert.equal(EQUIPMENT_V2_T5_REVIEW_ITEMS.filter(row=>row.acquisition==='craft_candidate').length,76);
assert.equal(new Set(EQUIPMENT_V2_T5_REVIEW_ITEMS.map(row=>row.id)).size,125);

assert.equal(EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS.length,EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.length+125);
assert.deepEqual(tiers(),[1,2,3,4,5]);
assert.equal(summary().t5Review,125);
assert.equal(summary().releaseApproved,false);
assert.ok(EQUIPMENT_V2_CATALOGUE_REVIEW_ROWS.every(row=>!row.mayCraft&&!row.mayDrop&&!row.mayEquip&&!row.mayTrade&&!row.releaseApproved));

const t5=browse({...defaults,tier:5});
assert.equal(t5.length,125);
assert.ok(t5.every(row=>row.tier===5));

const drops=browse({...defaults,tier:5,source:'drop'});
assert.equal(drops.length,29);
assert.ok(drops.every(row=>row.source==='t5_dungeon_drop_candidate'));

const crafts=browse({...defaults,tier:5,source:'craft'});
assert.equal(crafts.length,96);
assert.ok(crafts.every(row=>row.source!=='t5_dungeon_drop_candidate'));

const tank=browse({...defaults,tier:5,role:'tank'});
assert.ok(tank.length>0&&tank.every(row=>row.role==='tank'||row.role==='all'));

const ironwarden=browse({...defaults,tier:5,classScope:'IRONWARDEN'});
assert.ok(ironwarden.length>0);
assert.ok(ironwarden.every(row=>!row.classRestriction||row.classRestriction==='IRONWARDEN'));
assert.ok(ironwarden.some(row=>row.id==='EQ2_WEAPON_T5_IRONWARDEN'));
assert.ok(!ironwarden.some(row=>row.id==='EQ2_WEAPON_T5_WAYFINDER'));

const weapons=browse({...defaults,tier:5,slot:'weapon'});
assert.ok(weapons.length>=9&&weapons.every(row=>row.slot==='weapon'));
const setPieces=browse({...defaults,tier:5,membership:'set'});
const standalone=browse({...defaults,tier:5,membership:'standalone'});
assert.equal(setPieces.length+standalone.length,125);
assert.ok(setPieces.every(row=>row.setId));
assert.ok(standalone.every(row=>!row.setId));

assert.equal(browse({...defaults,tier:5,search:'Frostmarch Citadel'}).length,6);
assert.equal(browse({...defaults,tier:5,search:'__not_real__'}).length,0);

console.log('PASS Equipment 2.0 T1-T5 review catalogue: 125 source-pinned T5 identities remain non-authorizing and filterable alongside T1-T4 craft previews');
