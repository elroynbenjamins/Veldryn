import {dungeonAnticipationFeedback} from '../src/core/dungeon-anticipation-feedback';
export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const card=read('src/components/coop/CombatantProfileCard.tsx');
const stage=read('src/components/coop/DungeonCombatStage.tsx');
const art=read('src/theme/dungeon-combat-art.ts');
const enemyArt=read('src/theme/dungeon-enemy-art.ts');
const inspect=read('src/components/coop/CombatantInspectPanel.tsx');

ok(card.includes('useGameTheme'),'Combat profile cards must follow the active UI theme');
ok(card.includes('dungeonCombatPortraitSource'),'Combat cards must bind canonical full-character artwork');
ok(card.includes('identityPlate'),'Combat cards must retain the profile-scene identity plate language');
ok(card.includes('HP')&&card.includes('hpTrack'),'Combat profile cards must prioritize health readability');
ok(card.includes('COMPANION')&&card.includes('ASSIST PROC'),'Combat profile cards must retain owner-bound companion assists');
ok(card.includes('ECHO')&&card.includes('DOWN'),'Combat profile cards must expose dungeon state without social clutter');
ok(!card.includes('profileTitle')&&!card.includes('guildTag'),'Combat cards must not carry biography/title/guild profile clutter into battle');
ok(stage.includes("import {CombatantProfileCard,EnemyCombatProfileCard} from './CombatantProfileCard'"),'Dungeon stage must use profile-derived combat cards');
ok(stage.includes('<CombatantProfileCard')&&stage.includes('<EnemyCombatProfileCard'),'Both party and enemy sides must use the combat profile-card language');
ok(stage.indexOf('<EnemyCombatProfileCard')<stage.indexOf('<CombatantProfileCard'),'Enemy/boss card must render above the party cards on the mobile battlefield');
ok(stage.indexOf('style={[s.enemyFormation')<stage.indexOf('style={[s.partyFormation'),'Enemy formation must stay above the four-player formation for all encounter types');
// The October profile-art refresh deliberately changed the old four-card strip
// to a readable two-column formation. Preserve that scene while testing the
// replay behavior that the visual refresh accidentally removed.
ok(stage.includes("partyField:{width:'100%',flexDirection:'row',flexWrap:'wrap'")&&stage.includes("formationSlot:{width:'48%',flexGrow:1,minWidth:0}"),'Four party combat cards must retain the modern two-column formation');
ok(stage.includes('layout.bossWidthPctFinal')&&stage.includes('layout.bossWidthPct'),'Boss encounter card must retain stronger centered emphasis through the responsive width contract');
ok(!stage.includes('<ClassAvatar'),'Dungeon stage must not regress to the generic initial/weapon combat box');
ok(card.includes('dungeonEnemyPortraitSource(name)'),'Named bosses/enemies must resolve real artwork in the encounter card');
ok(enemyArt.includes("'bell-warden':'Oathglass Sentinel'")&&enemyArt.includes("'bell warden':'Oathglass Sentinel'"),'Bell-Warden must resolve an existing humanoid portrait rather than the placeholder crown');

