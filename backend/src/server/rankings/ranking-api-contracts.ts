import {RANKING_ACCOUNT_STAT_BOARDS,RANKING_EVENT_BOARDS,RANKING_GUILD_BOARDS,RANKING_PROFESSION_BOARDS,type RankingBoardId} from './ranking-types';
const BOARDS=new Set<string>(['profession_total',...RANKING_PROFESSION_BOARDS,...RANKING_ACCOUNT_STAT_BOARDS,...RANKING_EVENT_BOARDS,...RANKING_GUILD_BOARDS,'arena_rating','arena_wins','dungeon_tier','dungeon_clears','dungeon_speed','achievement_score','guild']);
/** Boards that rank one dungeon at one tier. A clear time compares only within
 * a single dungeon and tier, so these boards are meaningless without a scope
 * and are rejected rather than answered globally. */
const SCOPED_BOARDS=new Set<string>(['dungeon_speed']);
/** "<EXPEDITION_ID>:<tier>". Mirrors RANKING_SCOPE_PATTERN on the client and
 * the check inside the RPC; all three must agree. */
const SCOPE=/^[A-Z][A-Z0-9_]{2,31}:[1-5]$/;
export function parseRankingBoard(value:unknown):RankingBoardId{if(typeof value!=='string'||!BOARDS.has(value))throw new Error('invalid_ranking_board');return value as RankingBoardId}
export function parseRankingLimit(value:unknown,defaultValue=50){if(value===undefined||value===null||value==='')return defaultValue;const n=typeof value==='string'?Number(value):value;if(typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>100)throw new Error('invalid_ranking_limit');return n}
export function rankingBoardNeedsScope(board:RankingBoardId){return SCOPED_BOARDS.has(board)}
export function parseRankingScope(value:unknown,board:RankingBoardId){
  if(!SCOPED_BOARDS.has(board)){
    // A scope on an unscoped board is a client bug, not a harmless extra: it
    // would silently do nothing and the board would look broken.
    if(value!==undefined&&value!==null&&value!=='')throw new Error('unexpected_ranking_scope');
    return undefined;
  }
  if(typeof value!=='string'||!SCOPE.test(value))throw new Error('invalid_ranking_scope');
  return value;
}
export function parseRankingOffset(value:unknown){if(value===undefined||value===null||value==='')return 0;const n=typeof value==='string'?Number(value):value;if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>10000)throw new Error('invalid_ranking_offset');return n}
