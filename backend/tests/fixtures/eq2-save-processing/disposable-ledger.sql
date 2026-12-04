-- DISPOSABLE TEST ONLY. No production table or role changes.
begin;
create schema eq2_save_qa;
revoke all on schema eq2_save_qa from public;
create table eq2_save_qa.accounts(id text primary key);
create table eq2_save_qa.characters(id text primary key,account_id text not null references eq2_save_qa.accounts(id),unique(id,account_id));
create table eq2_save_qa.saves(account_id text primary key references eq2_save_qa.accounts(id),character_id text not null,revision bigint not null check(revision between 0 and 9007199254740991),state jsonb not null check(jsonb_typeof(state)='object'),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.wallets(character_id text primary key references eq2_save_qa.characters(id),gold bigint not null check(gold between 0 and 9007199254740991),smithing_xp bigint not null check(smithing_xp between 0 and 9007199254740991),tailoring_xp bigint not null check(tailoring_xp between 0 and 9007199254740991),overall_xp bigint not null check(overall_xp between 0 and 9007199254740991));
create table eq2_save_qa.jobs(account_id text not null,character_id text not null,request_id text not null,job jsonb not null check(jsonb_typeof(job)='object'),terminal jsonb check(terminal is null or jsonb_typeof(terminal)='object'),primary key(account_id,request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create unique index eq2_save_qa_one_active_job on eq2_save_qa.jobs(character_id) where terminal is null;
alter table eq2_save_qa.wallets add column mining_xp bigint not null default 0 check(mining_xp between 0 and 9007199254740991),add column woodcutting_xp bigint not null default 0 check(woodcutting_xp between 0 and 9007199254740991),add column herbalism_xp bigint not null default 0 check(herbalism_xp between 0 and 9007199254740991);
alter table eq2_save_qa.wallets add column alchemy_xp bigint not null default 0 check(alchemy_xp between 0 and 9007199254740991);
create table eq2_save_qa.gather_access(character_id text not null references eq2_save_qa.characters(id),node_id text not null,safe_route_verified boolean not null,primary key(character_id,node_id));
create table eq2_save_qa.gather_runs(account_id text not null,character_id text not null,activity_id text not null,start_revision bigint not null check(start_revision>=0),run jsonb not null check(jsonb_typeof(run)='object'),status text not null check(status in ('active','stopped')),primary key(account_id,activity_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create unique index eq2_save_qa_one_active_gather on eq2_save_qa.gather_runs(character_id) where status='active';
create table eq2_save_qa.gather_receipts(account_id text not null,activity_id text not null,run_revision bigint not null check(run_revision>=0),receipt jsonb not null check(jsonb_typeof(receipt)='object'),primary key(account_id,activity_id,run_revision),foreign key(account_id,activity_id) references eq2_save_qa.gather_runs(account_id,activity_id));
alter table eq2_save_qa.gather_access enable row level security;
alter table eq2_save_qa.gather_runs enable row level security;
alter table eq2_save_qa.gather_receipts enable row level security;
alter table eq2_save_qa.accounts enable row level security;
alter table eq2_save_qa.characters enable row level security;
alter table eq2_save_qa.saves enable row level security;
alter table eq2_save_qa.wallets enable row level security;
alter table eq2_save_qa.jobs enable row level security;
alter table eq2_save_qa.accounts add column queue_capacity integer not null default 2 check(queue_capacity in (2,3));
create table eq2_save_qa.activity_queues(character_id text primary key references eq2_save_qa.characters(id),state jsonb not null check(jsonb_typeof(state)='object'));
create table eq2_save_qa.activity_queue_entries(character_id text not null references eq2_save_qa.characters(id),entry_id text not null,expected_revision bigint not null check(expected_revision>=0),entry jsonb not null,primary key(character_id,entry_id));
create table eq2_save_qa.activity_queue_receipts(character_id text not null references eq2_save_qa.characters(id),request_id text not null,expected_revision bigint not null check(expected_revision>=0),receipt jsonb not null,primary key(character_id,request_id));
alter table eq2_save_qa.activity_queues enable row level security;
alter table eq2_save_qa.activity_queue_entries enable row level security;
alter table eq2_save_qa.activity_queue_receipts add column operation text not null default 'advance' check(operation in ('advance','edit')),add column fingerprint text,add check((operation='advance' and fingerprint is null) or (operation='edit' and fingerprint is not null));
alter table eq2_save_qa.activity_queue_receipts enable row level security;
-- QA-only source proof; production must verify authenticated grant and custody.
create table eq2_save_qa.gather_tool_proofs(character_id text not null references eq2_save_qa.characters(id),skill text not null check(skill in ('mining','woodcutting','fishing')),tier integer not null check(tier between 1 and 4),item_id text not null,copy_id text,source_roll jsonb,primary key(character_id,skill,tier),check((copy_id is null and source_roll is null) or (copy_id is not null and jsonb_typeof(source_roll)='object')));
create unique index eq2_save_qa_unique_tool_proof on eq2_save_qa.gather_tool_proofs(copy_id) where copy_id is not null;
alter table eq2_save_qa.gather_tool_proofs enable row level security;
-- Explicit disposable source registration; never use a client-supplied rare ID.
create table eq2_save_qa.gather_rare_sources(node_id text primary key,item_id text not null,catalogue_blob text not null check(length(catalogue_blob)=40));
alter table eq2_save_qa.gather_rare_sources enable row level security;
-- Explicit QA registration and blueprint evidence, not spendable balances.
create table eq2_save_qa.assembly_materials(id text primary key);
create table eq2_save_qa.assembly_blueprints(account_id text not null references eq2_save_qa.accounts(id),blueprint_id text not null,source_receipt_id text not null,revoked boolean not null default false,primary key(account_id,blueprint_id));
create table eq2_save_qa.assembly_jobs(account_id text not null,character_id text not null,request_id text not null,job_text text not null,job_digest text not null check(length(job_digest)=64),status text not null check(status in ('reserved','completed','cancelled')),result_text text,claim_revision bigint,candidate_id text unique,cancel_text text,delivery_text text,primary key(account_id,request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id),check((status='reserved' and result_text is null and claim_revision is null and candidate_id is null and cancel_text is null and delivery_text is null) or (status='completed' and result_text is not null and claim_revision is not null and candidate_id is not null and cancel_text is null and delivery_text is not null) or (status='cancelled' and result_text is null and claim_revision is null and candidate_id is null and cancel_text is not null and delivery_text is null)));
create unique index eq2_save_qa_one_active_assembly on eq2_save_qa.assembly_jobs(character_id) where status='reserved';
alter table eq2_save_qa.assembly_materials enable row level security;
alter table eq2_save_qa.assembly_blueprints enable row level security;
alter table eq2_save_qa.assembly_jobs enable row level security;
-- Transaction-local material provenance; no separate spendable balance.
create table eq2_save_qa.combat_material_sources(grant_source_id text primary key,account_id text not null,character_id text not null,encounter_id text not null,material_id text not null references eq2_save_qa.assembly_materials(id),quantity bigint not null check(quantity between 1 and 9007199254740991),save_revision bigint not null check(save_revision between 1 and 9007199254740991),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
alter table eq2_save_qa.combat_material_sources enable row level security;
-- Blueprint custody. The source writer is simulated by fixture inserts;
-- only committed, awarded source rows are eligible, never client flags.
create table eq2_save_qa.blueprint_source_proofs(source_id text primary key,account_id text not null,character_id text not null,source_kind text not null check(source_kind in ('dungeon_chest','world_boss_chest','exploration','gathering','exploration_elite')),source_target text not null,recipe_id text not null,blueprint_id text not null,catalogue_digest text not null check(length(catalogue_digest)=64),committed boolean not null,awarded boolean not null,foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.blueprint_copies(copy_id text primary key,source_id text not null unique references eq2_save_qa.blueprint_source_proofs(source_id),account_id text not null references eq2_save_qa.accounts(id),blueprint_id text not null,learned_by_character_id text,learn_request_id text,foreign key(learned_by_character_id,account_id) references eq2_save_qa.characters(id,account_id),unique(account_id,learn_request_id),check((learned_by_character_id is null)=(learn_request_id is null)));
alter table eq2_save_qa.assembly_blueprints add column learned_copy_id text unique references eq2_save_qa.blueprint_copies(copy_id);
alter table eq2_save_qa.blueprint_source_proofs enable row level security;
alter table eq2_save_qa.blueprint_copies enable row level security;
-- QA-only exact copy delivery, no legacy expiring Overflow.
create table eq2_save_qa.equipment_copies(candidate_id text primary key,account_id text not null,character_id text not null,assembly_request_id text not null,item_id text not null,exact_text text not null,exact_digest text not null check(length(exact_digest)=64),location text not null check(location in ('deferred','inventory','equipment_pouch','equipped')),unique(account_id,assembly_request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id),foreign key(account_id,assembly_request_id) references eq2_save_qa.assembly_jobs(account_id,request_id));
create table eq2_save_qa.equipment_delivery_receipts(account_id text not null references eq2_save_qa.accounts(id),request_id text not null,candidate_id text not null references eq2_save_qa.equipment_copies(candidate_id),character_id text not null,expected_revision bigint not null,receipt_text text not null,primary key(account_id,request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
alter table eq2_save_qa.equipment_copies enable row level security;
alter table eq2_save_qa.equipment_delivery_receipts enable row level security;
-- QA-only slot movement; immutable receipts, no live route.
create table eq2_save_qa.equipment_move_receipts(account_id text not null references eq2_save_qa.accounts(id),request_id text not null,character_id text not null,fingerprint text not null,receipt_text text not null,primary key(account_id,request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
alter table eq2_save_qa.equipment_move_receipts enable row level security;
revoke all on all tables in schema eq2_save_qa from public;
commit;

-- Synthetic completed-source decisions for the Scouting/elite bridge only.
-- No live roll issuer or deployment. One immutable completion identity per award decision.
create table eq2_save_qa.scouting_blueprint_completions(completion_id text primary key,account_id text not null,character_id text not null,source_kind text not null check(source_kind in ('exploration','exploration_elite')),source_target text not null,status text not null check(status in ('pending','settled')),recipe_id text,catalogue_digest text not null check(length(catalogue_digest)=64),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
alter table eq2_save_qa.scouting_blueprint_completions enable row level security;
revoke all on eq2_save_qa.scouting_blueprint_completions from public;

-- Completion and no-award decisions become immutable after settlement.
create function eq2_save_qa.guard_scouting_blueprint_completion() returns trigger language plpgsql set search_path=pg_catalog,eq2_save_qa as $$
begin
 if old.status='settled' then raise exception 'settled_scouting_completion_immutable'; end if;
 if tg_op='DELETE' then return old; end if;
 if (old.completion_id,old.account_id,old.character_id,old.source_kind,old.source_target,old.catalogue_digest) is distinct from (new.completion_id,new.account_id,new.character_id,new.source_kind,new.source_target,new.catalogue_digest) then raise exception 'scouting_completion_identity_immutable'; end if;
 return new;
end $$;
create trigger immutable_scouting_blueprint_completion before update or delete on eq2_save_qa.scouting_blueprint_completions for each row execute function eq2_save_qa.guard_scouting_blueprint_completion();

-- Disposable switch preparation replay ledger. No roster mutation.
create table eq2_save_qa.switch_prepare_receipts(account_id text not null references eq2_save_qa.accounts(id),request_id text not null,fingerprint text not null,receipt jsonb not null check(jsonb_typeof(receipt)='object'),primary key(account_id,request_id));
alter table eq2_save_qa.switch_prepare_receipts enable row level security;
revoke all on eq2_save_qa.switch_prepare_receipts from public;

-- Scouting discovery rehearsal using the same account lock as blueprint custody.
-- Fixture-only settled survey evidence; no public writer or production DDL.
create table eq2_save_qa.scouting_elite_survey_proofs(completion_id text primary key,account_id text not null,character_id text not null,survey jsonb not null,key_digest text not null check(length(key_digest)=64),unique(completion_id,account_id,character_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.scouting_elite_decisions(completion_id text primary key,account_id text not null,character_id text not null,outcome jsonb not null check(jsonb_typeof(outcome)='object' and outcome ? 'decision'),foreign key(completion_id,account_id,character_id) references eq2_save_qa.scouting_elite_survey_proofs(completion_id,account_id,character_id));
alter table eq2_save_qa.scouting_elite_survey_proofs enable row level security;
alter table eq2_save_qa.scouting_elite_decisions enable row level security;
revoke all on eq2_save_qa.scouting_elite_survey_proofs,eq2_save_qa.scouting_elite_decisions from public;
create function eq2_save_qa.guard_scouting_elite_immutable() returns trigger language plpgsql set search_path=pg_catalog,eq2_save_qa as $$
begin raise exception 'scouting_elite_evidence_immutable'; end $$;
create trigger immutable_scouting_elite_survey before update or delete on eq2_save_qa.scouting_elite_survey_proofs for each row execute function eq2_save_qa.guard_scouting_elite_immutable();
create trigger immutable_scouting_elite_decision before update or delete on eq2_save_qa.scouting_elite_decisions for each row execute function eq2_save_qa.guard_scouting_elite_immutable();

-- Disposable atomic roster switch receipts; never a production migration.
create table eq2_save_qa.switch_execute_receipts(account_id text not null references eq2_save_qa.accounts(id),request_id text not null,fingerprint text not null,receipt jsonb not null check(jsonb_typeof(receipt)='object'),primary key(account_id,request_id));
alter table eq2_save_qa.switch_execute_receipts enable row level security;
revoke all on eq2_save_qa.switch_execute_receipts from public;

-- Disposable external-lane ownership; completion evidence is synthetic QA only.
create table eq2_save_qa.external_activity_leases(activity_id text primary key,account_id text not null,character_id text not null,lane text not null check(lane in ('combat','faith','exploration')),status text not null check(status in ('active','closed')),source_revision bigint not null check(source_revision>=0),start_revision bigint not null check(start_revision=source_revision+1),started_at_ms bigint not null check(started_at_ms>=0),completion_id text unique,close_revision bigint,unique(activity_id,account_id,character_id,lane),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id),check((status='active' and completion_id is null and close_revision is null) or (status='closed' and completion_id is not null and close_revision>start_revision)));
create unique index eq2_save_qa_one_external_lane on eq2_save_qa.external_activity_leases(account_id) where status='active';
create table eq2_save_qa.external_activity_completions(completion_id text primary key,activity_id text not null unique,account_id text not null,character_id text not null,lane text not null,completed_at_ms bigint not null check(completed_at_ms>=0),outcome text not null check(outcome in ('completed','cancelled')),unique(completion_id,activity_id),foreign key(activity_id,account_id,character_id,lane) references eq2_save_qa.external_activity_leases(activity_id,account_id,character_id,lane));
alter table eq2_save_qa.external_activity_leases add foreign key(completion_id,activity_id) references eq2_save_qa.external_activity_completions(completion_id,activity_id);
create function eq2_save_qa.guard_external_completion() returns trigger language plpgsql set search_path=pg_catalog,eq2_save_qa as $$begin raise exception 'external_completion_immutable'; end$$;
create trigger immutable_external_completion before update or delete on eq2_save_qa.external_activity_completions for each row execute function eq2_save_qa.guard_external_completion();
alter table eq2_save_qa.external_activity_leases enable row level security;
alter table eq2_save_qa.external_activity_completions enable row level security;
revoke all on eq2_save_qa.external_activity_leases,eq2_save_qa.external_activity_completions from public;

-- Disposable one-time special scouting settlement. Reservation authority is synthetic.
create table eq2_save_qa.special_scout_reservations(completion_id text primary key,account_id text not null,character_id text not null,mission_id text not null,landmark_id text not null,ends_at_ms bigint not null check(ends_at_ms>=0),paid boolean not null,materials jsonb not null check(jsonb_typeof(materials)='array'),policy text not null,unique(account_id,mission_id),unique(completion_id,account_id,character_id,mission_id,landmark_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.special_scout_receipts(completion_id text primary key,account_id text not null,character_id text not null,mission_id text not null,landmark_id text not null,receipt jsonb not null check(jsonb_typeof(receipt)='object'),unique(account_id,landmark_id),foreign key(completion_id,account_id,character_id,mission_id,landmark_id) references eq2_save_qa.special_scout_reservations(completion_id,account_id,character_id,mission_id,landmark_id));
alter table eq2_save_qa.special_scout_reservations enable row level security;
alter table eq2_save_qa.special_scout_receipts enable row level security;
revoke all on eq2_save_qa.special_scout_reservations,eq2_save_qa.special_scout_receipts from public;
create trigger immutable_special_scout_reservation before update or delete on eq2_save_qa.special_scout_reservations for each row execute function eq2_save_qa.guard_scouting_elite_immutable();
create trigger immutable_special_scout_receipt before update or delete on eq2_save_qa.special_scout_receipts for each row execute function eq2_save_qa.guard_scouting_elite_immutable();

-- Disposable exact combat snapshot binding; no production relation.
create table eq2_save_qa.combat_activity_bindings(activity_id text primary key references eq2_save_qa.external_activity_leases(activity_id),account_id text not null,character_id text not null,snapshot_digest text not null check(length(snapshot_digest)=64),source_revision bigint not null check(source_revision>=0),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create trigger immutable_combat_activity_binding before update or delete on eq2_save_qa.combat_activity_bindings for each row execute function eq2_save_qa.guard_external_completion();
alter table eq2_save_qa.combat_activity_bindings enable row level security;
revoke all on eq2_save_qa.combat_activity_bindings from public;

-- Special mission dispatch QA: trusted fixture facts, not production companion authority.
create table eq2_save_qa.special_scout_access(account_id text not null,character_id text not null,exploration_level integer not null check(exploration_level between 1 and 100),camp_level integer not null check(camp_level between 1 and 3),discovered_routes jsonb not null check(jsonb_typeof(discovered_routes)='array'),primary key(account_id,character_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.special_scout_companions(account_id text not null references eq2_save_qa.accounts(id),companion_id text not null,blocked boolean not null default false,level integer not null default 1 check(level between 1 and 100),bond_level integer not null default 1 check(bond_level between 0 and 100),primary key(account_id,companion_id));
alter table eq2_save_qa.special_scout_reservations add unique(completion_id,account_id);
create table eq2_save_qa.special_scout_companion_leases(account_id text not null,companion_id text not null,completion_id text not null,primary key(account_id,companion_id),foreign key(account_id,companion_id) references eq2_save_qa.special_scout_companions(account_id,companion_id),foreign key(completion_id,account_id) references eq2_save_qa.special_scout_reservations(completion_id,account_id));
create table eq2_save_qa.special_scout_dispatches(account_id text not null,completion_id text not null,fingerprint text not null,receipt jsonb not null check(jsonb_typeof(receipt)='object'),primary key(account_id,completion_id),foreign key(completion_id,account_id) references eq2_save_qa.special_scout_reservations(completion_id,account_id));
alter table eq2_save_qa.special_scout_access enable row level security;
alter table eq2_save_qa.special_scout_companions enable row level security;
alter table eq2_save_qa.special_scout_companion_leases enable row level security;
alter table eq2_save_qa.special_scout_dispatches enable row level security;
revoke all on eq2_save_qa.special_scout_access,eq2_save_qa.special_scout_companions,eq2_save_qa.special_scout_companion_leases,eq2_save_qa.special_scout_dispatches from public;
create trigger immutable_special_scout_dispatch before update or delete on eq2_save_qa.special_scout_dispatches for each row execute function eq2_save_qa.guard_scouting_elite_immutable();

-- Account-wide cosmetic milestone receipt. No live title entitlement.
create table eq2_save_qa.special_scout_titles(account_id text not null,milestone_id text not null,character_id text not null,receipt jsonb not null check(jsonb_typeof(receipt)='object'),primary key(account_id,milestone_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
alter table eq2_save_qa.special_scout_titles enable row level security;
revoke all on eq2_save_qa.special_scout_titles from public;
create trigger immutable_special_scout_title before update or delete on eq2_save_qa.special_scout_titles for each row execute function eq2_save_qa.guard_scouting_elite_immutable();

-- Disposable Faith escrow, coupled to the shared external activity lease.
create table eq2_save_qa.faith_activity_jobs(activity_id text primary key references eq2_save_qa.external_activity_leases(activity_id),job jsonb not null check(jsonb_typeof(job)='object'),receipt jsonb check(receipt is null or jsonb_typeof(receipt)='object'));
alter table eq2_save_qa.faith_activity_jobs enable row level security;
revoke all on eq2_save_qa.faith_activity_jobs from public;

-- Disposable common companion custody port for other lane owners.
create table eq2_save_qa.scout_external_custody(account_id text not null,source_id text not null,character_id text not null,lane text not null check(lane in ('legacy','ordinary_camp','training','trial','equipped')),companion_ids jsonb not null check(jsonb_typeof(companion_ids)='array' and jsonb_array_length(companion_ids) between 1 and 3),ends_at_ms bigint check(ends_at_ms>=0),status text not null check(status in ('active','released')),primary key(account_id,source_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id),check(lane not in ('legacy','ordinary_camp','training') or ends_at_ms is not null));
alter table eq2_save_qa.scout_external_custody enable row level security;
revoke all on eq2_save_qa.scout_external_custody from public;
create function eq2_save_qa.guard_scout_external_custody() returns trigger language plpgsql set search_path=pg_catalog,eq2_save_qa as $$
begin
 if tg_op='DELETE' then raise exception 'custody_immutable'; end if;
 if old.status<>'active' or new.status<>'released' or (old.account_id,old.source_id,old.character_id,old.lane,old.companion_ids,old.ends_at_ms) is distinct from (new.account_id,new.source_id,new.character_id,new.lane,new.companion_ids,new.ends_at_ms) then raise exception 'custody_immutable'; end if;
 return new;
end $$;
create trigger immutable_scout_external_custody before update or delete on eq2_save_qa.scout_external_custody for each row execute function eq2_save_qa.guard_scout_external_custody();

-- Immutable, synthetic upstream rewarded-survey / elite-victory proof.
create table eq2_save_qa.scouting_blueprint_roll_proofs(completion_id text primary key,account_id text not null,character_id text not null,source_kind text not null check(source_kind in ('exploration','exploration_elite')),source_target text not null,committed boolean not null,eligible boolean not null,policy text not null,catalogue_digest text not null check(length(catalogue_digest)=64),key_digest text not null check(length(key_digest)=64),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.scouting_blueprint_roll_settlements(completion_id text primary key references eq2_save_qa.scouting_blueprint_roll_proofs(completion_id),foreign key(completion_id) references eq2_save_qa.scouting_blueprint_completions(completion_id));
alter table eq2_save_qa.scouting_blueprint_roll_proofs enable row level security;
alter table eq2_save_qa.scouting_blueprint_roll_settlements enable row level security;
revoke all on eq2_save_qa.scouting_blueprint_roll_proofs,eq2_save_qa.scouting_blueprint_roll_settlements from public;
create trigger immutable_scout_blueprint_roll_proof before update or delete on eq2_save_qa.scouting_blueprint_roll_proofs for each row execute function eq2_save_qa.guard_scouting_elite_immutable();
create trigger immutable_scout_blueprint_roll_settlement before update or delete on eq2_save_qa.scouting_blueprint_roll_settlements for each row execute function eq2_save_qa.guard_scouting_elite_immutable();
