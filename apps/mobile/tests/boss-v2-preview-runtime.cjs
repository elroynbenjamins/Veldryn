/**
 * Runtime behavioral tests for the *pure mobile presentation projection*.
 * Uses already-installed TypeScript to load isolated content modules; no
 * React Native, Expo, game state or network access required.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const NodeModule=require('node:module');
const root=path.resolve(__dirname,'../src/content');
const modules={};
function load(name){
 if(modules[name])return modules[name];
 const file=path.join(root,name+'.ts');
 const source=fs.readFileSync(file,'utf8');
 const js=ts.transpileModule(source,{
  fileName:file,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
 }).outputText;
 const mod=new NodeModule(file,module);
 mod.filename=file;
 mod.paths=NodeModule._nodeModulePaths(path.dirname(file));
 mod.require=(id)=>{
  if(['./boss-v2-preview-locales','./skills-v2-preview','./skills-v2-preview-descriptions','./skill-effects-v2','./server-skill-visual-identity-v2','./party-visual-anchors-v2','./combat-portrait-policy-v2','./combat-replay-cues-v2'].includes(id))return load(id.slice(2));
  throw Error('Unapproved runtime import: '+id);
 };
 // Compile only the two checked-in fixed-id content modules, not app routes.
 mod._compile(js,file);
 modules[name]=mod.exports;
 return mod.exports;
}
const locale=load('boss-v2-preview-locales');
const replay=load('boss-v2-replay-preview');
assert.equal(locale.BOSS_V2_PREVIEW_PUBLIC_ENABLED,false);
assert.equal(locale.BOSS_V2_CAST_IDS.length,20);
for(const lang of ['en','es','de','ru','tr']){
 assert.equal(locale.bossV2Locale(lang+'-XX'),lang);
 assert.ok(locale.bossV2Words(lang).legacyMoves,
  'Existing boss mechanics must be explained in each language');
 for(const id of locale.BOSS_V2_CAST_IDS){
  const copy=locale.bossV2LocalizedCast(id,lang);
  assert.ok(copy&&copy.name&&copy.tell&&copy.counter&&copy.fallback);
 }
}
assert.equal(locale.bossV2Locale('fr-FR'),'en');
assert.equal(locale.bossV2LocalizedCast('UNTRUSTED_ATTACK','en'),null);

const cast=(id,ms,interruptible)=>({
 abilityId:id,castMs:ms,interruptible,
 name:'untrusted arbitrary title',tell:'untrusted arbitrary tell',
 counter:'untrusted counter',fallback:'untrusted fallback',
});
const preview={
 bossId:'BOSS_EXP_SOLAR',bossName:'The Buried Heliarch',
 casts:[cast('SOLAR_V2_SUNFALL',1800,true)],
 phases:[
  {phaseId:'SOLAR_V2_PHASE_70',name:'Solar Ascendance',hpPercent:70},
  {phaseId:'SOLAR_V2_PHASE_35',name:'Cracked Corona',hpPercent:35},
 ],
};
const start=[
 {atMs:0,type:'combat_start'},
 {atMs:1000,type:'cast_start',actorId:preview.bossId,
  abilityId:'SOLAR_V2_SUNFALL'},
];
assert.deepEqual(replay.projectBossV2Replay(preview,start,1500),{
 currentCast:{abilityId:'SOLAR_V2_SUNFALL',durationMs:1800,remainingMs:1300},
 latestPhase:null,currentAtMs:1500,
});
assert.equal(replay.projectBossV2Replay(preview,start,1500).currentCast?.remainingMs,1300);
assert.equal(replay.projectBossV2Replay(preview,start,1000).currentCast?.remainingMs,1800,
 'Server replay cursor controls time, not the device clock');
const completed=[...start,
 {atMs:2800,type:'cast_complete',actorId:preview.bossId,
  abilityId:'SOLAR_V2_SUNFALL'},
 {atMs:3100,type:'phase',actorId:preview.bossId,
  abilityId:'SOLAR_V2_PHASE_70'},
];
assert.deepEqual(replay.projectBossV2Replay(preview,completed,3200),{
 currentCast:null,latestPhase:{phaseId:'SOLAR_V2_PHASE_70',hpPercent:70},
 currentAtMs:3200,
});
const interrupted=[...start,{atMs:1450,type:'interrupt',actorId:'HERO',
 targetId:preview.bossId,interruptedAbilityId:'SOLAR_V2_SUNFALL'}];
assert.equal(replay.projectBossV2Replay(preview,interrupted,1600).currentCast,null);
assert.equal(replay.projectBossV2Replay(preview,[...start,
 {atMs:2000,type:'death',actorId:preview.bossId}],2300).currentCast,null);
const invalid=[
 [{...preview,bossId:'UNKNOWN_BOSS'},start],
 [{...preview,bossId:'__proto__'},start],
 [{...preview,bossId:'constructor'},start],
 [{...preview,casts:[null]},start],
 [{...preview,phases:[null,preview.phases[1]]},start],
 [{...preview,casts:[cast('SOLAR_V2_SUNFALL',1200,true)]},start],
 [{...preview,casts:[cast('SOLAR_V2_SUNFALL',1800,false)]},start],
 [{...preview,casts:[cast('BELLBEAST_V2_SHATTER',2000,true)]},start],
 [{...preview,phases:[preview.phases[0],{...preview.phases[1],hpPercent:30}]},start],
 [preview,[...start,{atMs:500,type:'phase'}]],
];
for(const [suspect,events] of invalid)
 assert.equal(replay.projectBossV2Replay(suspect,events,2000),null);
assert.equal(replay.projectBossV2Replay(preview,start,-1),null);
assert.equal(replay.projectBossV2Replay(preview,start,180001),null);
assert.equal(replay.projectBossV2Replay(preview,Array(5001).fill(start[0]),1000),null);

for(const [bossId,info] of Object.entries(replay.BOSS_V2_PRESENTATION_IDS)){
 assert.equal(info.phases.length,2,bossId);
 const known={bossId,bossName:'Trusted name',
  casts:info.casts.map(id=>({
   ...cast(id,({
    ROOT_V2_LIVING_BARK:1200,BELL_V2_SOUL_CURSE:1350,
    BELL_V2_VEIL_MIRROR:1150,SOLAR_V2_SUNFALL:1800,
    SPHINX_V2_MIRAGE:1200,BELLBEAST_V2_SHATTER:2000,
    CANTOR_V2_DISSONANCE:1500,
    WB_HOLLOWROOT_V2_ROOT_GRASP:1800,WB_HOLLOWROOT_V2_BARK_SHELL:1200,
    WB_SUNSCAR_V2_MOLTEN_ERUPTION:1600,
    WB_FROSTMARCH_V2_GLACIAL_HOWL:1700,WB_FROSTMARCH_V2_PERMAFROST:1100,
    PE_V2_RALLY_CLEAVE:1400,PE_V2_IRON_BARRICADE:1100,
    PE_V2_RENDING_HOWL:1500,PE_V2_HUNTER_LUNGE:1200,
    PE_V2_RUNE_STORM:1750,PE_V2_STONE_HEART:1050,
    PE_V2_SHADOW_ECHO:1650,PE_V2_MIRROR_VEIL:1250,
   })[id],[
    'SOLAR_V2_SUNFALL','BELLBEAST_V2_SHATTER','CANTOR_V2_DISSONANCE',
    'WB_HOLLOWROOT_V2_ROOT_GRASP','WB_SUNSCAR_V2_MOLTEN_ERUPTION','WB_FROSTMARCH_V2_GLACIAL_HOWL',
    'PE_V2_RALLY_CLEAVE','PE_V2_RENDING_HOWL','PE_V2_HUNTER_LUNGE','PE_V2_RUNE_STORM','PE_V2_SHADOW_ECHO',
   ].includes(id)),
  })),
  phases:info.phases.map((id,i)=>({phaseId:id,name:id,
   hpPercent:i===0?70:35})),
 };
 assert.ok(replay.projectBossV2Replay(known,[],0),bossId);
}
console.log('PASS: six bosses, seven authored casts, five locales, replay cursor and phase projection, interrupts, spoofed profiles, stale phase, tamper rejection');


const art=load('elemental-effects-v2');
for(const id of Object.keys(art.ELEMENT_PIXEL_ART_V2)){
 const frames=[0,1,2].map(frame=>art.pixelRunsV2(id,frame));
 assert.equal(new Set(frames.map(x=>JSON.stringify(x))).size,3);
 for(const frame of frames){
  assert.ok(frame.length>0&&frame.length<=48);
  assert.ok(frame.every(r=>r.x>=0&&r.y>=0&&r.y<9&&r.width>0&&r.x+r.width<=9&&/^#[0-9A-F]{6}$/.test(r.color)));
 }
}
const {projectReplayCuesV2:project}=load('combat-replay-cues-v2');
const e=(atMs,type,amount,extra={})=>({atMs,type,amount,actorId:'hero',targetId:'boss',...extra});
const rows=[e(100,'damage',12),e(200,'cast_start'),e(300,'miss'),e(300,'damage',20,{critical:true}),e(310,'heal',0),e(320,'heal',4,{targetId:'hero'}),e(330,'shield',3,{targetId:'hero'}),e(340,'damage',0),e(350,'damage',7,{actorId:'outsider'}),e(360,'capstone_trigger',undefined,{abilityId:'v2:capstone:ironwarden:oathkeeper'}),e(370,'passive_trigger',undefined,{abilityId:'v2:passive:ironwarden:iron_skin'})];
const call=(events,serverCursorMs,previous,extra={})=>project({encounterId:'fight-a',actorIds:['hero','boss'],events,serverCursorMs,foreground:true,previous,...extra});
const initial=call(rows,200);assert.deepEqual(initial.cues,[]);
const batch=call(rows,330,initial.cursor);
assert.deepEqual(batch.cues.map(c=>c.kind),['miss','critical','heal','shield']);
assert.deepEqual(call(rows,330,batch.cursor).cues,[]);
const equalTime=call([...rows.slice(0,7),e(330,'damage',1)],330,batch.cursor);
assert.deepEqual(equalTime.cues.map(c=>c.kind),['hit']);
const final=call(rows,370,batch.cursor);
assert.deepEqual(final.cues.map(c=>c.kind),['capstone','passive']);
assert.deepEqual(call(rows,200,final.cursor).cues,[]);
assert.deepEqual(call(rows,370,initial.cursor,{encounterId:'fight-b'}).cues,[]);
const hidden=call(rows,330,initial.cursor,{foreground:false});
assert.deepEqual(hidden.cues,[]);assert.deepEqual(call(rows,370,hidden.cursor).cues,[]);
assert.deepEqual(call(rows,2000,initial.cursor).cues,[]);
assert.equal(call([e(10,'damage',1),e(9,'damage',1)],20).cursor,null);
assert.equal(call(rows,-1).cursor,null);
assert.equal(call(rows,370,undefined,{actorIds:['hero','hero']}).cursor,null);
const crowd=Array.from({length:10},(_,i)=>e(100+i,'damage',1));
const cap=call(crowd,110,call(crowd,0).cursor);
assert.equal(cap.cues.length,4);assert.deepEqual(cap.cues.map(c=>c.index),[6,7,8,9]);
console.log('PASS: elemental frame bounds and outcome replay cues, same-timestamp append, scope, freshness, background, rewind and cap');


const identity=load('server-skill-visual-identity-v2');
const catalogue=load('skills-v2-preview');
const slug=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
let mapped=0,capstoneCount=0,passiveCount=0;
for(const [classId,baseIds] of Object.entries(identity.SERVER_BASE_VISUAL_IDS_V2)){
 const cls=catalogue.SKILLS_V2_DESIGN_CATALOGUE[catalogue.SKILLS_V2_CLASS_NAMES[classId]];
 assert.equal(Object.keys(baseIds).length,6);
 for(const [id,name] of Object.entries(baseIds)){
  const skill=cls.a.find(s=>s[0]===name);
  assert.ok(skill);
  for(let i=0;i<3;i++){
   const visual=identity.resolveServerVisualIdentityV2(classId,id+':v2:'+i);
   assert.equal(visual.kind,'skill');assert.equal(visual.name,name);assert.equal(visual.variant,skill[2][i]);assert.ok(visual.visual);mapped++;
  }
  assert.equal(identity.resolveServerVisualIdentityV2(classId,id),undefined);
  assert.equal(identity.resolveServerVisualIdentityV2(classId,id+':v2:3'),undefined);
 }
 for(const [,name] of cls.s){
  const visual=identity.resolveServerVisualIdentityV2(classId,'v2:capstone:'+slug(classId)+':'+slug(name));
  assert.equal(visual.kind,'capstone');assert.ok(visual.visual);capstoneCount++;
 }
 for(const branch of cls.p)for(const name of branch){
  const visual=identity.resolveServerVisualIdentityV2(classId,'v2:passive:'+slug(classId)+':'+slug(name));
  assert.equal(visual.kind,'passive');assert.equal(visual.visual,undefined);passiveCount++;
 }
}
assert.deepEqual([mapped,capstoneCount,passiveCount],[162,18,81]);
assert.equal(identity.resolveServerVisualIdentityV2('BASTION','IW_TAUNT:v2:0'),undefined);
assert.equal(identity.resolveServerVisualIdentityV2('IRONWARDEN','v2:capstone:ironwarden:forged'),undefined);
const status=load('persistent-combat-visuals-v2');
const scope={encounterId:'qa-fight',actorId:'hero',serverCursorMs:1000};
const snapshot={encounterId:scope.encounterId,actorId:scope.actorId,atMs:1000,alive:true,downed:false,shield:10,periodic:[{kind:'dot',tag:'bleed',expiresAt:2000},{kind:'dot',tag:'bleed',expiresAt:2500},{kind:'hot',expiresAt:2000},{kind:'dot',tag:'poison',expiresAt:1000}],modifiers:[{kind:'buff',tag:'haste',expiresAt:2000},{kind:'buff',tag:'elemental_ward',expiresAt:2000},{kind:'debuff',tag:'damage_taken',expiresAt:2000}]};
assert.deepEqual(status.projectPersistentVisualsV2(snapshot,scope),['barrier','ward','healing','haste','bleed','debuff']);
assert.deepEqual(status.projectPersistentVisualsV2({...snapshot,shield:0,periodic:[],modifiers:[]},scope),[]);
for(const patch of [{atMs:999},{actorId:'enemy'},{encounterId:'other'},{alive:false},{downed:true},{shield:-1},{periodic:[{kind:'dot',expiresAt:NaN}]}])assert.deepEqual(status.projectPersistentVisualsV2({...snapshot,...patch},scope),[]);
assert.deepEqual(status.projectPersistentVisualsV2({...snapshot,periodic:[{kind:'dot',damageType:'shadow',expiresAt:2000}],modifiers:[],shield:0},scope),['dot']);
console.log('PASS: 162 exact compiled variant IDs, 18 capstones, 81 passive identities, scoped persistent status snapshots');


const cueVisual=load('replay-cue-visuals-v2');
const cue=(kind,abilityId)=>({kind,abilityId,index:0,atMs:100,actorId:'hero',targetId:'boss'});
let reactiveCount=0;
for(const [classId,names] of Object.entries(cueVisual.REACTIVE_VISUAL_NAMES_V2)){
 for(const name of names){
  const visual=cueVisual.replayCueVisualV2(cue('passive','V2_PASSIVE:'+name),classId);
  assert.equal(visual.label,name);assert.equal(visual.targetId,'hero');assert.equal(visual.shape,'rune');reactiveCount++;
 }
}
assert.equal(reactiveCount,31);
assert.equal(cueVisual.replayCueVisualV2(cue('passive','V2_PASSIVE:Second Wind'),'IRONWARDEN'),undefined);
assert.equal(cueVisual.replayCueVisualV2(cue('passive','V2_PASSIVE:forged'),'IRONWARDEN'),undefined);
assert.equal(cueVisual.replayCueVisualV2(cue('capstone','v2:capstone:ironwarden:oathkeeper'),'IRONWARDEN').targetId,'hero');
assert.equal(cueVisual.replayCueVisualV2(cue('capstone','v2:capstone:ironwarden:oathkeeper'),'BASTION'),undefined);
for(const [kind,shape] of [['hit','impact'],['miss','mark'],['heal','heal'],['shield','shield']]){
 assert.equal(cueVisual.replayCueVisualV2(cue(kind,'IW_WARD:v2:0'),'IRONWARDEN').shape,shape);
}
const actualPassive=[e(100,'passive_trigger',undefined,{abilityId:'V2_PASSIVE:Last Bastion'})];
assert.equal(call(actualPassive,100,call(actualPassive,0).cursor).cues[0].kind,'passive');
console.log('PASS: 31 class-scoped reactive identities, actual event ID, confirmed outcome precedence and capstone guard');


const anchors=[{id:'hero',x:.23,y:.5},{id:'boss',x:.77,y:.5}];
const shot=cueVisual.replayCueVisualV2(cue('hit','WF_SHOT:v2:0'),'WAYFINDER');
assert.equal(shot.shape,'arrow');
assert.deepEqual(cueVisual.replayVisualAnchorV2(shot,anchors),{source:anchors[0],target:anchors[1],travel:true});
const miss=cueVisual.replayCueVisualV2(cue('miss','WF_SHOT:v2:0'),'WAYFINDER');
assert.equal(cueVisual.replayVisualAnchorV2(miss,anchors).travel,false);
const passive=cueVisual.replayCueVisualV2(cue('passive','V2_PASSIVE:Last Bastion'),'IRONWARDEN');
assert.deepEqual(cueVisual.replayVisualAnchorV2(passive,anchors),{source:anchors[0],target:anchors[0],travel:false});
assert.equal(cueVisual.replayVisualAnchorV2(shot,[anchors[0]]),undefined);
assert.equal(cueVisual.replayVisualAnchorV2(shot,[...anchors,anchors[0]]),undefined);
assert.equal(cueVisual.replayVisualAnchorV2(shot,[anchors[0],{...anchors[1],x:NaN}]),undefined);
console.log('PASS: positioned replay cues, projectile travel, miss and activation placement, invalid anchors');


const weapons=load('weapon-effect-pixels-v2');
assert.equal(Object.keys(weapons.WEAPON_EFFECT_PIXELS_V2).length,7);
for(const [id,rows] of Object.entries(weapons.WEAPON_EFFECT_PIXELS_V2)){
 assert.equal(rows.length,9);assert.ok(rows.every(row=>/^[.123]{9}$/.test(row)),id);
 const runs=weapons.weaponEffectRunsV2(id);
 assert.ok(runs.length>0&&runs.length<=40);
 assert.equal(weapons.weaponEffectRunsV2(id),runs);
 assert.equal(runs.reduce((n,r)=>n+r.width,0),rows.join('').replace(/\./g,'').length);
}
assert.equal(weapons.weaponEffectRunsV2('__proto__'),undefined);
for(const [damageType,element] of [['fire','fire'],['ice','frost'],['nature','nature'],['shadow','shadow'],['arcane',undefined],['physical',undefined],['true',undefined]]){
 const row=e(100,'damage',10,{damageType});
 const actual=call([row],100,call([row],0).cursor).cues[0];
 assert.equal(actual.damageType,damageType);
 assert.equal(cueVisual.replayCueVisualV2(actual,'WAYFINDER').element,element);
}
const invalidType=e(100,'damage',10,{damageType:'lightning'});
assert.equal(call([invalidType],100,call([invalidType],0).cursor).cues[0].damageType,undefined);
for(const type of ['miss','heal','shield']){
 const row=e(100,type,10,{damageType:'fire'});
 const actual=call([row],100,call([row],0).cursor).cues[0];
 assert.equal(actual.damageType,undefined);
 assert.equal(cueVisual.replayCueVisualV2(actual,'WAYFINDER').element,undefined);
}
console.log('PASS: cached bounded weapon pixel runs, explicit elemental damage metadata and non-damage isolation');


const partyRows=[e(100,'damage',30,{actorId:'boss',targetId:'hero'}),e(110,'heal',20,{actorId:'support',targetId:'hero'}),e(120,'shield',20,{actorId:'support',targetId:'hero'}),e(130,'damage',15,{actorId:'hero',targetId:'boss'}),...Array.from({length:6},(_,i)=>e(140+i,'damage',10,{actorId:'ally',targetId:'boss'}))];
const partyCall=(cursor,previous,maxCues=4)=>project({encounterId:'party-fixture',actorIds:['hero','boss','ally','support'],focusActorId:'hero',events:partyRows,serverCursorMs:cursor,foreground:true,previous,maxCues});
assert.deepEqual(partyCall(200,partyCall(0).cursor).cues.map(c=>c.index),[0,1,2,3]);
assert.deepEqual(partyCall(200,partyCall(0).cursor,1).cues.map(c=>c.index),[2]);
assert.deepEqual(partyCall(200,partyCall(200,partyCall(0).cursor).cursor).cues,[]);
console.log('PASS: focused party cue priorities, minimal mode cap and no replay duplication');


const soloVisual=load('solo-visual-replay-v2');
const soloFixture={version:1,encounterId:'qa-solo',revision:'a'.repeat(64),focusActorId:'player',actors:[{id:'player',classId:'IRONWARDEN'},{id:'enemy-1'}],events:[{atMs:10,type:'damage',actorId:'enemy-1',targetId:'player',amount:3,detail:'private'}],durationMs:100};
const parsed=soloVisual.validateSoloVisualReplayV2(soloFixture,'qa-solo');
assert.ok(parsed);assert.equal(parsed.events[0].detail,undefined);
assert.equal(soloVisual.validateSoloVisualReplayV2(soloFixture,'different'),null);
for(const patch of [{revision:'bad'},{focusActorId:'enemy-1'},{actors:[{id:'player',classId:'IRONWARDEN'},{id:'enemy-2'}]},{events:[{...soloFixture.events[0],targetId:'foreign'}]},{events:[{...soloFixture.events[0],atMs:101}]},{events:[{...soloFixture.events[0],amount:-2}]}])assert.equal(soloVisual.validateSoloVisualReplayV2({...soloFixture,...patch},'qa-solo'),null);
for(let count=1;count<=4;count++){
 const fixture={...soloFixture,actors:[soloFixture.actors[0],...Array.from({length:count},(_,i)=>({id:'enemy-'+(i+1)}))]};
 const validated=soloVisual.validateSoloVisualReplayV2(fixture,'qa-solo');
 const positions=soloVisual.soloVisualAnchorsV2(validated);
 assert.equal(positions.length,count+1);
 assert.equal(new Set(positions.map(a=>a.x+':'+a.y)).size,count+1);
 assert.ok(positions.every(a=>a.x>=.1&&a.x<=.9&&a.y>=.1&&a.y<=.9));
}
console.log('PASS: bounded solo transport decoder, invalid scope/event rejection and 1–4 enemy layout');


const typedFixture={...soloFixture,events:[{...soloFixture.events[0],damageType:'fire'}]};
assert.equal(soloVisual.validateSoloVisualReplayV2(typedFixture,'qa-solo').events[0].damageType,'fire');
assert.equal(soloVisual.validateSoloVisualReplayV2({...typedFixture,events:[{...typedFixture.events[0],damageType:'invalid'}]},'qa-solo'),null);
assert.equal(soloVisual.validateSoloVisualReplayV2({...typedFixture,events:[{...typedFixture.events[0],type:'heal'}]},'qa-solo'),null);
const partyLayout=load('party-visual-anchors-v2');
for(let players=1;players<=4;players++)for(let foes=1;foes<=4;foes++){
 const party=Array.from({length:players},(_,i)=>'p'+i),enemies=Array.from({length:foes},(_,i)=>'e'+i);
 const positions=partyLayout.partyVisualAnchorsV2(party,enemies);
 assert.equal(positions.length,players+foes);
 assert.equal(new Set(positions.map(a=>a.x+':'+a.y)).size,players+foes);
 assert.deepEqual(positions.map(a=>a.id),[...party,...enemies]);
 assert.ok(positions.slice(0,players).every(a=>a.y>.5&&a.x>=.1&&a.x<=.9));
 assert.ok(positions.slice(players).every(a=>a.y<.5&&a.x>=.1&&a.x<=.9));
 assert.deepEqual(partyLayout.partyVisualAnchorsV2(party,enemies),positions);
 const stageHeight=partyLayout.partyVisualStageHeightV2(players,foes);
 const cardHeight=partyLayout.PARTY_CARD_HEIGHT_V2;
 for(const team of [positions.slice(0,players),positions.slice(players)]){
  const rows=[...new Set(team.map(a=>a.y))];
  assert.equal(rows.length,team.length>2?2:1);
  for(const y of rows){
   const row=team.filter(a=>a.y===y);
   assert.ok(row.length<=2);
   assert.ok(Math.abs(row.reduce((n,a)=>n+a.x,0)/row.length-.5)<1e-9);
  }
 }
 for(const width of [240,280,320,360,400,480]){
  const cardWidth=partyLayout.partyVisualCardWidthV2(width);
  assert.ok(cardWidth>=110);
  const widths=positions.map(a=>partyLayout.partyVisualCardWidthV2(width,foes===1&&a.y<.5));
  const boxes=positions.map((a,i)=>({l:a.x*width-widths[i]/2,r:a.x*width+widths[i]/2,t:a.y*stageHeight-cardHeight/2,b:a.y*stageHeight+cardHeight/2}));
  for(const [i,b] of boxes.entries()){
   assert.ok(b.l>=-1e-6&&b.r<=width+1e-6&&b.t>=-1e-6&&b.b<=stageHeight+1e-6);
   const point=partyLayout.partyVisualPortraitPointV2(positions[i],width,stageHeight,widths[i]);
   assert.ok(point.x>b.l&&point.x<b.r&&point.y>b.t&&point.y<b.t+52,'Effect stays centered on portrait header');
  }
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
   const a=boxes[i],b=boxes[j];assert.ok(a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t,'No overlapping cards');
  }
 }
 for(const a of positions)assert.ok(cueVisual.replayVisualAnchorV2({actorId:party[0],targetId:a.id,shape:'impact'},positions),'Every outer anchor accepts visual cues');
}
assert.equal(partyLayout.partyVisualAnchorsV2(['p'],['p']),null);
assert.equal(partyLayout.partyVisualAnchorsV2([],['e']),null);
assert.equal(partyLayout.partyVisualAnchorsV2(['p'],['a','b','c','d','e']),null);
console.log('PASS: explicit damage type transport, 16 stable party layouts and duplicate roster rejection');

assert.deepEqual(soloVisual.soloVisualAnchorsV2(parsed),partyLayout.partyVisualAnchorsV2(['player'],['enemy-1']));
console.log('PASS: enemies above allies, centered portrait formations');


const portraits=load('combat-portrait-policy-v2');
const portraitSlot={memberId:'member-a',name:'Test Ally',classId:'WAYFINDER',role:'damage',echo:false,profileIconId:'starter:armored-sentinel'};
const [friendGuild]=portraits.coopPortraitActorsV2([portraitSlot],['member-a'],['member-a']);
const playerPortrait=portraits.combatPortraitPolicyV2(friendGuild,false,true);
assert.equal(playerPortrait.kind,'player');assert.equal(playerPortrait.profileIconId,'starter:armored-sentinel');
assert.equal(playerPortrait.classId,'WAYFINDER');assert.equal(playerPortrait.role,'damage');
assert.equal(playerPortrait.friend,true);assert.equal(playerPortrait.guildMember,true);assert.equal(playerPortrait.focused,true);
const [echoPortrait]=portraits.coopPortraitActorsV2([{...portraitSlot,echo:true}],['member-a'],['member-a']);
assert.equal(echoPortrait.identity.kind,'echo');assert.equal(echoPortrait.identity.profileIconId,portraitSlot.profileIconId);
const [npcPortrait]=portraits.coopPortraitActorsV2([{...portraitSlot,echo:true,npc:true}],['member-a'],['member-a']);
assert.equal(npcPortrait.identity.kind,'npc');assert.equal(npcPortrait.identity.profileIconId,undefined);assert.equal(npcPortrait.identity.friend,false);assert.equal(npcPortrait.identity.guildMember,false);
const enemyPortrait=portraits.combatPortraitPolicyV2(friendGuild,true,true);
assert.equal(enemyPortrait.kind,'enemy');assert.equal(enemyPortrait.classId,undefined);assert.equal(enemyPortrait.profileIconId,undefined);assert.equal(enemyPortrait.friend,false);assert.equal(enemyPortrait.guildMember,false);assert.equal(enemyPortrait.focused,false);
const [stranger]=portraits.coopPortraitActorsV2([portraitSlot],['other'],['other']);
assert.equal(stranger.identity.profileIconId,portraitSlot.profileIconId);assert.equal(stranger.identity.friend,false);assert.equal(stranger.identity.guildMember,false);
for(const profileIconId of [null,undefined,'__proto__','constructor','toString','class:constructor','https://invalid.test/image']){
 const [fallback]=portraits.coopPortraitActorsV2([{...portraitSlot,profileIconId}]);
 assert.equal(fallback.identity.profileIconId,undefined);assert.equal(fallback.classId,'WAYFINDER');
}
assert.equal(portraits.coopPortraitActorsV2([portraitSlot,portraitSlot]),null);
assert.equal(portraits.coopPortraitActorsV2([{...portraitSlot,memberId:undefined}]),null);
console.log('PASS: shared player, friend, guild, Echo, NPC and enemy portraits; safe class fallback and stable roster identity');

const three=partyLayout.partyVisualAnchorsV2(['tank','damage','support'],['boss']);
assert.equal(three[0].y,three[1].y);assert.equal(three[2].x,.5);assert.ok(three[2].y>three[0].y);
const cardState=load('combat-card-state-v2');
const cardScope={encounterId:'qa-guild-fixture',revision:'guild-fixture-1',actorId:'tank',serverCursorMs:1000};
const cardSnapshot={encounterId:cardScope.encounterId,revision:cardScope.revision,actorId:'tank',atMs:1000,hp:740,maxHp:1000,shield:180,buffs:['Barrier','Barrier'],debuffs:['Frost'],downed:false};
const cardView=cardState.projectCombatCardStateV2(cardSnapshot,cardScope);
assert.equal(cardView.hpRatio,.74);assert.equal(cardView.shieldRatio,.18);assert.deepEqual(cardView.buffs,['Barrier']);
assert.equal(cardState.projectCombatCardStateV2({...cardSnapshot,hp:0},cardScope).downed,true);
for(const patch of [{atMs:999},{revision:'other'},{actorId:'other'},{encounterId:'other'},{maxHp:0},{hp:1001},{shield:-1},{buffs:[null]},{debuffs:Array(33).fill('Hex')}])assert.equal(cardState.projectCombatCardStateV2({...cardSnapshot,...patch},cardScope),undefined);
assert.equal(cardState.projectCombatCardStateV2(undefined,cardScope),undefined);
console.log('PASS: 96 viewport/roster geometry cases, three-character formation and scoped fixed-size card state');

for(const [kind,amount,expected] of [
 ['hit',250,'−250'],['critical',1250,'CRIT −1,250'],['heal',120,'+120'],
 ['shield',180,'Shield +180'],['periodic_damage',9.5,'−9.5'],['periodic_heal',12,'+12'],
 ['miss',100,'MISS'],['passive',500,undefined],['capstone',500,undefined],['hit',0,undefined],['hit',NaN,undefined]
])assert.equal(cueVisual.combatFeedbackV2({kind,amount})?.text,expected);
const feedbackEvent=e(100,'damage',123.5);
const amountCue=call([feedbackEvent],100,call([feedbackEvent],0).cursor).cues[0];
assert.equal(amountCue.amount,123.5);assert.equal(cueVisual.replayCueVisualV2(amountCue).feedback.text,'−123.5');
const dungeonEvents=load('dungeon-replay-events-v2');
const replayRows=[
 {atMs:100,type:'cast',actorId:'boss',targetId:'hero',abilityName:'Cast'},
 {atMs:100,type:'action',actorId:'hero',targetId:'boss',actionKind:'damage',amount:42},
 {atMs:100,type:'action',actorId:'boss',targetId:'hero',actionKind:'damage',amount:30,outcome:'critical'},
 {atMs:110,type:'assist',actorId:'hero',targetId:'boss',amount:90},
 {atMs:120,type:'action',actorId:'boss',targetId:'hero',actionKind:'damage',outcome:'miss',amount:100},
 {atMs:130,type:'action',actorId:'other',targetId:'hero',actionKind:'damage',amount:10},
];
const convert=(index,rows=replayRows)=>dungeonEvents.dungeonReplayEventsV2(rows,index,200,['hero','boss']);
assert.deepEqual(convert(0),[]);assert.equal(convert(1).length,1);assert.equal(convert(1)[0].amount,42);
assert.equal(convert(2).length,2);assert.equal(convert(2)[1].critical,true);assert.equal(convert(3).length,2);
assert.equal(convert(5).length,3);assert.equal(convert(5)[2].type,'miss');assert.equal(convert(5)[2].amount,undefined);
assert.equal(convert(-1),null);assert.equal(convert(6),null);assert.equal(convert(1,[replayRows[0],{...replayRows[1],atMs:99}]),null);
const bossWarning=load('combat-boss-warning-v2');
const warningScope={encounterId:'qa',revision:'r1',serverCursorMs:1000,enemyIds:['boss']};
const warningInput={encounterId:'qa',revision:'r1',atMs:1000,actorId:'boss',label:'Recorded cast',durationMs:1500,remainingMs:1000,interruptible:true};
assert.equal(bossWarning.projectCombatBossWarningV2(warningInput,warningScope).remainingMs,1000);
for(const patch of [{atMs:999},{revision:'r2'},{actorId:'hero'},{encounterId:'other'},{label:''}])assert.equal(bossWarning.projectCombatBossWarningV2({...warningInput,...patch},warningScope),undefined);
assert.equal(bossWarning.projectCombatBossWarningV2({...warningInput,remainingMs:2000},warningScope).remainingMs,undefined);
assert.equal(bossWarning.projectCombatBossWarningV2({...warningInput,interruptible:undefined},warningScope).interruptible,undefined);
console.log('PASS: confirmed floating amounts, exact replay prefix, scoped boss cast warning and wider lone enemy cards');

const groupReview=load('group-visual-review-v2');
const groupRevision='c'.repeat(64),groupEncounter='qa-group-'+groupRevision.slice(0,32);
const groupFixture={version:1,mode:'guild_owned',claimable:false,rewardGranted:false,encounterId:groupEncounter,revision:groupRevision,focusActorId:'ally-1',durationMs:1000,actors:[
 {id:'ally-1',team:'players',classId:'IRONWARDEN',role:'tank'},
 {id:'ally-2',team:'players',classId:'RAVAGER',role:'damage'},
 {id:'ally-3',team:'players',classId:'DAWNKEEPER',role:'support'},
 {id:'enemy-1',team:'enemies',name:'Test Boss'}
],events:[{atMs:100,type:'damage',actorId:'ally-2',targetId:'enemy-1',amount:42,detail:'private'}],
finalStates:['ally-1','ally-2','ally-3','enemy-1'].map(id=>({actorId:id,hp:740,maxHp:1000,shield:20,downed:false}))};
const groupScope={encounterId:groupEncounter,revision:groupRevision};
const validatedGroup=groupReview.validateGroupVisualReviewV2(groupFixture,groupScope);
assert.ok(validatedGroup);assert.equal(validatedGroup.events[0].detail,undefined);
assert.equal(groupReview.groupVisualFinalStatesV2(validatedGroup,999),undefined);
assert.equal(groupReview.groupVisualFinalStatesV2(validatedGroup,1000)[0].hp,740);
const guildPositions=groupReview.groupVisualAnchorsV2(validatedGroup);
assert.equal(guildPositions[0].y,guildPositions[1].y);assert.equal(guildPositions[2].x,.5);assert.ok(guildPositions[2].y>guildPositions[0].y);
for(const patch of [{rewardGranted:true},{claimable:true},{revision:'d'.repeat(64)},{focusActorId:'enemy-1'},{actors:[groupFixture.actors[1],groupFixture.actors[0],...groupFixture.actors.slice(2)]},{events:[{...groupFixture.events[0],targetId:'foreign'}]},{events:[{...groupFixture.events[0],atMs:1001}]},{events:[{...groupFixture.events[0],type:'miss'}]},{finalStates:groupFixture.finalStates.map((s,i)=>i===0?{...s,hp:1001}:s)}])assert.equal(groupReview.validateGroupVisualReviewV2({...groupFixture,...patch},groupScope),null);
const cachedElements=load('elemental-effects-v2');
for(const id of Object.keys(cachedElements.ELEMENT_PIXEL_ART_V2))for(const frame of [0,1,2]){
 const runs=cachedElements.pixelRunsV2(id,frame);assert.equal(runs,cachedElements.pixelRunsV2(id,frame));assert.ok(Object.isFrozen(runs));assert.ok(runs.every(Object.isFrozen));
}
console.log('PASS: nonpaying group decoder, final-only actor state and immutable 18-frame cache');

const frameRows=groupFixture.finalStates.map(s=>({...s,buffs:['Haste'],debuffs:['Burn']}));
const sampledFixture={...groupFixture,stateFrames:[{atMs:0,states:frameRows.map(s=>({...s,hp:1000,shield:0,buffs:[],debuffs:[]}))},{atMs:500,states:frameRows},{atMs:1000,states:frameRows}]};
const sampled=groupReview.validateGroupVisualReviewV2(sampledFixture,groupScope);
assert.ok(sampled);assert.equal(groupReview.groupVisualSampleV2(sampled,499).atMs,0);
assert.equal(groupReview.groupVisualSampleV2(sampled,499).states[0].hp,1000);
assert.equal(groupReview.groupVisualSampleV2(sampled,999).atMs,500);
assert.equal(groupReview.groupVisualSampleV2(sampled,999).states[0].atMs,500);
assert.deepEqual(groupReview.groupVisualSampleV2(sampled,999).states[0].debuffs,['Burn']);
assert.equal(groupReview.groupVisualSampleV2(sampled,1000).atMs,1000);
assert.equal(groupReview.groupVisualSampleV2(sampled,1001),undefined);
for(const stateFrames of [[],[{atMs:1,states:frameRows}],sampledFixture.stateFrames.slice(0,2),[sampledFixture.stateFrames[0],sampledFixture.stateFrames[0],sampledFixture.stateFrames[2]],[sampledFixture.stateFrames[0],{atMs:1000,states:frameRows.map((s,i)=>i===0?{...s,hp:1}:s)}]])assert.equal(groupReview.validateGroupVisualReviewV2({...sampledFixture,stateFrames},groupScope),null);
const portraitsBinding={...groupScope,members:[{actorId:'ally-1',name:'My tank',profileIconId:'starter:armored-sentinel',friend:true,guildMember:true}]};
const boundOwned=groupReview.attachGroupPortraitsV2(sampled,portraitsBinding);
assert.equal(boundOwned[0].identity.profileIconId,'starter:armored-sentinel');assert.equal(boundOwned[0].classId,'IRONWARDEN');assert.equal(boundOwned[0].role,'tank');assert.equal(boundOwned[0].identity.friend,false);
const boundParty=groupReview.attachGroupPortraitsV2({...sampled,mode:'party_event'},portraitsBinding);
assert.equal(boundParty[0].identity.friend,true);assert.equal(boundParty[0].identity.guildMember,true);
assert.equal(groupReview.attachGroupPortraitsV2(sampled,{...portraitsBinding,revision:'wrong'}),sampled.actors);
assert.equal(groupReview.attachGroupPortraitsV2(sampled,{...portraitsBinding,members:[portraitsBinding.members[0],portraitsBinding.members[0]]}),sampled.actors);
assert.equal(groupReview.attachGroupPortraitsV2(sampled,{...portraitsBinding,members:[{...portraitsBinding.members[0],actorId:'enemy-1'}]}),sampled.actors);
console.log('PASS: recorded sampled health and status timestamps, malformed timeline rejection and scoped cosmetic binding');

const timelineModule=load('combat-replay-cues-v2');
const testEvents=Array.from({length:5000},(_,i)=>({atMs:Math.floor(i/3)*100,type:'damage',actorId:'hero',targetId:'boss',amount:i+1}));
const preparedTimeline=timelineModule.prepareReplayTimelineV2(testEvents);
assert.ok(preparedTimeline&&Object.isFrozen(preparedTimeline)&&preparedTimeline.every(Object.isFrozen));
const cueInput={encounterId:'qa-perf',actorIds:['hero','boss'],foreground:true,focusActorId:'hero'};
let prevA,prevB;
for(const t of [0,100,200,500,500,1200,30000,166600,100,200]){
 const slow=timelineModule.projectReplayCuesV2({...cueInput,events:testEvents,serverCursorMs:t,previous:prevA});
 const fast=timelineModule.projectReplayCuesV2({...cueInput,events:preparedTimeline,serverCursorMs:t,previous:prevB});
 assert.deepEqual(fast,slow);prevA=slow.cursor;prevB=fast.cursor;
}
testEvents[0].atMs=99999;assert.equal(preparedTimeline[0].atMs,0);
assert.equal(timelineModule.prepareReplayTimelineV2(testEvents),null);
assert.equal(timelineModule.prepareReplayTimelineV2(Array(5001).fill({atMs:0,type:'miss'})),null);
const formationPolicy=load('party-visual-anchors-v2');
for(let a=1;a<=4;a++)for(let b=1;b<=4;b++){
 const players=Array.from({length:a},(_,i)=>'p'+i),enemies=Array.from({length:b},(_,i)=>'e'+i);
 const ids=[...players,...enemies],anchors=formationPolicy.partyVisualAnchorsV2(players,enemies);
 assert.deepEqual(formationPolicy.validatePartyVisualAnchorsV2(anchors,ids),anchors);
 assert.equal(formationPolicy.validatePartyVisualAnchorsV2(anchors.map((v,i)=>i===0?{...v,x:0}:v),ids),null);
 assert.equal(formationPolicy.validatePartyVisualAnchorsV2(anchors.map((v,i)=>i===0?{...v,id:ids[1]}:v),ids),null);
}
console.log('PASS: prepared replay parity across 5000 rows, rewind, duplicate ticks, immutable timeline and 16 canonical formations');

const dungeonPreparedModule=load('dungeon-replay-events-v2');
const denseRows=Array.from({length:5000},(_,i)=>({atMs:Math.floor(i/4)*100,type:i%5===0?'cast':'action',actorId:'hero',targetId:'boss',actionKind:'damage',amount:i+1}));
const dungeonPrepared=dungeonPreparedModule.prepareDungeonTimelineV2(denseRows,125000,['hero','boss']);
assert.ok(dungeonPrepared);assert.equal(dungeonPrepared.events.length,4000);
assert.equal(timelineModule.prepareReplayTimelineV2(dungeonPrepared.events),dungeonPrepared.events);
let prefixCursor,boundCursor;
for(const i of [0,1,2,3,4,5,6,7,10,499,1000,4999,0,1,2]){
 const oldPrefix=dungeonPreparedModule.dungeonReplayEventsV2(denseRows,i,125000,['hero','boss']);
 assert.equal(JSON.stringify(dungeonPrepared.events.slice(0,dungeonPrepared.visibleCounts[i])),JSON.stringify(oldPrefix));
 const base={...cueInput,serverCursorMs:denseRows[i].atMs};
 const prefix=timelineModule.projectReplayCuesV2({...base,events:oldPrefix,previous:prefixCursor});
 const bounded=timelineModule.projectReplayCuesV2({...base,events:dungeonPrepared.events,visibleEventCount:dungeonPrepared.visibleCounts[i],previous:boundCursor});
 assert.deepEqual(bounded,prefix);
 prefixCursor=prefix.cursor;boundCursor=bounded.cursor;
}
assert.equal(timelineModule.projectReplayCuesV2({...cueInput,events:dungeonPrepared.events,visibleEventCount:4001,serverCursorMs:0}).cursor,null);
assert.equal(dungeonPreparedModule.prepareDungeonTimelineV2([{...denseRows[0],atMs:100},denseRows[1]],125000,['hero','boss']),null);
assert.equal(groupReview.validateGroupVisualReviewV2({...groupFixture,actors:groupFixture.actors.map((a,i)=>i===0?{...a,classId:'RAVAGER'}:a)},groupScope),null);
console.log('PASS: prepared dungeon cue-index parity and class-role identity fence');
