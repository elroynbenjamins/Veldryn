const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const overview=read('src/components/coop/CoopRunOverview.tsx');
const choices=read('src/components/coop/DungeonRouteChoices.tsx');
const presentation=read('src/components/coop/dungeon-room-presentation.ts');
assert(!presentation.includes("event:{name:'Event room'"),'Retired resource-only Event Rooms are not advertised in the dungeon UI');
// The wrapper still has to gate one-tap choices behind the battle-entry
// transition and still has to carry vote identity. It must NOT gate on a
// between-room pause: 2.0.4 removed that counter on purpose, so a finished
// room leads straight into the next choice.
const routeChoicesTag=overview.match(/<DungeonRouteChoices [^>]*\/>/);
assert(routeChoicesTag,'Dungeon run wraps one-tap choices in the route-choice component');
for(const gate of ['theaterOpen','enteringCombat','Boolean(enteringUtility)','inCombat'])
 assert(routeChoicesTag[0].includes(gate),'Dungeon run must keep gating one-tap choices on the battle-entry transition: '+gate);
assert(routeChoicesTag[0].includes('myVotedNodeId={myVotedNodeId}'),'Dungeon run retains player vote identity');
assert(!/soloCooldown|cooldownUntil/.test(overview),'No between-room counter may gate the next room, in the cards or the combat theater');
assert(!/Next room available in/.test(overview),'The between-room countdown copy is gone with the counter it described');
assert(/title=\{terminal\?st\('View rewards'\):st\('Continue dungeon'\)\}/.test(overview),'Finishing a room offers Continue dungeon immediately, never a countdown label');
assert(!overview.includes('run.options.map(option=><FantasyPanel'),'Old per-room text panels are removed');
assert(choices.includes('onPress={()=>onChoose?.(option.nodeId)}'),'Room tap uses the existing authoritative choose/vote callback');

const bossOrderExpression=choices.match(/const orderedOptions=useMemo\(\(\)=>(\[\.\.\.options\]\.sort\(.+\)),\[options\]\);/);
assert(bossOrderExpression,'Dungeon route cards prioritize boss rooms without mutating server options');
assert(choices.includes('{orderedOptions.map((option,optionIndex)=>{'),'The prioritized boss-first list is rendered, not the raw server order');
const orderRoutes=new Function('options',`return ${bossOrderExpression[1]};`);
const originalRoutes=[{kind:'battle',nodeId:'battle-1'},{kind:'shrine',nodeId:'boon-1'},{kind:'boss',nodeId:'boss-1'},{kind:'elite',nodeId:'elite-1'}];
assert.deepEqual(orderRoutes(originalRoutes).map(option=>option.nodeId),['boss-1','battle-1','boon-1','elite-1'],'Boss appears first while the other choices retain their relative order');
assert.deepEqual(originalRoutes.map(option=>option.nodeId),['battle-1','boon-1','boss-1','elite-1'],'The UI must not mutate server-provided route order');
assert.deepEqual(orderRoutes([{kind:'camp',nodeId:'camp-1'},{kind:'boss',nodeId:'boss-2'},{kind:'boss',nodeId:'boss-3'}]).map(option=>option.nodeId),['boss-2','boss-3','camp-1'],'Multiple boss choices stay first and stable');
assert(choices.includes("bossCard:{borderColor:C.gold,borderWidth:2")&&choices.includes("option.kind==='boss'?<Text style={[s.actionCue,s.bossAction]}>"),'Boss cards have a stronger outline and a separate prominent action line');
assert(choices.includes("phase==='awaiting_choice'&&!busy"),'Busy and non-choice phases cannot submit votes');
assert(choices.includes("canChoose&&!option.hidden"),'Hidden rooms cannot be picked');
assert(choices.includes("mode==='qmode'?ui('Choose room'):ui('Vote')"),'Solo and Live use the correct action');
assert(choices.includes("option.votes??0"),'Server-owned Live vote counts remain visible even before voting begins');
assert(choices.includes('IdentityArtwork name={selfVoter.name}'),'The player icon marks only the route they actually voted for');
assert(choices.includes('myVotedNodeId===option.nodeId'),'Voted-route highlight depends on a confirmed vote for this route');
assert(choices.includes('option.encounterPreview?localizedDungeonEncounterPreview(language,option.encounterPreview).summary:')&&choices.includes('(room?st(room.description):undefined)'),'Authoritative encounter preview remains readable and falls back to the friendly room description when absent');
assert(choices.includes('size="node"')&&choices.includes('minHeight:70')&&choices.includes('{preview?<Text numberOfLines={2} style={s.preview}>'),'Room cards use compact icons, readable two-line previews and accessible one-tap targets');
assert(choices.includes("gap:6")&&choices.includes("paddingVertical:7"),'Room choices have reduced row spacing without shrinking the tap target below 48px');
assert(choices.includes('roomMarks>0'),'The combat-Mark cap remains visible on a room after it is reached');
assert(choices.includes('combatMarksRemaining=25'),'Legacy room selections can show uncapped room rewards');
assert(!choices.includes('<GameButton'),'No duplicate Choose/Vote button is rendered under each room');
const model=read('src/core/coop-qmode.ts');
const contract=read('src/core/coop-presentation.ts');
assert(model.includes('selectedNodeId:projection.selectedNodeId,selectedNodeKind'),'Pending room kind is projected from the server-visible route graph');
assert(contract.includes('isCoopBattleResolving')&&contract.includes('isCoopCombatNodeKind'),'Combat is explicitly classified independently of room resolution');
assert(overview.includes('const inCombat=isCoopBattleResolving(run)'),'Generic room resolution must never trigger battle UI');
assert(overview.includes("run.mode==='qmode'&&isCoopCombatNodeKind(option.kind)"),'Q-Mode opens battle immediately only when a real combat room is tapped');
assert(!overview.includes("['battle','elite','boss','risk']"),'Risk encounters are non-combat and cannot auto-open the battle theater');
assert(overview.includes("if(!inCombat&&(!run.lastCombat||run.lastCombat.nodeId===enterFromNode.current))"),'Server-confirmed Q-Mode combat must not auto-close because pendingCombat is Live-only');
assert(overview.includes("run.phase==='resolving_node'&&!inCombat"),'Forge and other utility rooms use a normal non-combat progress surface');
assert(overview.includes("run.lastCombat?.nodeId!==run.selectedNodeId")&&overview.includes("enteringCombat||awaitingCombatPlayback"),'Solo combat cannot replay stale lastCombat while the new encounter is pending');