ok(card.includes('enemyStatusRow:{height:22')&&card.includes('enemyStatusEffects')&&card.includes('castInlineName')&&!card.includes('enemyInfoCasting'),'Boss casts must share a fixed-height status row without changing boss-card height');
ok(card.includes('BossCastInline')&&card.includes('castInlineTrack')&&card.includes('castInlineFill')&&card.includes('Animated.timing(progress'),'Boss casts retain compact animated progress feedback inside their inline chip');
ok(card.includes('bossCast?1:Math.min(statusLimit,2)')&&card.includes('phaseInline')&&!card.includes('bossPhaseRow:{'),'Cast and phase summaries must share one reserved row, with overflow-safe effect pills');
ok(stage.includes('displayDurationMs:playbackCastDisplayMs(currentBossCast,effectivePlaybackSpeed)')&&stage.includes('animationKey:`${replayKey}:${cueIndex}`'),'Cast animation must follow fixed replay playback time and reset for every cast');
ok(stage.includes('reduceMotion={reduceMotion} onPress={()=>toggleInspect(key)}')&&stage.includes("reduceMotion={reduceMotion} onPress={()=>toggleInspect('enemy:fallback')}"),'Reduced-motion preference must reach real and fallback boss cards');
// Keep enemy portraits unobstructed in normal and boss rooms. Their names remain
// available through tap-to-inspect and the existing accessibility label.
ok(!card.includes('s.enemyPlate')&&!card.includes('s.enemyBossPlate'),'Enemy portraits must not be covered by an encounter/name plate');
ok(!card.includes('st("ENCOUNTER")')&&!card.includes('st("FINAL BOSS")'),'Enemy and boss combat cards must omit redundant name headers');
ok(card.includes("accessibilityLabel={ui(boss?'Boss {name}':'Dungeon enemy {name}'")&&card.includes('dungeonEnemyDisplayName(name)'),'Enemy identity must remain available for screen readers');
ok(card.includes('enemyHpHead')&&card.includes('enemyHpTrack'),'Enemy HP counters and progress bars must remain visible');
ok(card.includes("boss?'♛':'◆'"),'Unknown enemies must retain a safe visual fallback');
ok(card.includes('bossPhaseLabel')&&card.includes('PHASE'),'Boss card must keep the latest authoritative phase visible');
ok(card.includes('INTERRUPT NOW')&&card.includes('castInline')&&!card.includes('castPanel'),'Interruptible boss casts must be readable inside the encounter card');
ok(card.includes('Animated.View')&&card.includes('feedbackStyle'),'Damage, heal, miss, crit and barrier feedback must support rise/fade animation');
ok(stage.includes('playbackAdvanceDelayMs')&&read('src/core/dungeon-combat-playback.ts').includes('playbackCastDisplayMs(current,speed)'),'Combat playback must reserve readable time for boss casts');
ok(stage.includes('bossPhaseLabel')&&stage.includes('bossCast={bossEncounter?bossCast:undefined}'),'Vertical battlefield must feed phase and cast state into the boss card');
ok(card.includes('AnimatedHealthBar')&&card.includes('animateHealth'),'Combat HP bars must animate between authoritative replay states and honor reduced motion');
ok(card.includes('BARRIER +')&&card.includes('barrierTrack'),'Party combat cards must show active replay-time barriers');
ok(card.includes('boss?st("BOSS HP"):st("HP")')&&card.includes('enemyHpTrack'),'Enemy and boss cards must show localized replay-time HP');
ok(card.includes('enemyPct===undefined?(preview?ui("Preparing battle"):st("Syncing"))')&&card.includes('enemyPct===undefined?<View style={s.enemyHpTrack}/>')&&!card.includes('{enemyPct!==undefined?<><View style={s.enemyHpHead}>'),'Boss HP heading and empty track must remain visible when neither preview nor authoritative HP is available');
ok(stage.includes('playbackCombatantState')&&stage.includes('currentHp={state?.hp}')&&stage.includes('combatShield={state?.shield??0}'),'Battlefield must drive each replay enemy HP and shield from authoritative snapshots');
ok(stage.includes('ready:state.hp>0')&&stage.includes('currentHp:state.hp'),'Party downed and HP state must follow the current replay cue rather than final run state');
ok(card.includes('LOW')&&card.includes('criticalInline'),'Party cards must call out critical health inline without adding another card row');
ok(card.includes('phaseThreshold')&&card.includes('phase.hpPct'),'Boss HP bar must show authoritative phase threshold markers');
ok(stage.includes('bossPhases={bossEncounter?run.bossMechanic?.telegraph?.phases:undefined}'),'Battlefield must pass authoritative boss phase thresholds into the encounter card');
ok(card.includes('CombatStatusStrip')&&card.includes('statusStrip'),'Combat cards must render a compact status-effect strip');
ok(card.includes("return 'DOT'")&&card.includes("return 'HOT'")&&card.includes("'VULN'")&&card.includes("'HEAL↓'")&&card.includes("'HASTE'"),'Status pills must distinguish damage, healing-pressure, healing and common buff states');
ok(card.includes('const effectBudget=Math.max(0,maxPills-(gemProc?1:0)-(shieldActive?1:0))')&&card.includes('visibleLimit=allStatuses.length>effectBudget?Math.max(0,effectBudget-1):effectBudget')&&card.includes('statusOverflow'),'Status pills, gem procs and shields must respect a shared capped budget without adding a wrap row');
ok(card.includes('statusStrip:{height:22')&&!card.includes('if(!combined.length&&!gemProc)return null'),'Every enemy and party member must retain a fixed-height effect strip even with zero active effects');
ok(card.includes('shieldAmount={combatShield}')&&card.includes('shieldRatio={shieldPct}')&&card.includes('shieldRatio={enemyShieldPct}')&&card.includes('barrierBadge')&&!card.includes('s.barrierRow')&&!card.includes('s.enemyBarrierRow'),'Temporary shields must use the same reserved strip rather than shift party, regular enemy or boss cards');
ok(card.includes('...effectDescriptions')&&card.includes('accessible={shieldActive||gemProc||allStatuses.length>0}'),'When shield or effect pills are clipped by narrow screens the full effects must remain accessible');
ok(card.includes('Effect Gem proc')&&card.includes('{st("GEM")}'),'Current Effect Gem procs must receive localized compact card feedback without becoming persistent fake buffs');
ok(stage.includes('playbackCombatantStatuses')&&stage.includes('statuses={statuses}'),'Battlefield must resolve status windows independently for enemy and party cards');
ok(card.includes('GEM_STATUS_CODES')&&card.includes("'gem:momentum':'MOM'")&&card.includes("'gem:flow':'FLOW'")&&card.includes("'gem:unyielding':'UNY'"),'Persistent Effect Gem stacks need compact named combat codes');
ok(card.includes("'gem:retaliation_ready':'RETAL'")&&card.includes("'gem:benediction_charge':'BENE'")&&card.includes("'gem:opportunist_ready':'OPP'"),'Ready, charge and harmful Effect Gem states need distinct compact codes');
ok(card.includes("status.source==='gem'")&&card.includes('styles.statusGem'),'Persistent beneficial Effect Gem states must use the gem visual treatment while harmful marks remain harmful');
ok(!stage.includes('DUNGEON_PLAYBACK_SPEEDS')&&stage.includes('fastReplayAvailable=vipPlus&&!pending&&!anticipation')&&stage.includes('effectivePlaybackSpeed=fastReplayAvailable?playbackSpeed:1'),'VIP+ replay may speed up finished Solo combat; pending/live combat uses normal timing and speed controls stay outside the battlefield');
ok(!stage.includes('Skip combat replay to result')&&!stage.includes('Pause combat replay'),'Dungeon theater must advance automatically without Live or Solo transport controls');
ok(stage.includes('playbackAdvanceDelayMs(current,next,effectivePlaybackSpeed)')&&read('src/core/dungeon-combat-playback.ts').includes('playbackCastDisplayMs(current,speed)'),'Dungeon combat cues and casts use the authorized replay speed');
ok(stage.includes('playbackVisualDurationMs(fx.durationMs,effectivePlaybackSpeed)'),'Combat effects use the same authorized replay speed');
ok(card.includes('FOCUS →')&&card.includes('cast.targetLabel'),'Boss cast card must show the authoritative focus target when available');
ok(stage.includes('targetLabel:currentBossCast.targetName?.trim()'),'Battlefield must feed the cast cue target into the boss focus label');
ok(stage.includes('PARTY CONTRIBUTION')&&stage.includes('Encounter totals')&&stage.includes('replay.contributions??[]'),'Completed combat replay must show factual contribution totals from its authoritative replay');
ok(stage.includes("role==='tank'")&&stage.includes('TAKEN')&&stage.includes("role==='support'")&&stage.includes('HEAL'),'Contribution recap must emphasize role-relevant factual metrics');
ok(stage.includes('DMG')&&stage.includes('INT')&&!stage.includes('MVP'),'Contribution recap must show damage and interrupts without ranking players');
ok(!stage.includes('setPaused(true)')&&!stage.includes('paused||cueIndex'),'Combat inspection must never strand Solo or Live replay in an unresumable pause');
ok(stage.includes('complete?st("ENCOUNTER RECAP"):pending?st("LIVE COMBAT"):dungeonDynamicUiText(language,\'COMBAT REPLAY\')'),'Automatic playback must show a clear in-progress vs completed label');
ok(stage.includes('accessibilityLabel={showLog?st("Hide combat battle log"):st("Show combat battle log")}')&&stage.includes("recent.length&&(!complete||showLog)"),'Completed replay must collapse the detailed battle log by default');
ok(stage.includes('setCueIndex(reduceMotion&&cues.length?cues.length-1:0);setShowLog(false);setInspectKey(undefined);'),'A new encounter must reset the cursor, combat log and inspection state');
ok(!stage.includes('member:{minHeight:126')&&!stage.includes('avatarFrame:{height:44')&&!stage.includes('castWarning:{minHeight:34'),'Dungeon stage must not retain obsolete pre-profile-card combat styles');
ok(!card.includes('No companion assist')&&!card.includes('noAssist:'),'Party cards must not spend vertical space on empty companion placeholders');
ok(card.includes('card:{flex:1,minHeight:116')&&card.includes('combatInfo:{padding:10,paddingTop:0,gap:4')&&card.includes('layout&&{minHeight:layout.cardMinHeight}'),'Party combat cards must keep the modern compact density while honoring narrower-phone sizes');
ok(card.includes('hollow-courtyard-v1.jpg')&&card.includes('surface-fade-dark.webp')&&card.includes('surface-fade-light.webp')&&card.includes('emblemRing'),'Restoring replay controls must preserve the courtyard artwork, theme fades and circular party portraits');
ok(stage.includes("{assists?<StateChip")&&!stage.includes("'NO ASSISTS'"),'Combat header must only show companion-assist summary when assists actually exist');
ok(stage.includes('useWindowDimensions')&&stage.includes('dungeonCombatLayout(windowWidth)'),'Dungeon battlefield must select a tested layout from the current phone width');
ok(stage.includes('padding:layout.arenaPadding')&&stage.includes('gap:layout.partyGap'),'Small-phone layout must reclaim arena padding and party-card gap');
ok(stage.includes('layout.bossWidthPctFinal')&&stage.includes('layout.bossWidthPct'),'Stacked boss/enemy card width must adapt independently from the four-card row');
ok(stage.includes('playbackEnemyCombatants(replay)')&&stage.includes('visibleEnemies.map((enemy,index)=>'),'Normal combat must render each replay enemy rather than collapse the encounter into one card');
ok(stage.includes('bossEncounter?previewEnemies.filter(enemy=>enemy.boss).slice(0,1):previewEnemies')&&stage.includes('bossEncounter?(bossEnemy?[bossEnemy]:[]):replayEnemies.length?replayEnemies.slice(0,4):[]'),'Boss combat must remain a singular emphasized card while normal rooms may show multiple enemies and pending roster previews');
ok(stage.includes('enemyGroup')&&stage.includes('enemySlot')&&stage.includes('compact={!bossEncounter&&visibleEnemies.length>1}'),'Multi-enemy rooms must use a compact responsive enemy row');
ok(card.includes('combatantId?currentCue.targetId===combatantId:currentCue.targetName===name'),'Enemy damage feedback must bind to combatant id so duplicate enemy names do not mirror feedback');
ok(stage.includes('combatantId={enemy.id}')&&stage.includes('selectedForInspect={inspectKey===key}'),'Each enemy card must bind replay state and inspection to its authoritative combatant id');
ok(stage.includes('layout={layout}')&&card.includes('layout?:DungeonCombatLayout'),'Party combat cards must receive the responsive density contract');
ok(card.includes('layout.cardMinHeight')&&/layout\??\.sceneHeight/.test(card)&&card.includes('layout.portraitWidth'),'Responsive combat cards must adapt height, portrait window and scene height without changing formation');
ok(card.includes('limit={layout?.statusLimit??3}'),'Narrow phones must reduce visible status-pill count rather than widen cards');
ok(stage.includes('layout.contributionIdentityMinWidth')&&stage.includes('layout.contributionIdentityWidthPct'),'Narrow displays must adapt contribution recap width');
ok(read('src/theme/theme.ts').includes('touchTargetMin=44'),'The shared minimum touch target must stay at least 44px');
ok(!stage.includes('replayButton:{')&&!stage.includes('Replay combat recap'),'Dungeon combat must not have replay controls after completion');
ok(stage.includes('layout.contributionIdentityMinWidth')&&stage.includes('layout.contributionIdentityWidthPct'),'Contribution recap identity width must adapt on narrow phones');
ok(card.includes('selectedForInspect')&&card.includes("accessibilityLabel={ui('Inspect {name} combat details',{name:slot.name})}"),'Party combat cards must expose tap-to-inspect interaction without adding a permanent button row');
ok(card.includes("accessibilityLabel={ui('Inspect {name} combat details',{name:dungeonEnemyDisplayName(name)})}")&&card.includes('inspectSelected'),'Boss/enemy combat cards must support the same inspect interaction and selected state');
ok(stage.includes('inspectKey')&&stage.includes('enemyInspectKey(enemy.id)')&&stage.includes('slotInspectKey(slot)'),'Battlefield must track inspection by authoritative id for every enemy and all four party cards');
ok(stage.includes('const toggleInspect=(key:string)=>setInspectKey('),'Combatant inspection must never pause automatic combat playback');
ok(stage.includes('<CombatantInspectPanel')&&stage.includes('onClose={()=>setInspectKey(undefined)}'),'Selected combatant must render a closable compact inspection panel');
ok(inspect.includes('COMBAT INSPECT')&&inspect.includes('ACTIVE EFFECTS'),'Inspection panel must clearly separate combat identity and effect details');
ok(inspect.includes('close:{minWidth:touchTargetMin,minHeight:touchTargetMin'),'Combat inspection must have a full-size close touch target');
ok(inspect.includes('status.label')&&inspect.includes('status.stacks>1')&&inspect.includes('remaining(status.remainingMs)'),'Inspection panel must show full effect name, stacks and remaining duration rather than only compact codes');
ok(inspect.includes("status.source==='gem'")&&inspect.includes("return st('Effect Gem')")&&inspect.includes("return st('Damage over time')")&&inspect.includes("return st('Healing over time')"),'Inspection panel must explain translated Effect Gem and timed-effect sources in player-facing terms');
ok(inspect.includes('BARRIER')&&inspect.includes('COMPANION')&&inspect.includes('PHASE'),'Inspection panel must surface combat barrier, companion and boss phase context when available');
ok(inspect.includes('INTERRUPTIBLE CAST')&&inspect.includes('Focus →'),'Boss inspection must retain cast interruptibility and authoritative focus target context');
// Automatic combat inspection remains read-only and never changes the server cue timeline.
ok(stage.includes('playbackAdvanceDelayMs(current,next,effectivePlaybackSpeed)')&&stage.includes('setCueIndex(value=>Math.min(value+1,cues.length-1))'),'Combat replay must advance automatically and clamp at the final authoritative cue');
ok(!stage.includes('Previous combat event')&&!stage.includes('Next combat event'),'Automatic replay must not expose inactive step controls');
ok(stage.includes('cueIndex>=cues.length-1')&&stage.includes('setCueIndex(value=>Math.min(value+1,cues.length-1))'),'Automatic replay must clamp at cue boundaries');
ok(!stage.includes('setPaused('),'All replay modes must remain automatic without hidden pause state');
ok(stage.includes('onClose={()=>setInspectKey(undefined)}'),'Inspection close must remain available without playback controls');
for(const enemy of ['The Hollow Regent','The Coinbound Captain','The Rimebell Colossus','Veilshade Stalker','Ledger Hexer','Bellfrost Spirit','Rimefang Marauder','Giftwork Colossus'])ok(enemyArt.toLowerCase().includes(enemy.toLowerCase()),enemy+' must have registered encounter artwork');
ok(enemyArt.includes("require('../../assets/dungeon-enemies-v1/"),'Enemy artwork must be bundled as static Metro assets');
for(const [enemy,file] of [['rimefang marauder','rimefang-marauder.webp'],['giftwork colossus','giftwork-colossus.webp'],['bellfrost spirit','bellfrost-spirit.webp'],['the rimebell colossus','rimebell-colossus.webp']]){
 ok(enemyArt.includes(`'${enemy}':require('../../assets/dungeon-enemies-v1/${file}')`),enemy+' must use its dedicated bundled portrait');
 const header=fs.readFileSync(`assets/dungeon-enemies-v1/${file}`,'latin1');
 ok(header.slice(0,4)==='RIFF'&&header.slice(8,12)==='WEBP',file+' must contain real WebP image bytes');
}
ok(!enemyArt.includes("'rimefang marauder':'Bellfang Hunter'"),'Rimefang Marauder must not reuse the Trial Hunter portrait');

