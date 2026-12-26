'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const read=(name)=>fs.readFileSync(path.resolve(__dirname,'../src/components',name),'utf8');
const hunt=read('HuntingPreview.tsx');
const stage=read('BattleStage.tsx');

// The hunting portrait uses the same unframed scene presentation as the monster.
const playerFrame=hunt.match(/<Animated\.View style=\{\{([^{}]*?)transform:\[\s*\{translateX:playerStrike\.interpolate/);
assert.ok(playerFrame,'Player portrait animation wrapper must remain present');
assert.doesNotMatch(playerFrame[1],/border(?:Width|Color|Radius)|backgroundColor/,'No permanent circular frame or backing behind the hunting portrait');
assert.ok(hunt.includes('<CharacterPortrait state={state} style={{width:72,height:72}}/>'),'Preserve the existing portrait size');
// The old enemy-only absolute oval looked like an empty bar in the hunt scene.
// Remove the decorative backing, not the live HP or authoritative skill cue.
const foeScene=hunt.slice(hunt.indexOf('{translateX:enemyStrike.interpolate'),hunt.indexOf('{/* A ranged or spell strike'));
assert.ok(foeScene.includes('<MonsterPortraitFrame monster={monster} size={116} framed={false}'),'Keep the actual enemy portrait and its animation wrapper');
assert.doesNotMatch(foeScene,/bottom:-3[^}]*height:12[^}]*backgroundColor/,'No empty gray pill under the enemy at any encounter state or screen size');
assert.ok(hunt.includes("{sceneOnly&&showVitals&&fight?")&&hunt.includes("label:contentText(state.settings.language,monster.name),hp:fight.enemyHp,max:fight.enemyMaxHp"),'Real scene-only enemy HP remains');
assert.ok(hunt.includes('<HuntAbilityCues effects={recentSkillEffects}'),'Real skill and status cues remain');
assert.ok(hunt.includes('>{levelLabel(state.settings.language,state.character?.level)}</Text>'),'Player level stays visible');

// The hit cursor retains the previous strike while searching for a new foe.
// A finished encounter must never trigger a phantom opening attack.
assert.ok(hunt.includes('const hit=lastHit;'));
assert.ok(hunt.includes('const recentSkillEffects=active&&!paused&&!fight?.searching?'));
assert.ok(stage.includes('const recentSkillEffects=isLive&&!fight?.searching?'));

assert.ok(hunt.includes('lastAnimatedHitAtMs.current===hit.atMs'));
assert.ok(hunt.includes('lastAnimatedHitAtMs.current=hit.atMs'));
assert.ok(!hunt.includes('const hit=fight?.searching?undefined:fight?.lastHit;'));

// Every live damage float is gated by the most recent hit's actor. Damage 0
// stays 0 (mitigated), never a negative 0 or a bare minus symbol.
for(const source of [hunt,stage]){
 assert.ok(source.includes('const damageFloat=(value:number)=>value>0?'));
 assert.ok(source.includes("'0'"));
 assert.ok(!source.includes('>−{lastHit'));
 assert.ok(!source.includes('>−{recentHit'));
}
assert.ok(hunt.includes("lastHit?.actor==='enemy'?damageFloat(lastHit.damage):null"));
assert.ok(hunt.includes("lastHit?.actor==='player'?"));
assert.ok(stage.includes("recentHit?.actor==='enemy'?damageFloat(recentHit.damage):null"));
assert.ok(stage.includes("recentHit?.actor==='player'?"));

// Alternating player/enemy strikes cancel the previous animation. Both sides
// must reset, otherwise an interrupted impact flash can freeze indefinitely.
assert.ok(hunt.includes('for(const value of [playerImpact,enemyImpact,playerStrike,enemyStrike,shake,missFloat])'));
assert.ok(stage.includes('for(const value of [playerLunge,enemyLunge,enemyImpact,playerImpact,missFloat])'));

// Genuine misses are calculated in combat, not invented by a UI animation.
assert.ok(hunt.includes("hit.missed?missFloat:enemyImpact"));
assert.ok(stage.includes("recentHit.missed?missFloat:enemyImpact"));
assert.ok(hunt.includes("lastHit.missed?tr('MISS')"));
assert.ok(stage.includes("recentHit.missed?tr('MISS')"));
assert.ok(hunt.includes("lastHit?.actor==='player'&&!lastHit.missed?"));
assert.ok(stage.includes("const enemyFeedback=recentHit?.missed?missFloat:enemyImpact"));

console.log('PASS live hunt hit feedback, actor gating, zero damage and interrupted animation reset');

const bar=read('ActiveActivityBar.tsx');
const shared=read('useLiveHuntProjection.ts');
const combatBar=bar.slice(bar.indexOf('function CombatActivityBar('),bar.indexOf('function RunningActivityBar('));
const timedBar=bar.slice(bar.indexOf('function RunningActivityBar('),bar.indexOf('function makeStyles('));
assert.ok(bar.includes('useLiveHuntProjection(props.state,'));
assert.ok(hunt.includes('useLiveHuntProjection(state,active,paused)'));
assert.ok(shared.includes('new WeakMap<GameState'));
assert.ok(shared.includes('const subscribe=paused?inactiveStore.subscribe:store.subscribe'));
assert.ok(hunt.includes('useMotionEnabled(state.settings.reduceMotion,active&&!paused)'));
assert.ok(shared.includes('activeCombatHitProjection(state,clock,snapshot.fight?.cursor)'));
// Timer ownership now belongs to the shared foreground lifecycle helper.
const foreground=read('../online/foreground-tasks.ts');
assert.ok(shared.includes('runWhileForeground(tick,750)'));
assert.ok(shared.includes('if(!listeners.size&&stopForegroundTicks){stopForegroundTicks();stopForegroundTicks=undefined;}'));
assert.ok(foreground.includes('clearInterval(timer)')&&foreground.includes("if(status==='active')start();else stop();"));

assert.ok(combatBar.includes('fight.enemyHp/Math.max(1,fight.enemyMaxHp)'));
assert.ok(combatBar.includes('fight&&!fight.searching?'));
assert.ok(combatBar.includes('projectedKills??combatKills'));
assert.ok(!combatBar.includes('cycleRemaining'));
assert.ok(!combatBar.includes('elapsed('));
assert.ok(!bar.includes('Next kill {seconds}s'));
assert.ok(timedBar.includes('cycleRemaining'));
assert.ok(timedBar.includes('elapsed(activity.startedAtMs,displayNowMs)'));
console.log('PASS shared damage-based activity bar, search state, kill count and timed activities');

 // iOS activity performance: hidden estimates and non-interactive animation timelines.
assert.ok(hunt.includes('showRewards=!sceneOnly&&!hideRewards&&!monster.boss'));
assert.ok(hunt.includes('showRewards?combatSustainProjection('));
assert.ok(hunt.includes('if(sceneOnly||!active)return undefined'));
assert.ok(hunt.includes('isInteraction:false'));
const encounterList=read('RegionEncounterList.tsx');
assert.ok(encounterList.includes('const expandedSustain=useMemo('));
assert.ok(encounterList.includes('const readinessById=useMemo('));
assert.ok(encounterList.includes('useLoopProgress(1400,tutorialMotion)'));
assert.ok(encounterList.includes("tutorialTarget&&state.quests.some(row=>row.questId==='QST_001'&&row.status==='active')"));
const sprites=read('anim/SpriteFrames.tsx');
assert.ok(sprites.includes('duration:total')&&sprites.includes('delay/total')&&!sprites.includes('Animated.sequence('),'Delayed sprite effects should not require a second JS-triggered timing');
assert.ok(sprites.includes('isInteraction:false'));
const gathering=read('GatheringScene.tsx'),workshop=read('WorkshopScene.tsx');
assert.ok(gathering.includes("model.itemId+':'+activity.startedAtMs"),'Restarting the same gathering node must start a fresh scene');
for(const source of [gathering,workshop]){
 assert.ok(source.includes('useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false'));
}
console.log('PASS activity performance and animation wiring contracts (not device playback tests)');

 // Follow-up iOS parity passes: start acknowledgement, bounded sprite warming and recovery.
const combatScreen=read('../screens/CombatScreen.tsx'),app=read('../../App.tsx');
assert.ok(combatScreen.includes('return onStart(id,tactic,goal);'),'Combat screen must return the actual start promise');
assert.ok(encounterList.includes('startingRef.current=true;setStartingHuntId(id)'));
assert.ok(encounterList.includes('await onStart(id,tacticId,goalId)'));
assert.ok(encounterList.includes('finally{startingRef.current=false;setStartingHuntId(null);}'));
assert.ok(encounterList.includes("starting?gt('Starting…')")&&encounterList.includes('loading={starting}'));
assert.ok(app.includes('activityChangeInFlight.current=true')&&app.includes('finally{activityChangeInFlight.current=false;'));
assert.ok(sprites.includes('!preload&&eventKey===undefined')&&sprites.includes('suppressedEvent.current=eventKey'));
assert.ok(hunt.includes('enabled={animate} preload')&&hunt.includes('seenKills.current=animate?kills:undefined'));
assert.ok(hunt.includes('if(!animate&&hit)lastAnimatedHitAtMs.current=hit.atMs'));
const portrait=read('MonsterPortraitFrame.tsx');
assert.ok(portrait.includes('useMotionEnabled(reduceMotion,active)')&&portrait.includes('useLoopProgress(1240,motion)'));
assert.ok(workshop.includes('<WorkshopSceneView key={activity.startedAtMs}'));
assert.ok(shared.includes("process.env.EXPO_PUBLIC_ACTIVITY_PERF_QA==='1'")&&app.includes("process.env.EXPO_PUBLIC_ACTIVITY_PERF_QA==='1'"));
console.log('PASS activity start, motion recovery and QA diagnostic wiring contracts');
