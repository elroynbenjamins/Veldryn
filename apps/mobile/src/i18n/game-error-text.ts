import {COOP_ERROR_LABELS} from '../online/coop-error-message';
import {companionErrorKeys} from './companions';
import {contentText,knownText} from './content-text';
import type {Language} from './languages';

/** What the player reads for a refusal code of the game server or the database. Codes are compared in lower case.
 * Clients with their own wording translate their codes first; this table is for the codes every screen can meet. */
export const GAME_ERROR_CODES:Readonly<Record<string,string>>={
 ...COOP_ERROR_LABELS,
 auth_required:'Please sign in again.',authentication_required:'Please sign in again.',invalid_session:'Please sign in again.',not_authenticated:'Please sign in again.',active_session_required:'Please sign in again.',account_required:'Please sign in again.',
 account_mismatch:'Your signed-in account changed. Reopen Account and try again.',account_changed:'Your signed-in account changed. Reopen Account and try again.',
 link_account_required:'Secure your guest account from Account to keep your progress.',
 network:'Could not reach the server. Check your connection and try again.',
 stale_state:'Your game state changed while saving. Refresh and try again.',stale_game_version:'Your game state changed while saving. Refresh and try again.',idempotency_key_conflict:'Your game state changed while saving. Refresh and try again.',
 pending_action:'Your previous action is still waiting to be confirmed. Retry it before starting another action.',
 feature_disabled:'This feature is not available right now.',online_unavailable:'Online services are temporarily unavailable. Please try again.',app_maintenance:'The game is under maintenance. Please try again later.',app_update_required:'Update VELDRYN to continue.',
 character_required:'Create a character first.',deleted_character_required:'Create a character first.',game_not_loaded:'Load your character first.',character_not_owned:'That character does not belong to this account.',
 not_ready:'This is not ready yet.',already_claimed:'This reward was already claimed.',reward_unavailable:'This reward is no longer available.',reward_not_found:'This reward is no longer available.',claim_window_ended:'The reward claim window has closed.',event_claims_closed:'The reward claim window has closed.',
 missing_gold:'Not enough Gold.',insufficient_gold:'Not enough Gold.',insufficient_quantity:'Not enough items',insufficient_event_currency:'Not enough event currency.',insufficient_guild_tokens:'Not enough Guild Tokens.',insufficient_expedition_marks:'Not enough Expedition Marks.',insufficient_marks:'Not enough Dungeon Marks.',
 storage_full:'Inventory and Bank are full',storage_maxed:'Inventory and Bank are full',
 events_locked:'Events are temporarily unavailable. Please try again.',event_unavailable:'This event is not active.',no_event:'This event is not active.',event_level_requirement:'Your level is too low for this event.',event_daily_completion_limit:'You have reached the daily clear limit for this event.',
 contract_not_accepted:'Accept this contract first.',contract_incomplete:'Complete the contract before claiming its cache.',contract_already_claimed:'This contract reward was already claimed.',
 weekly_order_incomplete:'Complete this weekly order first.',weekly_orders_incomplete:'Complete all weekly orders first.',weekly_order_already_claimed:'This reward was already claimed.',weekly_completion_already_claimed:'This reward was already claimed.',weekly_already_claimed:'This reward was already claimed.',weekly_incomplete:'Complete the weekly challenge first.',weekly_not_available:'This weekly activity is not available.',weekly_order_not_found:'This weekly activity is not available.',
 choice_already_locked:'This choice is already locked in.',choice_not_available:'This choice is not available.',vote_not_authorized:'You cannot vote on this choice.',
 pet_not_owned:'Collect this pet first.',title_locked:'This title is not unlocked.',cosmetic_not_owned:'This cosmetic is not unlocked.',background_not_owned:'This cosmetic is not unlocked.',border_not_owned:'This cosmetic is not unlocked.',badge_not_owned:'This cosmetic is not unlocked.',achievement_locked:'This achievement is not unlocked yet.',achievement_not_unlocked:'This achievement is not unlocked yet.',
 vip_required_for_upgrade:'VIP is required.',vip_plus_or_supporter_required:'VIP+ or Supporter is required.',supporter_required:'Active Supporter is required.',auto_travel_premium_required:'Auto-travel requires VIP, VIP+ or Supporter.',purchase_limit_reached:'You have reached the purchase limit for this offer.',weekly_purchase_limit:'Weekly limit reached. Resets Monday 00:00 UTC.',offer_not_available:'This offer is not available right now.',
 invalid_redeem_code:'This code is not valid.',redeem_code_invalid:'This code is not valid.',redeem_code_not_active:'This code is not active.',redeem_code_not_started:'This code is not active.',redeem_code_expired:'This code has expired.',redeem_code_exhausted:'This code has already been used.',redeem_code_account_limit:'This code has already been used.',redeem_limit_reached:'This code has already been used.',commerce_code_not_found_or_redeemed:'This code has already been used.',
 not_in_guild:'Join a guild first',guild_membership_required:'Join a guild first',guild_officer_required:'Only guild leaders and officers can do this.',not_guild_officer:'Only guild leaders and officers can do this.',guild_leader_required:'Only the guild leader can do this.',guild_full:'This guild is full.',already_in_guild:'Already in a guild',applicant_already_in_guild:'This player is already in a guild.',target_already_in_guild:'This player is already in a guild.',guild_not_found:'This guild no longer exists.',invite_only:'This guild is invite only.',guild_level_locked:'Your guild level is too low for this.',guild_level_3_required:'Your guild level is too low for this.',guild_level_10_required:'Your guild level is too low for this.',guild_leader_must_transfer_or_disband:'Transfer leadership or disband the guild first.',guild_invite_rate_limit:'Too many invitations. Please wait a moment.',
 party_full:'This party is full.',already_in_party:'You are already in a party.',target_already_in_party:'This player is already in a party.',party_leader_required:'Only the party leader can do this.',party_not_found:'This party is no longer active.',party_inactive:'This party is no longer active.',no_active_party:'Join a party first.',party_invite_rate_limit:'Too many invitations. Please wait a moment.',party_name_taken:'That name is already taken.',party_name_invalid:'Choose a different name.',party_name_cooldown:'You changed this name recently. Please try again later.',
 invite_expired:'This invitation has expired.',invite_not_available:'This invitation is no longer available.',party_invite_expired:'This invitation has expired.',guild_invite_expired:'This invitation has expired.',application_expired:'This application is no longer available.',application_not_available:'This application is no longer available.',application_not_pending:'This application is no longer available.',
 player_not_found:'This player is not available.',player_unavailable:'This player is not available.',profile_not_found:'This player is not available.',recipient_not_found:'This player is not available.',account_not_found:'This player is not available.',
 chat_cooldown:'You are sending messages too quickly. Please wait a moment.',chat_rate_limit:'You are sending messages too quickly. Please wait a moment.',chat_muted:'You cannot send messages right now.',chat_emote_limit:'Too many emotes in one message.',chat_emote_locked:'This emote is not unlocked.',message_blocked:'This message cannot be sent.',invalid_message_length:'This message is too long or empty.',report_rate_limit:'You have sent too many reports. Please try again later.',
 social_name_taken:'That name is already taken.',social_name_blocked:'Choose a different name.',invalid_social_name:'Choose a different name.',guild_tag_taken:'That tag is already taken.',guild_tag_blocked:'Choose a different tag.',
 idle_rule_limit_reached:'You have reached the limit for saved idle rules.',too_many_idle_conditions:'Remove a condition before adding another.',too_many_pinned_goals:'Unpin a goal before adding another.',
 loadout_not_ready:'Your combat loadout does not meet the role requirements. Review your gear and skills in Prepare Loadout.',skill_unavailable:'This skill is not available.',
 scouting_2_not_released:'Scouting is not available right now.',exploration_level:'Your Exploration level is too low for this route.',missing_stamina:'Not enough Stamina.',scout_slot_busy:'All scout slots are busy.',route_unavailable:'This route is not available right now.',discover_route_first:'Discover this route first.',mission_unavailable:'This assignment is unavailable.',expedition_offer_unavailable:'This assignment is unavailable.',
 dungeon_candy_already_active:'Another Dungeon Candy is still active. Wait until it runs out.',dungeon_shop_weekly_limit:'Weekly limit reached. Resets Monday 00:00 UTC.',dungeon_shop_region_locked:'Clear a dungeon in this region first.',dungeon_shop_offer_unreleased:'This offer is not available right now.',dungeon_shop_unreleased:'This offer is not available right now.',unknown_dungeon_shop_offer:'This offer is not available right now.',dungeon_shop_bank_full:'Shared Bank is full; free a slot before purchasing.',regional_chest_bank_full:'Bank is full',
};
/** Sentences meant for developers and logs: validation of stored data, catalogs, drivers, transport and SQL. */
const TECHNICAL=/^(?:Invalid|Duplicate|Unknown|Unsupported|Unrecognized|Unrecognised|Unexpected|Unverified|Untrusted|Unrolled|Canonical|Malformed|Missing (?:V33|verified|reserved|standard)|Incomplete|Legacy|Debug|Error|Only canonical|Bosses use|Saved tool copy|Selected auto-sale|Cannot compare|TypeError|SyntaxError|RangeError|ReferenceError|AbortError|Not found|Bad )|\b(?:v33|V2|json|sql|schema|readback|projection|snapshot|receipt|payload|parameters?|nonce|token|undefined|null|NaN|violates|constraint|relation|column|syntax|enum|rpc|http|https|fetch|status code|row-level|permission denied|jwt|oauth|catalog|configured|overflow|cannot read|supported limit|cycle detected|safe attack count|sale owner|crafting owner|proposal|decision requires|odds require|rarity (?:only|requires)|timed (?:batch|processing)|local save action|gameplay command|five-character limit|forge quality record|before reconciliation|is not a function|not an object|must be an integer|Admin QA)\b|[{}<>=]|::|_/i;
/** An authored sentence that may be shown as it is in English. */
export function playerSentence(message:string):boolean{
 return /^[\p{Lu}\d“‘"+]/u.test(message)&&/\s/.test(message)&&message.length<=240&&!TECHNICAL.test(message);
}
function errorMessage(error:unknown):string{
 if(typeof error==='string')return error.trim();
 if(error&&typeof error==='object'){
  const row=error as Record<string,unknown>;
  for(const key of ['message','error','code']){const value=row[key];if(typeof value==='string'&&value.trim())return value.trim();}
 }
 return '';
}
/** The English sentence behind a refusal, or undefined when it carries nothing a player can act on. */
export function gameErrorSentence(error:unknown):string|undefined{
 const message=errorMessage(error);
 if(!message)return undefined;
 const code=message.toLowerCase();
 if(Object.prototype.hasOwnProperty.call(GAME_ERROR_CODES,code))return GAME_ERROR_CODES[code];
 if(Object.prototype.hasOwnProperty.call(companionErrorKeys,message))return companionErrorKeys[message];
 if(code.startsWith('missing_material:'))return 'Missing companion materials.';
 if(code.startsWith('mission_requirement_'))return 'The selected team does not meet every assignment requirement.';
 const level=/^minimum_level_(\d+)$/.exec(code);
 if(level)return 'Requires character level '+level[1];
 if(/failed to fetch|network request failed|network error|timed? ?out|aborted|connection (?:reset|refused|lost)/i.test(message)&&!/^[A-Z][^.]*\. /.test(message))return GAME_ERROR_CODES.network;
 return playerSentence(message)?message:undefined;
}
const logged=new Set<string>();
/** Texts this helper produced. App.tsx reports a refusal, then hands it on to the panel that asked: it must survive a second pass. */
const produced=new Set<string>();
const shown=(language:Language,text:string)=>{if(produced.size>500)produced.clear();produced.add(language+'\0'+text);return text;};
/** Every refusal a player sees goes through here. Known codes and authored sentences are shown in the player's language;
 * anything else becomes the screen's own translated sentence, and the raw text goes to the log only. */
export function gameErrorText(language:Language,error:unknown,fallback='Action failed. Please try again.'):string{
 const raw=errorMessage(error);
 if(raw&&produced.has(language+'\0'+raw))return raw;
 const sentence=gameErrorSentence(raw);
 if(sentence!==undefined){
  const text=language==='en'?sentence:knownText(language,sentence);
  if(text!==undefined)return shown(language,text);
 }
 if(raw&&!logged.has(raw)){logged.add(raw);console.warn('[game-error]',raw.slice(0,300));}
 return shown(language,contentText(language,fallback));
}
