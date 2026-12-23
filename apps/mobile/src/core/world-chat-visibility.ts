/**
 * Launch-facing World Chat channels. Global 2 stays provisioned
 * server-side for later reactivation, but is not selectable in the UI.
 */
export const VISIBLE_WORLD_CHAT_CHANNEL_IDS=['world-1','world-2','world-3','world-4'] as const;
export const isVisibleWorldChatChannel=(id:string):boolean=>
 VISIBLE_WORLD_CHAT_CHANNEL_IDS.some(visibleId=>visibleId===id);

/** Persisted chat preference uses 1-based channel indices.
 * Legacy values beyond 4 return to English.
 */
export function defaultVisibleWorldChatIndex(preference?:number):number{
 return preference===2?1:preference===3?2:preference===4?3:0;
}
/** Local UI selection is 0-based and can only address four public channels. */
export function visibleWorldChatIndex(index?:number):number{
 return index===1?1:index===2?2:index===3?3:0;
}
