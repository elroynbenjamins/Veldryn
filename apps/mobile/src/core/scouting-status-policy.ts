/** How long a scouting availability answer is trusted. Tab changes and resumes
 * only ask again once it is older than this; the scouting server still checks
 * every real scouting request itself. */
export const SCOUTING_READY_TTL_MS=5*60_000;
/** "Not available" and failed checks are retried sooner. */
export const SCOUTING_RETRY_MS=30_000;
export interface ScoutingStatusRecord{available:boolean;checkedAtMs:number;failed?:boolean}

export function scoutingStatusDue(record:ScoutingStatusRecord|undefined,nowMs:number){
 if(!record)return true;
 const age=nowMs-record.checkedAtMs;
 return age<0||age>=(record.available&&!record.failed?SCOUTING_READY_TTL_MS:SCOUTING_RETRY_MS);
}
/** A dropped connection, timeout or server fault keeps the last confirmed answer.
 * A definite refusal (4xx, other than a timeout or rate limit) withdraws it. */
export function scoutingStatusAfterFailure(record:ScoutingStatusRecord|undefined,status:number|undefined,nowMs:number):ScoutingStatusRecord{
 const refused=status!==undefined&&status>=400&&status<500&&status!==408&&status!==429;
 return {available:!refused&&record?.available===true,checkedAtMs:nowMs,failed:true};
}
