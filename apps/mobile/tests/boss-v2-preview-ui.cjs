const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const content=read('src/content/boss-v2-preview-locales.ts');
const projection=read('src/content/boss-v2-replay-preview.ts');
const panel=read('src/components/BossV2CounterplayPreview.tsx');
const hud=read('src/components/CombatHudStableV2.tsx');
const app=read('App.tsx');
const combat=read('src/screens/CombatScreen.tsx');
const worldBoss=read('src/components/WorldBossPanel.tsx');
assert.match(content,/BOSS_V2_PREVIEW_PUBLIC_ENABLED=false/);
for(const screen of [app,combat,worldBoss])
 assert.doesNotMatch(screen,/BossV2CounterplayPreview|boss-v2-replay-preview/,
  'Hidden Boss 2.0 preview must not enter production screens');
const ids=[
 'ROOT_V2_LIVING_BARK','BELL_V2_SOUL_CURSE','BELL_V2_VEIL_MIRROR',
 'SOLAR_V2_SUNFALL','SPHINX_V2_MIRAGE',
 'BELLBEAST_V2_SHATTER','CANTOR_V2_DISSONANCE',
];
for(const id of ids){
 assert.ok(content.split(id).length>=7,id+' needs each locale and base ID');
 assert.ok(projection.includes(id),id+' must be scoped to a recognized boss');
}
for(const lang of ['en','es','de','ru','tr']){
 assert.match(content,new RegExp('\\b'+lang+':\\{'),
  lang+' translations are required');
}
assert.match(content,/bossV2LocalizedCast/);
assert.match(content,/bossV2Locale/);
assert.match(projection,/projectBossV2Replay/);
assert.match(projection,/serverCursorMs/);
assert.match(projection,/event\.atMs<at/,'Out-of-order events must fail closed');
assert.match(projection,/events\.length>5000/);
assert.match(projection,/preview\.casts\.some/);
assert.match(projection,/event\.type==='interrupt'/);
assert.match(projection,/event\.type==='phase'/);
assert.match(projection,/BOSS_V2_PRESENTATION_IDS/);
assert.match(panel,/useWindowDimensions/);
assert.match(panel,/fontScale>=1\.3/,'Narrow-screen and font scaling must be respected');
assert.match(panel,/import \{CombatCastSlotV2\} from '\.\/CombatHudStableV2'/);
assert.match(panel,/<CombatCastSlotV2 active=\{!!current&&!!activeName&&current.remainingMs>0\}/);
assert.match(panel,/progress=\{current&&activeName\?\{label:activeName\+', '\+words.remaining,max:current.durationMs,now:current.durationMs-current.remainingMs\}:undefined\}/);
assert.match(hud,/accessible=\{valid\} accessibilityRole=\{valid\?'progressbar':undefined\}/);
assert.match(hud,/accessibilityValue=\{valid&&progress\?\{min:0,max:progress.max,now:Math.max\(0,Math.min\(progress.max,progress.now\)\)\}:undefined\}/);
assert.match(hud,/accessibilityLiveRegion="polite"/);
assert.doesNotMatch(hud,/fetch\s*\(|setInterval|setTimeout|Date\.now|AsyncStorage|onCommand|supabase\./);
assert.match(panel,/Preview only · server replay/);
assert.match(panel,/BOSS_V2_PREVIEW_PUBLIC_ENABLED/);
assert.match(panel,/bossV2LocalizedCast/,'Never print untrusted server guidance');
assert.doesNotMatch(panel,/preview\.bossName|cast\.tell|cast\.counter|cast\.fallback/,
 'Presentation must render only localized fixed-ID guidance');
assert.doesNotMatch(panel,/fetch\s*\(|setInterval|setTimeout|Date\.now|AsyncStorage|onCommand|supabase\./,
 'No local timers, live route access, combat mutations or API calls');
console.log('PASS: hidden Boss 2.0 previews, 5 languages, 7 localized tells, 6 scoped boss identities, accessibility, server-cursor replay and production isolation');


const pixels=read('src/content/elemental-effects-v2.ts');
const renderer=read('src/components/ElementPixelEffectV2.tsx');
const combatReview=read('src/components/CombatUiV2Review.tsx');
const skillPreview=read('src/components/SkillEffectPreviewV2.tsx');
const tells=JSON.parse(pixels.match(/BOSS_TELL_ART_V2=(.+) as const;/)[1]);
assert.deepEqual(Object.keys(tells).sort(),[...ids].sort());
const artRows=[...pixels.matchAll(/^ (fire|frost|lightning|nature|solar|shadow):\{palette:\[([^\]]+)\],rows:\[([^\]]+)\]\}/gm)];
assert.equal(artRows.length,6);
for(const [,name,palette,rows] of artRows){
 const colors=palette.match(/#[0-9A-F]{6}/g);
 const grid=rows.match(/[.123]{9}/g);
 assert.equal(colors.length,3,name+' palette');
 assert.equal(grid.length,9,name+' grid');
 let runs=0;
 for(const row of grid){
  for(let x=0;x<row.length;x++)if(row[x]!=='.'&&(x===0||row[x]!==row[x-1]))runs++;
 }
 assert.ok(runs>0&&runs<=48,name+' bounded pixel runs');
}
assert.ok(Object.values(tells).every(t=>artRows.some(row=>row[1]===t.element)));
assert.match(panel,/<BossCastTellV2 state=\{state\}/);
assert.match(renderer,/current&&current.remainingMs>0\?current.abilityId:undefined/);
assert.match(renderer,/state\?\(current/);
assert.match(renderer,/pointerEvents="none"/);
assert.match(renderer,/height:58/);
assert.match(combatReview,/element=\{elementSample\}/);
assert.match(combatReview,/sampleId=\{id\}/);
assert.match(skillPreview,/<ElementPixelSequenceV2 element=\{element\} progress=\{progress\} staticOnly=\{reduced\|\|quality===\x27minimal\x27\}/);
for(const src of [pixels,renderer])assert.doesNotMatch(src,/\bfetch\(|setInterval|setTimeout|Date\.now|AsyncStorage|supabase\./);
for(const screen of [app,combat,worldBoss])assert.doesNotMatch(screen,/ElementPixelEffectV2|BossCastTellV2|elemental-effects-v2/);
console.log('PASS: six bounded elemental pixel motifs, seven boss tells, validated cast projection and private review isolation');

const outerFrames=JSON.parse(pixels.match(/ELEMENT_PIXEL_OUTER_FRAMES_V2=(.+) as const;/)[1]);
assert.deepEqual(Object.keys(outerFrames).sort(),artRows.map(row=>row[1]).sort());
for(const [name,frames] of Object.entries(outerFrames)){
 assert.equal(frames.length,2);
 for(const frame of frames){
  assert.equal(frame.length,9);
  assert.ok(frame.every(row=>/^[.123]{9}$/.test(row)),name);
 }
 assert.notDeepEqual(frames[0],frames[1]);
}
assert.match(renderer,/progress.interpolate/);
assert.match(renderer,/if\(staticOnly\)return <ElementPixelEffectV2/);
assert.doesNotMatch(renderer,/addListener|setInterval|setTimeout/);
console.log('PASS: 18 authored elemental frames and native-progress/static rendering contract');


const cueLayer=read('src/components/CombatReplayCueLayerV2.tsx');
const cueVisuals=read('src/content/replay-cue-visuals-v2.ts');
assert.match(combatReview,/<CombatReplayCueLayerV2 encounterId="qa-fixture"/);
assert.match(cueLayer,/height:54/);
assert.match(cueLayer,/maxCues:quality==='minimal'\?1:4/);
assert.match(cueLayer,/useNativeDriver:Platform.OS!=='web'/);
assert.match(cueLayer,/previous.current=undefined/);
assert.match(cueLayer,/motion.remove\(\);app.remove\(\);stop\(\)/);
assert.match(cueLayer,/if\(reduced\)\{progress.setValue\(\.5\);return;\}/);
assert.match(cueVisuals,/V2_PASSIVE:/);
assert.doesNotMatch(cueLayer,/fetch\s*\(|setInterval|setTimeout|Date\.now|AsyncStorage|supabase\./);
for(const screen of [app,combat,worldBoss])assert.doesNotMatch(screen,/CombatReplayCueLayerV2|replay-cue-visuals-v2/);
console.log('PASS: private bounded cue renderer, static accessibility fallback and production isolation');


const creation=read('src/screens/ClassSelectScreen.tsx');
// Creation now exposes read-only class ability descriptions, not the private replay renderer.
assert.match(creation,/const candidate=useMemo\(\(\)=>skillsV2PreviewFor\(selected\.id\),\[selected\.id\]\)/);
assert.match(creation,/section==='Abilities'&&/);
assert.match(creation,/section==='Builds'&&/);
assert.match(creation,/await onSelect\(selected\.id,normalizeCharacterName\(name\),LEGACY_BODY\)/);
assert.doesNotMatch(creation,/CombatReplayCueLayerV2|BossV2CounterplayPreview|ElementPixelEffectV2|SkillEffectPreviewV2|onPassiveMutation|onBuildMutation/);
assert.match(creation,/<SkillIconV2 classId=\{selected\.id\} name=\{ability\.name\}/);
assert.equal((creation.match(/<SkillEffectPreviewV2 /g)||[]).length,0);
assert.match(cueLayer,/partyVisualStageHeightV2\(allyCount,enemyCount\)/);
assert.match(cueLayer,/height:stageHeight/);
assert.match(cueLayer,/Math.atan2\(-dy,-dx\)/);
assert.match(cueLayer,/replayVisualAnchorV2\(v,anchors\)/);
assert.match(cueLayer,/quality==='enhanced'&&!reduced/);
assert.match(combatReview,/anchors=\{QA_EFFECT_ANCHORS\}/);
assert.doesNotMatch(renderer,/StyleSheet\.absoluteFillObject/);
console.log('PASS: fixed positioned stage, enhanced particles, read-only compact creation descriptions');


const introReview=read('src/dev/IntroV2Review.tsx');
assert.match(introReview,/huntDemo==='idle'&&tutorialSkill/);
assert.match(introReview,/name=\{tutorialSkill.name\} compact/);
assert.match(introReview,/See a class skill in action/);
assert.match(cueLayer,/weaponEffectRunsV2\(shape\)/);
assert.match(cueLayer,/staticOnly=\{reduced\|\|quality!=='enhanced'\}/);
assert.match(combatReview,/damageType:'fire'/);
console.log('PASS: opt-in local tutorial and bounded elemental playback integration');

assert.match(combatReview,/focusActorId="qa-player"/);
assert.match(cueLayer,/focusActorId,maxCues:/);


assert.match(combatReview,/encounterId="qa-party-fixture"/);
assert.match(combatReview,/focusActorId=\{partyFocus\}/);
assert.match(combatReview,/anchors=\{PARTY_ANCHORS\}/);
assert.match(combatReview,/No real party or combat session/);

const combatPortrait=read('src/components/CombatActorPortraitV2.tsx');
assert.match(cueLayer,/<CombatActorPortraitV2 actor=\{actor\}/);
assert.match(cueLayer,/style=\{StyleSheet.absoluteFill\} pointerEvents="none"/);
assert.match(combatPortrait,/profileIconId=\{p.profileIconId\?\?null\}/);
assert.match(combatPortrait,/uiIcons.friends/);
assert.match(combatPortrait,/uiIcons.guild/);
assert.match(combatPortrait,/p.kind==='echo'/);
assert.match(combatPortrait,/dungeonEnemyRegionalPortraitCell/);
assert.match(combatReview,/coopPortraitActorsV2\(/);
assert.match(combatReview,/onActorPress=\{setInspectedActor\}/);
assert.doesNotMatch(combatPortrait,/accountId=|\bfetch\(|setTimeout|setInterval|supabase\./);
console.log('PASS: shared portrait artwork, social badges, local atlas fallback and nonblocking effects');

assert.match(combatReview,/encounterId="qa-guild-fixture"/);
assert.match(combatReview,/actors=\{GUILD_ACTORS\}/);
assert.match(combatReview,/anchors=\{GUILD_ANCHORS\}/);
assert.match(cueLayer,/state=\{projectCombatCardStateV2/);
assert.match(combatPortrait,/height:PARTY_CARD_HEIGHT_V2/);
assert.match(combatPortrait,/state\?\.shieldRatio/);
assert.match(combatPortrait,/statusRow:\{height:12/);
assert.match(combatPortrait,/numberOfLines=\{1\}/);
console.log('PASS: shared fixed-size two-column cards, shield/status lanes and three-character guild fixture');

const dungeonHost=read('src/components/coop/DungeonCombatStage.tsx'),dungeonFormation=read('src/components/coop/DungeonReplayFormationV2.tsx'),dungeonEventsSource=read('src/content/dungeon-replay-events-v2.ts');
assert.match(dungeonHost,/__DEV__&&process.env.EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW==='1'/);
assert.match(dungeonHost,/FORMATION_REVIEW_V2&&DungeonReplayFormationV2&&!anticipation&&!pending&&replay/);
assert.match(dungeonFormation,/playbackCombatantState\(replay,cueIndex,a.id\)/);
assert.match(dungeonFormation,/playbackCombatantStatuses\(replay,cueIndex,a.id\)/);
assert.match(dungeonEventsSource,/cues.slice\(0,cueIndex\+1\)/);
assert.match(dungeonFormation,/cue.type==='assist'\?run.roleSlots.find/);
assert.match(cueLayer,/feedbackByActor.set/);
assert.match(combatPortrait,/feedbackLane:\{height:16/);
assert.match(combatPortrait,/companionArtSource\(companionAssistId\)/);
assert.match(cueLayer,/<CombatBossWarningV2 warning=\{warning\}/);
assert.match(cueLayer,/reduceMotionSetting\|\|systemReduced/);
assert.doesNotMatch(dungeonFormation,/\bfetch\(|setTimeout|setInterval|Date\.now|supabase\./);
console.log('PASS: gated real dungeon replay host, fixed warning and feedback lanes, recorded companion owner cameo');

const groupPanel=read('src/components/GroupVisualReviewPanelV2.tsx');
assert.match(groupPanel,/validateGroupVisualReviewV2\(payload/);
assert.match(groupPanel,/groupVisualSampleV2\(replay,serverCursorMs\)/);
assert.match(groupPanel,/GameModalSurface/);
assert.match(groupPanel,/Recorded state/);
assert.doesNotMatch(groupPanel,/\bfetch\(|setTimeout|setInterval|supabase\./);
assert.match(cueLayer,/actorById.get/);
assert.match(cueLayer,/stateById.get/);
console.log('PASS: private group replay panel, fixed inspection modal and indexed visual lookups');

assert.match(groupPanel,/actorStateCursorMs=\{sample\?\.atMs\}/);
assert.match(cueLayer,/serverCursorMs:stateCursor/);

const effectPreferences=read('src/storage/combat-effect-preferences-v2.ts');
assert.match(effectPreferences,/veldryn.device.combat-effects.v2/);
assert.match(effectPreferences,/queue.catch/);
assert.match(effectPreferences,/!loaded&&valid\(saved\)/);
assert.match(cueLayer,/qualityOverride\?\?deviceQuality/);
assert.match(groupPanel,/attachGroupPortraitsV2\(replay,portraitBinding\)/);
console.log('PASS: shared device quality and scoped profile presentation wiring');

const guildArenaArt=read('src/theme/guild-boss-arena-art-v2.ts');
assert.match(guildArenaArt,/Object\.prototype\.hasOwnProperty\.call\(art,key\)/);
assert.match(guildArenaArt,/guild_fallen_oathbreaker/);
assert.match(guildArenaArt,/guild_granite_moss_troll/);
assert.match(guildArenaArt,/guild_veilbound_revenant/);
assert.match(guildArenaArt,/frostfall_wide_v2\.webp/);
assert.match(cueLayer,/enemyCount===1\?guildBossArenaArtV2/);
assert.match(cueLayer,/enemyArtwork=\{a\.y<\.5\?arenaArt\?\.portrait:undefined\}/);
assert.match(groupPanel,/arenaBinding\.revision===replay\.revision/);
assert.match(combatReview,/guildBossArenaKey="frostfall"/);
console.log('PASS: explicit scoped guild arena artwork, four bundled themes and fixed shared formation');

assert.match(cueLayer,/prepareReplayTimelineV2\(events\)/);
assert.match(cueLayer,/validatePartyVisualAnchorsV2\(rawAnchors/);
assert.match(cueLayer,/map.has\(a.actorId\)/);
assert.match(groupPanel,/accessibilityState=\{\{selected:focusActorId===a.id\}\}/);
assert.match(groupPanel,/minHeight:44/);
assert.match(combatPortrait,/focusLabel='Focused'/);
console.log('PASS: validated timeline and formation, duplicate state rejection and accessible owned-character focus');

assert.match(dungeonFormation,/prepareDungeonTimelineV2\(replay.cues,replay.durationMs/);
assert.match(dungeonFormation,/visibleEventCount=\{timeline.visibleCounts\[cueIndex\]\}/);
assert.match(dungeonFormation,/statusesKnown\?playbackCombatantStatuses/);
assert.match(dungeonHost,/const ordered=useMemo/);
assert.match(cueLayer,/priorBoundTimeline.current!==timeline/);
console.log('PASS: reused dungeon timeline, exact cue boundary and conservative same-timestamp status handling');

const displaySettings=read('src/screens/SettingsScreen.tsx');
assert.match(displaySettings,/showCombatEffectSettings=__DEV__&&process.env.EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW==='1'/);
assert.match(displaySettings,/showCombatEffectSettings\?<SettingsGroup title=\{ui\('Visual effects'\)\}>/);
assert.match(displaySettings,/combatEffectQuality===quality/);
assert.match(displaySettings,/setCombatEffectQualityV2\(quality\)/);
assert.match(displaySettings,/Reduced motion takes priority/);
assert.match(cueLayer,/reduceMotionSetting\|\|systemReduced/);
console.log('PASS: shared device quality selector stays gated with reduced-motion precedence');
