const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const src=relative=>fs.readFileSync(path.resolve(__dirname,'../src',relative),'utf8');
function load(relative,mocks={}){
 const module={exports:{}};
 const js=ts.transpileModule(src(relative),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module,exports:module.exports,require:name=>{if(name in mocks)return mocks[name];throw Error('Unexpected import '+name);}});
 return module.exports;
}
const presentation=load('components/equipment-modal-presentation.ts');
test('Comparison recommendation considers real secondary, effect, affix and set losses independently of CP',()=>{
 const grade=presentation.equipmentComparisonVerdict;
 assert.equal(grade(100,1,1,0,0,0,0,false),'tradeoff');
 assert.equal(grade(100,1,0,0,1,0,0,false),'tradeoff');
 assert.equal(grade(100,1,0,0,0,0,1,false),'tradeoff');
 assert.equal(grade(100,1,0,0,0,0,0,true),'tradeoff');
 assert.equal(grade(100,1,0,1,0,1,0,false),'improvement');
 assert.equal(grade(-100,0,1,0,0,0,0,false),'downgrade');
 assert.equal(grade(0,0,0,0,0,0,0,false),'neutral');
});
test('Measured height keeps action footer fixed on smaller phones; only unusably crowded chrome scrolls',()=>{
 const need=presentation.equipmentModalActionsNeedScroll;
 assert.equal(need({height:568,width:320,textScale:1.3,headerHeight:95,actionsHeight:120}),false,'Small portrait iPhone with scaled text still has 257dp of safe layout');
 assert.equal(need({height:568,width:320,textScale:1.3,headerHeight:null,actionsHeight:null}),false,'Initial conservative estimates do not prematurely move the button');
 assert.equal(need({height:568,width:320,textScale:1.7,headerHeight:144,actionsHeight:250}),true,'Very tall localized action controls must remain reachable by scrolling');
 assert.equal(need({height:320,width:568,textScale:1,headerHeight:68,actionsHeight:64}),true,'Landscape fallback preserves access');
 assert.equal(need({height:844,width:390,textScale:1.5,headerHeight:110,actionsHeight:140}),false);
});
test('Actual Compare & Swap renders positive CP with a tradeoff and signed losses, keeps CTA fixed with long names',async()=>{
 const candidateName='Sunscar Citadel Antiquity Helm of the Everlasting Watch',oldName='Ironwood Citadel Antiquity Helm of the Stonebound Watch';
 const items={candidate:{id:'candidate',slot:'helmet',name:candidateName},old:{id:'old',slot:'helmet',name:oldName}};
 const before={attack:100,defense:55,hp:1000,power:1000},after={attack:120,defense:55,hp:1000,power:1100};
 const derived={key:'armor',label:'Armor bonus',before:.10,after:.07},effect={key:'boss_power',label:'Boss power bonus',before:.05,after:0};
 const set={id:'set',name:'Ironwood Citadel',tier:'T2',before:2,after:1,total:6,milestones:[{threshold:2,status:'active',direction:'lost'}]};
 const C={text:'#eee',muted:'#999',good:'green',bad:'red',warning:'orange',goodSurface:'greenSurface',badSurface:'redSurface',warningSurface:'warningSurface',line:'#111',lineStrong:'#333',panel:'#222',panel2:'#333',inputBg:'#111',disabled:'#666'};
 const E={panel:'#123',goldSoft:'#ccc',selectedLine:'#aaa',stage:'#222'};
 const mocks={
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',StyleSheet:{create:x=>x,hairlineWidth:1},useWindowDimensions:()=>({width:320,height:568,fontScale:1.3})},
  '../i18n/content-text':{contentText:(_,x)=>x},'../i18n/game-error-text':{gameErrorText:(_,x)=>String(x)},'../content/items':{itemDef:id=>items[id]},
  '../content/equipment-sets':{equipmentSetDef:()=>undefined,equippedSetPieceCount:()=>0},'../i18n/set-focus-text':{setFocusText:(_,x)=>x},
  '../core/gem-progression-v1':{},'../content/gems-v1':{},'../i18n/starter-item-names':{localizedItemName:(_,id)=>items[id].name},
  '../core/combat-power':{combatPowerRating:s=>({total:s.power}),signedCombatPower:x=>x>0?'+'+x:String(x)},
  '../core/stat-display':{displayPercent:x=>Math.round(x*100)+'%',displayStat:x=>Math.round(x)},
  '../core/equipment-enhancement':{gearEnhancement:()=>({rank:0}),gemSocketState:()=>({})},
  '../core/equipment-preview':{previewEquipment:(s,id,instance,source)=>{assert.equal(id,'candidate');assert.equal(instance,'exact');assert.equal(source,'equipment_pouch');return {...s,power:1100};}},
  '../core/equipment-comparison':{equipmentComparison:()=>({before,after,stats:[derived],secondary:[derived],effects:[effect],sets:[set]})},
  '../core/equipment-trade-off':load('core/equipment-trade-off.ts'),
  '../core/crafted-gear-instances':{craftedGearDisplayQuality:r=>r.quality,craftedGearInstances:s=>s.account.craftedGearInstances,equippedCraftedGearRarity:()=> 'rare'},
  '../core/weapon-bonus-rolls':{},'../core/equipment-bonus-rolls':{},'../core/weapon-bonus-display':{weaponBonusComparisonRows:()=>[]},
  '../core/bonus-roll-quality':{bonusRollQualityRarity:()=>undefined},'../i18n/weapon-bonus-ux':{equipmentBonusDisplayText:(_,x)=>x,germanPercentSpacing:(_,x)=>x,weaponBonusStatText:(_,x)=>x,weaponBonusUiText:(_,x)=>x},
  './StatHelpDisclosure':{StatHelpDisclosure:'StatHelpDisclosure'},'./StatIcon':{StatIcon:'StatIcon'},'./EquipmentSetStripes':{EquipmentSetStripes:'EquipmentSetStripes'},
  '../core/item-rarity':{itemRarity:()=> 'rare',rarityMeta:()=>({id:'rare',label:'Rare',color:'blue'}),rarityNameColor:()=> 'blue'},
  '../theme/theme':{equipmentTheme:()=>E,spacing:{},typography:{},radii:{}},'../theme/ThemeContext':{useGameTheme:()=>C},'../i18n/gameplay':{useGameplayText:()=>({gt:x=>x,gl:x=>x,language:'en'})},
  '../i18n/equipment-pouch-ui':{equipmentPouchText:(_,x)=>x},'../core/equipment-roll-outcome':{craftedCopyRoll:()=>undefined},
  './EquipmentArtwork':{EquipmentArtwork:'EquipmentArtwork'},'./InventoryItemHeaderControls':{InventoryItemHeaderControls:'InventoryItemHeaderControls'},
  './GameButton':{GameButton:'GameButton'},'./EquipmentActionGlyph':{EquipmentActionGlyph:'EquipmentActionGlyph'},'./EquipmentDisposalStatus':{EquipmentDisposalStatus:'EquipmentDisposalStatus'},
  './GameModalSurface':{GameModalSurface:'GameModalSurface',GameModalHeader:'GameModalHeader'},'./equipment-modal-presentation':presentation
 };
 const {EquipmentPreview}=load('components/EquipmentPreview.tsx',mocks);
 const state={power:1000,settings:{reduceMotion:false,textScale:1.3,language:'en'},character:{level:60,equipment:{helmet:'old'},equipmentInstanceIds:{helmet:'equipped'}},account:{craftedGearInstances:[{id:'equipped',itemId:'old',rarity:'rare',quality:67},{id:'exact',itemId:'candidate',rarity:'rare',quality:83}]}};
 let renderer,submitted=0;
 const props={state,itemId:'candidate',instanceId:'exact',source:'equipment_pouch',onClose(){},onEquip(){submitted++}};
 const textNodes=()=>renderer.root.findAllByType('Text');
 const children=node=>Array.isArray(node.props.children)?node.props.children.flat().join(''):node.props.children;
 const findText=value=>textNodes().find(t=>children(t)===value);
 const styleColor=node=>Object.assign({},...(Array.isArray(node.props.style)?node.props.style.filter(Boolean):[node.props.style])).color;
 try{
  await act(async()=>{renderer=create(React.createElement(EquipmentPreview,props));});
  assert.ok(findText('Mixed stat trade-off'),'Positive CP does not conceal effective secondary and effect losses');
  assert.equal(styleColor(findText('+100')),'green');assert.equal(styleColor(findText('-3%')),'red');assert.equal(styleColor(findText('-5%')),'red');
  assert.equal(styleColor(findText('Stats down')),'red');assert.ok(findText('Set changes'));assert.equal(styleColor(findText('−1')),'red');
  const cardNames=textNodes().filter(t=>children(t)===candidateName||children(t)===oldName);
  assert.ok(cardNames.some(t=>t.props.numberOfLines===undefined),'Long exact candidate name wraps in comparison card rather than being clipped');
  const scroll=renderer.root.findByType('ScrollView');
  assert.equal(scroll.findAllByType('GameButton').length,0,'Primary action stays fixed at smaller iPhone size');
  const cta=renderer.root.findAllByType('GameButton').find(t=>t.props.title==='Swap Equipment');assert.ok(cta);
  await act(async()=>cta.props.onPress());assert.equal(submitted,1,'Exact compare action remains functional');
  const footer=renderer.root.findAllByType('View').find(v=>v.props.onLayout&&v.findAllByType('GameButton').length>0);
  await act(async()=>footer.props.onLayout({nativeEvent:{layout:{height:300}}}));
  assert.ok(renderer.root.findByType('ScrollView').findAllByType('GameButton').some(t=>t.props.title==='Swap Equipment'),'If measured controls become too tall, CTA remains reachable by scrolling');
 }finally{if(renderer)await act(async()=>renderer.unmount());}
});
test('Stored and equipped names and controls use the same height decision, with existing non-gear sizing untouched',()=>{
 const quick=src('components/ItemQuickInspect.tsx'),character=src('screens/CharacterScreen.tsx'),selector=src('components/EquipmentSlotPicker.tsx');
 assert.ok(quick.includes('scrollWholeSheet=fullHeightGear?equipmentModalActionsNeedScroll(')&&quick.includes(':compactNonGearScroll,rarity='));
 assert.ok(quick.includes("numberOfLines={fullHeightGear||language==='de'?undefined:2}"));
 assert.ok(character.includes('scrollInspectorActions=equipmentModalActionsNeedScroll(')&&character.includes('onDismiss={finishInspectorHandoff}'));
 assert.ok(!selector.includes('numberOfLines={1} style={[s.choiceName'));
 assert.ok(!quick.includes('WHERE THIS ROLL LANDED'),'Rejected multi-lane visualization stays absent');
});
