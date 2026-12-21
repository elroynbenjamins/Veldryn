import {eventCandies,type EventCandyDef,type EventCandyKind,type LiveEventDef} from '../content/live-events';
import {liveEventDef} from '../content/live-events';
import {claimableLiveEvent,eventCandyStatus} from './live-events';
import type {GameState} from './types';

export interface FestivalPouchRow{candy:EventCandyDef;kind:EventCandyKind;charges:number;activeSeconds:number}
export interface FestivalPouchView{definition:LiveEventDef;live:boolean;eventActive:boolean;charges:number;rows:FestivalPouchRow[]}

const CHARGE_ID=/^(.+):candy:(skill|combat|companion|pet)$/;

/** Event candy is stored as account-wide charges, so the pouch never occupies inventory or bank slots. */
export function festivalPouchCharges(state:GameState){
 const held=state.account.eventCandyChargesById??{};
 return Object.entries(held).filter(([,charges])=>(charges??0)>0);
}
/** The festival the held charges belong to, newest catalogue entry first. */
function heldDefinition(state:GameState){
 const ids=new Set<string>();
 for(const [id] of festivalPouchCharges(state)){const match=CHARGE_ID.exec(id);if(match)ids.add(match[1]);}
 for(const id of [...ids].sort().reverse()){const definition=liveEventDef(id);if(definition)return definition;}
 return undefined;
}
/**
 * The inventory view of event candy. While a festival is claimable its own candy is shown and can be
 * used; outside that window held charges and any running boost stay visible but cannot be activated.
 */
export function festivalPouch(state:GameState,nowMs=Date.now()):FestivalPouchView|null{
 if(!state.character)return null;
 const event=claimableLiveEvent(state,nowMs),definition=event?.definition??heldDefinition(state);
 if(!definition)return null;
 const held=state.account.eventCandyChargesById??{};
 const rows=eventCandies(definition,nowMs).map(candy=>{
  const status=eventCandyStatus(state,nowMs,candy.kind);
  return {candy,kind:candy.kind,charges:held[candy.id]??0,activeSeconds:status.active&&status.candy?.id===candy.id?status.remainingSeconds:0} satisfies FestivalPouchRow;
 });
 const charges=rows.reduce((total,row)=>total+row.charges,0);
 if(!event&&!charges&&!rows.some(row=>row.activeSeconds>0))return null;
 return {definition,live:!!event,eventActive:event?.phase==='active',charges,rows};
}
