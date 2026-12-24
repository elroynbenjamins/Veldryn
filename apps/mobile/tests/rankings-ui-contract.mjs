import {existsSync,readFileSync} from 'node:fs';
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
includes('setError(st("Could not load Leaderboards."))','request errors must be localized and avoid raw backend details');
includes('splitRankingDisplay(activeSnapshot?.entries??[],page)','podium and regular rows must use the tie-safe shared projector');
assert.ok(pager.includes('entry.rank>=1&&entry.rank<=3')&&pager.includes('podium.length<3')&&pager.includes('remaining.push(entry)'),'podium must only highlight actual official top-three ranks without promoting privacy-filtered entries or dropping ties');
includes('accessibilityLabel={st("Leaderboards guide")}','rankings guide must be accessible by screen reader');
includes('setGuideOpen(true)','rankings guide must be reachable from the header');
includes('firstPlaceCard','official first place needs a distinct visual treatment');
for(const asset of [
  '../../assets/ui-icons-v2/small/account.webp',
  '../../assets/ui-icons-v2/small/skills.webp',
  '../../assets/navigation-icons-v4/training.webp',
  '../../assets/navigation-icons-v4/dungeon.webp',
  '../../assets/navigation-icons-v4/guild.webp',
])assert.ok(readFileSync(new URL('../src/theme/ranking-board-art.ts',import.meta.url),'utf8').includes(asset),
  'every group must keep its canonical pixel-art sprite: '+asset);
includes('status={entry.isSelf?st("YOU"):undefined}','do not clutter all leaderboard names with redundant PLAYER or GUILD labels');
includes('toLocaleTimeString(language)','snapshot time must use the player-selected language');
includes('HALL OF RENOWN','Rankings hero must use the approved Hall of Renown identity');
includes("value==='Professions'?'Skills':value==='Competitive'?'Arena':value",'display tabs must use understandable Skills and Arena names without changing backend groups');
includes('accessibilityLabel={loading?st("Loading leaderboards"):st("Refresh")}','refresh icon must announce its busy state');
includes('stackRows&&s.heroCompact','hero must adapt to narrow screens and large fonts');
includes("fontVariant:['tabular-nums']",'scores and standings should use tabular digits');
// The standing bar replaced the old self card. It must still separate the
// official rank from the verified score, and it must keep working on the
// deployed v2 server, which sends neither a population nor a window.
includes('<RankingStandingBar rank={selfStanding.listed?selfStanding.rank:undefined}','the standing bar shows an official rank only when the server listed the player');
includes('valueLabel={rankingValueLabel(board,selfStanding.value)}','the standing bar shows the verified score beside the rank');
includes('selfStanding?.topPercent??rankingTopPercent(','trust the server percentile, recompute only as a fallback');
includes('gapLabel={gap?st(','the gap line is localized and omitted when there is no gap');
includes('<RankingGapDivider','skipped ranks must collapse into one shared divider');
includes('rankingContextRows(remaining,activeSnapshot?.nearby,expanded?undefined:Math.max(1,RANKING_HEAD_ROWS-podium.length))','the list must be built by the shared helper, capped to the shared head size');
// Seven leaders, then the viewer's own neighbourhood. The rows between are
// collapsed rather than dropped, and the divider offers the ones already loaded.
includes('onPress={row.hidden>0?()=>setExpanded(true):undefined}','the divider may only offer rows that are already loaded');
for(const reset of ['setLoading(false);setExpanded(false);'])
  assert.ok(screen.split(reset).length-1>=3,'changing board, group or page must drop an expanded list');
