-- DISPOSABLE QA ONLY. Not a Supabase migration or production inventory.
begin;
create schema eq2_starter_qa;
revoke all on schema eq2_starter_qa from public;
create table eq2_starter_qa.materials (
 id text primary key check(id in ('EQ2_MOSS_RAT_PELT','EQ2_STARTER_SOFT_LEATHER','EQ2_DUNE_FIBRE','EQ2_DUNE_CLOTH','EQ2_SUNSCAR_HIDE','EQ2_SUNSCAR_LEATHER','MOSS_FIBER','EQ2_MOSS_CLOTH','EQ2_THORN_FIBRE','EQ2_THORN_CLOTH','EQ2_SOUL_FIBRE','EQ2_SOULWEAVE_CLOTH','EQ2_FROSTFLAX','EQ2_FROSTFLAX_WEAVE','EQ2_FROSTSALT','SUNSTONE_ORE','EQ2_GLASSBOUND_DUST','EQ2_GLASSBOUND_ALLOY_BAR','COPPER_ORE','GREENWOOD_LOG','COPPER_INGOT','ASTER_IRON_ORE','IRONWOOD_LOG','ASTER_IRON_INGOT','DUNEWOOD','SUNSTONE_INGOT','FROSTIRON','WHITEPINE_LOG','FROSTIRON_INGOT','WISP_DUST','EQ2_GREENWOOD_PLANK','EQ2_WISP_POLISH','WOLF_PELT','IRONWOOD_FANG','EQ2_IRONWOOD_PLANK','EQ2_WOLF_LEATHER','EQ2_IRONWOOD_FASTENING')),
 name text not null,
 kind text not null check(kind='stackable_material'),
 tier int not null check(tier between 1 and 5)
);
insert into eq2_starter_qa.materials values
 ('EQ2_MOSS_RAT_PELT','Moss Rat Pelt','stackable_material',1),
 ('EQ2_STARTER_SOFT_LEATHER','Starter Soft Leather','stackable_material',1),
 ('EQ2_DUNE_FIBRE','Dune Fibre','stackable_material',3),
 ('EQ2_DUNE_CLOTH','Dune Cloth','stackable_material',3),
 ('EQ2_SUNSCAR_HIDE','Sunscar Hide','stackable_material',3),
 ('EQ2_SUNSCAR_LEATHER','Sunscar Leather','stackable_material',3),
 ('MOSS_FIBER','Moss Fibre','stackable_material',1),
 ('EQ2_MOSS_CLOTH','Moss Cloth','stackable_material',1),
 ('EQ2_THORN_FIBRE','Thorn Fibre','stackable_material',2),
 ('EQ2_THORN_CLOTH','Thorn Cloth','stackable_material',2),
 ('EQ2_SOUL_FIBRE','Soul Fibre','stackable_material',4),
 ('EQ2_SOULWEAVE_CLOTH','Soulweave Cloth','stackable_material',4),
 ('EQ2_FROSTFLAX','Frostflax','stackable_material',5),
 ('EQ2_FROSTFLAX_WEAVE','Frostflax Weave','stackable_material',5),
 ('EQ2_FROSTSALT','Frostsalt','stackable_material',5),
 ('SUNSTONE_ORE','Sunstone Ore','stackable_material',3),
 ('EQ2_GLASSBOUND_DUST','Glassbound Dust','stackable_material',4),
 ('EQ2_GLASSBOUND_ALLOY_BAR','Glassbound Alloy Bar','stackable_material',4),
 ('COPPER_ORE','Copper Ore','stackable_material',1),
 ('GREENWOOD_LOG','Greenwood Log','stackable_material',1),
 ('COPPER_INGOT','Copper Ingot','stackable_material',1),
 ('ASTER_IRON_ORE','Aster-Iron Ore','stackable_material',2),
 ('IRONWOOD_LOG','Ironwood Log','stackable_material',2),
 ('ASTER_IRON_INGOT','Aster-Iron Ingot','stackable_material',2),
 ('DUNEWOOD','Dunewood','stackable_material',3),
 ('SUNSTONE_INGOT','Sunstone Ingot','stackable_material',3),
 ('FROSTIRON','Frostiron','stackable_material',5),
 ('WHITEPINE_LOG','Whitepine Log','stackable_material',5),
 ('FROSTIRON_INGOT','Frostiron Ingot','stackable_material',5),
 ('WISP_DUST','Wisp Dust','stackable_material',1),
 ('EQ2_GREENWOOD_PLANK','Greenwood Plank','stackable_material',1),
 ('EQ2_WISP_POLISH','Wisp Polish','stackable_material',1),
 ('WOLF_PELT','Wolf Pelt','stackable_material',2),
 ('IRONWOOD_FANG','Ironwood Fang','stackable_material',2),
 ('EQ2_IRONWOOD_PLANK','Ironwood Plank','stackable_material',2),
 ('EQ2_WOLF_LEATHER','Wolf Leather','stackable_material',2),
 ('EQ2_IRONWOOD_FASTENING','Ironwood Fastening','stackable_material',2);
