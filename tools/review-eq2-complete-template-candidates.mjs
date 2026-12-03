// Disabled complete template authoring projection. Never imported by gameplay.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const pinned=(file,blob)=>{
 const bytes=readFileSync(file);
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),blob);
 return JSON.parse(bytes.toString('utf8'));
};
const [cataloguePath,stagePath,expandedPath,inheritedPath,t5Path,outputPath]=process.argv.slice(2);
assert(outputPath);
const catalogue=JSON.parse(readFileSync(cataloguePath,'utf8'));
const stage=JSON.parse(readFileSync(stagePath,'utf8'));
const expanded=pinned(expandedPath,'561ee4af93935b6f9dac3b5a0243dbea678e4d6a');
const inherited=pinned(inheritedPath,'d918a45319405903e9f9e74d2c0809dbaebf8a8f');
const t5=pinned(t5Path,'38defcd1b31b348e0a27d38b83b5421f1b4e5e52');
assert.equal(stage.status,'STAGED_DISABLED_NOT_AUTHORIZED');
const {candidateDigest,...stageBody}=stage;assert.equal(digest(stageBody),candidateDigest);
const rows=new Map(catalogue.rows.map(r=>[r.id,r]));
const staged=new Map(stage.recipes.map(r=>[r.terms.pieceId,r]));
assert.equal(rows.size,498);assert.equal(staged.size,469);
const candidates=new Map();
const add=(id,fields)=>{assert(!candidates.has(id),'Duplicate '+id);assert(rows.has(id)&&staged.has(id),'Noncraftable identity '+id);candidates.set(id,fields);};
for(const r of stage.recipes){
 const p=r.pieceCandidate.existingTemplate;
 if(p)add(p.id,{template:p,source:'immutable_historical_server_template',profileBasis:'existing_exact_profile',innate:[],setEffectSource:null,physicalWeights:null});
}
assert.equal(candidates.size,169);
for(const m of expanded.members){
 assert.equal(m.baseStatCount,m.baseStatsProfile.includes('_')?2:1);
 assert.equal(m.equipmentRegistered,false);assert.equal(m.mayMint,false);
 add(m.id,{template:{id:m.id,name:m.nameProposal,tier:m.tier,slot:m.slot,role:m.role,material:m.material,setId:m.setId,profile:m.baseStatsProfile},
  source:'pinned_t1_t4_member_authoring',profileBasis:'authored_profile_unbalanced_coefficients',innate:[],setEffectSource:{setId:m.setId,status:'UNRESOLVED_RUNTIME'},physicalWeights:null});
}
assert.equal(candidates.size,373);
const material=(row)=>row.material??(['ring','amulet'].includes(row.slot)?'jewelry':null);
for(const set of [...t5.standardSets,...t5.twoPieceComboSets]){
 for(const m of set.members){
  const r=rows.get(m.itemId);assert(r);assert.equal(r.setId,set.setId);
  add(m.itemId,{template:{id:m.itemId,name:m.name,tier:5,slot:m.slot,role:set.role==='all_roles'?'all':set.role,material:material(r),setId:set.setId,profile:m.baseStatProfile??m.baseStatsProfile},
   source:'pinned_t5_standard_or_combo',profileBasis:'authored_profile',innate:m.fixedInnatePercentageStats??[],setEffectSource:{setId:set.setId,definitionDigest:digest(set.bonuses??set.bonus),status:'UNRESOLVED_RUNTIME'},physicalWeights:null});
 }
}
for(const set of [...inherited.sets,...t5.proposedRareSets]){
 for(const m of set.members){
  const id=m.id??m.itemId,r=rows.get(id);assert(r);assert.equal(r.setId,set.setId);
  // Rare source has no base profile. Explicit candidate assignment only:
  // Citadel/Dawnspire defense+HP, Bloodsteel attack+defense, Shardrunner attack+HP.
  const profile=({eq2_rare_t5_citadel:'defense_health',eq2_rare_t5_bloodsteel:'attack_defense',eq2_rare_t5_shardrunner:'attack_health',eq2_rare_t5_dawnspire:'defense_health'})[set.setId];
  assert(profile&&m.innate);
  add(id,{template:{id,name:m.name,tier:5,slot:m.slot,role:set.role,material:material(r),setId:set.setId,profile},
   source:'pinned_t5_rare_member',profileBasis:'explicit_rare_base_profile_proposal',innate:[m.innate],setEffectSource:{setId:set.setId,definitionDigest:digest(set.setBonuses??set.bonuses),status:'UNRESOLVED_RUNTIME'},physicalWeights:null});
 }
}
for(const m of [...t5.armaments.weapons,...t5.armaments.offhands]){
 const old=candidates.get(m.itemId.replace('_T5_','_T4_'))?.template;
 assert(old&&old.slot===m.slot&&old.classRestriction===m.classId);
 assert(m.slot==='weapon'?['one','two','dual'].includes(old.hands):old.hands===undefined);
 const weights=m.directPhysicalStrikeSubtypeWeightsPct;
 if(weights!==null)assert.equal(Object.values(weights).reduce((a,b)=>a+b,0),100);
 add(m.itemId,{template:{...old,id:m.itemId,name:m.name,tier:5},source:'pinned_t5_armament_plus_exact_t4_class_slot',profileBasis:'existing_class_slot_profile_and_hand_usage',innate:[],setEffectSource:null,physicalWeights:weights});
}
assert.equal(candidates.size,469);
const budget={helmet:6,chest:11,gloves:5.5,legs:8,boots:5.75,cape:6.25,weapon:9,offhand:10,amulet:6,ring:5.5};
const splits={attack:[1,0,0],defense:[0,1,0],health:[0,0,1],attack_defense:[.6,.4,0],attack_health:[.6,0,.4],defense_health:[0,2/3,1/3]};
const instanceSource=read('backend/src/server/equipment/equipment-crafting-v2-instances.ts');
assert(instanceSource.includes('const HP_PER_POINT=4;')&&instanceSource.includes('const FACTOR=1.08;'));
for(const [slot,n] of Object.entries(budget))assert(new RegExp('(?:^|[,\\s])'+slot+':'+String(n).replace('.','\\.')+'(?:[,\\s])').test(instanceSource),'Budget drift '+slot);
const affixSource=read('backend/src/server/combat/v2/equipment-affixes.ts');
const affixDefinitions=new Map([...affixSource.matchAll(/([a-z_]+):\{id:'([^']+)',unit:'([^']+)',slots:\[([^\]]*)\],runtime:'([^']+)'\}/g)].map(m=>[m[2],{unit:m[3],slots:[...m[4].matchAll(/'([^']+)'/g)].map(x=>x[1]),runtime:m[5]}]));
assert(affixDefinitions.size>=13);
const round=n=>Math.round(n*100)/100;
const templates=[...candidates].map(([id,c])=>{
 const p=c.template,r=rows.get(id),s=staged.get(id);
 assert.equal(p.tier,r.tier);assert.equal(p.slot,r.slot);
 // The browser labels class armaments as all-role for browsing; carry the
 // exact historical class role for combat budget/affix authoring instead.
 if(c.source==='pinned_t5_armament_plus_exact_t4_class_slot')assert.equal(r.role,'all');
 else assert.equal(p.role,r.role);
 assert.equal(p.setId??null,r.setId??null);assert.equal(p.classRestriction??null,r.classRestriction??null);
 assert(p.name&&p.material&&splits[p.profile]);
 assert(p.slot==='weapon'?['one','two','dual'].includes(p.hands):p.hands===undefined);
 const points=(p.slot==='weapon'&&p.hands!=='one'?budget.weapon+budget.offhand:budget[p.slot])*p.tier*1.08;
 const [attack,defense,hp]=splits[p.profile];
 const baseStats={attack:round(points*attack),defense:round(points*defense),hp:round(points*hp*4)};
 assert(Object.values(baseStats).filter(n=>n>0).length>=1&&Object.values(baseStats).filter(n=>n>0).length<=2);
 assert(Math.abs(baseStats.attack+baseStats.defense+baseStats.hp/4-points)<.012);
 // Exact reauthoring proposals for the five incompatible source stats.
 // Keep original values in the artifact; no global alias or save rewrite.
 const replacements={
  EQ2_RARE_T5_CITADEL_LEGS:{old:'tenacity_pp',oldValue:3,stat:'max_hp_pct',unit:'relative_percent',value:3},
  EQ2_RARE_T5_SHARDRUNNER_CAPE:{old:'haste_pct',oldValue:2.5,stat:'haste_pp',unit:'percentage_points',value:2},
  EQ2_RARE_T5_DAWNSPIRE_BOOTS:{old:'haste_pct',oldValue:2.5,stat:'haste_pp',unit:'percentage_points',value:2},
  EQ2_RARE_T5_DAWNSPIRE_GLOVES:{old:'healing_power_pct',oldValue:3,stat:'forge_healing_power_pct',unit:'relative_percent',value:3},
  EQ2_RARE_T5_DAWNSPIRE_RING:{old:'healing_power_pct',oldValue:3,stat:'forge_healing_power_pct',unit:'relative_percent',value:3},
 };
 const innate=c.innate.map(original=>{
  const replacement=replacements[id];
  if(replacement){assert.equal(original.stat,replacement.old);assert.equal(original.value,replacement.oldValue);}
  const v=replacement?{stat:replacement.stat,unit:replacement.unit,value:replacement.value}:original;
  assert(v.stat&&Number.isFinite(v.value)&&v.value>0&&['relative_percent','percentage_points'].includes(v.unit));
  const def=affixDefinitions.get(v.stat);
  const blockers=[];
  if(v.stat==='tenacity_pp'||v.stat==='resolute_pp')blockers.push('removed_stat_requires_explicit_reauthoring');
  if(!def)blockers.push('unknown_combat_stat');
  else {if(def.unit!==v.unit)blockers.push('unit_mismatch');if(def.runtime!=='supported')blockers.push('runtime_unimplemented');if(!def.slots.includes(p.slot))blockers.push('authored_innate_slot_policy_required');}
  return {...v,originalAuthored:original,reauthored:Boolean(replacement),scaleWithRarityOrQuality:false,blockers};
 });
 const body={...c,browserRole:r.role,innate,baseStats,baseBudgetPolicy:p.tier===5?'PROPOSED_T5_EXTRAPOLATION_FROM_EXISTING_SLOT_BUDGET':'EXISTING_SLOT_BUDGET_AT_UNSCALED_MULTIPLIER_1',recipeTermsDigest:s.termsDigest,blueprintId:s.terms.blueprintId,wearLevelCandidate:s.terms.wearLevelCandidate,mayRegister:false,mayMint:false,mayEquip:false,combatReady:false};
 return {...body,templateDigest:digest(body)};
}).sort((a,b)=>a.template.id.localeCompare(b.template.id));
assert.equal(templates.filter(t=>t.template.tier===5).length,96);
assert.equal(templates.filter(t=>t.blueprintId).length,20);
assert.equal(templates.filter(t=>t.template.tier===5&&['weapon','offhand'].includes(t.template.slot)).length,13);
assert(templates.every(t=>!stage.dungeonExclusiveIds.includes(t.template.id)));
assert.equal(templates.flatMap(t=>t.innate).filter(i=>i.reauthored).length,5);
assert(templates.flatMap(t=>t.innate).every(i=>!['tenacity_pp','resolute_pp','haste_pct','healing_power_pct'].includes(i.stat)));
const setEffectReauthoring=[
 {setId:'eq2_combo_t5_frostclasp_aegis',effectId:'frostclasp_aegis_2p',original:t5.twoPieceComboSets.find(s=>s.setId==='eq2_combo_t5_frostclasp_aegis').bonus,proposed:{trigger:'successful_hostile_debuff_application',stat:'ward_pp',value:3,unit:'percentage_points',durationSeconds:6,internalCooldownSeconds:20,retainOriginalExclusions:true},mayActivate:false},
 {setId:'eq2_dungeon_t5_shiverlake_bellwake',effectId:'bellward',original:t5.dungeonExclusiveSets.find(s=>s.setId==='eq2_dungeon_t5_shiverlake_bellwake').setBonuses.find(b=>b.id==='bellward'),proposed:{bonusStats:[{stat:'max_hp_pct',unit:'relative_percent',value:2},{stat:'ward_pp',unit:'percentage_points',value:2}]},mayActivate:false},
];
assert(setEffectReauthoring.every(x=>x.original&&JSON.stringify(x.original).match(/tenacity/i)));
const body={version:'eq2-complete-template-candidates-v1',setEffectReauthoring,rollPolicy:'eq2-core-roll-candidate-v1',status:'STAGED_DISABLED_NOT_AUTHORIZED',recipeCandidateDigest:candidateDigest,releaseEnabled:false,templates,dungeonExclusiveIds:stage.dungeonExclusiveIds};
const summary={count:templates.length,bySource:Object.fromEntries([...new Set(templates.map(t=>t.source))].map(k=>[k,templates.filter(t=>t.source===k).length])),innatePieces:templates.filter(t=>t.innate.length).length,innateBlockers:templates.flatMap(t=>t.innate.filter(i=>i.blockers.length).map(i=>({id:t.template.id,stat:i.stat,blockers:i.blockers}))),releaseEnabled:false};
writeFileSync(outputPath,JSON.stringify({...body,templateCatalogueDigest:digest(body)},null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
