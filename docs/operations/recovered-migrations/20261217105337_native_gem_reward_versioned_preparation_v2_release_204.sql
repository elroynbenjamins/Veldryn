-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261217105337.
-- Original recorded SQL follows unchanged.
-- RELEASE CANDIDATE ONLY. Not in the automatic migration sequence.
-- Depends on 20261211113000_native_gem_reward_identity_prepare_v2.
-- Do NOT run until the shared native socket runtime and both generated
-- bundles pass validation. This preparation still defaults every new
-- encounter to legacy; activation requires separate reviewed DDL.
-- Preserve old receipts, pending entitlements, earned cache choices,
-- selection ticket multiplicity, pity, deterministic seeds, grant custody.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '30s';
alter table public.regional_combat_receipts_v1
 add column gem_reward_version smallint not null default 1 check(gem_reward_version in (1,2));
alter table public.expedition_runs
 add column gem_reward_version smallint not null default 1 check(gem_reward_version in (1,2));

-- Internal release fence, deliberately not a client-writable setting.
create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select false$$;
revoke all on function public.native_gem_reward_reservations_released_v2() from public,anon,authenticated;
grant execute on function public.native_gem_reward_reservations_released_v2() to service_role;

-- A captured encounter version is immutable. No rollout can reclassify
-- existing records. Inserting a new V2 encounter remains forbidden in
-- this preparation migration, even by privileged code.
create or replace function public.guard_frozen_gem_reward_version_v2()
returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.gem_reward_version<>(case when public.native_gem_reward_reservations_released_v2() then 2 else 1 end) then
   raise exception 'gem_reward_version_not_current';
  end if;
 elsif new.gem_reward_version is distinct from old.gem_reward_version then
  raise exception 'gem_reward_version_immutable';
 end if;
 return new;
end $$;
revoke all on function public.guard_frozen_gem_reward_version_v2() from public,anon,authenticated;
grant execute on function public.guard_frozen_gem_reward_version_v2() to service_role;
create trigger freeze_regional_gem_reward_version_v2
 before insert or update of gem_reward_version on public.regional_combat_receipts_v1
 for each row execute function public.guard_frozen_gem_reward_version_v2();
create trigger freeze_coop_gem_reward_version_v2
 before insert or update of gem_reward_version on public.expedition_runs
 for each row execute function public.guard_frozen_gem_reward_version_v2();

