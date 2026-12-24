// Run from the existing Skills 2.0 UI suite. No network or player data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const read=p=>fs.readFileSync(path.resolve(__dirname,'../src',p),'utf8');
const load=(file,deps={})=>{
 const mod={exports:{}},result=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},reportDiagnostics:true});
 assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+' transpiles');
 const resolve=id=>Object.hasOwn(deps,id)?deps[id]:require(id);
 new Function('require','module','exports',result.outputText)(resolve,mod,mod.exports);
 return mod.exports;
};
const bridge=load('core/skills-v2-server-bridge.ts');
const validator=load('core/choice-loadout-skill-draft-v2.ts');
const catalogue=JSON.parse(read('content/skills-v2-preview.ts').match(/export const SKILLS_V2_DESIGN_CATALOGUE=([\s\S]*?) as const;/)[1]);
const buildFixture=(entry,level)=>{
 const content={name:'Wayfinder',role:'Damage',resource:'Focus',cap:5,coreSpender:'Shot',
  specializations:entry.s.map(([name,capstone])=>({name,capstone,theme:'Theme',earlyStyle:'Style'})),
  skills:entry.a.map(([name,cooldownSeconds,variants])=>({name,cooldownSeconds,variants,description:'Skill',variantEffects:variants.map(v=>v)})),
  branches:entry.p.map((nodes,i)=>({name:'Branch '+i,nodes,nodeDescriptions:nodes.map(n=>n)}))};
 const options={activeSlots:level>=10?3:2,requireFullActiveSlots:true,talentPoints:[10,15,20,25,30,35,40,45,50].filter(x=>level>=x).length,signatureSlots:level>=30?2:0,
  specializations:content.specializations.map((s,i)=>({id:'s'+i,label:s.name,unlocked:level>=10,capstoneId:'c'+i,capstoneUnlocked:level>=50})),
  skills:content.skills.map((s,i)=>({id:'a'+i,label:s.name,unlocked:level>=[1,1,10,20,30,40][i],defaultVariantId:'v'+i+'0',variants:s.variants.map((v,k)=>({id:'v'+i+k,label:v,unlocked:k===0||level>=20}))})),
  talents:content.branches.flatMap((b,i)=>b.nodes.map((label,j)=>({id:'t'+i+j,label,branch:i,index:j,unlocked:level>=[10,20,30][j],maxRank:3,prerequisite:j?{id:'t'+i+(j-1),rank:j===2?2:1}:null})))};
 const draft={specialization:0,capstoneEquipped:level>=50,equipped:level>=10?[0,1,2]:[0,1],variants:{},talentRanks:{},signatureIds:[]};
 return {content,options,draft};
};
let cases=0;
for(const entry of Object.values(catalogue))for(const level of [1,9,10,19,20,30,49,50,60]){
 const {content,options,draft}=buildFixture(entry,level);
 if(level>=10)draft.talentRanks['0:0']=1;
 if(level>=20)draft.variants[0]=1;
 if(level>=30)draft.signatureIds=['0:0'];
 const saved=bridge.skillsDraftToServerV2(draft,content,options);
 assert.ok(saved);
 assert.equal(saved.specializationId,level>=10?'s0':null);
 assert.equal(saved.capstoneId,level>=50?'c0':null);
 const unequipped={...draft,capstoneEquipped:false};
 const without=bridge.skillsDraftToServerV2(unequipped,content,options);
 assert.equal(without.capstoneId,null,'unrelated edits must not auto-equip an absent capstone');
 assert.deepEqual(bridge.skillsDraftFromServerV2(without,content,options),unequipped);
 assert.equal(bridge.skillsDraftFromServerV2({...saved,capstoneId:'unknown'},content,options),null);
 assert.deepEqual(validator.skillDraftIssuesV2(saved,options),[]);
 assert.deepEqual(bridge.skillsDraftFromServerV2(saved,content,options),draft);
 assert.equal(bridge.skillsDraftToServerV2({...draft,variants:{0:99}},content,options),null);
 assert.equal(bridge.skillsDraftFromServerV2({...saved,activeSkills:[{skillId:'unknown',variantId:'unknown'}]},content,options),null);
 assert.equal(bridge.skillsDraftFromServerV2({...saved,talentRanks:{unknown:1}},content,options),null);
 if(level<20)assert.equal(bridge.skillsDraftToServerV2({...draft,variants:{0:1}},content,options),null);
 cases++;
}
console.log('PASS '+cases+' class/level serialization and readback cases; no locked capstones or silent variant fallback');

