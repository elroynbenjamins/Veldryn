-- DISPOSABLE QA ONLY. Never apply as a production migration.
begin;
create schema eq2_blueprint_qa;
revoke all on schema eq2_blueprint_qa from public;
create table eq2_blueprint_qa.catalogue (
 id text primary key check(id ~ '^EQ2_BP_[A-Z0-9_]+$'),
 tier integer not null check(tier between 2 and 5),
 kind text not null check(kind in ('individual','master'))
);
create table eq2_blueprint_qa.awards (
 source_id text primary key check(source_id ~ '^[A-Za-z0-9:_-]{1,120}
 account_id text not null,
 character_id text not null,
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id),
 unique(source_id,account_id,blueprint_id)
);
-- Retain consumed copy identities forever. Market escrow is custody only,
-- not a working listing, transfer or sale service.
create table eq2_blueprint_qa.copies (
 id text primary key,
 source_id text not null unique references eq2_blueprint_qa.awards(source_id),
 account_id text not null references eq2_starter_qa.accounts(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 location text not null check(location in ('inventory','escrow','learned')),
 unique(id,account_id,blueprint_id),
 foreign key(source_id,account_id,blueprint_id) references eq2_blueprint_qa.awards(source_id,account_id,blueprint_id)
);
create table eq2_blueprint_qa.knowledge (
 account_id text not null references eq2_starter_qa.accounts(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 learned_copy_id text not null unique,
 learned_at_ms bigint not null check(learned_at_ms>=0),
 primary key(account_id,blueprint_id),
 foreign key(learned_copy_id,account_id,blueprint_id) references eq2_blueprint_qa.copies(id,account_id,blueprint_id)
);
-- Exact candidate recipe identities. The actual craft start transaction
-- must combine this gate with profession, inventory and accepted terms.
create table eq2_blueprint_qa.recipe_gates (
 recipe_id text primary key,
 piece_id text not null unique,
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id)
);
create function eq2_blueprint_qa.has_recipe_knowledge(p_account text,p_character text,p_recipe text)
returns boolean language sql stable security invoker set search_path=pg_catalog as $
 select exists(
  select 1 from eq2_starter_qa.characters c
  join eq2_starter_qa.accounts a on a.id=c.account_id
  join eq2_blueprint_qa.knowledge k on k.account_id=a.id
  join eq2_blueprint_qa.recipe_gates g on g.blueprint_id=k.blueprint_id
  where a.id=p_account and c.id=p_character and a.activated_at_ms is not null and g.recipe_id=p_recipe
 );
$;
create table eq2_blueprint_qa.learn_receipts (
 account_id text not null,
 command_id text not null,
 character_id text not null,
 copy_id text not null references eq2_blueprint_qa.copies(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 outcome text not null check(outcome in ('learned','already_known')),
 primary key(account_id,command_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
-- Only the isolated fixture service may call this. No SECURITY DEFINER,
-- JWT claims, runtime grants or client-visible RPC. Reuse shared account
-- lock order so multiple characters cannot learn simultaneously.
create function eq2_blueprint_qa.learn(p_account text,p_character text,p_copy text,p_command text,p_now bigint)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
 activated bigint;
 prior eq2_blueprint_qa.learn_receipts%rowtype;
 owned eq2_blueprint_qa.copies%rowtype;
 result text;
begin
 if p_account is null or p_character is null or p_copy is null or p_command is null or p_now is null
 or p_account !~ '^[A-Za-z0-9:_-]{1,128}$' or p_character !~ '^[A-Za-z0-9:_-]{1,128}$'
 or p_copy !~ '^[A-Za-z0-9:_-]{1,128}$' or p_command !~ '^[A-Za-z0-9:_-]{1,128}$'
 or p_now<0 or p_now>9007199254740991 then raise exception 'invalid_request'; end if;
 select a.activated_at_ms into activated from eq2_starter_qa.accounts a
 join eq2_starter_qa.characters c on c.account_id=a.id
 where a.id=p_account and c.id=p_character for update of a,c;
 if not found then raise exception 'foreign_character'; end if;
 if activated is null or p_now<=activated then raise exception 'not_activated'; end if;
 select * into prior from eq2_blueprint_qa.learn_receipts where account_id=p_account and command_id=p_command;
 if found then
  if prior.copy_id<>p_copy or prior.character_id<>p_character then raise exception 'command_collision'; end if;
  return jsonb_build_object('blueprintId',prior.blueprint_id,'outcome',prior.outcome,'replayed',true);
 end if;
 select * into owned from eq2_blueprint_qa.copies where id=p_copy and account_id=p_account for update;
 if not found or owned.location<>'inventory' then raise exception 'copy_unavailable'; end if;
 if exists(select 1 from eq2_blueprint_qa.knowledge where account_id=p_account and blueprint_id=owned.blueprint_id) then
  result:='already_known';
 else
  insert into eq2_blueprint_qa.knowledge values(p_account,owned.blueprint_id,p_copy,p_now);
  update eq2_blueprint_qa.copies set location='learned' where id=p_copy and location='inventory';
  if not found then raise exception 'consume_conflict'; end if;
  result:='learned';
 end if;
 insert into eq2_blueprint_qa.learn_receipts values(p_account,p_command,p_character,p_copy,owned.blueprint_id,result);
 return jsonb_build_object('blueprintId',owned.blueprint_id,'outcome',result,'replayed',false);
end;
$$;
-- Trusted QA award receipt is pre-inserted by the fixture, not by the player.
-- This demonstrates one copy per source receipt, NOT source attestation.
create function eq2_blueprint_qa.claim_award(p_account text,p_character text,p_source text)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare a eq2_blueprint_qa.awards%rowtype; existing eq2_blueprint_qa.copies%rowtype; copy_id text;
begin
 perform 1 from eq2_starter_qa.accounts x join eq2_starter_qa.characters c on c.account_id=x.id
 where x.id=p_account and c.id=p_character and x.activated_at_ms is not null for update of x,c;
 if not found then raise exception 'foreign_or_inactive_character'; end if;
 select * into a from eq2_blueprint_qa.awards where source_id=p_source and account_id=p_account and character_id=p_character for update;
 if not found then raise exception 'source_unavailable'; end if;
 select * into existing from eq2_blueprint_qa.copies where source_id=p_source;
 if found then return existing.id; end if;
 copy_id:='bp:'||p_source;
 insert into eq2_blueprint_qa.copies values(copy_id,p_source,a.account_id,a.blueprint_id,'inventory');
 return copy_id;
end;
$$;
alter table eq2_blueprint_qa.catalogue enable row level security;
alter table eq2_blueprint_qa.awards enable row level security;
alter table eq2_blueprint_qa.copies enable row level security;
alter table eq2_blueprint_qa.knowledge enable row level security;
alter table eq2_blueprint_qa.learn_receipts enable row level security;
alter table eq2_blueprint_qa.recipe_gates enable row level security;
revoke all on all tables in schema eq2_blueprint_qa from public;
revoke all on all functions in schema eq2_blueprint_qa from public;
commit;
),
 account_id text not null,
 character_id text not null,
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
-- Retain consumed copy identities forever. Market escrow is custody only,
-- not a working listing, transfer or sale service.
create table eq2_blueprint_qa.copies (
 id text primary key,
 source_id text not null unique references eq2_blueprint_qa.awards(source_id),
 account_id text not null references eq2_starter_qa.accounts(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 location text not null check(location in ('inventory','escrow','learned')),
 unique(id,blueprint_id)
);
create table eq2_blueprint_qa.knowledge (
 account_id text not null references eq2_starter_qa.accounts(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 learned_copy_id text not null unique,
 learned_at_ms bigint not null check(learned_at_ms>=0),
 primary key(account_id,blueprint_id),
 foreign key(learned_copy_id,blueprint_id) references eq2_blueprint_qa.copies(id,blueprint_id)
);
create table eq2_blueprint_qa.learn_receipts (
 account_id text not null,
 command_id text not null,
 character_id text not null,
 copy_id text not null references eq2_blueprint_qa.copies(id),
 blueprint_id text not null references eq2_blueprint_qa.catalogue(id),
 outcome text not null check(outcome in ('learned','already_known')),
 primary key(account_id,command_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
-- Only the isolated fixture service may call this. No SECURITY DEFINER,
-- JWT claims, runtime grants or client-visible RPC. Reuse shared account
-- lock order so multiple characters cannot learn simultaneously.
create function eq2_blueprint_qa.learn(p_account text,p_character text,p_copy text,p_command text,p_now bigint)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
 activated bigint;
 prior eq2_blueprint_qa.learn_receipts%rowtype;
 owned eq2_blueprint_qa.copies%rowtype;
 result text;
begin
 if p_account is null or p_character is null or p_copy is null or p_command is null or p_now is null
 or p_account !~ '^[A-Za-z0-9:_-]{1,128}$' or p_character !~ '^[A-Za-z0-9:_-]{1,128}$'
 or p_copy !~ '^[A-Za-z0-9:_-]{1,128}$' or p_command !~ '^[A-Za-z0-9:_-]{1,128}$'
 or p_now<0 or p_now>9007199254740991 then raise exception 'invalid_request'; end if;
 select a.activated_at_ms into activated from eq2_starter_qa.accounts a
 join eq2_starter_qa.characters c on c.account_id=a.id
 where a.id=p_account and c.id=p_character for update of a,c;
 if not found then raise exception 'foreign_character'; end if;
 if activated is null or p_now<=activated then raise exception 'not_activated'; end if;
 select * into prior from eq2_blueprint_qa.learn_receipts where account_id=p_account and command_id=p_command;
 if found then
  if prior.copy_id<>p_copy or prior.character_id<>p_character then raise exception 'command_collision'; end if;
  return jsonb_build_object('blueprintId',prior.blueprint_id,'outcome',prior.outcome,'replayed',true);
 end if;
 select * into owned from eq2_blueprint_qa.copies where id=p_copy and account_id=p_account for update;
 if not found or owned.location<>'inventory' then raise exception 'copy_unavailable'; end if;
 if exists(select 1 from eq2_blueprint_qa.knowledge where account_id=p_account and blueprint_id=owned.blueprint_id) then
  result:='already_known';
 else
  insert into eq2_blueprint_qa.knowledge values(p_account,owned.blueprint_id,p_copy,p_now);
  update eq2_blueprint_qa.copies set location='learned' where id=p_copy and location='inventory';
  if not found then raise exception 'consume_conflict'; end if;
  result:='learned';
 end if;
 insert into eq2_blueprint_qa.learn_receipts values(p_account,p_command,p_character,p_copy,owned.blueprint_id,result);
 return jsonb_build_object('blueprintId',owned.blueprint_id,'outcome',result,'replayed',false);
end;
$$;
-- Trusted QA award receipt is pre-inserted by the fixture, not by the player.
-- This demonstrates one copy per source receipt, NOT source attestation.
create function eq2_blueprint_qa.claim_award(p_account text,p_character text,p_source text)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare a eq2_blueprint_qa.awards%rowtype; existing eq2_blueprint_qa.copies%rowtype; copy_id text;
begin
 perform 1 from eq2_starter_qa.accounts x join eq2_starter_qa.characters c on c.account_id=x.id
 where x.id=p_account and c.id=p_character and x.activated_at_ms is not null for update of x,c;
 if not found then raise exception 'foreign_or_inactive_character'; end if;
 select * into a from eq2_blueprint_qa.awards where source_id=p_source and account_id=p_account and character_id=p_character for update;
 if not found then raise exception 'source_unavailable'; end if;
 select * into existing from eq2_blueprint_qa.copies where source_id=p_source;
 if found then return existing.id; end if;
 copy_id:='bp:'||p_source;
 insert into eq2_blueprint_qa.copies values(copy_id,p_source,a.account_id,a.blueprint_id,'inventory');
 return copy_id;
end;
$$;
alter table eq2_blueprint_qa.catalogue enable row level security;
alter table eq2_blueprint_qa.awards enable row level security;
alter table eq2_blueprint_qa.copies enable row level security;
alter table eq2_blueprint_qa.knowledge enable row level security;
alter table eq2_blueprint_qa.learn_receipts enable row level security;
revoke all on all tables in schema eq2_blueprint_qa from public;
revoke all on all functions in schema eq2_blueprint_qa from public;
commit;
