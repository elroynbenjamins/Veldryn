const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;

test('Character slot picker shares the exact-copy comparison route and keeps source-specific equip actions',async()=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../src/components/EquipmentSlotPicker.tsx'),'utf8');
 const C={good:'green',bad:'red',muted:'gray'};
 const items={piece:{id:'piece',name:'Piece',passive:'Trait'},legacy:{id:'legacy',name:'Legacy'}};
 const a={itemId:'piece',instanceId:'copy-a',source:'inventory',power:120};
 const b={itemId:'piece',instanceId:'copy-b',source:'equipment_pouch',power:115};
 const legacy={itemId:'legacy',source:'equipment_pouch',power:110};
 const rarity='common',records=[{id:'copy-a',itemId:'piece',rarity,quality:20,weaponBonuses:[],equipmentBonuses:[]},{id:'copy-b',itemId:'piece',rarity,quality:90,weaponBonuses:[],equipmentBonuses:[]}];
 const state=(choices)=>({character:{equipment:{},equipmentInstanceIds:{}},account:{craftedGearInstances:records},choices,power:100,settings:{reduceMotion:false},activity:{kind:'combat'}});
 const mocks={
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),
  'react-native':{View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',StyleSheet:{create:s=>s},useWindowDimensions:()=>({width:320,height:600,fontScale:1.3})},
  '../i18n/set-focus-text':{setFocusText:(_,value)=>value},'../i18n/content-text':{contentText:(_,value)=>value},
  '../core/equipment-slot-picker':{availableEquipmentChoicesForSlot:state=>state.choices},
  '../core/equipment-preview':{previewEquipmentForComparison:(state,id,instance,source)=>{
   const choice=state.choices.find(row=>row.itemId===id&&row.instanceId===instance&&row.source===source);
   assert.ok(choice,'Projection must preserve candidate and origin');
   return {...state,power:choice.power};
  }},
  '../core/combat-power':{combatPowerRating:state=>({total:state.power}),signedCombatPower:n=>'+'+n},
  '../core/crafted-gear-instances':{craftedGearDisplayQuality:r=>r.quality,craftedGearInstances:s=>s.account.craftedGearInstances,equippedCraftedGearRarity:()=>undefined},
  '../core/equipment-enhancement':{gearEnhancement:()=>({rank:0})},'../core/stat-display':{displayStat:x=>x},
  '../core/equipment-screen':{EQUIPMENT_SLOT_LABELS:{weapon:'Weapon'}},
  '../i18n/profile':{profileText:(_,text)=>text},'../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/gameplay':{useGameplayText:()=>({gt:x=>x,gl:x=>x})},
  '../theme/ThemeContext':{useGameTheme:()=>C},'../theme/theme':{equipmentTheme:()=>({}),radii:{},typography:{}},
  './GameModalSurface':{GameModalSurface:({children})=>children,GameModalHeader:'GameModalHeader'},
  './EquipmentArtwork':{EquipmentArtwork:'EquipmentArtwork'},'./GameButton':{GameButton:'GameButton'},'./StateMark':{SelectMark:'SelectMark'},
  '../content/items':{itemDef:id=>items[id]},'../core/item-rarity':{itemRarity:()=>rarity,rarityMeta:()=>({id:rarity,label:'Common',color:'gray'}),rarityNameColor:()=>C.muted,GEAR_RARITIES:[{id:rarity}]},
  '../content/equipment-sets':{equipmentSetDef:()=>undefined},'../i18n/starter-item-names':{localizedItemName:(_,id)=>items[id].name},
  '../i18n/equipment-pouch-ui':{equipmentPouchText:(_,text)=>text},'../i18n/weapon-bonus-ux':{weaponBonusStatText:(_,text)=>text},'./EquipmentPreview':{EquipmentPreview:'EquipmentPreview'}
 };
 const module={exports:{}};
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module,exports:module.exports,require:name=>{if(name in mocks)return mocks[name];throw Error('Unexpected import '+name);}});
 const Screen=module.exports.EquipmentSlotPicker;
 let closeCount=0,calls=[],release,fail=false;
 const handlers={slot:'weapon',onClose:()=>closeCount++,onInventory:()=>{calls.push(['inventory'])},
 onEquip:id=>calls.push(['stack',id]),
 onEquipPouch:id=>{calls.push(['pouch',id]);if(fail)throw Error('unavailable');},
 onEquipInstance:id=>{calls.push(['exact',id]);return new Promise(resolve=>{release=resolve;});}};
 const rootProps={...handlers,state:state([a,b,legacy])};
 let renderer;
 try{
  await act(async()=>{renderer=create(React.createElement(Screen,rootProps));});
  const preview=()=>renderer.root.findByType('EquipmentPreview');
  assert.equal(preview().props.instanceId,'copy-a');assert.equal(preview().props.source,'inventory');
  await act(async()=>preview().props.onChooseEquipment());
  const pressable=()=>renderer.root.findAllByType('Pressable').filter(node=>typeof node.props.accessibilityLabel==='string');
  assert.equal(pressable().length,3);
  const quality=renderer.root.findAllByType('Pressable').find(node=>node.findAllByType('Text').some(t=>t.props.children==='Quality'));
  await act(async()=>quality.props.onPress());
  assert.ok(pressable()[0].props.accessibilityLabel.includes('Q90'),'Quality sorting survives chooser navigation');
  await act(async()=>pressable()[0].props.onPress());
  assert.equal(preview().props.itemId,'piece');assert.equal(preview().props.instanceId,'copy-b');assert.equal(preview().props.source,'equipment_pouch');
  let first;await act(async()=>{first=preview().props.onEquip();await preview().props.onEquip();preview().props.onClose();});
  assert.deepEqual(calls,[['exact','copy-b']]);assert.equal(closeCount,0,'Neither double tap nor dismiss may race the pending equip');
  await act(async()=>{release();await first;});assert.equal(closeCount,1);
  // Remove the exact selected copy. Never silently substitute copy-a.
  await act(async()=>renderer.update(React.createElement(Screen,{...rootProps,state:state([a,legacy])})));
  assert.equal(renderer.root.findAllByType('EquipmentPreview').length,0);
  await act(async()=>pressable().find(node=>node.props.accessibilityLabel.includes('Legacy')).props.onPress());
  assert.equal(preview().props.itemId,'legacy');assert.equal(preview().props.source,'equipment_pouch');assert.equal(preview().props.instanceId,undefined);
  fail=true;await act(async()=>{await assert.rejects(preview().props.onEquip(),/unavailable/);});
  assert.equal(closeCount,1,'Failed pouch equip preserves open comparison');
  fail=false;await act(async()=>preview().props.onEquip());assert.equal(closeCount,2);
  assert.deepEqual(calls,[['exact','copy-b'],['pouch','legacy'],['pouch','legacy']]);
 }finally{if(renderer)await act(async()=>renderer.unmount());}
});
