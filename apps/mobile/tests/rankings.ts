import {RANKING_ACCOUNT_STAT_BOARDS,RANKING_BOARDS,RANKING_EVENT_BOARDS,RANKING_GROUPS,RANKING_GUILD_BOARDS,rankingBoardDefinition,rankingScope,rankingValueLabel,type RankingEntry} from '../src/core/rankings';
import {RANKING_PAGE_SIZE,rankingPageOffset,projectRankingPage,splitRankingDisplay,rankingCanStartRead} from '../src/core/ranking-pagination';
import {dungeonScopeOptions,forgetDungeonScopes,rememberDungeonScopes} from '../src/core/dungeon-scope-options';
import {rankingOpenableAccount,RANKING_ACCOUNT_ID_PATTERN} from '../src/core/ranking-pagination';
import {rankingTopPercent,rankingGapToNext,rankingContextRows,RANKING_HEAD_ROWS} from '../src/core/ranking-standing';
const assert=(condition:boolean,message:string)=>{if(!condition)throw new Error(message)};
assert(RANKING_BOARDS.length===37,'expected all rankings');
// Fastest Clear is the only board whose rows mean nothing on their own: a clear
// time compares within one dungeon at one tier and nowhere else.
assert(RANKING_BOARDS.filter(row=>row.scoped).length===1&&rankingBoardDefinition('dungeon_speed').scoped==='dungeon_tier_pair','only Fastest Clear is scoped');
assert(rankingBoardDefinition('dungeon_speed').lowerIsBetter===true,'the quickest clear leads a time board');
assert(RANKING_BOARDS.filter(row=>row.lowerIsBetter).length===1,'no other board inverts its ordering');
assert(rankingValueLabel('dungeon_speed',432)==='7:12'&&rankingValueLabel('dungeon_speed',3870)==='1:04:30','a clear time reads as a time, not as a count of seconds');
assert(rankingValueLabel('dungeon_speed',0)==='0:00','a zero-second placeholder still reads as a time');
assert(rankingScope('EXP_001',3)==='EXP_001:3','a scope names the dungeon and the tier');
for(const bad of [['exp_001',3],['EXP_001',0],['EXP_001',6],['EX',3]])
  try{rankingScope(bad[0] as string,bad[1] as number);throw new Error('accepted bad scope '+bad.join(':'));}
  catch(error){assert((error as Error).message==='invalid_ranking_scope','the client refuses a scope the server would reject: '+bad.join(':'));}
