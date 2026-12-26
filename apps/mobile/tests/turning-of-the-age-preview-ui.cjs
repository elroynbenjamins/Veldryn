const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const mobile=path.resolve(__dirname,'..');
const source=(p)=>fs.readFileSync(path.join(mobile,p),'utf8');
const calendar=source('src/components/AnnualEventCalendarPanel.tsx');
const screen=source('src/screens/EventScreen.tsx');
const released=source('src/content/live-events.ts');
assert.match(calendar,/fetchPublicEventCalendar\(/,'calendar still uses server schedule');
assert.doesNotMatch(calendar,/TurningOfTheAgePreview|turningPreviewPhase|turningWindow/,'no old New Year teaser');
assert.doesNotMatch(screen,/TurningOfTheAgePreview|turningPreviewPhase|turningTeaser/,'no old New Year screen teaser');
assert.match(calendar,/const detailEventYear=/,'cross-year calendar retained');
assert.match(calendar,/const seasonLabel=/,'cross-year season label retained');
assert.doesNotMatch(released,/import .*annual-events-v3/,'legacy gameplay stays unregistered');
console.log('PASS: legacy Turning prelaunch teaser disconnected, release safety preserved');

const festival=source('src/components/RemembranceFestival.tsx');
const hook=source('src/online/useRemembrance.ts');
const app=source('App.tsx');
assert.match(festival,/selection\.status==='available'&&remaining>0\?' → '/,'owned and unavailable previews must not suggest spending a voucher');
assert.match(festival,/&&!!onRedeem&&!uncertain&&!stale&&!busy/,'stale or uncertain state blocks redemption');
assert.match(festival,/\(uncertain\|\|stale\)\?<Text accessibilityLiveRegion/,'refresh recovery remains accessible');
assert.match(hook,/catch\(e\)\{if\(current\(\)\)\{setFailedScope\(scope\);\}/,'transient failure retains scoped display');
assert.match(hook,/entry&&entry\.scope===scope\?entry\.view:null/,'cached display never crosses account scope');
assert.match(screen,/!props\.exchangeGameplayBusy&&!props\.remembranceViewStale/,'stale server projection cannot issue a command');
assert.match(app,/remembranceViewStale=\{remembrance\.stale\}/,'stale scope forwarded to event screen');
console.log('PASS: Remembrance stale view recovery and voucher UI fences');

const fireworks=source('src/components/RemembranceFireworks.tsx');
assert.match(fireworks,/REMEMBRANCE_FIREWORK_WAVES=3/);
assert.match(fireworks,/REMEMBRANCE_FIREWORK_BURSTS=3/);
assert.match(fireworks,/REMEMBRANCE_FIREWORK_SPARKS=24/);
assert.match(fireworks,/useNativeDriver:true/);
assert.match(fireworks,/pointerEvents="none"/);
assert.match(festival,/view\.chronicle\.status!=='ready'\|\|stale/,'first open cannot bypass the server reveal');
assert.match(festival,/!reduceMotion&&!systemReduceMotion/,'both motion preferences respected');
assert.match(festival,/view\.accountId\+':'\+view\.year/,'first-open flag scoped to account and edition');
assert.match(festival,/remembranceTickets\[k\]/,'voucher artwork used in native selectable counters');
assert.match(festival,/label:'adventure'[^\n]*keys:\['monstersDefeated','foodEaten',/,'food belongs to Adventure');
assert.match(festival,/label:'progression'[^\n]*'charactersOwned'/,'separate point-in-time progression group');
assert.match(festival,/metric.coverage==='snapshot'\?'observed':'tracked'/,'observation dates are distinct from tracked history');
assert.match(festival,/const favourite=durations\[0\]/,'most tracked activity derived from verified durations');
assert.match(festival,/Number\(b.status==='available'\)-Number\(a.status==='available'\)/,'available collectibles shown first');
console.log('PASS: Remembrance artwork slots, triple fireworks, motion and food metric fences');

const origins=JSON.parse(fireworks.match(/REMEMBRANCE_FIREWORK_ORIGINS=(\[[\s\S]*?\]) as const/)[1]);
assert.equal(origins.length,3,'three waves');
assert.ok(origins.every(wave=>wave.length===3),'three bursts per wave');
assert.equal(new Set(origins.flat().map(p=>p.join(','))).size,9,'nine distinct burst locations');
assert.ok(origins.flat().every(([x,y])=>x>=.15&&x<=.85&&y>=.15&&y<=.85),'origins stay inside the viewport');
assert.match(fireworks,/REMEMBRANCE_FIREWORK_ORIGINS\[wave\]\.map/,'each wave changes origin');
assert.match(fireworks,/onLayout=\{e=>/,'measure actual festival viewport rather than device width');
const shell=source('src/core/feature-hub-routes.ts');
assert.match(shell,/route==='Events'/,'entire Events route is immersive');
assert.match(shell,/hideActivityBar:immersive/);
assert.match(shell,/hideGlobalChatDock:immersive/);
assert.match(app,/showActivityBar=\{tab!=='PatchNotes'&&tab!=='ProfileCustomize'&&tab!=='Coop'&&tab!=='Events'/);
assert.match(app,/hideDock=\{uiV2Shell\|\|tab==='PatchNotes'\|\|tab==='ProfileCustomize'\|\|tab==='Coop'\|\|featureHubShell.hideGlobalChatDock/);
assert.match(app,/visible=\{showChatOverlay&&featureHubChatOverlayAllowed\(tab,worldBossRankingsVisible\)\}/,'no carry-over chat modal on immersive event or patch-notes screens');
assert.match(app,/if\(!featureHubChatOverlayAllowed\(tab,worldBossRankingsVisible\)\)setShowChatOverlay\(false\)/);
const visual=source('src/theme/remembrance-visuals.ts');
assert.match(visual,/remembranceHeroHasTitle=true/);
for(const name of ['hero','pet','companion','emote','chronicle']){
 const relative='assets/event_collectibles/remembrance/'+name+'.webp';
 assert.ok(visual.includes("require('../../"+relative+"')"),'native static asset binding for '+name);
 const bytes=fs.readFileSync(path.join(mobile,relative));
 assert.equal(bytes.subarray(0,4).toString(),'RIFF',name+' valid RIFF');
 assert.equal(bytes.subarray(8,12).toString(),'WEBP',name+' valid WebP');
 const gitSha=require('node:crypto').createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const expected={hero:'8f3800c0c8401d01866c5fef06d5dbf1709f4b09',pet:'b16e12165a854824c88ce1c300bb71fb49fa2c4e',companion:'6c39ffae912479639e3a5fae2bdf22b782bebd7a',emote:'db69874fb04987bec0140f2e912a4cfaf22cb079',chronicle:'bfeb4efa3ce0baa19d593e9dbc10105efcdd6c8f'};
 assert.equal(gitSha,expected[name],'exact uploaded artwork '+name);
}
console.log('PASS: nine measured fireworks origins, immersive event shell, exact uploaded pixel-art assets');

assert.match(festival,/compact=width<360\|\|fontScale>=1\.2/,'typical mobile widths display two stat cards, accessibility fonts use one');
assert.match(festival,/!two&&s\.voucherRow/,'narrow voucher rows do not stack oversized artwork');
assert.match(festival,/!two&&s\.ticketCompact/,'compact ticket artwork');
assert.match(festival,/scrollRef\.current\?\.scrollTo\(\{y:0,animated:false\}\)/,'tab switches reset scroll');
assert.match(festival,/if\(status!=='active'\)setCelebrate\(false\)/,'background immediately cancels fireworks');
assert.match(festival,/celebrate&&!reduceMotion&&!systemReduceMotion&&foreground&&tab==='year'/,'fireworks mount only in foreground year view');
assert.ok(festival.indexOf("title={t('replayCelebration')}")<festival.indexOf("view.chronicle.status==='ready'&&!opened?<Panel"),'replay is accessible before long summary');
console.log('PASS: compact voucher layout, responsive Chronicle, tab navigation and foreground animation lifecycle');


const eas=JSON.parse(source('eas.json'));
assert.equal(eas.build.production.env.EXPO_PUBLIC_REMEMBRANCE_2026,'true','reviewed production build embeds Remembrance capability');
assert.equal(eas.build.staging.env.EXPO_PUBLIC_REMEMBRANCE_2026,'true','staging retains capability');
assert.notEqual(eas.build.production.env.EXPO_PUBLIC_SUPABASE_URL,eas.build.staging.env.EXPO_PUBLIC_SUPABASE_URL,'production and staging remain isolated');
assert.match(hook,/process\.env\.EXPO_PUBLIC_REMEMBRANCE_2026==='true'/,'only explicit build capability enables the private client reads');
const sourceCatalog=source('src/content/remembrance-catalog.ts');
const proof=source('../../docs/roadmap/remembrance/remembrance-2026-source-release-evidence.sql');
const operator=source('../../docs/roadmap/remembrance/remembrance-2026-source-attest-approved-operator.sql');
const expectedPairs=[];
for(const [name,eventId] of [['veilbreak','EVT_ANNUAL_010_2026'],['frostfall','EVT_ANNUAL_012_2026']]){
 const group=sourceCatalog.match(new RegExp('const '+name+':readonly Entry\\[\\]=\\[([\\s\\S]*?)\\n\\];'))?.[1];
 assert.ok(group,'canonical catalogue source group '+name);
 for(const row of group.matchAll(/\['(?:pet|companion|emote)','([^']+)'\]/g))expectedPairs.push(eventId+':'+row[1]);
}
assert.equal(expectedPairs.length,20,'20 canonical source collectibles');
const actualPairs=[...proof.matchAll(/\('(EVT_ANNUAL_0(?:10|12)_2026)','([^']+)'\)/g)].map(row=>row[1]+':'+row[2]);
assert.deepEqual(actualPairs.sort(),expectedPairs.sort(),'source evidence allowlist exactly matches the current mobile/server catalogue');
assert.ok(operator.includes(proof.slice(proof.indexOf('with expected(')).trim()),'operator reuses the exact reviewed aggregate query');
assert.match(operator,/set local veldryn\.remembrance_attestation_review='UNAPPROVED';/,'source attestations are inert by default');
console.log('PASS: production/staging client capability, exact source reward proof allowlist and explicit approval gate');

// The first authenticated read must not depend on a cached event snapshot:
// an idle player can remain on the Events screen across Frostfall handover.
assert.match(app,/useRemembrance\('remembrance',serverGameplayEnabled&&tab==='Events'\)/,'event discovery polls independently of cached gameplay runtime');
assert.doesNotMatch(screen,/runtime\?\.enabled===true&&runtime\.eventId==='EVT_ANNUAL_001_2026'/,'private server projection is the runtime authority for display');
assert.match(screen,/view\.accountId===props\.state\.account\.longTermAccountScopeId/,'display remains account-scoped');
const validator=source('src/content/remembrance-client-view.ts');
assert.match(hook,/parseRemembranceReadPayload\(mode,accountId,payload\)/,'private hook parses every response before storing it');
assert.match(validator,/v\.phase!==remembrancePhase\(season,v\.serverNowMs\)/,'phase must match authoritative server time');
assert.match(validator,/remembrance_invalid_balance/,'reject out-of-range voucher balances');
assert.match(validator,/seen\.has\(offer\.rewardId\)/,'reject duplicate or unknown reward offers');
console.log('PASS: stale-runtime-independent event discovery, verified phase and voucher projection');

const story=source('src/components/RemembranceStory.tsx');
const storyModel=source('src/content/remembrance-story.ts');
assert.match(story,/presentation="fullscreen"/,'native safe-area fullscreen recap');
assert.match(story,/useNativeDriver:true/,'native-driver chapter transitions');
assert.match(story,/foreground&&!reduceMotion&&!systemReduced/,'recap motion respects device and game accessibility');
assert.doesNotMatch(story,/setInterval|setTimeout/,'self-paced recap never auto-advances');
assert.match(story,/ScrollView key=\{chapter.id\}/,'short screens and large fonts can scroll each chapter');
assert.match(story,/storyBack/,'explicit previous chapter control');
assert.match(story,/storyDetails/,'immediate exit to detailed statistics');
assert.match(festival,/setStoryRequested\(true\)/,'first authenticated reveal launches recap');
assert.match(festival,/storyOpen\?<RemembranceStory/,'recap replay from year and archive panel');
assert.match(storyModel,/m\.trackedSinceMs===durations\[0\]\.trackedSinceMs/,'time rankings only compare matching coverage');
assert.match(source('src/screens/SettingsScreen.tsx'),/RemembranceChroniclePanel view=\{remembranceArchive\} reduceMotion=\{state.settings.reduceMotion\}/,'archive can replay with user motion preference');
console.log('PASS: native immersive recap, replay, accessible navigation, coverage-aware highlights');

assert.match(story,/useMusicOverride\('remembrance'\)/,'single recap scene music override');
assert.match(story,/accessibilityLabel=\{t\('storyMusic'\)\}/,'accessible local theme toggle');
assert.match(story,/if\(latest.music===0\)return/,'never overrides master mute');
assert.match(story,/stopMusicPreview\(\)/,'settings preview cannot mask recap music');
console.log('PASS: recap-scoped music and user audio settings');
