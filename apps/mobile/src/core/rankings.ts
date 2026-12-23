export const RANKING_PROFESSIONS=['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','hunting','exploration','tailoring','enchanting','faith'] as const;
export type RankingProfessionBoard=typeof RANKING_PROFESSIONS[number];
export type RankingBoardId='profession_total'|RankingProfessionBoard|'dungeon_tier'|'dungeon_clears'|'dungeon_speed'|'achievement_score'|'guild'|'arena_rating'|'arena_wins'|RankingAccountStatBoard|RankingEventBoard|RankingGuildBoard;
/** Account-wide save-derived boards. Every one is scored by the same server
 * Rankings pipeline as the professions; none is a separate leaderboard system. */
export const RANKING_ACCOUNT_STAT_BOARDS=['character_level_total','character_level_best','gold','monster_kills','boss_kills','combat_power'] as const;
export type RankingAccountStatBoard=typeof RANKING_ACCOUNT_STAT_BOARDS[number];
/** Lifetime standings from finished Party Events and World Bosses. The live
 * per-event boards inside those features stay where they are: these read only
 * settled events, so Rankings never becomes a second reward ladder. */
export const RANKING_EVENT_BOARDS=['event_points','events_joined','world_boss_impact','world_boss_takedowns'] as const;
export type RankingEventBoard=typeof RANKING_EVENT_BOARDS[number];
/** Guilds group beyond the existing Guild Prestige board. guild_contribution
 * ranks players; the guild_* totals rank guilds, from the same member scores. */
export const RANKING_GUILD_BOARDS=['guild_standing','guild_contribution','guild_character_levels','guild_profession_levels','guild_event_points','guild_world_boss_impact','guild_combat_power'] as const;
export type RankingGuildBoard=typeof RANKING_GUILD_BOARDS[number];
export type RankingGroup='Account'|'Professions'|'Competitive'|'Dungeons'|'Events'|'Guilds';
export interface RankingBoardDefinition{
  id:RankingBoardId;name:string;group:RankingGroup;description:string;unit:string;
  /** A time board: the smallest value leads. Everything else ranks highest-first.
   * The server orders the rows either way; this tells the client how to word the
   * gap line, so it never tells a player to go slower. */
  lowerIsBetter?:true;
  /** This board ranks one dungeon at one tier, so it needs a scope before it
   * means anything. The screen picks one; the server validates it. */
  scoped?:'dungeon_tier_pair';
}
/** A scope is "<EXPEDITION_ID>:<tier>". The server re-validates this exact
 * shape, so a malformed or unknown scope can never widen a board. */
export const RANKING_SCOPE_PATTERN=/^[A-Z][A-Z0-9_]{2,31}:[1-5]$/;
export function rankingScope(expeditionId:string,tier:number):string{
  const scope=`${expeditionId}:${tier}`;
  if(!RANKING_SCOPE_PATTERN.test(scope))throw new Error('invalid_ranking_scope');
  return scope;
}
export interface RankingEntry{playerBadges?:import('./player-badges').PlayerBadgeIdentity;rank:number;
  /** The public profile behind this row, when the server sends one. Absent on
   * the v2 server and on guild rows, and a row without it is simply not
   * openable: the screen never guesses an identity from a display name. */
  accountId?:string;
  entityType:'account'|'guild';displayName:string;guildTag?:string|null;guildTagColorId?:string|null;subtitle?:string;value:number;secondaryValue?:number;detail?:string;isSelf:boolean;}
