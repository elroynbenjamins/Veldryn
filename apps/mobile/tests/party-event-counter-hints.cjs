const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('../node_modules/typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const root=path.resolve(__dirname,'../src'),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file).exports;const mod={exports:{}};cache.set(file,mod);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>{
  if(name==='react-native')return {View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView'};
  if(!name.startsWith('.'))return require(name);
  if(name.endsWith('PartyEventCombatCards'))return {partyEventCompanionName:id=>({UNIT_005:'Lantern Wisp',UNIT_008:'Dawnwing',UNIT_003:'Silverbrook Sprite'}[id]??id)};
  if(name.endsWith('GameButton'))return {GameButton:'GameButton'};
  if(name.endsWith('GameModalSurface'))return {GameModalSurface:'GameModalSurface',GameModalHeader:'GameModalHeader'};
  const target=path.resolve(path.dirname(file),name);return load(fs.existsSync(target+'.ts')?target+'.ts':target+'.tsx');
 });return mod.exports;}
const {partyEventGuardCounterHint}=load(path.join(root,'core/party-event-counter-hints.ts'));
const {PartyEventStrategyPanel}=load(path.join(root,'components/party-event/PartyEventStrategyPanel.tsx'));
const fixture=require('./fixtures/party-formation-server-record.json'),recorded=fixture.result.replay.tiers[0].formation.enemies;
const [boss,ranger,healer]=recorded;
assert.equal(healer.abilities[0].name,'Field Dressing');assert.equal(ranger.abilities[0].name,'Covering Volley');
const own={characterId:'own-2',name:'Alternate ranger',classId:'IRONWARDEN',role:'tank',level:30,loadoutId:'guard',loadoutName:'Guard preset',companionId:'UNIT_003',skillMode:'selected',counterSetup:{skills:[{name:'Rune Bash',variantIndex:2,kinds:['interrupt','protect']}],companionKinds:['heal']}};
const members=[{accountId:'me',selection:own},{accountId:'other',name:'Other',selection:{companionId:'UNIT_005'}}];
const options={accountId:'me',characters:[{...own,loadouts:[{id:'guard',name:'Guard preset'}]}],companions:[{id:'UNIT_003'},{id:'UNIT_005'},{id:'UNIT_008'}],locked:false,skillMode:'selected'};
assert.equal(partyEventGuardCounterHint(boss,members,options),undefined);
const healed=partyEventGuardCounterHint(healer,members,options);assert.equal(healed.choices[0].name,'Rune Bash');assert.equal(healed.choices[0].variant,'Guarding Rune');assert.equal(healed.choices[0].state,'saved');assert.ok(!healed.choices.some(c=>c.type==='companion'));
const volley=partyEventGuardCounterHint(ranger,members,options);assert.ok(volley.choices.some(c=>c.name==='Shieldline'&&c.variant==='Battle Line'&&c.state==='unlocked'));assert.ok(volley.choices.some(c=>c.name==='UNIT_003'&&c.state==='saved'));
assert.ok(!partyEventGuardCounterHint(ranger,members,{...options,locked:true}).choices.some(c=>c.state==='unlocked'));
assert.equal(partyEventGuardCounterHint(healer,members,{...options,characters:[{...own,characterId:'current-tank',loadouts:[]}]}).choices.length,0);
assert.equal(partyEventGuardCounterHint(healer,members,{...options,characters:[{...own,loadouts:[]}]}).choices.length,0);
assert.equal(partyEventGuardCounterHint(healer,[],options).choices.length,0);
assert.equal(partyEventGuardCounterHint({...healer,abilities:[{...healer.abilities[0],abilityId:'PRIVATE'}]},members,options),undefined);
assert.equal(partyEventGuardCounterHint({...healer,abilities:[{...healer.abilities[0],castTimeMs:0}]},members,options),undefined);
// Stonecaller cleanse variant requires lvl20 even though River Stone itself unlocks at 1.
const stone=(level)=>({...own,classId:'STONECALLER',level,counterSetup:{skills:[]},companionId:null});
const debuff={...ranger,abilities:[{...ranger.abilities[0],abilityId:ranger.enemyId+'_MOONSHOT'}]};
for(const level of [19,20]){const candidate=stone(level),rows=[{accountId:'me',selection:candidate}],opts={...options,companions:[],characters:[{...candidate,loadouts:[{id:'guard'}]}]};const choices=partyEventGuardCounterHint(debuff,rows,opts).choices;assert.equal(choices.some(c=>c.variant==='Cleansing Stream'),level>=20);}
const defaultActor={...own,skillMode:'default',companionId:'UNIT_008',counterSetup:{skills:[],companionKinds:['cleanse_dot','protect']}};
const dart={...ranger,abilities:[{...ranger.abilities[0],abilityId:ranger.enemyId+'_ECHO_DART'}]};
assert.ok(!partyEventGuardCounterHint(dart,[{accountId:'me',selection:defaultActor}],options).choices.some(c=>c.kind==='cleanse_debuff'&&c.type==='companion'));
assert.ok(partyEventGuardCounterHint(debuff,[{accountId:'me',selection:defaultActor}],options).choices.some(c=>c.kind==='cleanse_dot'&&c.type==='companion'));
// Enemy-details expansion on real component. Only the server-revealed guard is passed.
(async()=>{let tree;const strategy={version:'party-event-formation-v1',targetOrder:'healers_first',revision:1,canEdit:false,intel:{version:'party-event-formation-v1',knownEnemies:[boss,ranger],unknownCount:1}};const props={strategy,members,options,s:{},gl:v=>v,n:String,busy:false,onSave:async()=>false};const words=()=>tree.root.findAllByType('Text').map(t=>t.children.join('')).join('\n');
 await act(async()=>{tree=create(React.createElement(PartyEventStrategyPanel,props));});assert.match(words(),/Interrupt the volley/);assert.doesNotMatch(words(),/Shieldline|Field Dressing|Rune Bash/);
 await act(async()=>tree.root.findAllByType('GameButton').find(b=>b.props.title==='View enemy details').props.onPress());
 assert.match(words(),/Guard preset/);assert.match(words(),/Rune Bash/);assert.match(words(),/Shieldline/);assert.match(words(),/Silverbrook Sprite/);assert.doesNotMatch(words(),/Lantern Wisp|Field Dressing|Dawnwing/);
 await act(async()=>tree.unmount());console.log('PASS actual recorded guard fixture, mounted details, own alternate/preset, exact equipped variant, level gates, unavailable and occupied companions, locked choices, hidden intel');
})().catch(error=>{console.error(error);process.exitCode=1;});
