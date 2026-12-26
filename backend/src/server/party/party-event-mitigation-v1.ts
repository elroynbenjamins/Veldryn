/** Canonical fractional selected-player stats carried only by the optional
 * immutable Party Event B mitigation policy. No runtime authority is issued here. */
export const PARTY_EVENT_MITIGATION_POLICY_V1='party-event-mitigation-v1' as const;
export type PartyEventMitigationPolicyV1=typeof PARTY_EVENT_MITIGATION_POLICY_V1;
export interface PartyEventMitigationStatsV1 {readonly policy:PartyEventMitigationPolicyV1;readonly ward:number;readonly penetration:number}
export function assertPartyEventMitigationStatsV1(value:unknown):asserts value is PartyEventMitigationStatsV1{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('party_event_invalid_mitigation_snapshot');
 const row=value as Record<string,unknown>;
 if(row.policy!==PARTY_EVENT_MITIGATION_POLICY_V1||Object.keys(row).length!==3||
  ![row.ward,row.penetration].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1))throw Error('party_event_invalid_mitigation_snapshot');
}