// A time board must never tell the player to go slower.
const slower=rankingGapToNext({listed:true,rank:4,value:600} as never,[{rank:3,value:540,displayName:'A',isSelf:false} as never],true);
assert(slower?.delta===60&&slower.players===1,'the gap on a time board is the time to shed');
assert(rankingGapToNext({listed:true,rank:4,value:600} as never,[{rank:3,value:700,displayName:'A',isSelf:false} as never],true)===undefined,'a slower player above is a tie-break, not a gap');
assert(rankingBoardDefinition('combat_power').group==='Account'&&rankingBoardDefinition('guild_combat_power').group==='Guilds','Combat Power is ranked per account and per guild');
assert(rankingValueLabel('combat_power',128400)==='128,400 power','combat power label');
assert(rankingBoardDefinition('combat_power').description.includes('published'),'Combat Power copy must say the rating comes from a published profile');
assert(rankingBoardDefinition('guild_event_points').unit==='points'&&rankingBoardDefinition('guild_world_boss_impact').unit==='impact','guild pillar boards keep their pillar units');
// Guild Standing scores four pillars from member scores (plus guild XP).
// Each must stay openable as its own board. guild_combat_power is a guild
// total that is deliberately NOT a standing pillar; adding it to the
// composite is a balance decision. Power is now the sixth pillar, so the
// guild_combat_power board must stay openable alongside the other five.
for(const pillar of ['guild_character_levels','guild_profession_levels','guild_combat_power','guild_event_points','guild_world_boss_impact'])assert(RANKING_GUILD_BOARDS.includes(pillar as typeof RANKING_GUILD_BOARDS[number]),'Guild Standing pillar needs its own board: '+pillar);
assert(RANKING_BOARDS.filter(board=>board.group==='Guilds')[0].id==='guild_standing','the game-wide guild board opens the Guilds group');
assert(rankingValueLabel('guild_standing',4120)==='4,120 points','guild standing is a point total');
const standingCopy=rankingBoardDefinition('guild_standing').description;
assert(standingCopy.includes('1,000')&&['Prestige','Characters','Professions','Power','Events','Bosses'].every(pillar=>standingCopy.includes(pillar)),'standing copy names the pillar scale and every pillar');
assert(standingCopy.startsWith('Six pillars'),'the pillar count in the copy must match the pillars actually scored, because each row shows one number per pillar');
assert(RANKING_GUILD_BOARDS.every(id=>rankingBoardDefinition(id).group==='Guilds'),'guild boards join the Guilds group');
assert(rankingBoardDefinition('guild_contribution').unit==='contribution','player guild contribution is its own unit');
assert(rankingValueLabel('guild_character_levels',4820)==='4,820 levels','guild totals are level sums');
assert(rankingBoardDefinition('guild_profession_levels').description.includes('every member'),'guild totals are built from member scores');
assert(RANKING_EVENT_BOARDS.every(id=>rankingBoardDefinition(id).group==='Events'),'Party Event and World Boss standings join the same Rankings system');
assert(RANKING_GROUPS.includes('Events')&&RANKING_GROUPS.indexOf('Events')<RANKING_GROUPS.indexOf('Guilds'),'Events group is offered before Guilds');
assert(RANKING_BOARDS.every(board=>RANKING_GROUPS.includes(board.group)),'every board belongs to a listed group');
assert(rankingValueLabel('world_boss_impact',52000)==='52,000 impact'&&rankingBoardDefinition('events_joined').unit==='events','event board units');
assert(rankingBoardDefinition('event_points').description.includes('finished')&&rankingBoardDefinition('world_boss_impact').description.includes('finished'),'event boards rank settled events only, never a live reward ladder');
assert(RANKING_ACCOUNT_STAT_BOARDS.every(id=>rankingBoardDefinition(id).group==='Account'),'account stat boards belong to the one Rankings system, in the Account group');
assert(new Set(RANKING_BOARDS.map(board=>board.id)).size===RANKING_BOARDS.length,'board ids are unique');
assert(rankingValueLabel('gold',1234567)==='1,234,567 gold','gold label');
assert(rankingValueLabel('character_level_total',240)==='240 levels','total level label');
assert(rankingBoardDefinition('character_level_best').unit==='level','best character level is a single-character board');
assert(rankingBoardDefinition('monster_kills').unit==='kills'&&rankingBoardDefinition('boss_kills').unit==='bosses','combat stat units');
assert(rankingBoardDefinition('arena_rating').unit==='rating','arena unit');
assert(rankingValueLabel('dungeon_tier',7)==='Tier 7','tier label');
assert(rankingBoardDefinition('guild').group==='Guilds','guild group');
assert(rankingBoardDefinition('achievement_score').description.includes('earned'),'Journal score reflects earned milestones, not claims');
const rows:Array<RankingEntry>=Array.from({length:RANKING_PAGE_SIZE+1},(_,i)=>({rank:i+1,entityType:'account',displayName:'Adventurer '+i,value:100-i,isSelf:false}));
const first=projectRankingPage(rows,0);
assert(first.entries.length===50&&first.hasNext&&first.firstPosition===1&&first.lastPosition===50,'first page uses a one-row lookahead');
const second=projectRankingPage(rows.slice(50),1);
assert(second.entries.length===1&&!second.hasNext&&second.firstPosition===51&&second.lastPosition===51,'partial final page');
assert(projectRankingPage([],1).firstPosition===0,'empty page has no imaginary rank positions');
const sharedTies:Array<RankingEntry>=[
 {rank:1,entityType:'account',displayName:'A',value:900,isSelf:false},
 {rank:1,entityType:'account',displayName:'B',value:900,isSelf:false},
 {rank:3,entityType:'account',displayName:'C',value:800,isSelf:false},
 {rank:4,entityType:'account',displayName:'D',value:700,isSelf:false},
];
const tiedPage=projectRankingPage(sharedTies,0,3);
assert(tiedPage.hasNext&&tiedPage.entries[0].rank===1&&tiedPage.entries[1].rank===1&&tiedPage.entries[2].rank===3,'ties preserve official ranks');
assert(sharedTies.length===4,'page projection does not mutate source rows');
const manyTies:Array<RankingEntry>=Array.from({length:8},(_,index)=>({
 rank:1,entityType:'account',displayName:'Equal '+index,value:900,isSelf:false
}));
const firstHighlight=splitRankingDisplay(manyTies,0);
assert(firstHighlight.podium.length===3&&firstHighlight.remaining.length===5,'only three tied players appear in podium');
assert(firstHighlight.remaining.every(entry=>entry.rank===1),'non-podium tied players retain their official rank');
const obscuredLeaders:Array<RankingEntry>=[
 {rank:4,entityType:'account',displayName:'Visible fourth',value:700,isSelf:false},
 {rank:5,entityType:'account',displayName:'Visible fifth',value:600,isSelf:false},
];
const filtered=splitRankingDisplay(obscuredLeaders,0);
assert(filtered.podium.length===0&&filtered.remaining.length===2,'privacy gaps must not promote later ranks into the podium');
const partialPodium=splitRankingDisplay([
 {rank:2,entityType:'account',displayName:'Visible second',value:900,isSelf:false},
 {rank:4,entityType:'account',displayName:'Visible fourth',value:800,isSelf:false},
],0);
assert(partialPodium.podium.length===1&&partialPodium.podium[0].rank===2&&partialPodium.remaining[0].rank===4,'podium preserves missing official ranks');
const laterHighlight=splitRankingDisplay(manyTies,1);
assert(laterHighlight.podium.length===0&&laterHighlight.remaining.length===8,'later pages never show a second podium');
assert(manyTies.length===8,'podium projection does not mutate score rows');
assert(rankingPageOffset(1)===50&&rankingPageOffset(200)===10000,'bounded offset arithmetic');
assert(!projectRankingPage(rows,200).hasNext,'no next page beyond maximum offset');
let threw=false;try{rankingPageOffset(201)}catch{threw=true}assert(threw,'past maximum offset is rejected');
for(const invalid of [-1,0.5,Infinity,Number.NaN,Number.MAX_SAFE_INTEGER+1]){
 let failed=false;try{rankingPageOffset(invalid)}catch{failed=true}
 assert(failed,'invalid page must throw: '+String(invalid));
}
for(const invalidSize of [0,2.5,100]){
 let failed=false;try{rankingPageOffset(0,invalidSize)}catch{failed=true}
 assert(failed,'invalid page size must throw: '+String(invalidSize));
}
const activeRead={scope:'mining:0',version:4,startedAt:1000};
assert(!rankingCanStartRead(activeRead,'mining:0',1001),'same board/page must not launch a duplicate read');
assert(!rankingCanStartRead(activeRead,'mining:0',30999),'fresh read remains single-flight for 30s');
assert(rankingCanStartRead(activeRead,'fishing:0',1001),'changing boards must not be blocked');
assert(rankingCanStartRead(activeRead,'mining:1',1001),'changing pages must not be blocked');
assert(rankingCanStartRead(activeRead,'mining:0',31000),'stalled read may be replaced after 30s');
assert(rankingCanStartRead(activeRead,'mining:0',999),'clock rollback must not pin a read forever');
assert(rankingCanStartRead(null,'mining:0',1000),'initial read must start');
// A single level is a place on a ladder; a sum of levels is a quantity.
assert(rankingValueLabel('mining',97)==='Level 97','a skill board shows the level, not a count of levels');
assert(rankingValueLabel('character_level_best',63)==='Level 63','highest character level reads the same way');
assert(rankingValueLabel('character_level_total',412)==='412 levels','a combined total stays a total');
assert(rankingValueLabel('profession_total',884)==='884 levels','so does a combined profession total');
assert(rankingValueLabel('dungeon_tier',3)==='Tier 3','the tier board keeps its own wording');
console.log('rankings core + pagination PASS');

