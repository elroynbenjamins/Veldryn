import {MOBILE_GEM_FAMILIES_V1,mobileGemItemIdV1,mobileRawGemItemIdV1,type MobileGemGradeV1} from '../src/content/gems-v1';
import {GEM_ARTWORK_CELL_BY_KEY_V1,gemArtworkCellV1,gemVisualIdentityV1,hasGemArtworkV1,hasRawGemArtworkV1} from '../src/theme/gem-assets';

import {GEM_FAMILIES_V2,V1_TO_V2_GEM_CONVERSION,gemItemIdV2,rawGemItemIdV2,nativeGemStatDisplayV2} from '../src/content/gems-v2';
import {gemDisplayIdentityV2,hasGemArtworkV2} from '../src/theme/gem-assets-v2';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}

ok(MOBILE_GEM_FAMILIES_V1.length===32,'Gem art coverage should track all 32 canonical gem families');
ok(Object.keys(GEM_ARTWORK_CELL_BY_KEY_V1).length===35,'Atlas should contain 32 gem families plus Dust and two Catalysts');

for(const family of MOBILE_GEM_FAMILIES_V1){
  for(const grade of [1,2,3,4,5] as MobileGemGradeV1[]){
    const itemId=mobileGemItemIdV1(family.familyId,grade);
    ok(hasGemArtworkV1(itemId),`Missing gem art for ${itemId}`);
    const identity=gemVisualIdentityV1(itemId);
    ok(identity?.grade===grade&&!identity.raw&&identity.familyId===family.familyId,`Refined grade identity incorrect: ${itemId}`);
    const rawId=mobileRawGemItemIdV1(family.familyId,grade),rawIdentity=gemVisualIdentityV1(rawId);
    ok(hasRawGemArtworkV1(rawId)&&rawIdentity?.raw===true&&rawIdentity.grade===grade&&rawIdentity.artworkId===itemId,`Raw gem must keep its own family artwork and grade: ${rawId}`);
    const cell=gemArtworkCellV1(itemId)!;
    ok(cell.column>=0&&cell.column<6&&cell.row>=0&&cell.row<6,`Invalid atlas cell for ${itemId}`);
  }
}
for(const itemId of ['GEM_DUST','REGIONAL_CATALYST','RADIANT_CATALYST']){
  ok(hasGemArtworkV1(itemId),`Missing progression-material art for ${itemId}`);
}
ok(!hasGemArtworkV1('NOT_A_GEM'),'Unknown items should not claim gem artwork');
ok(!gemVisualIdentityV1('raw_gem:unknown:g3'),'Unknown raw gem should not be presented as a known family');
const uniqueFamilyCells=new Set(MOBILE_GEM_FAMILIES_V1.map(family=>{
  const cell=gemArtworkCellV1(mobileGemItemIdV1(family.familyId,1))!;
  return cell.column+':'+cell.row;
}));
ok(uniqueFamilyCells.size===32,'Each raw gem family should use an independently identifiable atlas icon');

console.log('gem artwork v1 tests passed');

// Art aliases are presentation-only. Every old ID remains separately identifiable
// by the gameplay layer even when two families share the same new icon.
for(const family of MOBILE_GEM_FAMILIES_V1)for(const grade of [1,2,3,4,5] as const){
  for(const raw of [false,true]){
    const id=raw?mobileRawGemItemIdV1(family.familyId,grade):mobileGemItemIdV1(family.familyId,grade);
    const display=gemDisplayIdentityV2(id);
    ok(display?.legacy===true&&display.familyId===V1_TO_V2_GEM_CONVERSION[family.familyId]&&display.grade===grade&&display.raw===raw,`Missing legacy artwork alias: ${id}`);
  }
}
for(const family of GEM_FAMILIES_V2)for(const grade of [1,2,3,4,5] as const){
  for(const raw of [false,true]){
    const id=raw?rawGemItemIdV2(family.familyId,grade):gemItemIdV2(family.familyId,grade);
    const display=gemDisplayIdentityV2(id);
    ok(hasGemArtworkV2(id)&&display?.legacy===false&&display.familyId===family.familyId&&display.grade===grade&&display.raw===raw,`Missing native artwork: ${id}`);
  }
}
for(const id of ['GEM_DUST','EMBER_SHARD','gem:stat2_unknown:g1','raw_gem:stat_might:g6','not_a_gem']){
  ok(!gemDisplayIdentityV2(id),`Noncanonical gem must not be remapped: ${id}`);
}

const fortitude=nativeGemStatDisplayV2('stat2_fortitude',5);
ok(fortitude.length===2&&fortitude[0].label==='Defense'&&fortitude[0].value===.025&&fortitude[1].label==='Ward'&&fortitude[1].unit==='percentage_point'&&fortitude[1].value===.011,'Fortitude must show both distinct units');
const swift=nativeGemStatDisplayV2('stat2_swift',5);
ok(swift.length===1&&swift[0].label==='Speed'&&swift[0].unit==='percentage_point','Swift must use the simplified Speed lane');
const potent=nativeGemStatDisplayV2('stat2_potent',5);
ok(potent.length===1&&potent[0].label==='Ability Power'&&potent[0].value===.014,'Potent must not show retired Tenacity');
