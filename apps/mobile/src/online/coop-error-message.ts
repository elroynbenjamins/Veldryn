/** Never render an unstructured rejected value as "[object Object]" in a dungeon notice.
 *
 * Kept free of dependencies so the co-op surfaces, and the sandboxed sync tests,
 * can share one definition without pulling in the co-op network client.
 */
export const COOP_ERROR_LABELS:Record<string,string>={
 dungeon_level_requirement:'Your Combat level is too low for this dungeon. Review the entry requirements.',
 dungeon_power_requirement:'Your Combat Power is too low for this Live difficulty. Upgrade your combat gear or try Solo.',
 chapter_one_required:'Defeat the Fallen Knight to unlock Sunscar dungeons.',
 sand_tyrant_required:'Defeat the Sand Tyrant to unlock Frostmarch dungeons.',
 dungeon_unavailable:'This dungeon is not currently available.',
 dungeon_difficulty_unavailable:'This dungeon difficulty is not currently available.',
 role_not_ready:'Your combat loadout does not meet the role requirements. Review your gear and skills in Prepare Loadout.',
 node_resolving:'The battle is still resolving. Please try again in a few seconds.',
 account_already_participating:'This account is already in a dungeon run. Finish or leave it first.',
 social_echo_unavailable:'That ally is no longer available. Try someone else.',
 echo_no_longer_eligible:'That ally is no longer eligible for this dungeon.',
 rematch_closed:'The rematch window has closed.',
 rematch_vote_locked:'Your rematch vote is already locked in.',
 rematch_loadout_changed:'Your loadout changed since the vote — re-queue to continue.',
 reservation_conflict:'Another run claimed your spot. Try queuing again.',
 potion_charges_exhausted:'No potion charges left for this run.',
 tonic_already_prepared:'A tonic is already prepared for this dungeon.',
 tonic_preparation_closed:'Tonic preparation is closed for this run.',
 insufficient_run_resources:'Not enough resources to start this run.',
 merchant_offer_already_purchased:'You already purchased this merchant offer.',
 ticket_not_queued:'Your ticket is not in the queue.',
 ready_check_closed:'The ready check has closed.',
 loadout_changed_since_queue:'Your loadout changed since you queued — re-queue to continue.',
 event_not_live:'This event is not currently active.',
 event_claim_closed:'The reward claim window has closed.',
 event_daily_clear_limit:'You have reached the daily clear limit for this event.',
 dungeon_weekly_quest_expired:'This weekly quest has expired.',
 dungeon_weekly_quest_incomplete:'Complete the weekly quest objectives first.',
 equipped_copy_custody_conflict:'Your equipment has an identity conflict. Try re-equipping your gear or moving it between Inventory and Bank.',
 choice_canonical_inventory_conflict:'Your equipment inventory has a conflict. Try re-equipping your gear or moving it between Inventory and Bank.',
};
/** A code without a text of its own. Showing it would help nobody. */
const RAW_CODE=/^[A-Za-z0-9]+(?:_[A-Za-z0-9]+)+$/;
export const DUNGEONS_UNAVAILABLE='Dungeons are temporarily unavailable. Try again.';
export function coopErrorMessage(error:unknown,fallback=DUNGEONS_UNAVAILABLE){
 const readable=(value:string)=>COOP_ERROR_LABELS[value]??(RAW_CODE.test(value.trim())?fallback:value);
 if(error instanceof Error&&error.message.trim())return readable(error.message);
 if(typeof error==='string'&&error.trim())return readable(error);
 if(error&&typeof error==='object'){
  const row=error as Record<string,unknown>;
  for(const key of ['message','error','code']){const value=row[key];if(typeof value==='string'&&value.trim())return readable(value);}
 }
 return fallback;
}
