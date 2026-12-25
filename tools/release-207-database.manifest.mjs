/**
 * The database files of 2.0.7, in the only order they may run. Read by tools/release-207-database.mjs.
 * Plan and reasons: docs/operations/2.0.7-rollout.md.
 *
 * EDIT HERE after somebody looked at a project (this does not change the manifest hash, so a staging run stays valid):
 *   installedAs         the file already ran there under this version number: it is skipped. Its own number says that somebody
 *                       compared a line that another tool wrote
 *   recordWithoutRunning  its objects are there although nothing was recorded: only write it in the history
 *
 * Per file:
 *   version    what is written in supabase_migrations.schema_migrations. The three activation files are not migrations;
 *              they get a version of their own here, so that they cannot run twice
 *   present    SQL that is true when the objects of this file exist. Used only while the history does not know the file
 *   repeatable the file may run on a database that already has it
 *   needs      what must exist before, made by nothing in this list: [name, SQL]
 *   before     files that must not be there yet, because this one would overwrite their change. Checked again inside the
 *              transaction. For the Market this matters most: the older files bring functions back that ask no tester list
 */
export const ENVIRONMENTS={
 staging:{
  ref:'iqfmmpvwanvvmxcftfxw',
  installedAs:{},
  // Read on 25 December 2026: the Market up to V23 was installed there by hand, without a line in the history, and opened
  // before the tester list existed. 'compare' says whether it equals these files, 'prepare' closes it; both are needed first.
  recordWithoutRunning:['20261224190000','20261224191000','20261224191500','20261224192000','20261224192500','20261224193000','20261224193500','20261224194500'],
 },
 production:{
  ref:'nyjwigipamnvpdvpauuv',
  // #2783 was brought out alone on 24 December 2026.
  installedAs:{'20261224150000':'20261224213158'},
  // Read on 24 December 2026: same trigger, rights and settings; the function differs from the file only in two comments.
  // Running it again would change nothing for a player, so only the history is written.
  recordWithoutRunning:['20261224140000'],
 },
};

const table=name=>[name,`to_regclass('${name}') is not null`];
const fn=signature=>[signature,`to_regprocedure('${signature}') is not null`];
const has=signature=>fn(signature)[1];
const body=(signature,text)=>`coalesce((select position('${text}' in prosrc)>0 from pg_proc where oid=to_regprocedure('${signature}')),false)`;
const hash=signature=>`(select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure('${signature}'))`;
const constraint=name=>`exists(select 1 from pg_constraint where conname='${name}')`;
/** One value from a table that may not exist, inside a single SELECT. Null when it is missing. */
export const maybe=(name,select)=>`(case when to_regclass('${name}') is not null then (xpath('//v/text()',query_to_xml($maybe$select (${select}) as v$maybe$,true,false,'')))[1]::text end)`;

// Checked again by the file itself. Here so that 'inspect' can say it before anything is started.
const partyFunction=(signature,md5)=>[signature+' is the reviewed one',`coalesce(${hash(signature)}='${md5}' or ${body(signature,'party_event')} or ${body(signature,'party_sigil')},false)`];
const worldPolicy=name=>[`policy "${name}" on chat_messages`,`exists(select 1 from pg_policy where polrelid=to_regclass('public.chat_messages') and polname='${name}')`];
const market5=['market_cancel_stack_hold_v2','market_claim_return_delivery_v3','market_purchase_stack_offer_v3','market_queue_due_returns_v2','market_reserve_stack_v2','market_snapshot_source_probe_v1','market_source_stack_path_v2'];

const migration=(name,entry)=>({version:name.slice(0,14),name:name.slice(15),path:`backend/supabase/migrations/${name}.sql`,...entry});
const activation=(version,name,entry)=>({version,name,path:`backend/supabase/release-candidates/${name}.sql`,...entry});

