/** Exact visual asset routing + mounted trail preview: no hidden node art before vote. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('../node_modules/typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=path.resolve(__dirname,'../src'),cache=new Map();
const native={View:'View',Image:'Image',Pressable:'Pressable',Text:'Text'};
const color={good:'#6f6',bad:'#f66',muted:'#aaa',accent:'#db7',accentSoft:'#fe9',panel2:'#222',lineStrong:'#444'};
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>{
  if(name==='react-native')return native;
  if(!name.startsWith('.'))return require(name);
  if(name.endsWith('.webp'))return path.resolve(path.dirname(file),name);
  if(name.endsWith('/ThemeContext'))return {useGameTheme:()=>color};
  if(name.endsWith('/starter-item-names'))return {localizedItemName:(_,id)=>id};
  if(name.endsWith('/GameButton'))return {GameButton:'GameButton'};
  if(name.endsWith('/PartyEventFinaleReplay'))return {PartyEventFinaleReplay:'Replay'};
  if(name.endsWith('/PartyEventGuide'))return {PartyEventGuide:'Guide',PartyEventHelpButton:'Help'};
  const target=path.resolve(path.dirname(file),name);
  return load(fs.existsSync(target+'.ts')?target+'.ts':target+'.tsx');
 });
 return mod.exports;
}
const art=load(path.join(src,'theme/party-event-art.ts'));
const families=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'],glyphs=['contract','cache','camp','danger','unknown','toll','shrine','plunder','ambush','encounter','elite','finale'];
function dimensions(file){
 const bytes=fs.readFileSync(file);assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 const tag=bytes.subarray(12,16).toString();
 if(tag==='VP8X')return {width:bytes.readUIntLE(24,3)+1,height:bytes.readUIntLE(27,3)+1,alpha:!!(bytes[20]&16)};
 if(tag==='VP8L'){
  assert.equal(bytes[20],0x2f);const bits=bytes.readUInt32LE(21);
  return {width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1,alpha:!!(bits&(1<<28))};
 }
 assert.equal(tag,'VP8 ');return {width:bytes.readUInt16LE(26)&0x3fff,height:bytes.readUInt16LE(28)&0x3fff,alpha:false};
}
const seen=new Set();
for(const f of families){
 const slug=f.replaceAll('_','-'),b=art.partyEventBannerArt(f);assert.equal(path.basename(b),'party-'+slug+'.webp');assert.deepEqual(dimensions(b),{width:1280,height:720,alpha:false});seen.add(b);
 for(const kind of ['encounter','elite']){
  const e=art.partyEventDailyEnemyArt(f,kind);assert.equal(path.basename(e),'party-enemy-'+slug+'-'+kind+'.webp');assert.deepEqual(dimensions(e),{width:256,height:256,alpha:true});assert.notEqual(e,art.partyEventBossPortraitArt(f));seen.add(e);
 }
}
for(const g of glyphs){const a=art.partyEventPathGlyphArt(g);assert.equal(path.basename(a),'party-path-'+g+'.webp');assert.deepEqual(dimensions(a),{width:96,height:96,alpha:true});seen.add(a);}
assert.equal(seen.size,24);assert.equal(art.partyEventDailyEnemyArt('unreleased','encounter'),undefined);assert.equal(art.partyEventPathGlyphArt('__proto__'),undefined);
const content=load(path.join(src,'content/party-event-content.ts'));
for(const f of families)for(const row of content.partyEventPathGuide(f).rows)assert.ok(art.partyEventPathGlyphArt(row.glyph));
const replaySource=fs.readFileSync(path.join(src,'components/party-event/PartyEventFinaleReplay.tsx'),'utf8');
assert.ok(replaySource.includes("encounter?partyEventDailyEnemyArt(event.family,encounter.elite?'elite':'encounter'):partyEventBossPortraitArt(event.family)"),'actual daily replay selects real family and tier portrait, finale unchanged');
const {PartyEventTrail}=load(path.join(src,'components/party-event/PartyEventTrail.tsx'));
const {PartyEventPathGlyph}=load(path.join(src,'components/party-event/PartyEventPathGlyph.tsx'));
async function main(){
 let tree;const close=()=>{};const options=[{slot:1,sign:'danger',votes:0},{slot:2,sign:'cache',votes:1},{slot:3,sign:'unknown',votes:0}];
 const fork={day:1,status:'resolved',chosenSlot:1,node:'elite',outcome:{won:true,fought:true,replay:{recorded:true}},options,ownSlot:1};
 const open={day:2,status:'open',chosenSlot:null,node:null,outcome:null,options,ownSlot:2,closesAt:'time'};
 const props={event:{family:'nightfall_hunt',path:{day:2,forks:[fork,open]}},busy:false,over:false,clock:()=>'',s:{},gl:x=>x??'',n:String,language:'en',onPathVote:close};
 await act(async()=>{tree=create(React.createElement(PartyEventTrail,props))});
 const images=()=>tree.root.findAllByType('Image').map(x=>x.props.source);
 assert.deepEqual(images().map(a=>path.basename(a)),['party-path-danger.webp','party-path-cache.webp','party-path-unknown.webp'],'unresolved vote displays signs only, never hidden enemy composition');
 await act(async()=>tree.root.findAllByType('GameButton').find(x=>x.props.title==='View full path').props.onPress());
 assert.deepEqual(images().map(a=>path.basename(a)),['party-enemy-nightfall-hunt-elite.webp'],'resolved elite preview uses exact family art only');
 await act(async()=>tree.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel?.includes('Watch the fight')).props.onPress());
 assert.equal(tree.root.findByType('Replay').props.encounter.elite,true);assert.equal(tree.root.findByType('Replay').props.encounter.enemy,'Den Mother');
 await act(async()=>tree.unmount());
 await act(async()=>{tree=create(React.createElement(PartyEventPathGlyph,{kind:'cache',fallback:'◆',color:'#abcdef',size:14}))});
 assert.deepEqual(tree.root.findByType('Image').props.style,{width:14,height:14,tintColor:'#abcdef',flexShrink:0});
 await act(async()=>tree.update(React.createElement(PartyEventPathGlyph,{kind:'future',fallback:'?',color:'#abcdef',size:14})));
 assert.equal(tree.root.findByType('Text').children.join(''),'?');await act(async()=>tree.unmount());
 console.log('PASS 24 Party Event art dimensions, semantic mappings, hidden-vote and resolved portrait mount, tint and legacy fallback');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
