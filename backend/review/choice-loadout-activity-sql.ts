/** Conservative staging save-only guard. Existing reservations are detected
 * from the actual database schema. Never infer idle from absent services.
 * This is not a proof that every production writer uses the account fence.
 * The staging transport cannot affect equipped gear or combat settlement. */
import {CHOICE_ACTIVITY_GUARDS_V2,type ChoiceCanonicalDepsV2} from './choice-loadout-canonical-context';
type Flags={dungeon:boolean;world_boss:boolean;party_event:boolean;guild_pve:boolean;equipment_transfer:boolean};
export const CHOICE_ACTIVITY_SQL_V2=`select
 (exists(select 1 from public.coop_account_reservations where account_id=$1::uuid)
  or exists(select 1 from public.live_dungeon_account_slots where account_id=$1::uuid)) as dungeon,
 exists(select 1 from public.shared_world_world_boss_attempts where account_id=$1::uuid and state='reserved') as world_boss,
 exists(select 1 from private.party_event_boss_loadouts_v2 l join private.party_weekly_event_instances_v2 e on e.id=l.event_id
  where l.account_id=$1::uuid and l.frozen_at is not null and e.ends_at>transaction_timestamp()
    and not exists(select 1 from private.party_event_boss_results_v2 r where r.event_id=l.event_id)) as party_event,
 exists(select 1 from public.guild_pve_attempts_v3 where account_id=$1::uuid and resolved_at is null) as guild_pve,
 (exists(select 1 from private.market_custody_holds_v1 where owner_account_id=$1::uuid and status in ('draft','held'))
  or exists(select 1 from private.market_equipment_escrows_v8 where owner_account_id=$1::uuid and status='held')) as equipment_transfer`;
export const readStagingChoiceActivityV2:ChoiceCanonicalDepsV2['readActivity']=async(tx,scope,game)=>{
 const q=await tx.query<Flags>(CHOICE_ACTIVITY_SQL_V2,[scope.accountId]);
 const row=q.rows[0];
 if(q.rows.length!==1||!row||CHOICE_ACTIVITY_GUARDS_V2.filter(x=>x!=='combat').some(x=>typeof row[x]!=='boolean'))throw Error('choice_activity_unavailable');
 const busyReason=CHOICE_ACTIVITY_GUARDS_V2.find(x=>x!=='combat'&&row[x])??null;
 return {accountId:scope.accountId,characterId:scope.characterId,gameRevision:game.revision,checked:CHOICE_ACTIVITY_GUARDS_V2,busyReason};
};