ok(art.includes('classIconArtwork[classId as ClassId]'),'Dungeon combat uses class profile icons');
ok(!art.includes('profileIconId'),'Dungeon combat art must remain class-locked rather than use player cosmetic icon selection');
ok(art.includes("body:BodyPresentation='male'"),'Combat art must preserve male/female presentation when available');

console.log('PASS: dungeon combat uses compact profile-derived cards with fixed class artwork and combat-first information');

// Anticipation is not a replay and cannot affect authoritative outcomes.
const previewParty=[{role:'tank',ready:true,currentHp:1000,maximumHp:1000},{role:'damage',ready:true},{role:'damage',ready:true},{role:'support',ready:true}];
const originalPreviewParty=JSON.stringify(previewParty);
const previewAt=(tick:number,boss=false,count=2)=>dungeonAnticipationFeedback(previewParty,count,boss,25,tick);
ok(previewAt(0).enemies.every(e=>e.pct===1&&!e.feedback),'Reduced motion starts at static full enemy preview bars');
ok(previewAt(1).enemies[0].pct<1&&previewAt(1).enemies[0].feedback?.kind==='damage','First party attack affects only its preview target');
ok(previewAt(3).enemies.some(e=>e.feedback?.outcome==='CRIT'),'Preview supports occasional critical hits');
ok(previewAt(5).party[0].feedback?.kind==='damage','Enemy attack targets the tank');
ok(previewAt(9).party[0].feedback?.kind==='heal','Support heals preview damage on its own turn');
ok(previewAt(1,true,1).enemies[0].pct>previewAt(1,false,1).enemies[0].pct,'Boss preview HP moves more slowly');
ok(previewAt(100000).enemies.every(e=>e.pct>=.72-1e-8&&!e.feedback)&&previewAt(100000).party.every(p=>p.pct>=.78-1e-8),'Long waits never fake deaths or keep generating damage');
ok(JSON.stringify(previewParty)===originalPreviewParty,'Preview never mutates authoritative party slots');
ok(dungeonAnticipationFeedback([{role:'tank',ready:false,currentHp:0,maximumHp:100}],1,false,25,100).party[0].pct===0,'Preview cannot revive a genuinely downed member');
ok(stage.includes('previewState=anticipation?dungeonAnticipationFeedback')&&stage.includes('replay=anticipation?undefined:pending?')&&stage.includes('previewState?.party[index]')&&stage.includes('previewState?.enemies[index]')&&stage.includes('previewState?.enemies[0]'),'Preview state only enters presentation cards, including fallback enemies');
ok(card.includes('!preview&&enemyPct!==undefined&&boss?')&&card.includes('previewState?\x60~\x24{Math.round'),'Estimated health is marked approximate and does not trigger boss phases');

ok(stage.includes('previewActor=anticipation&&!reduceMotion?')&&stage.includes('ordered[index]?.ready!==false')&&stage.includes('previewPartyActive(index)?<CombatAttackSprite'),'Preview highlights and attack art respect reduced motion and genuine downed state');
ok(stage.includes('Boolean(previewState?.enemies[index]?.feedback)')&&stage.includes("previewState?.party[index]?.feedback?.kind==='damage'"),'Preview impacts highlight the individual target');
ok(card.split("key={previewState?'preview-hp':'confirmed-hp'}").length===3,'Both party and enemy HP bars discard cosmetic interpolation on authoritative handoff');
ok(card.includes('floatCrit:{borderColor:C.warning,backgroundColor:C.warningSurface}')&&card.includes('floatCritText:{color:C.warning}'),'Critical feedback uses a consistent contrasting gold pill');
