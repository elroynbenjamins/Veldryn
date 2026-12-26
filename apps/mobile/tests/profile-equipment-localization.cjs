'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer'),Module=require('node:module');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {profileT,profileText}=require('../src/i18n/profile.ts');
const {gameplayTranslate}=require('../src/i18n/gameplay.ts');
const {equipmentPouchText}=require('../src/i18n/equipment-pouch-ui.ts');
const {contentText}=require('../src/i18n/content-text.ts');
const {localizedItemName}=require('../src/i18n/starter-item-names.ts');
const {profileGearSlotText,profileGearBonusStatText,profileGearSetText,profileGearStatNumber,profileGearStatLabel,profileGearPercentText,profileGearTileAccessibility}=require('../src/i18n/profile-equipment-ui.ts');
const {profileEquipmentSetCopy}=require('../src/i18n/profile-equipment-set-copy.ts');
const {ITEMS}=require('../src/content/items.ts'),{GEM_FAMILIES_V2}=require('../src/content/gems-v2.ts');
const {EQUIPMENT_SETS,EQ2_EQUIPMENT_SETS}=require('../src/content/equipment-sets.ts'),{displaySetBonusText}=require('../src/core/stat-display.ts');
const {PROFILE_GEAR_SLOTS,profileItemSockets,profileGearColumnCount}=require('../src/core/profile-equipped-gear.ts');
const {WEAPON_BONUS_CURRENT_POOL}=require('../src/core/weapon-bonus-rolls.ts');
const profileKeys=['Equipped gear','Tap an equipped item to inspect','{count}/10 equipped','No equipment equipped yet','Empty','Equipment','Equipment details unavailable','Stat gem','Effect gem','Unavailable','Set bonuses','Active','Next bonus at {count} pieces','All set milestones reached','Locked','Not active yet','View only · Equipment belongs to this player','Enhancement +{rank}','SOCKETED GEMS','Common','Uncommon','Rare','Epic','Legendary','Mythic'];
const sets=[...EQUIPMENT_SETS,...EQ2_EQUIPMENT_SETS];
const setDescriptions=[...new Set(sets.flatMap(s=>s.bonusTiers?.map(b=>b.text)??[s.twoPiece,s.fourPiece,s.sixPiece,s.eightPiece,s.tenPiece]).filter(Boolean))];
const gearAndGems=ITEMS.filter(i=>i.type==='gear'||i.type==='gem');
const englishSame=new Set(['fr:Cape','fr:Rare','de:Ring','nl:Cape','nl:Amulet','nl:Ring']);
const sample={itemId:'EQ2_LAUNCH_T3_CITADEL_HELMET',slot:'helmet',rarity:'epic',quality:82,rank:2,inspectionKnown:true,equipmentBonusRollVersion:11,bonuses:[{stat:'armor',basisPoints:190},{stat:'maxHp',basisPoints:250}],statGemId:'gem:stat2_fortitude:g2',statGemRollPercent:100};
const words=(locale,source,string)=>{assert.ok(string?.trim(),locale+': '+source);if(locale!=='en'&&!englishSame.has(locale+':'+source))assert.notEqual(string,source,locale+' untranslated: '+source)};
for(const locale of SUPPORTED_LANGUAGES){
 for(const key of profileKeys){
  const copy=profileText(locale,key);
  words(locale,key,copy);
  assert.deepEqual([...copy.matchAll(/\{\w+\}/g)].map(x=>x[0]).sort(),[...key.matchAll(/\{\w+\}/g)].map(x=>x[0]).sort(),locale+' placeholder '+key);
 }
 for(const slot of PROFILE_GEAR_SLOTS)words(locale,profileGearSlotText('en',slot),profileGearSlotText(locale,slot));
 for(const key of ['Quality','Bonus range','SOCKETS','Set progress'])words(locale,key,gameplayTranslate(locale,key));
 for(const key of ['RANDOM BONUS ROLLS','INNATE TRAIT'])words(locale,key,equipmentPouchText(locale,key));
 for(const stat of WEAPON_BONUS_CURRENT_POOL)assert.ok(profileGearBonusStatText(locale,stat));
 for(const stat of ['ATK','DEF','HP'])assert.ok(profileGearStatLabel(locale,stat));
 for(const item of gearAndGems)words(locale,item.name,localizedItemName(locale,item.id));
 for(const set of sets)words(locale,set.name,profileText(locale,set.name));
 for(const raw of setDescriptions)words(locale,displaySetBonusText(raw),profileGearSetText(locale,raw));
 for(const family of GEM_FAMILIES_V2){
  const gear={...sample,statGemId:undefined,effectGemId:undefined,[family.kind+'GemId']:'gem:'+family.familyId+':g2',[family.kind+'GemRollPercent']:100};
  const socket=profileItemSockets(gear).find(x=>x.kind===family.kind);
  assert.ok(socket.detail,family.familyId);
  words(locale,socket.detail,contentText(locale,socket.detail));
  if(family.kind==='effect'&&locale!=='en')assert.ok(!contentText(locale,socket.detail).includes(family.description),'English effect description leaked: '+family.familyId+' '+locale);
 }
 const label=profileGearTileAccessibility(locale,'helmet',localizedItemName(locale,sample.itemId),sample);
 assert.ok(label.includes(profileGearSlotText(locale,'helmet'))&&label.includes(profileT(locale,'Enhancement +{rank}',{rank:2}))&&label.includes(profileT(locale,'Stat gem')));
 assert.ok(profileGearStatNumber(locale,24.905664).includes('249'));
}
assert.equal(Object.keys(profileEquipmentSetCopy).length,9);
for(const [source,rows] of Object.entries(profileEquipmentSetCopy)){
 assert.deepEqual(Object.keys(rows).sort(),[...SUPPORTED_LANGUAGES].sort());
 for(const l of SUPPORTED_LANGUAGES)assert.deepEqual([...rows[l].matchAll(/\d+/g)].map(x=>x[0]).sort(),[...source.matchAll(/\d+/g)].map(x=>x[0]).sort(),l+' numeric set description '+source);
}
assert.equal(profileGearSlotText('id','offhand'),'Tangan sekunder');assert.equal(profileGearSlotText('id','amulet'),'Jimat');assert.equal(profileGearBonusStatText('id','armor'),'Zirah');
assert.equal(profileGearStatNumber('nl',24.905664),'249,1');assert.equal(profileGearStatNumber('en',24.905664),'249.1');
assert.equal(profileGearPercentText('en',1.9),'+1.9%');assert.equal(profileGearPercentText('nl',1.9),'+1,9%');assert.equal(profileGearPercentText('tr',1.9),'+%1,9');assert.equal(profileGearPercentText('nl',1.2,true),'+1,2%');assert.equal(profileGearPercentText('en',NaN),'—');
assert.equal(profileGearColumnCount(342,1),5);assert.equal(profileGearColumnCount(342,1.5),3);
console.log('PASS profile equipment: 11 languages, '+gearAndGems.length+' gear/gem names, '+sets.length+' sets, '+setDescriptions.length+' normalized bonus descriptions, 21 socket families, 9 exact migrated set descriptions, numeric/accessibility labels');

