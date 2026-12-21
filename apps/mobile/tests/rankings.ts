import {RANKING_ACCOUNT_STAT_BOARDS,RANKING_BOARDS,RANKING_EVENT_BOARDS,RANKING_GROUPS,RANKING_GUILD_BOARDS,rankingBoardDefinition,rankingValueLabel,type RankingEntry} from '../src/core/rankings';
import {RANKING_PAGE_SIZE,rankingPageOffset,projectRankingPage,splitRankingDisplay,rankingCanStartRead} from '../src/core/ranking-pagination';
const assert=(condition:boolean,message:string)=>{if(!condition)throw new Error(message)};
assert(RANKING_BOARDS.length===36,'expected all rankings');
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
console.log('rankings core + pagination PASS');
