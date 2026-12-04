/** Published Frostfall 2026 active window (not reward grace or server entitlement).
 * Startup artwork and music must work before authentication, without granting content. */
export const FROSTFALL_PRESENTATION_START_MS=Date.UTC(2026,11,3);
export const FROSTFALL_PRESENTATION_END_MS=Date.UTC(2026,11,27);
export function frostfallPresentationActive(nowMs:number):boolean{
 return Number.isFinite(nowMs)&&nowMs>=FROSTFALL_PRESENTATION_START_MS&&nowMs<FROSTFALL_PRESENTATION_END_MS;
}