export const FILES=[
 migration('20261224140000_sand_tyrant_victory_progress_v1',{repeatable:true,
  present:"exists(select 1 from pg_trigger where tgname='sand_tyrant_victory_progress_v1' and tgrelid=to_regclass('public.regional_combat_receipts_v1') and tgfoid=to_regprocedure('private.record_sand_tyrant_victory_v1()') and tgenabled='O')",
  needs:[table('public.regional_combat_receipts_v1'),table('public.online_game_states')]}),
 migration('20261224150000_equip_scouting_companions_v1',{repeatable:true,
  present:`${has('private.scouting_saved_busy_ids_v1(jsonb)')} and not ${body('private.scouting_saved_busy_ids_v1(jsonb)','equippedCombatCompanionId')}`,
  needs:[fn('private.scouting_saved_busy_ids_v1(jsonb)')]}),
 migration('20261224150050_remove_chat_translation_v1',{repeatable:true,
  present:"to_regclass('private.chat_translation_quota_v1') is null and to_regprocedure('public.claim_chat_translation_v1()') is null"}),
 migration('20261224150100_reconcile_production_only_functions_v1',{repeatable:true,
  present:`coalesce(${hash('public.claim_guild_pve_v1(uuid,integer)')}='0298f437bdca1773271797c99d8996f1' and ${hash('public.scouting_skill_level_from_xp_v1(bigint)')}='590430be67b7db8f8babf41419b652bc',false)`,
  needs:[fn('public.claim_guild_pve_v1(uuid,integer)'),fn('public.guild_activity_award_v1(uuid,text,text,integer,timestamptz)'),fn('public.scouting_skill_level_from_xp_v1(bigint)')]}),
 migration('20261224160000_server_request_indexes_v1',{repeatable:true,
  present:"to_regclass('public.expedition_runs_live_active_idx') is not null and to_regclass('public.guild_pve_receipts_account_week_kind_idx') is not null",
  needs:[table('public.expedition_runs'),table('public.expedition_currency_ledger'),table('public.expedition_run_members'),table('public.guild_pve_receipts')]}),
 migration('20261224160100_social_notification_snapshot_v2',{repeatable:true,
  present:has('public.social_notification_snapshot_v2()'),
  needs:[fn('public.social_notification_snapshot_v1()')]}),
 migration('20261224165000_live_mode_testers_v1',{
  present:"to_regclass('private.live_mode_test_ledger_v1') is not null",
  needs:['public.ops_remote_config','public.online_game_states','public.character_wallets','public.player_profiles','public.parties','public.party_members','private.reward_inbox_v1'].map(table)}),
 migration('20261224170000_world_boss_chat_emote_ownership_v1',{repeatable:true,
  present:body('public.enforce_chat_guild_emote_ownership_v1()','emote_frozen_tears'),
  needs:[['the reviewed chat emote rule',`coalesce(${hash('public.enforce_chat_guild_emote_ownership_v1()')}='7a06401d37106672c2da93fc44763f18' or ${body('public.enforce_chat_guild_emote_ownership_v1()','emote_frozen_tears')},false)`]]}),
 migration('20261224170100_world_boss_runtime_v110',{present:"to_regnamespace('world_boss_v110') is not null"}),
 migration('20261224180000_party_events_live_service_v1',{
  present:has('private.party_event_access_v1()'),
  before:['20261224180100','20261224200600'],
  needs:[fn('private.party_event_reward_choose_v2(uuid,uuid,text)'),table('private.party_event_boss_leaderboard_entries_v2'),
   ['Party Events closed',`coalesce(${maybe('private.party_weekly_event_gate_v2','select bool_or(enabled) from private.party_weekly_event_gate_v2')},'false')='false'`],
   partyFunction('public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz)','53fa47d77f3d7eccbc1ea79ae8cfb835'),
   partyFunction('public.guild_identities(uuid[])','3ca5f8128e91ef5d2baf416004978370'),
   partyFunction('public.social_notification_snapshot_v1()','7fc653c0ea84f9059858bac9b5ca64da')]}),
 migration('20261224180100_party_events_tester_controls_v1',{present:has('private.party_event_testing_start_v1(integer,integer,integer)')}),
 migration('20261224190000_market_catchup_layers_v4_v17',{repeatable:true,
  present:"exists(select 1 from pg_proc where pronamespace=to_regnamespace('private') and proname='market_abuse_usage_v17')",
  needs:[['the five known Market layers, or all of them',`(select array_agg(distinct proname::text order by proname::text)=array[${market5.map(n=>`'${n}'`)}] or 'market_abuse_usage_v17'=any(array_agg(proname::text)) from pg_proc where pronamespace=to_regnamespace('private') and proname like 'market\\_%')`]]}),
 migration('20261224191000_market_authenticated_surface_v18',{present:has('public.market_actor_v18()')}),
 migration('20261224191500_market_material_depth_and_fill_v19',{present:has('private.market_resource_fill_ladder_v19(text,uuid,integer)')}),
 migration('20261224192000_market_vendor_floor_guard_v20',{present:constraint('market_price_band_clears_vendor_v20')}),
 migration('20261224192500_market_partial_fills_v21',{present:"to_regclass('private.market_fill_receipts_v21') is not null"}),
 migration('20261224193000_market_category_fees_v22',{present:has('private.market_fee_basis_points_v22(text,text)')}),
 migration('20261224193500_market_t5_purchase_floor_v23',{
  present:`coalesce(${maybe('private.market_equipment_tier_policy_v16',"select market_purchase_floor from private.market_equipment_tier_policy_v16 where tier='T5'")}='60',false)`}),
 migration('20261224194500_market_equipment_surface_v23',{present:has('public.market_buy_equipment_v23(uuid,bigint,text)')}),
 migration('20261224195000_market_tester_access_v24',{present:has('private.market_access_v24(uuid)')}),
 migration('20261224195500_market_buy_popup_v25',{
  present:body('private.market_material_v19(text)','v_book')+" or to_regprocedure('private.market_material_v25(text)') is not null"}),
 migration('20261224195900_market_buy_orders_v26',{present:"to_regclass('private.market_buy_orders_v26') is not null"}),
 migration('20261224200000_world_chat_indonesian_v1',{repeatable:true,
  present:body('public.send_world_chat_v2(text,text,text,text)','world-5'),
  needs:[fn('public.send_world_chat(text,text,text)'),fn('public.send_world_chat_v2(text,text,text,text)'),worldPolicy('world chat readable'),worldPolicy('world chat sender can post')]}),
 migration('20261224200500_party_language_preferences_eleven_locales',{repeatable:true,
  present:"exists(select 1 from pg_constraint where conname='parties_language_valid_v1' and position('''zh''' in pg_get_constraintdef(oid))>0)",
  needs:[fn('public.create_party_with_preferences_v1(uuid,text,text,integer,text)'),fn('public.update_party_preferences_v1(uuid,text,text,integer)'),fn('public.create_persistent_party_v16(uuid,text,text,text)')]}),
 migration('20261224200600_standard_set_name_colors_v1',{repeatable:true,
  present:has('private.standard_set_name_color_owned_v1(uuid,text)'),
  needs:[fn('public.update_player_name_style_v1(text,text,text[],text)'),fn('public.guild_identities(uuid[])')]}),
 activation('20261224200710','market_release_activation_v18',{
  present:`to_regclass('private.market_runtime_guard_v1') is not null and not ${constraint('market_runtime_guard_v1_trading_enabled_check')}`}),
 activation('20261224200720','market_equipment_activation_v23',{
  present:`to_regclass('private.market_equipment_guard_v8') is not null and not ${constraint('market_equipment_guard_v8_equipment_transfers_enabled_check')}`}),
 activation('20261224200730','market_buy_orders_activation_v26',{
  present:`coalesce(${maybe('private.market_order_guard_v26','select orders_enabled from private.market_order_guard_v26 where singleton')}='true',false)`}),
];
// Every Market file: none of the later ones may be there yet.
const market=FILES.filter(file=>file.name.startsWith('market_'));
market.forEach((file,at)=>{file.before=market.slice(at+1).map(later=>later.version);});

export const MODES={world_boss:'feature.world_boss.live',party_events:'feature.party_events_weekly.live',player_market:'feature.player_market.live'};