export interface RankingSelf{listed:boolean;rank?:number;value:number;secondaryValue?:number;detail?:string;reason?:string;/** Whole percent, 1 is best. Absent on the v2 server; recompute from totalRanked. */topPercent?:number;}
export interface RankingBoardSnapshot{board:RankingBoardId;title:string;description:string;unit:string;prestigeOnly:true;seasonId?:string;generatedAtMs:number;entries:RankingEntry[];self?:RankingSelf;/** Entries this viewer may see. Absent on the v2 server. */totalRanked?:number;/** The few entries around the viewer, so a player far down the table still sees their neighbours. Absent on the v2 server. */nearby?:RankingEntry[];}
const skillName=(id:string)=>id==='faith'?'Faith':id.charAt(0).toUpperCase()+id.slice(1);
export const RANKING_BOARDS:readonly RankingBoardDefinition[]=Object.freeze([{id:'profession_total',name:'Profession Total',group:'Account',description:'Combined server-tracked profession levels across all account characters.',unit:'levels'},{id:'achievement_score',name:'Achievement Score',group:'Account',description:"Prestige points from earned Adventurer's Journal milestones.",unit:'points'},{id:'character_level_total',name:'Total Character Level',group:'Account',description:'Combined levels of every character on the account, then combined XP.',unit:'levels'},{id:'character_level_best',name:'Highest Character Level',group:'Account',description:'Highest level reached by one account character, then that character\u2019s XP.',unit:'level'},{id:'gold',name:'Gold',group:'Account',description:'Gold carried by every account character plus the shared Bank.',unit:'gold'},{id:'monster_kills',name:'Monsters Defeated',group:'Account',description:'Lifetime enemies defeated across the account.',unit:'kills'},{id:'boss_kills',name:'Bosses Defeated',group:'Account',description:'Distinct bosses defeated by account characters.',unit:'bosses'},{id:'combat_power',name:'Combat Power',group:'Account',description:'Combat Power of every character with a published co-op profile.',unit:'power'},...RANKING_PROFESSIONS.map(id=>({id,name:skillName(id),group:'Professions' as const,description:`Highest ${skillName(id)} level on one account character.`,unit:'level'})),{id:'arena_rating',name:'Arena Rating',group:'Competitive',description:'Current Arena-season rating.',unit:'rating'},{id:'arena_wins',name:'Arena Wins',group:'Competitive',description:'Current Arena-season wins.',unit:'wins'},{id:'dungeon_tier',name:'Furthest Clear',group:'Dungeons',description:'Highest cleared co-op tier, then clears at that tier.',unit:'tier'},{id:'dungeon_clears',name:'Most Clears',group:'Dungeons',description:'Lifetime participant clear entitlements from co-op Dungeons.',unit:'clears'},{id:'dungeon_speed',name:'Fastest Clear',group:'Dungeons',description:'Quickest completed run of one dungeon at one tier. Choose the dungeon and tier above.',unit:'seconds',lowerIsBetter:true,scoped:'dungeon_tier_pair'},{id:'event_points',name:'Event Points',group:'Events',description:'Personal points earned across finished Party Events.',unit:'points'},{id:'events_joined',name:'Events Joined',group:'Events',description:'Finished Party Events with a personal contribution.',unit:'events'},{id:'world_boss_impact',name:'World Boss Impact',group:'Events',description:'Raid Impact credited across finished World Bosses.',unit:'impact'},{id:'world_boss_takedowns',name:'World Boss Takedowns',group:'Events',description:'Finished World Bosses defeated with your help.',unit:'takedowns'},{id:'guild_standing',name:'Guild Standing',group:'Guilds',description:'Six pillars, each scored out of 1,000 against the best guild: Prestige, Characters, Professions, Power, Events, Bosses.',unit:'points'},{id:'guild',name:'Guild Prestige',group:'Guilds',description:'Guild level, then Guild XP. Prestige-only.',unit:'level'},{id:'guild_contribution',name:'Guild Contribution',group:'Guilds',description:"Guild XP contributed to your guild, then that guild's level.",unit:'contribution'},{id:'guild_character_levels',name:'Guild Character Levels',group:'Guilds',description:'Combined character levels of every member, then members counted.',unit:'levels'},{id:'guild_profession_levels',name:'Guild Profession Levels',group:'Guilds',description:'Combined profession levels of every member, then members counted.',unit:'levels'},{id:'guild_event_points',name:'Guild Event Points',group:'Guilds',description:"Members' points from finished Party Events, then members counted.",unit:'points'},{id:'guild_world_boss_impact',name:'Guild World Boss Impact',group:'Guilds',description:"Members' Impact from finished World Bosses, then members counted.",unit:'impact'},{id:'guild_combat_power',name:'Guild Combat Power',group:'Guilds',description:"Members' published Combat Power, then members counted.",unit:'power'}]);
export const RANKING_GROUPS:readonly RankingGroup[]=['Account','Professions','Competitive','Dungeons','Events','Guilds'];
/** Groups a player may see. Arena is authored but unreleased, and an unreleased
 * feature is not mentioned at all: a locked Arena tab would advertise something
 * nobody can reach. Its boards stay in the catalogue so the scorer and its tests
 * keep working; only the player-facing group list hides them. */
export function visibleRankingGroups(arenaReleased:boolean):readonly RankingGroup[]{
  return RANKING_GROUPS.filter(group=>group!=='Competitive'||arenaReleased);
}
export function rankingBoardDefinition(id:RankingBoardId){const row=RANKING_BOARDS.find(board=>board.id===id);if(!row)throw new Error(`Unknown ranking board ${id}`);return row;}
export function rankingValueLabel(board:RankingBoardId,value:number){
  const def=rankingBoardDefinition(board);
  if(board==='dungeon_tier')return `Tier ${Math.max(0,Math.floor(value))}`;
  // A place on a ladder, not a quantity: a Mining board shows Level 97, the way
  // the game says it everywhere else. Boards that add levels up keep 'levels',
  // because 412 levels is a sum and not a level anybody reached.
  if(def.unit==='level')return `Level ${Math.max(0,Math.floor(value)).toLocaleString()}`;
  if(def.unit==='seconds')return rankingDurationLabel(value);
  return `${Math.floor(value).toLocaleString()} ${def.unit}`;
}
/** A clear time, in the shortest form that stays exact: 7:12, or 1:04:30. */
export function rankingDurationLabel(seconds:number){
  const total=Math.max(0,Math.floor(seconds));
  const h=Math.floor(total/3600),m=Math.floor((total%3600)/60),s=total%60;
  const pad=(n:number)=>String(n).padStart(2,'0');
  return h>0?`${h}:${pad(m)}:${pad(s)}`:`${m}:${pad(s)}`;
}
