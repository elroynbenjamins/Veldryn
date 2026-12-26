const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,mocks={}){
 const text=fs.readFileSync(path.resolve(__dirname,'../src',file),'utf8'),module={exports:{}};
 const js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module,exports:module.exports,require:name=>{if(name in mocks)return mocks[name];throw Error('Unexpected import '+name);}});
 return module.exports;
}
test('Both detail contexts use the exact mint-time ranges and the same accessible quality, affix and trait rendering',async()=>{
 const quality=load('core/bonus-roll-quality.ts'),calls=[];
 const {exactEquipmentRollDetails:model}=load('core/equipment-inspection-detail.ts',{
  './bonus-roll-quality':quality,
  './equipment-bonus-rolls':{
   equipmentBonusConfig:(id,rarity,version)=>{calls.push(['armorConfig',id,rarity,version]);return {tier:3,slot:'chest',count:1};},
   equipmentBonusRange:(tier,stat,slot,rarity,version)=>{calls.push(['armorRange',tier,stat,slot,rarity,version]);return [100,300];},
   equipmentBonusCompactLine:roll=>'+'+(roll.basisPoints/100).toFixed(1)+'% '+roll.stat,
  },
  './weapon-bonus-rolls':{
   weaponBonusConfig:(id,rarity,version)=>{calls.push(['weaponConfig',id,rarity,version]);return {tier:2,count:1};},
   weaponBonusRange:(tier,stat,version,rarity)=>{calls.push(['weaponRange',tier,stat,version,rarity]);return [200,400];},
   weaponBonusCompactLine:roll=>'+'+(roll.basisPoints/100).toFixed(1)+'% '+roll.stat,
  },
 });
 const copy={itemId:'exact-piece',rarity:'legendary',equipmentBonusRollVersion:4,weaponBonusRollVersion:2,equipmentBonuses:[{stat:'armor',basisPoints:200}],weaponBonuses:[{stat:'accuracy',basisPoints:400}]};
 const details=model(copy);
 assert.equal(details.rollCountLabel,'2/2');
 assert.equal(details.rows[0].rollProgress,50);assert.equal(details.rows[1].rollProgress,100);assert.equal(details.rows[1].rollQuality,'mythic');
 assert.deepEqual(calls,[['armorConfig','exact-piece','legendary',4],['weaponConfig','exact-piece','legendary',2],['armorRange',3,'armor','chest','legendary',4],['weaponRange',2,'accuracy',2,'legendary']]);
 calls.length=0;
 const legacy=model({...copy,equipmentBonusRollVersion:undefined,weaponBonusRollVersion:undefined});
 assert.equal(calls.length,0,'Missing versions must never access current range');
 assert.equal(legacy.rows[0].value,'+2.0%');assert.equal(legacy.rows[0].rollQuality,undefined);assert.equal(legacy.rows[0].rollProgress,undefined);assert.equal(legacy.hasRollRanges,false);
 assert.equal(model({...copy,equipmentBonuses:[{stat:'armor',basisPoints:999}]}).rows[0].rollProgress,undefined,'An out-of-range value is visible but ungraded');
 assert.equal(model(undefined).rows.length,0,'No exact receipt must not invent bonuses');
 const shared=load('components/EquipmentInspectionDetails.tsx',{
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),
  'react-native':{View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:s=>s}},
  '../core/item-rarity':{rarityMeta:rarity=>({label:rarity,color:rarity}),rarityNameColor:rarity=>rarity},
  '../i18n/gameplay':{useGameplayText:()=>({gt:x=>x,gl:x=>x,language:'en'})},
  '../i18n/equipment-pouch-ui':{equipmentPouchText:(_,text)=>text},'../i18n/content-text':{contentText:(_,text)=>text},
  '../i18n/weapon-bonus-ux':{germanPercentSpacing:(_,text)=>text,weaponBonusStatText:(_,text)=>text},
  './StatIcon':{StatIcon:'StatIcon'},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{},typography:{}},
 });
 let renderer,toggled=0;
 const element=(props)=>React.createElement(React.Fragment,null,
  React.createElement(shared.EquipmentQualityMeter,{quality:0}),
  React.createElement(shared.EquipmentBaseStatStrip,{rows:[{kind:'attack',value:'120.5'},{kind:'health',value:420}]}),
  React.createElement(shared.EquipmentInnateTrait,{trait:'Authored effect'}),
  React.createElement(shared.EquipmentRandomBonusDetails,props));
 const text=()=>renderer.root.findAllByType('Text').map(t=>t.props.children).flat().join(' ');
 try{
  await act(async()=>{renderer=create(element({details,showRanges:false,onToggleRanges:()=>toggled++}));});
  const meters=renderer.root.findAllByType('View').filter(v=>v.props.accessibilityRole==='progressbar');
  assert.equal(meters[0].props.accessibilityValue.now,0);assert.match(text(),/Q\s*0\s*\/100/);assert.equal(renderer.root.findAllByType('StatIcon').length,2);assert.ok(text().includes('120.5'));assert.ok(text().includes('Authored effect'));
  assert.ok(text().includes('RANDOM BONUS ROLLS · 2/2'));assert.ok(text().includes('+2.0%'));assert.ok(text().includes('+4.0%'));
  assert.ok(!text().includes('+1.0%–+3.0%'),'Character controls keep range descriptions collapsed until requested');
  await act(async()=>renderer.root.findByType('Pressable').props.onPress());assert.equal(toggled,1);
  await act(async()=>renderer.update(element({details})));
  assert.ok(text().includes('+1.0%–+3.0%'),'Stored detail shows the very same mint-time range');
  assert.ok(renderer.root.findAllByType('Text').some(t=>t.props.accessibilityLabel==='accuracy: +4.0% · mythic'));
  await act(async()=>renderer.update(element({details:legacy})));
  assert.ok(text().includes('+2.0%'));assert.ok(!text().includes('Bonus range'),'Unknown legacy ranges do not display fabricated grades');
  assert.ok(renderer.root.findAllByType('Text').some(t=>t.props.accessibilityLabel==='armor: +2.0%'));
 }finally{if(renderer)await act(async()=>renderer.unmount());}
});