// Mount the exact profile equipment component using actual translation and data helpers.
// Native primitives and image-only components are stand-ins; no live account or external action.
const originalLoad=Module._load,target=path.resolve(__dirname,'../src/components/ProfileEquippedGearShowcase.tsx');
const host=name=>({[name]:name});
Module._load=function(name,parent,isMain){
 if(parent?.filename===target){
  if(name==='react-native')return {Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:390,height:844,fontScale:1})};
  if(name==='../theme/ThemeContext')return {useGameTheme:()=>({dark:true})};
  if(name==='../theme/theme')return {radii:{sm:6,md:8}};
  if(name==='../theme/gem-assets-v2')return {gemDisplayIdentityV2:id=>id.startsWith('gem:stat2_')};
  if(name==='./EquipmentArtwork')return host('EquipmentArtwork');
  if(name==='./GemArtwork')return host('GemArtwork');
  if(name==='./EquipmentSetStripes')return host('EquipmentSetStripes');
  if(name==='./GameModalSurface')return {...host('GameModalSurface'),...host('GameModalHeader')};
 }
 return originalLoad.call(this,name,parent,isMain);
};
const {GameLanguageProvider}=require('../src/i18n/GameLanguageProvider.tsx'),{ProfileEquippedGearShowcase}=require(target);
(async()=>{
 for(const locale of SUPPORTED_LANGUAGES){
  let view;try{
   await act(async()=>{view=create(React.createElement(GameLanguageProvider,{language:locale},React.createElement(ProfileEquippedGearShowcase,{gear:[sample]})))});
   const slots=view.root.findAllByType('Pressable').filter(node=>node.props.accessibilityLabel);
   assert.equal(slots.length,10,locale+' slot count');
   const helmet=slots.find(n=>n.props.accessibilityLabel.includes(localizedItemName(locale,sample.itemId)));
   assert.ok(helmet&&!helmet.props.disabled,locale+' occupied slot works');
   assert.equal(slots.filter(n=>n.props.disabled).length,9,locale+' empty slots non-interactive');
   await act(async()=>helmet.props.onPress());
   assert.equal(view.root.findByType('GameModalSurface').props.visible,true);
   const displayed=view.root.findAllByType('Text').map(n=>n.children.join('')).join('\n');
   for(const expected of [profileGearStatNumber(locale,24.905664),profileGearPercentText(locale,1.9),profileGearBonusStatText(locale,'armor'),profileT(locale,'Stat gem'),localizedItemName(locale,sample.statGemId),profileT(locale,'View only · Equipment belongs to this player')])assert.ok(displayed.includes(expected),locale+' missing mounted text: '+expected);
   const setDisclosure=view.root.findAllByType('Pressable').find(node=>node.props.accessibilityState?.expanded===false);
   await act(async()=>setDisclosure.props.onPress());
   const setText=view.root.findAllByType('Text').map(n=>n.children.join('')).join('\n');
   assert.ok(setText.includes(profileGearSetText(locale,'+3.8% Armor')),locale+' set bonus detail');
   assert.equal(view.root.findAllByType('Pressable').filter(n=>n.props.accessibilityLabel&&n.props.accessibilityLabel.includes('Salvage')).length,0);
   await act(async()=>view.root.findByType('GameModalSurface').props.onClose());
   assert.equal(view.root.findByType('GameModalSurface').props.visible,false);
  }finally{if(view)await act(async()=>view.unmount());}
 }
 console.log('PASS mounted actual equipment grid, occupied/empty slot actions, read-only inspector, numeric/bonus/socket copy and set expansion across all 11 languages');
})().catch(err=>{console.error(err);process.exitCode=1;});
