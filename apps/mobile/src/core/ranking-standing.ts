import type {RankingEntry,RankingSelf} from './rankings';

/**
 * Shared standing presentation for every ranking surface.
 *
 * The World Boss board established the shape players now expect: a podium, the
 * rows around you rather than only a bare rank, and one line telling you what
 * closes the gap. These helpers are pure so that Rankings, World Boss and Party
 * Events can render the same thing from the same numbers instead of each
 * surface inventing its own arithmetic.
 *
 * Every function tolerates a server that sends none of the new fields. The
 * deployed scorer is still v2, which returns entries and self only, so a
 * missing count or window must degrade to "no extra context", never to a wrong
 * number or a crash.
 */

/** Rank out of the ranked population, as a whole percent, 1 being the best.
 * The server sends this; recompute only as a fallback so an older server still
 * shows something true. Never returns 0: nobody is in the "top 0%". */
export function rankingTopPercent(rank:number|undefined,totalRanked:number|undefined):number|undefined{
  if(!Number.isSafeInteger(rank)||(rank as number)<1)return undefined;
  if(!Number.isSafeInteger(totalRanked)||(totalRanked as number)<1)return undefined;
  if((rank as number)>(totalRanked as number))return undefined;
  return Math.min(100,Math.max(1,Math.ceil(100*(rank as number)/(totalRanked as number))));
}

export interface RankingGap{
  /** How much the score must improve to reach the next entry above you: more
   * points on an ordinary board, less time on a time board. Always positive. */
  delta:number;
  /** How many entries that passes. Exact: it is the difference of two server ranks. */
  players:number;
}

/**
 * What it takes to pass the players immediately above you.
 *
 * The player count is a difference of two server-assigned ranks, not a count of
 * rows we happened to receive, so it stays exact even when the window holds
 * only part of a group of tied players: reaching rank 211's score means ranking
 * 211th, which passes everyone between.
 */
export function rankingGapToNext(
  self:RankingSelf|undefined,nearby:readonly RankingEntry[]|undefined,lowerIsBetter=false,
):RankingGap|undefined{
  if(!self?.listed||!Number.isSafeInteger(self.rank)||!Number.isFinite(self.value))return undefined;
  const rank=self.rank as number;
  let best:RankingEntry|undefined;
  for(const entry of nearby??[]){
    if(!Number.isSafeInteger(entry.rank)||entry.rank>=rank||!Number.isFinite(entry.value))continue;
    // A better rank at no better score is a tie-break we cannot close by
    // scoring. On a time board "better" is smaller, so the comparison flips;
    // the distance itself is always reported as a positive amount to improve by.
    if(lowerIsBetter?entry.value>=self.value:entry.value<=self.value)continue;
    if(!best||entry.rank>best.rank)best=entry;
  }
  if(!best)return undefined;
  return {delta:lowerIsBetter?self.value-best.value:best.value-self.value,players:rank-best.rank};
}

/** The default head of a board: the leaders a player actually reads before
 * their own neighbourhood. Three of them stand on the podium, so the list under
 * it shows the remaining four. */
export const RANKING_HEAD_ROWS=7;

export interface RankingGapRow{
  kind:'gap';
  /** Ranks between the last row shown and the next one, from server ranks. */
  skipped:number;
  /** How many of those we already hold, so the divider can offer to show them.
   * Zero means the rest lives on another page and must be fetched. */
  hidden:number;
}
export type RankingContextRow=({kind:'entry'}&RankingEntry)|RankingGapRow;

/**
 * The list the player reads: the page they are on, then — when they are further
 * down than the page reaches — a collapsed "N more" and the rows around them.
 *
 * Nothing here invents a rank or reorders anything: the rows and their ranks
 * are the server's, and the skipped count is the distance between two of its
 * rank numbers. Rows already on the page are not repeated.
 */
export function rankingContextRows(
  page:readonly RankingEntry[],nearby:readonly RankingEntry[]|undefined,headRows?:number,
):RankingContextRow[]{
  // The head is a presentation cap, never a filter on what was ranked: the rows
  // it hides are still loaded, still ranked, and the divider below says how
  // many of them there are.
  const cap=Number.isSafeInteger(headRows)&&(headRows as number)>=1?(headRows as number):page.length;
  const head=page.slice(0,cap);
  const hidden=page.length-head.length;
  const rows:RankingContextRow[]=head.map(entry=>({kind:'entry',...entry}));
  if(!head.length)return rows;
  const shown=new Set(head.map(entry=>entry.rank));
  const context=(nearby??[])
    .filter(entry=>Number.isSafeInteger(entry.rank)&&!shown.has(entry.rank))
    .sort((a,b)=>a.rank-b.rank);
  const lastOnPage=head[head.length-1];
  // Only ever extend downwards. A window that overlaps or sits above the head
  // would mean the viewer is already among the rows shown; the head is enough,
  // but rows the cap hid still get their divider.
  if(!context.length||context[0].rank<=lastOnPage.rank){
    if(hidden>0)rows.push({kind:'gap',skipped:hidden,hidden});
    return rows;
  }
  const skipped=context[0].rank-lastOnPage.rank-1;
  if(skipped>0)rows.push({kind:'gap',skipped,hidden});
  for(const entry of context)rows.push({kind:'entry',...entry});
  return rows;
}