create table eq2_starter_qa.accounts (
 id text primary key, activated_at_ms bigint check(activated_at_ms>=0)
);
create table eq2_starter_qa.characters (
 id text primary key, account_id text not null references eq2_starter_qa.accounts(id),
 unique(id,account_id)
);
create table eq2_starter_qa.completed_sources (
 kind text not null check(kind in ('combat_reward','processing_claim','gathering_claim')),
 id text not null, account_id text not null, character_id text not null,
 payload jsonb not null,
 primary key(kind,id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id),
 check(jsonb_typeof(payload)='object')
);
create table eq2_starter_qa.receipts (
 source_key text primary key, account_id text not null, character_id text not null,
 receipt jsonb not null check(jsonb_typeof(receipt)='object'),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
create table eq2_starter_qa.balances (
 character_id text not null references eq2_starter_qa.characters(id),
 material_id text not null references eq2_starter_qa.materials(id),
 quantity bigint not null check(quantity between 0 and 9007199254740991),
 primary key(character_id,material_id)
);
alter table eq2_starter_qa.materials enable row level security;
alter table eq2_starter_qa.accounts enable row level security;
alter table eq2_starter_qa.characters enable row level security;
alter table eq2_starter_qa.completed_sources enable row level security;
alter table eq2_starter_qa.receipts enable row level security;
alter table eq2_starter_qa.balances enable row level security;
-- A new versioned processing pilot. Historical starter receipts remain intact.
create table eq2_starter_qa.training_wallets (
 character_id text primary key references eq2_starter_qa.characters(id),
 gold bigint not null check(gold between 0 and 9007199254740991),
 smithing_xp bigint not null default 0 check(smithing_xp between 0 and 9007199254740991),
 tailoring_xp bigint not null check(tailoring_xp between 0 and 9007199254740991),
 herbalism_xp bigint not null default 0 check(herbalism_xp between 0 and 9007199254740991),
 mining_xp bigint not null default 0 check(mining_xp between 0 and 9007199254740991),
 woodcutting_xp bigint not null default 0 check(woodcutting_xp between 0 and 9007199254740991),
 alchemy_xp bigint not null default 0 check(alchemy_xp between 0 and 9007199254740991),
 overall_xp bigint not null default 0 check(overall_xp between 0 and 9007199254740991)
);
create table eq2_starter_qa.training_jobs (
 account_id text not null, character_id text not null, request_id text not null,
 job jsonb not null check(jsonb_typeof(job)='object'),
 status text not null check(status in ('reserved','completed','cancelled')),
 cancellation jsonb,
 check((status='cancelled' and cancellation is not null and jsonb_typeof(cancellation)='object') or (status<>'cancelled' and cancellation is null)),
 primary key(account_id,request_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
create unique index eq2_one_active_training_job on eq2_starter_qa.training_jobs(character_id) where status='reserved';
alter table eq2_starter_qa.training_wallets enable row level security;
alter table eq2_starter_qa.training_jobs enable row level security;
create table eq2_starter_qa.training_gather_access (
 character_id text not null references eq2_starter_qa.characters(id),
 node_id text not null, safe_route_verified boolean not null,
 primary key(character_id,node_id)
);
create table eq2_starter_qa.training_gather_runs (
 account_id text not null, character_id text not null, activity_id text not null,
 run jsonb not null check(jsonb_typeof(run)='object'),
 status text not null check(status in ('active','stopped')),
 primary key(account_id,activity_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
create unique index eq2_one_active_gather on eq2_starter_qa.training_gather_runs(character_id) where status='active';
create table eq2_starter_qa.training_gather_receipts (
 account_id text not null, activity_id text not null, revision bigint not null check(revision>=0),
 receipt jsonb not null check(jsonb_typeof(receipt)='object'),
 primary key(account_id,activity_id,revision),
 foreign key(account_id,activity_id) references eq2_starter_qa.training_gather_runs(account_id,activity_id)
);
alter table eq2_starter_qa.training_gather_access enable row level security;
alter table eq2_starter_qa.training_gather_runs enable row level security;
alter table eq2_starter_qa.training_gather_receipts enable row level security;
create table eq2_starter_qa.training_queues (
 character_id text primary key references eq2_starter_qa.characters(id),
 state jsonb not null check(jsonb_typeof(state)='object')
);
create table eq2_starter_qa.training_queue_entries (
 character_id text not null references eq2_starter_qa.characters(id),
 entry_id text not null, entry jsonb not null check(jsonb_typeof(entry)='object'),
 primary key(character_id,entry_id)
);
create table eq2_starter_qa.training_queue_receipts (
 character_id text not null references eq2_starter_qa.characters(id),
 request_id text not null, expected_revision bigint not null check(expected_revision>=0),
 receipt jsonb not null check(jsonb_typeof(receipt)='object'),
 primary key(character_id,request_id)
);
alter table eq2_starter_qa.training_queues enable row level security;
alter table eq2_starter_qa.training_queue_entries enable row level security;
alter table eq2_starter_qa.training_queue_receipts enable row level security;
-- Privileged fixture custody only; no client-writable tool stats.
create table eq2_starter_qa.training_tool_copies (
 copy_id text primary key, character_id text not null references eq2_starter_qa.characters(id),
 skill text not null check(skill in ('herbalism','mining','woodcutting')),
 copy jsonb not null check(jsonb_typeof(copy)='object'),
 check(copy->>'copyId'=copy_id)
);
alter table eq2_starter_qa.training_tool_copies enable row level security;
-- QA-only learned blueprint records; no issuer or client write policy.
create table eq2_starter_qa.core_learned_blueprints (
 account_id text not null references eq2_starter_qa.accounts(id),
 blueprint_id text not null check(blueprint_id in ('EQ2_BP_RARE_T5_CITADEL','EQ2_BP_RARE_T5_BLOODSTEEL','EQ2_BP_RARE_T5_SHARDRUNNER','EQ2_BP_RARE_T5_DAWNSPIRE')),
 source_receipt_id text not null unique, revoked boolean not null default false,
 primary key(account_id,blueprint_id)
);
create table eq2_starter_qa.core_assembly_jobs (
 account_id text not null, character_id text not null, request_id text not null,
 job_text text not null check(jsonb_typeof(job_text::jsonb)='object'),
 job_digest text not null check(job_digest ~ '^[a-f0-9]{64}
commit;
),
 status text not null check(status in ('reserved','completed')),
 result_text text check(result_text is null or jsonb_typeof(result_text::jsonb)='object'),
 check((status='completed')=(result_text is not null)),
 primary key(account_id,request_id),
 unique(account_id,character_id,request_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
create table eq2_starter_qa.core_assembly_results (
 account_id text not null, character_id text not null, request_id text not null,
 candidate_id text not null unique,
 result_text text not null check(jsonb_typeof(result_text::jsonb)='object'),
 primary key(account_id,request_id),
 foreign key(account_id,character_id,request_id) references eq2_starter_qa.core_assembly_jobs(account_id,character_id,request_id)
);
alter table eq2_starter_qa.core_learned_blueprints enable row level security;
alter table eq2_starter_qa.core_assembly_jobs enable row level security;
alter table eq2_starter_qa.core_assembly_results enable row level security;
revoke all on all tables in schema eq2_starter_qa from public;
commit;
