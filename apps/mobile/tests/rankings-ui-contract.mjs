import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const screen=readFileSync(new URL('../src/screens/RankingsScreen.tsx',import.meta.url),'utf8');
const pager=readFileSync(new URL('../src/core/ranking-pagination.ts',import.meta.url),'utf8');
function includes(needle,message){assert.ok(screen.includes(needle),message);}
includes('RANKING_PAGE_SIZE+1','lookahead must fetch exactly one extra server row');
includes('rankingPageOffset(page)','page requests use bounded offsets');
includes('projectRankingPage(next.entries,page)','server entries are projected to the requested page');
includes('request.current++','selection and unmount must invalidate in-flight requests');
includes('version===request.current','outdated fetch responses must be discarded');
includes('if(next===board)return;','reselecting a board must not erase current standings');
includes('if(value===group)return;','reselecting a category must preserve the current board');
includes('if(value.board!==board||!Array.isArray(value.entries)||value.entries.some(entry=>','reject mismatched or invalid server responses');
includes('setError(st("Could not load Rankings."))','request errors must be localized and avoid raw backend details');
includes('splitRankingDisplay(activeSnapshot?.entries??[],page)','podium and regular rows must use the tie-safe shared projector');
assert.ok(pager.includes('entry.rank>=1&&entry.rank<=3')&&pager.includes('podium.length<3')&&pager.includes('remaining.push(entry)'),'podium must only highlight actual official top-three ranks without promoting privacy-filtered entries or dropping ties');
includes('accessibilityLabel={st("Rankings guide")}','rankings guide must be accessible by screen reader');
includes('setGuideOpen(true)','rankings guide must be reachable from the header');
includes('firstPlaceCard','official first place needs a distinct visual treatment');
for(const asset of [
  '../../assets/ui-icons-v2/small/account.webp',
  '../../assets/ui-icons-v2/small/skills.webp',
  '../../assets/navigation-icons-v4/training.webp',
  '../../assets/navigation-icons-v4/dungeon.webp',
  '../../assets/navigation-icons-v4/guild.webp',
])includes(asset,'Rankings must use existing pixel-art navigation sprites: '+asset);
includes('source={RANKING_GROUP_ART[group]}','board picker must display the canonical group sprite');
includes('status={entry.isSelf?st("YOU"):undefined}','do not clutter all leaderboard names with redundant PLAYER or GUILD labels');
includes('toLocaleTimeString(language)','snapshot time must use the player-selected language');
includes('HALL OF RENOWN','Rankings hero must use the approved Hall of Renown identity');
includes("value==='Professions'?'Skills':value==='Competitive'?'Arena':value",'display tabs must use understandable Skills and Arena names without changing backend groups');
includes('accessibilityLabel={loading?st("Loading rankings"):st("Refresh")}','refresh icon must announce its busy state');
includes('stackRows&&s.heroCompact','hero must adapt to narrow screens and large fonts');
includes("fontVariant:['tabular-nums']",'scores and standings should use tabular digits');
// The standing bar replaced the old self card. It must still separate the
// official rank from the verified score, and it must keep working on the
// deployed v2 server, which sends neither a population nor a window.
includes('<RankingStandingBar rank={selfStanding.listed?selfStanding.rank:undefined}','the standing bar shows an official rank only when the server listed the player');
includes('valueLabel={rankingValueLabel(board,selfStanding.value)}','the standing bar shows the verified score beside the rank');
includes('selfStanding?.topPercent??rankingTopPercent(','trust the server percentile, recompute only as a fallback');
includes('rankingGapToNext(selfStanding,activeSnapshot?.nearby)','the gap line must come from the shared helper, not screen arithmetic');
includes('gapLabel={gap?st(','the gap line is localized and omitted when there is no gap');
includes('<RankingGapDivider','skipped ranks must collapse into one shared divider');
includes('rankingContextRows(remaining,activeSnapshot?.nearby)','the list must be built by the shared helper so every surface collapses ranks alike');
const standing=readFileSync(new URL('../src/core/ranking-standing.ts',import.meta.url),'utf8');
assert.ok(standing.includes('rank-best.rank'),'players passed must be a difference of server ranks, never a count of received rows');
assert.ok(standing.includes('context[0].rank-lastOnPage.rank-1'),'the collapsed count must be measured between two server ranks');
assert.ok(/Math\.min\(100,Math\.max\(1,/.test(standing),'nobody is top 0% and nobody is beyond top 100%');
includes('st("Updated {time}"','timestamp must come from the authoritative snapshot');
includes('new Date(activeSnapshot.generatedAtMs)','last-updated label must use the server timestamp');
includes('!activeSnapshot&&rankingsOnlineConfigured?<GameButton','empty failed requests must provide a direct retry');
includes('entry.rank===1&&s.firstPlaceCard','only official rank one gets leader treatment');
includes('value.entries.some(entry=>','reject malformed server rows gracefully');
includes('entry.rank<1','invalid or missing official rank must be rejected');
includes('Server-ranked · Privacy protected','trust note must remain visible without opening help');
// A group whose own feature the account has not reached is shown locked with
// that feature's requirement, never opened onto an empty board. Locking is
// presentation: it must not touch a score, a rank or a request.
includes('const locked=lockedGroups[value];','a group switch must consult the lock before anything else');
includes('if(locked){setLockedNote(accountText(language,locked));return;}','a locked group states its requirement and loads no board');
includes('locked={!!lockedGroups[value]}','every group chip carries its own lock state');
includes('accessibilityState={{selected,disabled:locked}}','a locked tab must report the lock to assistive technology');
includes('lockedLabel={st(\"Locked\")}','the lock must be announced in words, not only as a glyph');
const unlocks=readFileSync(new URL('../src/core/feature-unlocks.ts',import.meta.url),'utf8');
assert.ok(/export const RANKINGS_UNLOCK_LEVEL=15;/.test(unlocks),'Leaderboards unlock at Level 15');
assert.ok(unlocks.includes("if(accountReachedLevel(state,RANKINGS_UNLOCK_LEVEL))return true;"),'the Leaderboards unlock must be account-wide, so an alt never hides earned boards');
assert.ok(unlocks.includes("return accountQuestClaimed(state,rule.questId);"),'accounts unlocked by the older quest must keep the unlock');
assert.ok(!/locked\.(Account|Professions)=/.test(unlocks),'Account and Profession boards must never be lockable');
const flags=readFileSync(new URL('../src/core/release-flags.ts',import.meta.url),'utf8');
assert.ok(flags.includes('export const RANKINGS_RELEASED=false;'),'Rankings must remain hidden from all player navigation');
includes('setLoadedPage(page)','a response must be bound to its source page');
includes('const inFlight=useRef<PendingRankingRead|null>(null)','Rankings must retain a request-ownership slot');
includes("const scope=rankingReadKey(accountId,board,page)",'request dedupe must be scoped to the selected board and page');
includes('rankingCanStartRead(inFlight.current,scope,Date.now())','background polling must obey the tested single-flight policy');
includes('if(inFlight.current?.version===version)inFlight.current=null','only the owned request may release the single-flight slot');
includes('if(version===request.current)setLoading(false)','stale reads must never clear a newer spinner');
includes('Showing last verified standings. Retry to update.','failed refresh must distinguish stale but valid standings from a successful update');
includes('scrollRef.current?.scrollTo({y:0,animated:false})','page/board navigation resets scroll');
includes('accessibilityLiveRegion="polite"','pagination announces page changes accessibly');
includes('Entries {first}–{last}','pagination displays an entry range');
includes('Live rankings can change while players progress.','live rankings must not imply frozen snapshots');
assert.ok(pager.includes('Number.isSafeInteger')&&pager.includes('RANKING_MAX_OFFSET'),'pagination input is bounded');
assert.ok(pager.includes('export function rankingCanStartRead(')&&pager.includes('elapsed>=staleAfterMs'),'single-flight guard has an expiry bound');
console.log('rankings UI/navigation contract PASS');