// Shared standing presentation. Every ranking surface reads these numbers, so a
// mistake here would misreport standings on all of them at once.
const entry=(rank:number,value:number,isSelf=false):RankingEntry=>
 ({rank,value,entityType:'account',displayName:`P${rank}`,isSelf});
assert(rankingTopPercent(214,1200)===18,'top percent rounds up to a whole percent');
assert(rankingTopPercent(1,1200)===1,'the leader is top 1%, never top 0%');
assert(rankingTopPercent(1200,1200)===100,'last place is top 100%');
assert(rankingTopPercent(5,undefined)===undefined,'without a population there is no percentile');
assert(rankingTopPercent(5,4)===undefined,'a rank beyond the population is rejected rather than shown');
assert(rankingTopPercent(0,10)===undefined&&rankingTopPercent(-1,10)===undefined,'invalid ranks yield no percentile');

// 1.04 against neighbours 1.05 (rank 213) and 1.04 (rank 215): reaching rank 213
// passes 1 player, and the server's ranks say so even when the window is short.
const selfStanding={listed:true,rank:214,value:1.04};
const window=[entry(213,1.05),entry(214,1.04,true),entry(215,1.04)];
const gapToNext=rankingGapToNext(selfStanding,window);
assert(gapToNext!==undefined,'a player with someone above them has a gap to close');
assert(Math.abs((gapToNext?.delta??0)-0.01)<1e-9,'the gap is the score difference, not a rank difference');
assert(gapToNext?.players===1,'players passed comes from the difference of two server ranks');
// A group of tied players: rank 211 three ranks up means passing 3 at once.
assert(rankingGapToNext(selfStanding,[entry(211,1.06)])?.players===3,'passing a tied group counts every player in it');
assert(rankingGapToNext(selfStanding,[entry(213,1.04)])===undefined,'a better rank at the same score cannot be closed by scoring');
assert(rankingGapToNext(selfStanding,[entry(215,1.0)])===undefined,'nobody below you is a gap to close');
assert(rankingGapToNext({listed:false,value:0},window)===undefined,'an unlisted player has no gap');
assert(rankingGapToNext(selfStanding,undefined)===undefined,'a server that sends no window yields no gap line');

