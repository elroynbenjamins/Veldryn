import {eventCandies,liveEventDef,type EventCandyDef,type EventCandyKind} from '../content/live-events';
import {candyChargeCount,candySourceEventId,eventCandyStatus} from './live-events';
import type {GameState} from './types';

export const CANDY_KINDS:readonly EventCandyKind[]=['skill','combat','companion','pet'];
export const CANDY_NAMES:Record<EventCandyKind,string>={skill:'Skill Candy',combat:'Battle Candy',companion:'Bond Candy',pet:'Pet Luck Candy'};
export interface CandyRow{kind:EventCandyKind;name:string;candy:EventCandyDef;charges:number;activeSeconds:number}
export interface CandyPouchView{charges:number;rows:CandyRow[]}

/** One candy type as the account holds it. Art and timings come from the festival spent next. */
export function candyRow(state:GameState,kind:EventCandyKind,nowMs=Date.now()):CandyRow{
 const status=eventCandyStatus(state,nowMs,kind);
 const sourceId=candySourceEventId(state,kind,nowMs)??status.candy?.id.split(':candy:')[0]??'EVT_ANNUAL_012_2026';
 const candy=eventCandies(liveEventDef(sourceId)!,nowMs).find(row=>row.kind===kind)!;
 return {kind,name:CANDY_NAMES[kind],candy,charges:candyChargeCount(state,kind,nowMs),activeSeconds:status.active?status.remainingSeconds:0};
}
/** Candy is account-wide, permanent and slotless, so the view counts charges instead of capacity. */
export function candyPouch(state:GameState,nowMs=Date.now()):CandyPouchView|null{
 if(!state.character)return null;
 const rows=CANDY_KINDS.map(kind=>candyRow(state,kind,nowMs));
 return {rows,charges:rows.reduce((total,row)=>total+row.charges,0)};
}
