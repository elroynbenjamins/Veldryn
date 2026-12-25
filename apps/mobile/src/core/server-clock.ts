/** Server time between gameplay responses. A device clock can be minutes or
 * days wrong, and the server decides which daily or weekly board is open. */
export interface ServerClockAnchor{readonly serverNow:number;readonly receivedAtMs:number}
/** Re-anchor only on a new server time, so re-rendering an old snapshot never moves the clock. */
export function serverClockAnchor(previous:ServerClockAnchor|null,serverNow:number|undefined,deviceNow:number):ServerClockAnchor|null{
 if(serverNow===undefined||!Number.isFinite(serverNow)||serverNow<=0)return previous;
 return previous?.serverNow===serverNow?previous:{serverNow,receivedAtMs:deviceNow};
}
export const serverClockNow=(anchor:ServerClockAnchor|null,deviceNow:number)=>anchor?anchor.serverNow+Math.max(0,deviceNow-anchor.receivedAtMs):deviceNow;
/** Daily, weekly and monthly boards all change at midnight UTC. */
export const msToNextBoardReset=(nowMs:number)=>86_400_000-((nowMs%86_400_000)+86_400_000)%86_400_000;