const pageRows=[entry(1,9),entry(2,8),entry(3,7)];
const plain=rankingContextRows(pageRows,undefined);
assert(plain.length===3&&plain.every(row=>row.kind==='entry'),'with no window the page renders unchanged');
const withContext=rankingContextRows(pageRows,[entry(213,1.05),entry(214,1.04,true)]);
assert(withContext.length===6,'the page keeps its rows and gains the window');
assert(withContext[3].kind==='gap'&&withContext[3].skipped===209,'the collapsed count is the distance between two server ranks');
assert(withContext[4].kind==='entry'&&withContext[4].rank===213,'the window follows the collapsed rows in rank order');
const overlapping=rankingContextRows(pageRows,[entry(2,8),entry(3,7)]);
assert(overlapping.length===3,'a window already on the page is never duplicated');
const adjacent=rankingContextRows(pageRows,[entry(4,6)]);
assert(adjacent.length===4&&adjacent.every(row=>row.kind==='entry'),'no gap marker when nothing was skipped');

// The head cap. A board shows the top seven and then the viewer's own
// neighbourhood; the rows between are collapsed, not dropped, and the divider
// reports how many of them are already loaded so it can offer to show them.
assert(RANKING_HEAD_ROWS===7,'seven leaders head a board');
const longPage=Array.from({length:50},(_,index)=>entry(index+1,1000-index));
const capped=rankingContextRows(longPage,undefined,4);
assert(capped.length===5,'four rows plus one divider');
assert(capped[4].kind==='gap'&&capped[4].skipped===46&&capped[4].hidden===46,'the divider counts the loaded rows it hid');
assert(capped.slice(0,4).every(row=>row.kind==='entry')&&capped[3].kind==='entry'&&capped[3].rank===4,'the head keeps the server order');
const cappedWithWindow=rankingContextRows(longPage,[entry(213,2),entry(214,1,true)],4);
assert(cappedWithWindow[4].kind==='gap'&&cappedWithWindow[4].skipped===208,'the collapsed count spans from the last row shown, not the last row loaded');
assert(cappedWithWindow[4].kind==='gap'&&cappedWithWindow[4].hidden===46,'rows we already hold stay expandable even when more lie beyond them');
assert(rankingContextRows(longPage,undefined,undefined).length===50,'no cap means every loaded row');
assert(rankingContextRows(longPage,undefined,0).length===50,'a nonsense cap is ignored rather than emptying the board');
const selfInHead=rankingContextRows(longPage,[entry(3,998),entry(4,997,true),entry(5,996)],7);
assert(selfInHead.length===8&&selfInHead[7].kind==='gap','a viewer inside the head needs no window, only the divider for the rest');
assert(selfInHead.every(row=>row.kind!=='entry'||row.rank<=7),'the head never pulls a row out of rank order');
// The dungeon options a scoped board offers. Names are content the co-op
// server owns, so the cache takes what the Dungeon browser listed and refuses
// anything it cannot name or score.
forgetDungeonScopes();
assert(dungeonScopeOptions().length===0,'nothing is offered before the player has browsed');
rememberDungeonScopes([
  {id:'EXP_001',name:'Rootbound Vault',difficulties:[1,2,3,4,5]},
  {id:'EXP_002',name:' Hollow Reach ',difficulties:[3,1,3,9,0]},
  {id:'EXP_003',name:'',difficulties:[1]},
  {id:'exp_004',name:'Lowercase',difficulties:[1]},
  {id:'EXP_005',name:'No Tiers',difficulties:[]},
  {id:'EXP_001',name:'Duplicate',difficulties:[2]},
]);
const options=dungeonScopeOptions();
assert(options.length===2,'only dungeons that can be named and scored are offered');
assert(options[1].name==='Hollow Reach','a padded name is trimmed, not shown with its padding');
assert(options[1].tiers.join()==='1,3','tiers are deduplicated, sorted, and bounded to 1-5');
assert(options[0].id==='EXP_001'&&options[0].tiers.length===5,'the first catalogue entry wins over a later duplicate');
rememberDungeonScopes([]);
assert(dungeonScopeOptions().length===2,'a failed browse must not erase options the player could just use');
forgetDungeonScopes();
// Which rows can be opened. A display name is never an identity: two players
// may share one, and the profile endpoint takes an account.
const openable=(extra:Record<string,unknown>)=>rankingOpenableAccount({entityType:'account',...extra} as never);
assert(openable({accountId:'3f2504e0-4f89-41d3-9a0c-0305e82c3301'})==='3f2504e0-4f89-41d3-9a0c-0305e82c3301','a public account row opens its own profile');
assert(openable({})===undefined,'a row the server sent no account for is not openable');
assert(openable({accountId:''})===undefined,'an empty account is not an identity');
assert(openable({accountId:'not-a-uuid'})===undefined,'a malformed account never reaches the profile endpoint');
assert(openable({accountId:'3f2504e0-4f89-41d3-9a0c-0305e82c3301 OR 1=1'})===undefined,'an account with anything appended is refused whole');
assert(rankingOpenableAccount({entityType:'guild',accountId:'3f2504e0-4f89-41d3-9a0c-0305e82c3301'})===undefined,'a guild is not a person and opens no player profile');
assert(RANKING_ACCOUNT_ID_PATTERN.test('3F2504E0-4F89-41D3-9A0C-0305E82C3301'),'account ids are matched case-insensitively');
console.log('rankings standing PASS');