-- Patch the installed source bodies only at exact, uniquely matched anchors.
-- Refuse unknown contracts instead of replacing newer security/settlement fixes.
do $native_cutover$
declare v_def text; v_old text; v_new text;
begin
  select pg_get_functiondef('public.settle_regional_gem_source_server_v1(uuid,text,text)'::regprocedure) into strict v_def;
  if strpos(v_def,$anchor$v_grade:=1;v_chance:=0.00046875;v_pity_at:=null;$anchor$)=0 then raise exception 'unexpected existing gem rate contract: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  if strpos(v_def,$anchor$v_chance:=0.00375;v_pity_at:=240$anchor$)=0 then raise exception 'unexpected existing gem rate contract: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  if strpos(v_def,$anchor$v_chance:=0.0075;v_pity_at:=100$anchor$)=0 then raise exception 'unexpected existing gem rate contract: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_old:=$anchor$  v_state jsonb;$anchor$;
  v_new:=$replacement$  v_state jsonb;
  v_reward_version smallint:=1;
  v_reward_receipt public.regional_combat_receipts_v1%rowtype;
  v_reward_verified boolean:=false;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$  if found then return v_existing||jsonb_build_object('duplicate',true);end if;$anchor$;
  v_new:=$replacement$  if found then return v_existing||jsonb_build_object('duplicate',true);end if;

  -- A version is frozen at reservation creation; only read it after replay.
  if p_receipt_key ~* '^regional:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into v_reward_receipt from public.regional_combat_receipts_v1
      where receipt_id=substring(p_receipt_key from 10)::uuid and account_id=p_account_id;
    if found then
      v_reward_version:=v_reward_receipt.gem_reward_version;
      v_reward_verified:=v_reward_receipt.zone_id is not distinct from p_source_id
       and v_reward_receipt.completed_at is not null
       and v_reward_receipt.result->>'victory' is not distinct from 'true'
       and v_reward_receipt.encounter_kind is not distinct from
         (case when p_source_id='ZONE_006' then 'standard'
              when p_source_id in ('ZONE_007','ZONE_008','ZONE_009') then 'elite'
              when p_source_id='ZONE_010' then 'regional_boss' end);
      if v_reward_version=2 and not v_reward_verified then raise exception 'native_gem_receipt_not_verified'; end if;
    end if;
  end if;
  -- Once released, an unknown/noncanonical receipt cannot silently mint V1
  -- rewards. Existing idempotency receipts were returned above; valid V1
  -- reservations can still settle their originally frozen generation.
  if public.native_gem_reward_reservations_released_v2() and not v_reward_verified then
    raise exception 'native_gem_receipt_not_verified';
  end if;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$    v_item_id:='raw_gem:'||v_family||':g'||v_grade::text;$anchor$;
  v_new:=$replacement$    v_item_id:=case when v_reward_version=2 then public.native_gem_reward_raw_id_v2(v_family,v_grade) else 'raw_gem:'||v_family||':g'||v_grade::text end;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$    v_recipe_id:='recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','');$anchor$;
  v_new:=$replacement$    v_recipe_id:=case when v_reward_version=2 then 'recipe_gem_v2_'||public.native_gem_reward_family_v2(v_recipe_family) else 'recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','') end;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$    if exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) then$anchor$;
  v_new:=$replacement$    if (case when v_reward_version=2 then (public.native_gem_reward_recipe_v2(v_recipe_family,v_knowledge)->>'duplicateRecipeDust')::integer=25 else exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) end) then$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_regional_gem_source_server_v1(uuid,text,text)'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;
  select pg_get_functiondef('public.settle_coop_gem_reward_v1()'::regprocedure) into strict v_def;
  if strpos(v_def,$anchor$v_pity+1>=32$anchor$)=0 then raise exception 'unexpected existing gem rate contract: public.settle_coop_gem_reward_v1()'; end if;
  if strpos(v_def,$anchor$:gem-drop')<0.045$anchor$)=0 then raise exception 'unexpected existing gem rate contract: public.settle_coop_gem_reward_v1()'; end if;
  v_old:=$anchor$ v_state jsonb;$anchor$;
  v_new:=$replacement$ v_state jsonb;
 v_reward_version smallint:=1;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$ select r.expedition_id,r.coop_mode,r.phase,$anchor$;
  v_new:=$replacement$ select r.expedition_id,r.coop_mode,r.phase,r.gem_reward_version,$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$   into v_source,v_mode,v_phase,v_boss_id$anchor$;
  v_new:=$replacement$   into v_source,v_mode,v_phase,v_reward_version,v_boss_id$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$   v_state:=public.veldryn_game_state_add_stackable_v1(v_state,'raw_gem:'||v_family||':g3',1,v_now_ms);$anchor$;
  v_new:=$replacement$   v_state:=public.veldryn_game_state_add_stackable_v1(v_state,case when v_reward_version=2 then public.native_gem_reward_raw_id_v2(v_family,3) else 'raw_gem:'||v_family||':g3' end,1,v_now_ms);$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$   v_recipe_id:='recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','');$anchor$;
  v_new:=$replacement$   v_recipe_id:=case when v_reward_version=2 then 'recipe_gem_v2_'||public.native_gem_reward_family_v2(v_recipe_family) else 'recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','') end;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$   if exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) then$anchor$;
  v_new:=$replacement$   if (case when v_reward_version=2 then (public.native_gem_reward_recipe_v2(v_recipe_family,v_knowledge)->>'duplicateRecipeDust')::integer=25 else exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) end) then$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$anchor$    v_choices:=v_choices[1:3];$anchor$;
  v_new:=$replacement$    v_choices:=case when v_reward_version=2 then public.native_gem_cache_choices_v2(v_choices) else v_choices[1:3] end;$replacement$;
  if (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old)<>1 then raise exception 'native gem cutover anchor mismatch: public.settle_coop_gem_reward_v1()'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;
end
$native_cutover$;
-- Existing ACLs are retained by CREATE OR REPLACE; explicitly reassert them.
revoke all on function public.settle_regional_gem_source_server_v1(uuid,text,text),public.settle_coop_gem_reward_v1() from public,anon,authenticated;
grant execute on function public.settle_regional_gem_source_server_v1(uuid,text,text),public.settle_coop_gem_reward_v1() to service_role;
commit;
