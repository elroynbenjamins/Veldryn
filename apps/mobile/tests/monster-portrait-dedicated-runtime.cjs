const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const ts=require('typescript');
const React=require('react');
const {create,act}=require('react-test-renderer');
const app=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(app,name),'utf8');
function load(file,mocks){
 const full=path.join(app,file),mod={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:id=>{
  if(id in mocks)return mocks[id];
  if(/\.(webp|png)$/.test(id)){const source=path.resolve(path.dirname(full),id);assert.ok(fs.existsSync(source),`missing exact art ${source}`);return source;}
  throw Error(`Unexpected dependency ${id}`);
 }});
 return mod.exports;
}
const registry=load('src/theme/monster-assets.ts',{});
const refreshed=['MOSS_RAT','IRONWOOD_WOLF','THORNLING','FIELD_WISP','ROADSIDE_BOAR','SILVERFIN_SWARM','VENOM_WEAVER','MIRE_HERON','BRIAR_HUSK','FOREST_TROLL','ANCIENT_TREANT','CAVE_SKITTER','IRONBACK_MOLE','ECHO_BAT','RUNEBOUND_MINER','GLOAM_MITE','LANTERN_WRETCH','DROWNED_PILGRIM','OATHBOUND_SQUIRE','BANNER_SHADE','FALLEN_SENTINEL','OATHGLASS_REVENANT','FALLEN_KNIGHT'];
const approved=['MOSS_RAT','IRONWOOD_WOLF','THORNLING','SAFFRON_MARAUDER','GLASS_DUNE_STRIDER','MIRAGE_SHADE','OBSERVATORY_KEEPER','ROYAL_SANDGUARD','ICEBOUND_RAIDER','SNOW_TREANT','RIME_STALKER','LAKEBOUND_SPECTER','WYRMSPINE_GUARDIAN','FIELD_WISP','ROADSIDE_BOAR','SILVERFIN_SWARM','VENOM_WEAVER','MIRE_HERON','BRIAR_HUSK','FOREST_TROLL','ANCIENT_TREANT','CAVE_SKITTER','IRONBACK_MOLE','ECHO_BAT','RUNEBOUND_MINER','GLOAM_MITE','LANTERN_WRETCH','DROWNED_PILGRIM','OATHBOUND_SQUIRE','BANNER_SHADE','FALLEN_SENTINEL','OATHGLASS_REVENANT','FALLEN_KNIGHT'];
const ids=[...read('src/content/monsters.ts').matchAll(/\{id:'([A-Z_]+)',name:/g)].map(m=>m[1]);
test('all authored monster IDs have a dedicated existing portrait, no unrelated regional alias',()=>{
 assert.equal(new Set(ids).size,50,'canonical overworld catalogue must stay complete');
 assert.equal(Object.keys(registry.monsterPortraits).length,ids.length);
 for(const id of ids){assert.ok(registry.hasMonsterPortrait(id),id);assert.equal(registry.monsterPortraitSource(id),registry.monsterPortraits[id]);assert.equal(path.basename(registry.monsterPortraitSource(id)).split('.')[0],id.toLowerCase(),id+' maps its own semantic art');}
 assert.equal(new Set(ids.map(id=>registry.monsterPortraitSource(id))).size,ids.length,'each canonical creature maps its own file');
 assert.equal(registry.monsterPortraitSource('UNKNOWN_FUTURE_MONSTER'),undefined);assert.equal(registry.hasMonsterPortrait('UNKNOWN_FUTURE_MONSTER'),false);
 for(const id of approved){const file=registry.monsterPortraitSource(id);const data=fs.readFileSync(file);assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');if(refreshed.includes(id)){assert.equal(data.toString('ascii',12,16),'VP8L');const bits=data.readUInt32LE(21);assert.equal((bits&0x3fff)+1,256);assert.equal(((bits>>>14)&0x3fff)+1,256);assert.equal((bits>>>28)&1,1,'real alpha');assert.ok(data.length<120*1024,'individual refreshed runtime sprite budget');}}
 assert.equal(registry.regionalMonsterPortraitCell('SUNSCAR_SCORPION').column,0,'legacy atlas coordinates stay available');
 assert.equal(registry.newRegionalMonsterPortraitCell('DUSTVEIL_RUNNER').row,0,'new atlas coordinates stay available');
});
test('mounted portrait frame uses the exact approved sources in codex and hunting, retains hidden silhouette and fallback',async()=>{
 global.IS_REACT_ACT_ENVIRONMENT=true;
 const color={good:'#0a0',accent:'#fa0'};
 const Frame=load('src/components/MonsterPortraitFrame.tsx',{
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View:'View',Image:'Image',Text:'Text',Animated:{View:'AnimatedView'},StyleSheet:{create:x=>x,hairlineWidth:1,absoluteFill:{}}},
  '../theme/monster-assets':registry,'../theme/theme':{radii:{sm:4,md:8}},'../theme/ThemeContext':{useGameTheme:()=>color},'../core/balance-zone':{balanceZone:z=>z},
  '../i18n/content-text':{contentText:(_,value)=>value},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/visuals':{visualText:(_,value)=>value},'./anim/motion':{useMotionEnabled:()=>false,useLoopProgress:()=>({interpolate:()=>1})}
 }).MonsterPortraitFrame;
 const monster=id=>({id,name:id,zone:'Sunscar',level:30});let renderer;
 try{
  for(const id of approved){
   const codex=React.createElement(Frame,{monster:monster(id),size:64,framed:true,silhouette:true});
   await act(async()=>{if(!renderer)renderer=create(codex);else renderer.update(codex)});
   let image=renderer.root.findByType('Image');assert.equal(image.props.source,registry.monsterPortraitSource(id),id+' hidden codex silhouette uses its real shape');assert.equal(image.props.style[1].tintColor,'#04080C');
   await act(async()=>renderer.update(React.createElement(Frame,{monster:monster(id),size:116,framed:false,active:true,reduceMotion:true})));
   image=renderer.root.findByType('Image');assert.equal(image.props.source,registry.monsterPortraitSource(id),id+' hunting portrait reuses exact source');assert.equal(image.props.resizeMode,'contain');assert.equal(image.props.style[0].width,106);assert.equal(image.props.style[1],undefined);
  }
  await act(async()=>renderer.update(React.createElement(Frame,{monster:monster('UNKNOWN_FUTURE_MONSTER')})));
  assert.equal(renderer.root.findAllByType('Image').length,0,'unknown future enemy renders fallback safely');
 }finally{if(renderer)await act(async()=>renderer.unmount());}
});
