const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const files=['src/components/FrostfallAmbient.tsx','src/components/EventOverview.tsx','src/screens/EventScreen.tsx','src/components/EventRewardTrail.tsx','src/components/EventActivityBoard.tsx','src/components/WinterHearthGuildScreen.tsx','src/components/coop/CoopDungeonBrowser.tsx','src/components/FrostfallPreview.tsx','src/screens/GuildScreen.tsx','App.tsx'];
for(const f of files){const sf=ts.createSourceFile(f,read(f),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(sf.parseDiagnostics.length,0,f+': '+sf.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));}
const overview=read(files[1]),screen=read(files[2]),trail=read(files[3]),hearth=read(files[5]),dungeon=read(files[6]),teaser=read(files[7]),guild=read(files[8]),app=read(files[9]),ambient=read(files[0]);
assert.ok(overview.includes("definition.visualKey==='frostfall'")&&overview.includes('onOpenWinterHearth'));
assert.ok(overview.indexOf('{expeditionPanel}',overview.indexOf('return <View style={s.stack}>'))<overview.indexOf('{candyPanel}',overview.indexOf('return <View style={s.stack}>')));
assert.ok(screen.includes('previewOnly onBuy={async()=>{}}'));
assert.ok(trail.includes("row.status==='ready'")&&trail.includes('ready&&!frostfall'));
assert.ok(hearth.includes('winterHearthMarketSource(sceneStage)')&&hearth.includes('warmNextWinterHearthMarket(sceneStage)'));
assert.ok(hearth.includes("winterHearthQuickDonation(track,'preset',maxFor(first))")&&hearth.includes("title={gl('Confirm donation')}"));
assert.ok(!hearth.includes('8 Moss Fiber')&&hearth.includes('recipe.inputs.map')&&hearth.includes('winterHearthValidQuantity'));
assert.ok(dungeon.includes('!budgetUnknown')&&dungeon.includes('event.endurance.maxNormalRooms/7'));
assert.ok(teaser.includes('tile.id===selected&&tile.unlocked'));
assert.ok(guild.includes('winterHearthAvailable&&eventGuildId')&&app.includes('initialWinterHearth={guildInitialWinterHearth}'));
assert.ok(ambient.includes('useNativeDriver:true')&&ambient.includes('pointerEvents="none"')&&ambient.includes('loop?.stop()')&&ambient.includes('reduceMotion'));
const combat=read('src/components/coop/DungeonCombatStage.tsx'),preparation=read('src/components/coop/DungeonPreparation.tsx'),run=read('src/components/coop/CoopRunOverview.tsx');
for(const [name,source] of [['combat',combat],['preparation',preparation],['run',run]])assert.equal(ts.createSourceFile(name+'.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0,name);
assert.ok(screen.includes("density={compact?'compact':'hero'}"));
assert.ok(hearth.includes("variant={sceneStage>=75?'snow-and-lights':'snow'}"));
assert.ok(combat.includes("run.expeditionId==='EVENT_FROSTFALL_AURORA_HOLLOW'")&&combat.includes("density={bossEncounter?'boss':'combat'}"));
assert.ok(dungeon.includes("frostfallSnow={event.id==='EVENT_FROSTFALL_AURORA_HOLLOW'}"));
assert.ok(run.includes("!theaterOpen&&!rewardOpen&&!inCombat&&run.expeditionId==='EVENT_FROSTFALL_AURORA_HOLLOW'"));
assert.ok(ambient.includes('reduceMotionChanged')&&ambient.includes('AppState.currentState')&&ambient.includes('isInteraction:false'));
const compiled=ts.transpileModule(read('src/core/frostfall-ambient-motion.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);
const motion={exports:{}};new Function('module','exports',compiled.outputText)(motion,motion.exports);
const {FROSTFALL_SNOW_COUNTS:counts,frostfallSnowTrack:track}=motion.exports;
assert.deepEqual(counts,{hero:16,compact:8,combat:6,boss:10});
for(const density of Object.keys(counts))for(const height of [42,92,195,480,640])for(const width of [240,360,600])for(let i=0;i<counts[density];i++){
 const t=track(i,height,density,width);
 assert.equal(t.inputRange[0],0);assert.equal(t.inputRange.at(-1),1);
 for(const values of [t.translateX,t.translateY,t.opacity]){
  assert.equal(values.length,t.inputRange.length);assert.ok(values.every(Number.isFinite));
  assert.ok(Math.abs(values[0]-values.at(-1))<1e-6);
 }
 assert.ok(t.inputRange.every((v,j)=>j===0||v>t.inputRange[j-1]));
 assert.ok(t.opacity.every(o=>o>=0&&o<=(density==='boss'||density==='combat' ? .30 : density==='compact' ? .38 : .53)));
 assert.ok(t.translateX.every(x=>Math.abs(x)<=16));
 assert.ok(t.translateY.every((y,j)=>j===0||y>=t.translateY[j-1]-1e-6||(t.opacity[j]<1e-6&&t.opacity[j-1]<1e-6)),'no visible upward reset');
 assert.ok(t.translateY.every(y=>y>=-t.size-1e-6&&y<=height+t.size+1e-6));
 assert.ok(t.translateY.some((y,j)=>j>0&&y>t.translateY[j-1]&&t.opacity[j]>0));
}
assert.ok(ambient.includes('glowTracks')&&ambient.includes('stillPositions')&&screen.includes('frostfallCompactHero'));
assert.ok(ambient.includes('if(loop)return')&&ambient.includes('reduced||!measured'));
console.log('Frostfall UI source, snowfall track and TSX parse regressions passed');