const stage=read('src/components/coop/DungeonCombatStage.tsx');
assert(overview.includes('anticipation={enteringCombat||awaitingCombatPlayback}'),'The existing battle arena mounts immediately on a combat tap or an authoritative Q-Mode pending battle');
assert(!overview.includes('<View style={s.battlePrelude}'),'The old static Entering battle panel must never replace the arena');
assert(stage.includes('anticipation=false')&&stage.includes('const pending=run.pendingCombat,fastReplayAvailable=vipPlus&&!pending&&!anticipation')&&stage.includes('replay=anticipation?undefined:pending?'),'Anticipation does not use previous or unreleased combat data');
assert(stage.includes('replay=anticipation?undefined:pending?'),'The previous room replay cannot be played during a new battle');
assert(stage.includes('setInterval(()=>setAnticipationTick(tick=>tick+1),700)'),'A bounded visual-only attack loop begins on entering the arena');
assert(stage.includes('anticipation-party:')&&stage.includes('anticipation-enemy:'),'Both party and enemy use existing animated attack artwork');
assert(stage.includes('if(!anticipation||reduceMotion)return')&&stage.includes('return()=>clearInterval(timer)'),'Reduce-motion and unmount stop visual-only combat animations');
assert(!stage.includes('setRun(')&&!stage.includes('setState('),'The early animation never mutates gameplay or server authority');

assert(overview.includes('entryNodeId={entryCombatNodeId}'),'The same selected room identity persists across anticipation, server resolution and replay');
assert(overview.includes('setEntryCombatNodeId(nodeId);setEntryCombatKind(option?.kind)'),'Room identity and boss layout are captured synchronously on tap');
assert(overview.includes("run.mode==='qmode'?!!run.selectedNodeId")&&overview.includes("!run.pendingCombat?.cues.length"),'Q-Mode and Live keep animating only until real combat cues are available');
assert(stage.includes('entryNodeId??run.selectedNodeId??replay?.nodeId'),'Battle identity and timer do not reset when server replay arrives');
assert(stage.includes('Math.max(previous,serverElapsedMs)'),'Live server clock corrections never send the elapsed display backwards');
assert(stage.includes('was&&!anticipation&&replay&&!reduceMotion')&&stage.includes('duration:220'),'Confirmed combat portraits have a short transition without another loading screen');
assert(stage.includes('opacity:handoffOpacity')&&stage.includes('<Animated.View style={[s.partyFormation'),'Enemy and party formations share the handoff fade, without remounting the arena');
assert(stage.includes('anticipation?null:<Text accessibilityLiveRegion'),'Waiting/settlement copy never blocks the combat art during anticipation');

console.log('PASS: dungeon room cards are image-led, one-tap, server-vote safe and readable');