// Arena is unreleased, so it is hidden rather than locked: no tab, no mention.
includes('visibleRankingGroups(ARENA_RELEASED)','the group rail must come from the release-aware list');
assert.ok(!/st\("[^"]*Arena/.test(screen)&&!screen.includes("Arena has not been released"),'an unreleased Arena must not be named anywhere a player can read');
const standingParts=readFileSync(new URL('../src/components/RankingStanding.tsx',import.meta.url),'utf8');
assert.ok(standingParts.includes("const SILVER=")&&standingParts.includes("const BRONZE="),'second and third place need their own metals');
assert.ok(standingParts.includes('pedestalSecond:{height:48,borderColor:SILVER}')&&standingParts.includes('pedestalThird:{height:36,borderColor:BRONZE}'),'the pedestals must carry silver and bronze, not only gold');
assert.ok(standingParts.includes('podiumAvatarSecond:{borderColor:SILVER}')&&standingParts.includes('podiumAvatarThird:{borderColor:BRONZE}'),'the podium frames must match their pedestals');
assert.ok(standingParts.includes("accessibilityRole=\"button\" accessibilityLabel={label}"),'an expandable divider must be a real button');
assert.ok(standingParts.includes('if(!onPress)return <View style={s.gapRow}>{inner}</View>;'),'a divider with nothing to reveal must stay plain text');
// The pillar boards were cut because Guild Standing prints every pillar, so the
// breakdown must reach the podium too, in both of its layouts.
includes("detailLabel={board==='guild_standing'?entry=>entry.detail:undefined}",'the top three guilds must show their pillars');
includes("entry.detail&&(!top||board==='guild_standing')",'the stacked podium must show the pillars as well');
assert.ok(standingParts.includes('{detailLabel?.(entry)?'),'the podium must draw the detail it is given');
// A scoped board asks for its subject before it asks the server for rows.
includes('if(scopedBoard&&!boardScope)','a board with no dungeon chosen must request nothing');
includes('rankingReadKey(accountId,board,page,boardScope)','two dungeons must not share one cache entry');
includes('rankingsClient.board(board,RANKING_PAGE_SIZE+1,rankingPageOffset(page),accountId,boardScope)','the scope must reach the server with the request');
includes("definition.lowerIsBetter?\"{amount} faster passes {count} players\"",'a time board must never ask the player for more');
includes('rankingGapToNext(selfStanding,activeSnapshot?.nearby,definition.lowerIsBetter)','the gap must know which direction is better');
includes('Open Dungeons once to choose a dungeon and tier here.','an empty option list explains itself instead of showing an empty board');
assert.ok(!/EXP_0/.test(screen),'dungeon names and ids are catalogue content, never hardcoded in the screen');
const client=readFileSync(new URL('../src/online/rankings-client.ts',import.meta.url),'utf8');
assert.ok(client.includes('RANKING_SCOPE_PATTERN.test(scope)'),'the client sends only a scope the server will accept');
assert.ok(!/Sign in to view Rankings|Could not load Rankings/.test(client),'the online client speaks of Leaderboards too');
// Names open the showcase chat opens, and only where the server sent an account.
includes('<PlayerTarget entry={entry} onPressPlayer={openProfile} style={s.flex}>','every ranked row offers its player');
includes('onPressPlayer={openProfile}','the podium offers its leaders too');
includes('<ChatPlayerSheet message={openPlayer}','the showcase is the one players already know, not a second profile screen');
includes('const accountId=rankingOpenableAccount(entry);','the screen must not build an identity from a display name');
assert.ok(/onBlocked=\{\(\)=>\{setOpenPlayer\(null\);pageReads\.clear\(\);void load\(true\);\}\}/.test(screen),'blocking from the showcase must drop the rows that still contain them');
assert.ok(standingParts.includes('if(!openable||!onPressPlayer)return <View style={style}>{children}</View>;'),'a row that cannot be opened stays plain text');

// Board art: authored sprites only, and only where they depict the thing ranked.
const art=readFileSync(new URL('../src/theme/ranking-board-art.ts',import.meta.url),'utf8');
includes('rankingBoardArt(board,group)','the board header shows the board, not only its group');
includes('rankingBoardArt(value.id,value.group)','the board list shows one icon per board');
// The group rail is the first thing a player reads, so each group wears its
// own sprite - except a locked one, where the lock must read before any art.
includes('icon={rankingGroupArt(value)}','every group chip carries its own sprite');
includes('{icon&&!locked?<Image source={icon}','a locked chip shows the lock in place of its sprite, not both');
assert.ok(!screen.includes('RANKING_GROUP_ART'),'board art lives in one module, not in a second map in the screen');
{
  const catalogue=readFileSync(new URL('../src/core/rankings.ts',import.meta.url),'utf8');
  const ids=new Set([...[...catalogue.matchAll(/\{id:'([a-z_]+)'/g)].map(match=>match[1]),...[...(catalogue.match(/RANKING_PROFESSIONS=\[([^\]]+)\]/)?.[1]??'').matchAll(/'([a-z_]+)'/g)].map(match=>match[1])]);
  const keys=[...art.matchAll(/^  ([a-z_]+):(?:require|smallSkillIcons)/gm)].map(match=>match[1]);
  assert.ok(keys.length>=13,'the per-board map must still carry the boards that have real art');
  for(const key of keys)assert.ok(ids.has(key),'per-board art names a board that exists: '+key);
  for(const asset of [...art.matchAll(/require\('\.\.\/\.\.\/(assets\/[^']+)'\)/g)].map(match=>match[1]))
    assert.ok(existsSync(new URL('../'+asset,import.meta.url)),'board art points at a sprite that ships: '+asset);
}
const standing=readFileSync(new URL('../src/core/ranking-standing.ts',import.meta.url),'utf8');
assert.ok(standing.includes('export const RANKING_HEAD_ROWS=7;'),'every surface heads a board with the same seven rows');
assert.ok(standing.includes('const head=page.slice(0,cap);')&&standing.includes('const hidden=page.length-head.length;'),'the head is a presentation cap over loaded rows, never a filter on what was ranked');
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
includes("const scope=rankingReadKey(accountId,board,page,boardScope)",'request dedupe must be scoped to the selected board, page and dungeon');
includes('rankingCanStartRead(inFlight.current,scope,Date.now())','background polling must obey the tested single-flight policy');
includes('if(inFlight.current?.version===version)inFlight.current=null','only the owned request may release the single-flight slot');
includes('if(version===request.current)setLoading(false)','stale reads must never clear a newer spinner');
includes('Showing last verified standings. Retry to update.','failed refresh must distinguish stale but valid standings from a successful update');
includes('scrollRef.current?.scrollTo({y:0,animated:false})','page/board navigation resets scroll');
includes('accessibilityLiveRegion="polite"','pagination announces page changes accessibly');
includes('Entries {first}–{last}','pagination displays an entry range');
includes('Live leaderboards can change while players progress.','live rankings must not imply frozen snapshots');
assert.ok(pager.includes('Number.isSafeInteger')&&pager.includes('RANKING_MAX_OFFSET'),'pagination input is bounded');
assert.ok(pager.includes('export function rankingCanStartRead(')&&pager.includes('elapsed>=staleAfterMs'),'single-flight guard has an expiry bound');
console.log('rankings UI/navigation contract PASS');