const {content,options,draft}=buildFixture(Object.values(catalogue)[0],20);
const saved=bridge.skillsDraftToServerV2(draft,content,options);
const alt={...saved,talentRanks:{t00:1}};
const native={Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:400,fontScale:1})};
const colors=new Proxy({},{get:()=> '#888888'}),numbers=new Proxy({},{get:()=>8});
const {SkillsV2PreviewScreen}=load('screens/SkillsV2PreviewScreen.tsx',{
 'react-native':native,
 '../components/LoadoutTabStrip':{LoadoutTabStrip:'LoadoutTabStrip'},
 '../components/CombinedClassMasteryV2':{CombinedClassMasteryV2:'CombinedClassMasteryV2'},
 '../content/skills-v2-preview':{skillsV2PreviewFor:()=>content},
 '../core/choice-loadout-repository-v2':{CHOICE_LOADOUT_SLOT_COUNT:2},
 '../core/skills-v2-server-bridge':bridge,
 '../core/choice-loadout-skill-draft-v2':validator,
 '../components/Panel':{Panel:'Panel'},
 '../components/GameUiV2':{SectionV2:'SectionV2',DisclosureV2:'DisclosureV2',TabsV2:'TabsV2'},
 '../components/ClassResourceMeterV2':{ClassResourceMeterV2:'ClassResourceMeterV2'},
 '../components/GameButton':{GameButton:'GameButton'},
 '../theme/ThemeContext':{useGameTheme:()=>colors},
 '../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#888888'},
 '../theme/theme':{radii:numbers,spacing:numbers,typography:{}},
 '../i18n/content-text':{contentText:(_,x,p)=>(x??'').replace(/\{(\w+)\}/g,(m,k)=>p?.[k]??m)},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/screen-copy-c':{textC:(_,x,p)=>x.replace(/\{(\w+)\}/g,(m,k)=>p?.[k]??m)},
 '../components/SkillIconV2':{SkillIconV2:'SkillIconV2'}
});
const fixtureView=(id='char-a',busy=false)=>({characterId:id,classId:'WAYFINDER',version:'test',revision:7,level:20,busy,activeSlot:1,skillOptions:options,slots:[
 {slot:0,allowed:true,name:'First',skillCount:3,activationAllowed:true,skills:saved},
 {slot:1,allowed:true,name:'Second',skillCount:3,activationAllowed:true,skills:alt}
]});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}};
async function main(){
 let view=fixtureView(),reads=0,calls=[],flight;
 const repo={characterId:'char-a',accountId:'account-a',classId:'WAYFINDER',refresh:async()=>{reads++;return view;},execute:request=>{calls.push(request);flight=deferred();return flight.promise;}};
 const huntState={account:{longTermAccountScopeId:'account-a'},character:{id:'char-a',classId:'WAYFINDER'},activity:{kind:'combat',soloHuntTreeV2:{accountId:'account-a',characterId:'char-a',compactSkills:{classId:'WAYFINDER',direct:[],support:[]},omittedEffects:['passive:t00','capstone:c0','effect:WF_SHOT:v2:0']}}};
 const props={classId:'WAYFINDER',level:50,characterId:'char-a',loadoutRepository:repo,initialTab:'talents',state:huntState};
 let tree;
 const root=()=>tree.root;
 const tabs=()=>root().findByType('LoadoutTabStrip');
 const add=()=>root().findAllByType('Pressable').find(x=>x.props.accessibilityLabel?.includes('Add '));
 const flatten=node=>typeof node==='string'?node:Array.isArray(node)?node.map(flatten).join(''):node?.children?node.children.map(flatten).join(''):'';
 const text=()=>flatten(tree.toJSON());
 await act(async()=>{tree=create(React.createElement(SkillsV2PreviewScreen,props));});
 assert.equal(tabs().props.selectedIndex,1,'opens equipped server slot');
 assert.equal(calls.length,0,'hydration never saves');
 assert.ok(text().includes('3 skill or talent mechanics are not applied'));
 assert.ok(text().includes(content.branches[0].nodes[0]),'omitted talent name is shown');
 assert.ok(text().includes('2 available / 3 earned'),'character combat level, not mastery level, controls talents');
 await act(async()=>tabs().props.onSelect(0));
 assert.equal(calls.length,0,'switching slots never writes previous slot draft');
 assert.ok(text().includes('3 available / 3 earned'));
 assert.ok(!text().includes('Current hunt:'),'inactive loadout cannot claim live profile coverage');
 await act(async()=>tabs().props.onSelect(1));
 assert.equal(calls.length,0);
 assert.ok(text().includes('2 available / 3 earned'));
 await act(async()=>add().props.onPress());
 assert.equal(calls.length,1);
 assert.equal(calls[0].slot,1);
 assert.equal(calls[0].expectedRevision,7);
 assert.deepEqual(calls[0].selected.talentRanks,{t00:2});
 assert.equal(calls[0].selected.capstoneId,null);
 assert.ok(add().props.disabled,'pending save locks edits');
 assert.ok(text().includes('2 available / 3 earned'),'unconfirmed edit does not alter shown invested points');
 await act(async()=>add().props.onPress());
 assert.equal(calls.length,1,'rapid duplicate tap cannot issue another write');
 view={...view,revision:8,slots:[view.slots[0],{...view.slots[1],skills:calls[0].selected}]};
 await act(async()=>flight.resolve(view));
 assert.ok(text().includes('1 available / 3 earned'),'confirmed change is displayed');
 assert.ok(text().includes('Skills and talents saved.'));
 await act(async()=>add().props.onPress());
 assert.equal(calls.length,2);
 const before=reads;
 await act(async()=>flight.reject(Error('choice_loadout_stale_revision')));
 assert.equal(reads,before+1,'refresh actually runs after rejected save');
 assert.ok(text().includes('choice_loadout_stale_revision'));
 assert.ok(add().props.disabled);
 assert.ok(text().includes('1 available / 3 earned'),'failed edit leaves confirmed talent allocation');
 const refresh=()=>root().findAllByType('GameButton').find(x=>x.props.title==='Refresh saved build');
 await act(async()=>refresh().props.onPress());
 assert.equal(add().props.disabled,false);
 view={...view,busy:true};
 // A failed/blocked save can recover without a destructive change; reopen
 // reproduces the authoritative busy view rather than a local default.
 await act(async()=>tree.unmount());
 await act(async()=>{tree=create(React.createElement(SkillsV2PreviewScreen,props));});
 assert.ok(add().props.disabled);
 assert.ok(text().includes('Finish or stop your current encounter'));
 assert.equal(calls.length,2);
 view={...view,busy:true,busyReason:'combat',deferredSkillEdit:true};
 await act(async()=>tree.unmount());
 await act(async()=>{tree=create(React.createElement(SkillsV2PreviewScreen,props));});
 assert.equal(add().props.disabled,false,'only explicit server capability enables hunt editing');
 assert.ok(text().includes('Your current hunt keeps its existing skills and talents.'));
 await act(async()=>add().props.onPress());
 assert.equal(calls.length,3);
 view={...view,revision:9,slots:[view.slots[0],{...view.slots[1],skills:calls[2].selected}]};
 await act(async()=>flight.resolve(view));
 assert.ok(text().includes('Skills and talents saved for your next hunt.'));
 view={...view,busyReason:'dungeon',deferredSkillEdit:undefined};
 await act(async()=>tree.unmount());
 await act(async()=>{tree=create(React.createElement(SkillsV2PreviewScreen,props));});
 assert.ok(add().props.disabled,'dungeon remains locked');
 view=fixtureView('char-b');
 const other={...repo,characterId:'char-b',accountId:'account-b'};
 await act(async()=>tree.update(React.createElement(SkillsV2PreviewScreen,{...props,characterId:'char-b',loadoutRepository:other,initialSlot:0})));
 assert.equal(tabs().props.selectedIndex,0);
 assert.equal(calls.length,3,'character/account change never persists the previous draft');
 assert.ok(text().includes('3 available / 3 earned'));
 await act(async()=>tree.update(React.createElement(SkillsV2PreviewScreen,{...props,loadoutRepository:undefined})));
 assert.equal(add(),undefined,'live character without server readback cannot edit local defaults');
 assert.ok(text().includes('Your saved build is unavailable'));
 await act(async()=>tree.unmount());
 console.log('PASS mounted Skills/Talents: hydration, slots, level, receipt, duplicate tap, rejection recovery, busy and account switch');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
