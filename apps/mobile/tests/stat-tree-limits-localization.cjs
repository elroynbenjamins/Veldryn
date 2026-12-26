'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer'),Module=require('node:module');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const {STAT_TREE_CAPS_V2,statTreeV2,statTreeTotalsV2,CONSTELLATION_POLICY_VERSION_V2}=require('../src/core/stat-tree-concept-v2');
const {treeLimitRowsV2}=require('../src/core/stat-tree-limit-display-v2');
const {CLASSES}=require('../src/content/classes');
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages');
const {statTreeLimitLabel,statTreeLimitText}=require('../src/i18n/stat-tree-limits-ui');
const tree=statTreeV2('IRONWARDEN'),receipt=[['hasteBps',40],['critChanceBps',8],['damageReductionBps',6],['attackFlat',90],['healingPowerBps',15],['shieldStrengthBps',3],['maxHpFlat',-10],['maxHpBps',5]].map(([stat,value])=>Object.freeze({stat,value,label:stat}));
Object.freeze(receipt);
const rows=treeLimitRowsV2(tree,[],receipt),byStat=Object.fromEntries(rows.map(r=>[r.stat,r]));
for(const [stat,current,maximum,reached] of [['hasteBps','+40%','+40%',true],['critChanceBps','+8%','+12%',false],['damageReductionBps','+6%','+9.6%',false],['attackFlat','+900','+1200',false],['healingPowerBps','+15%','+21.6%',false],['shieldStrengthBps','+3%','+18%',false],['maxHpFlat','−100','+6000',false]])assert.deepEqual([byStat[stat].current,byStat[stat].maximum,byStat[stat].reached],[current,maximum,reached],stat);
assert.equal(rows.filter(r=>r.reached).length,1);
assert.equal(treeLimitRowsV2(tree,tree.nodes.map(n=>n.id),[]).every(r=>r.amount===0),true);
assert.equal(treeLimitRowsV2(tree,[],[{stat:'hasteBps',value:41}]),undefined);
assert.equal(treeLimitRowsV2(tree,[],[{stat:'evasionBps',value:1}]),undefined);
assert.equal(treeLimitRowsV2(tree,[],[receipt[0],receipt[0]]),undefined);
const rating=treeLimitRowsV2(tree,[],[{stat:'accuracyFlat',value:14}]).find(r=>r.stat==='accuracyFlat');assert.equal(rating.current,'+1%');assert.equal(rating.maximum,'+7.21%');
for(const cls of CLASSES){
 const t=statTreeV2(cls.id),picks=t.nodes.map(n=>n.id),raw=Object.fromEntries(statTreeTotalsV2(t,picks).map(r=>[r.stat,r.amount]));
 const applicable=new Set(t.nodes.flatMap(n=>n.effects.map(e=>e.stat)));
 const local=treeLimitRowsV2(t,picks);
 assert.deepEqual(new Set(local.map(r=>r.stat)),new Set(Object.keys(STAT_TREE_CAPS_V2).filter(s=>applicable.has(s))));
 for(const r of local)assert.equal(r.amount,Math.min(r.cap,raw[r.stat]??0),cls.id+' '+r.stat);
}
for(const l of SUPPORTED_LANGUAGES){
 for(const stat of Object.keys(STAT_TREE_CAPS_V2)){const name=statTreeLimitLabel(l,stat);assert.ok(name&&name!==stat,l+' '+stat);if(l!=='en')assert.notEqual(name,statTreeLimitLabel('en',stat),l+' untranslated '+stat);}
 for(const key of ['title','note','preview','unavailable','max','current','limit'])assert.ok(statTreeLimitText(l,key)?.trim(),l+' '+key);
 assert.notEqual(statTreeLimitLabel(l,'healingPowerBps'),statTreeLimitLabel(l,'shieldStrengthBps'));
 assert.notEqual(statTreeLimitLabel(l,'maxHpFlat'),statTreeLimitLabel(l,'maxHpBps'));
}
const original=Module._load;let theme;
Module._load=function(name,parent,isMain){
 if(name==='react-native')return {Platform:{select:x=>x.default,OS:'android'},Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x,hairlineWidth:1},useWindowDimensions:()=>({width:320,height:844,fontScale:1.55})};
 if(name.endsWith('/ThemeContext'))return {useGameTheme:()=>theme};
 if(name.endsWith('/StatIcon'))return {StatIcon:'StatIcon'};
 if(name.endsWith('/GameButton'))return {GameButton:'GameButton'};
 if(name.endsWith('/GameUiV2'))return {ProgressLineV2:'ProgressLineV2'};
 if(name.endsWith('/LoadoutTabStrip'))return {LoadoutTabStrip:'LoadoutTabStrip'};
 if(name.endsWith('/Panel'))return {Panel:'Panel'};
 if(name.endsWith('/useLiveHuntProjection'))return {useLiveHuntProjection:()=>({})};
 return original.call(this,name,parent,isMain);
};
theme=require('../src/theme/theme').UI_THEMES.onyx;
const {GameLanguageProvider}=require('../src/i18n/GameLanguageProvider.tsx'),{StatTreeScreen}=require('../src/screens/StatTreeScreen.tsx'),{StatTreeBoardV2}=require('../src/components/StatTreeBoardV2.tsx');
const host=(root,id)=>root.findAllByProps({testID:id}).find(n=>typeof n.type==='string');
const text=(root)=>root.findAllByType('Text').map(n=>n.children.join('')).join('\n');
(async()=>{
 let writes=0,refreshes=0,mounted;
 const makeTree=(effects)=>({version:CONSTELLATION_POLICY_VERSION_V2,characterId:'fixture',classId:'IRONWARDEN',nodes:tree.nodes.map(n=>({...n,allocated:false})),effects,pointsTotal:37,pointsSpent:0,pointsAvailable:37,busy:false,revision:1});
 const repository={refresh:async()=>{refreshes++;return {activeSlot:0,revision:1,busy:false,slots:[{slot:0,allowed:true,activationAllowed:true,name:'First',tree:makeTree(receipt)},{slot:1,allowed:true,activationAllowed:true,name:'Second',tree:makeTree([])}]};},execute:async()=>{writes++;throw Error('unexpected write');}};
 for(const language of SUPPORTED_LANGUAGES){
  await act(async()=>{mounted=create(React.createElement(GameLanguageProvider,{language},React.createElement(StatTreeScreen,{classId:'IRONWARDEN',level:38,characterId:'fixture',loadoutRepository:repository,authoritative:true})))});
  const toggle=()=>host(mounted.root,'stat-tree-limits-toggle');
  assert.equal(toggle().props.accessibilityState.expanded,false,language);
  assert.equal(host(mounted.root,'stat-tree-limit-hasteBps'),undefined);
  await act(async()=>toggle().props.onPress());
  assert.equal(toggle().props.accessibilityState.expanded,true);
  assert.ok(host(mounted.root,'stat-tree-limit-hasteBps').props.accessibilityLabel.includes('+40%'));
  assert.ok(text(mounted.root).includes(statTreeLimitText(language,'note')));
  assert.ok(!text(mounted.root).includes(statTreeLimitText(language,'preview')));
  await act(async()=>mounted.root.findByType('LoadoutTabStrip').props.onSelect(1));
  assert.ok(host(mounted.root,'stat-tree-limit-hasteBps').props.accessibilityLabel.includes('0%'));
  assert.ok(!host(mounted.root,'stat-tree-limit-hasteBps').props.accessibilityLabel.includes(statTreeLimitText(language,'max')));
  await act(async()=>toggle().props.onPress());
  assert.equal(toggle().props.accessibilityState.expanded,false);
  await act(async()=>mounted.unmount());
 }
 assert.equal(writes,0);assert.equal(refreshes,SUPPORTED_LANGUAGES.length);
 await act(async()=>{mounted=create(React.createElement(GameLanguageProvider,{language:'en'},React.createElement(StatTreeBoardV2,{classId:'IRONWARDEN',level:38,taken:[],onChange:()=>{writes++;}})))});
 await act(async()=>host(mounted.root,'stat-tree-limits-toggle').props.onPress());
 assert.ok(text(mounted.root).includes(statTreeLimitText('en','preview')));
 await act(async()=>mounted.unmount());
 await act(async()=>{mounted=create(React.createElement(GameLanguageProvider,{language:'en'},React.createElement(StatTreeBoardV2,{classId:'IRONWARDEN',level:38,taken:[],confirmedTotals:[],onChange:()=>{writes++;}})))});
 await act(async()=>host(mounted.root,'stat-tree-limits-toggle').props.onPress());
 assert.ok(text(mounted.root).includes(statTreeLimitText('en','unavailable')));
 assert.equal(host(mounted.root,'stat-tree-limit-hasteBps'),undefined);
 await act(async()=>mounted.unmount());
 assert.equal(writes,0);
 console.log('PASS actual StatTreeScreen and Board: collapsed limits, confirmed receipt, inactive slot, local/unknown, 11 locales, 320dp / 1.55x font, no writes; all nine classes and 27 cap keys');
})().catch(error=>{console.error(error);process.exitCode=1;});
