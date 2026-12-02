/** Review-only returning-player help. The host must bind all evidence to the
 * authenticated account, current character and committed migration snapshot.
 * This module cannot change gameplay, reset quests, or open a modal.
 */
export const RETURNING_TOUR_TOPICS=['progression','combat','equipment','professions','scouting','objectives'] as const;
export type ReturningTourTopic=typeof RETURNING_TOUR_TOPICS[number];
export type ReturningTourScope={accountId:string;characterId:string;revision:number};
export type ReturningTourEvidence=ReturningTourScope&{
 migration:'committed'|'pending'|'not_applicable';
 coordinatedReleaseReady:boolean;
 availableTopics:readonly ReturningTourTopic[];
};
export type ReturningTourPreference={version:2;accountId:string;dismissed:boolean;read:ReturningTourTopic[]};
const id=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const topic=(v:unknown):v is ReturningTourTopic=>typeof v==='string'&&(RETURNING_TOUR_TOPICS as readonly string[]).includes(v);
export function normalizeReturningTourPreference(accountId:string,value:unknown):ReturningTourPreference|null{
 if(!id(accountId))return null;
 const empty:ReturningTourPreference={version:2,accountId,dismissed:false,read:[]};
 if(!value||typeof value!=='object')return empty;
 const v=value as Partial<ReturningTourPreference>;
 if(v.version!==2||v.accountId!==accountId)return empty;
 return {...empty,dismissed:v.dismissed===true,read:Array.isArray(v.read)?[...new Set(v.read.filter(topic))]:[]};
}
export function returningTourReview(scope:ReturningTourScope,evidence:ReturningTourEvidence|undefined,preference?:unknown){
 if(!scope||!id(scope.accountId)||!id(scope.characterId)||!Number.isSafeInteger(scope.revision)||scope.revision<0||
 !evidence||evidence.accountId!==scope.accountId||evidence.characterId!==scope.characterId||evidence.revision!==scope.revision||
 evidence.migration!=='committed'||evidence.coordinatedReleaseReady!==true||!Array.isArray(evidence.availableTopics)||
 evidence.availableTopics.some(t=>!topic(t))||new Set(evidence.availableTopics).size!==evidence.availableTopics.length)return null;
 const p=normalizeReturningTourPreference(scope.accountId,preference);
 if(!p)return null;
 const topics=RETURNING_TOUR_TOPICS.filter(t=>evidence.availableTopics.includes(t));
 if(!topics.length)return null;
 const unread=topics.filter(t=>!p.read.includes(t));
 return {topics,unread,offerInHelp:!p.dismissed&&unread.length>0,canReplay:true as const,automaticModal:false as const,grantsReward:false as const};
}
/** Acknowledgements are presentation preferences only. Caller persists them
 * under an account-scoped, versioned key. Replay never clears prior progress.
 */
export function acknowledgeReturningTourTopic(scope:ReturningTourScope,evidence:ReturningTourEvidence|undefined,preference:unknown,read:unknown):ReturningTourPreference|null{
 const model=returningTourReview(scope,evidence,preference);
 const p=normalizeReturningTourPreference(scope.accountId,preference);
 if(!model||!p||!topic(read)||!model.topics.includes(read))return null;
 return {...p,read:[...new Set([...p.read,read])]};
}
export function dismissReturningTourOffer(scope:ReturningTourScope,evidence:ReturningTourEvidence|undefined,preference:unknown):ReturningTourPreference|null{
 const model=returningTourReview(scope,evidence,preference);
 const p=normalizeReturningTourPreference(scope.accountId,preference);
 return model&&p?{...p,dismissed:true}:null;
}
