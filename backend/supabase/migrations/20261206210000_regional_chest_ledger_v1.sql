-- Regional Chest Ledger v1: earned/purchased weekly counters, inventory and opening receipts.
-- NOT APPLIED TO ANY DATABASE. Apply through CLI with --project-ref, staging first.
-- Feature stays disabled (REGIONAL_CHESTS_ENABLED = false) until migration verified.

-- Ledger: one row per account × region × UTC-week for earned and purchased counts.
create table if not exists private.regional_chest_ledger (
  account_id  uuid      not null references auth.users(id),
  region      text      not null check (region in ('Asterfall','Sunscar','Frostmarch')),
  week_key    text      not null check (week_key ~ '^\d{4}-\d{2}-\d{2}$'),
  earned      int       not null default 0 check (earned >= 0 and earned <= 3),
  purchased   int       not null default 0 check (purchased >= 0 and purchased <= 3),
  updated_at  timestamptz not null default now(),
  primary key (account_id, region, week_key)
);
alter table private.regional_chest_ledger enable row level security;

-- Inventory: how many unopened chests each account holds per region.
create table if not exists private.regional_chest_inventory (
  account_id  uuid      not null references auth.users(id),
  region      text      not null check (region in ('Asterfall','Sunscar','Frostmarch')),
  quantity    int       not null default 0 check (quantity >= 0),
  updated_at  timestamptz not null default now(),
  primary key (account_id, region)
);
alter table private.regional_chest_inventory enable row level security;

-- Opening receipt log for idempotency / replay safety.
create table if not exists private.regional_chest_receipt (
  request_id  text        not null primary key,
  account_id  uuid        not null references auth.users(id),
  region      text        not null check (region in ('Asterfall','Sunscar','Frostmarch')),
  rolls       jsonb       not null,
  opened_at   timestamptz not null default now()
);
alter table private.regional_chest_receipt enable row level security;
create index if not exists idx_regional_chest_receipt_account
  on private.regional_chest_receipt (account_id, opened_at desc);

-- Grant receipt log for earn/purchase idempotency.
create table if not exists private.regional_chest_grant_receipt (
  request_id  text        not null primary key,
  account_id  uuid        not null references auth.users(id),
  region      text        not null check (region in ('Asterfall','Sunscar','Frostmarch')),
  grant_type  text        not null check (grant_type in ('earned','purchased')),
  week_key    text        not null check (week_key ~ '^\d{4}-\d{2}-\d{2}$'),
  granted_at  timestamptz not null default now()
);
alter table private.regional_chest_grant_receipt enable row level security;
create index if not exists idx_regional_chest_grant_receipt_account
  on private.regional_chest_grant_receipt (account_id, granted_at desc);

-- =============================================================================
-- RPC: snapshot — read current weekly counts and inventory for one account.
-- =============================================================================
create or replace function private.regional_chest_snapshot_server_v1(
  p_account_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_week_key text;
  v_result jsonb;
begin
  -- Monday 00:00 UTC
  v_week_key := to_char(date_trunc('week', now() at time zone 'UTC'), 'YYYY-MM-DD');

  select jsonb_build_object(
    'weekKey', v_week_key,
    'ledger', coalesce((
      select jsonb_object_agg(region, jsonb_build_object('earned', earned, 'purchased', purchased))
      from private.regional_chest_ledger
      where account_id = p_account_id and week_key = v_week_key
    ), '{}'::jsonb),
    'inventory', coalesce((
      select jsonb_object_agg(region, quantity)
      from private.regional_chest_inventory
      where account_id = p_account_id and quantity > 0
    ), '{}'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- =============================================================================
-- RPC: grant chest — earn or purchase a chest with weekly limit enforcement.
-- Idempotent: replaying the same request_id returns the original result.
-- =============================================================================
create or replace function private.regional_chest_grant_server_v1(
  p_account_id  uuid,
  p_region      text,
  p_grant_type  text,
  p_week_key    text,
  p_marks_cost  int,
  p_request_id  text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_existing  private.regional_chest_grant_receipt;
  v_earned    int;
  v_purchased int;
  v_balance   int;
begin
  -- Idempotency check
  select * into v_existing
  from private.regional_chest_grant_receipt
  where request_id = p_request_id;
  if found then
    return jsonb_build_object('status', 'already_granted', 'requestId', p_request_id);
  end if;

  -- Validate region and grant_type
  if p_region not in ('Asterfall','Sunscar','Frostmarch') then
    raise exception 'invalid_chest_region';
  end if;
  if p_grant_type not in ('earned','purchased') then
    raise exception 'invalid_chest_grant_type';
  end if;

  -- Lock and read current ledger row
  insert into private.regional_chest_ledger (account_id, region, week_key, earned, purchased)
  values (p_account_id, p_region, p_week_key, 0, 0)
  on conflict (account_id, region, week_key) do nothing;

  select earned, purchased into v_earned, v_purchased
  from private.regional_chest_ledger
  where account_id = p_account_id and region = p_region and week_key = p_week_key
  for update;

  -- Weekly limit check
  if p_grant_type = 'earned' and v_earned >= 3 then
    raise exception 'weekly_earn_limit';
  end if;
  if p_grant_type = 'purchased' and v_purchased >= 3 then
    raise exception 'weekly_purchase_limit';
  end if;

  -- Marks deduction for purchases
  if p_grant_type = 'purchased' then
    if p_marks_cost < 1 then
      raise exception 'invalid_marks_cost';
    end if;
    -- Deduct marks from the account's dungeon marks balance
    update private.accounts
    set dungeon_marks = dungeon_marks - p_marks_cost
    where id = p_account_id and dungeon_marks >= p_marks_cost;
    if not found then
      raise exception 'insufficient_marks';
    end if;
  end if;

  -- Increment ledger
  if p_grant_type = 'earned' then
    update private.regional_chest_ledger
    set earned = earned + 1, updated_at = now()
    where account_id = p_account_id and region = p_region and week_key = p_week_key;
  else
    update private.regional_chest_ledger
    set purchased = purchased + 1, updated_at = now()
    where account_id = p_account_id and region = p_region and week_key = p_week_key;
  end if;

  -- Add chest to inventory
  insert into private.regional_chest_inventory (account_id, region, quantity)
  values (p_account_id, p_region, 1)
  on conflict (account_id, region)
  do update set quantity = private.regional_chest_inventory.quantity + 1, updated_at = now();

  -- Record receipt
  insert into private.regional_chest_grant_receipt (request_id, account_id, region, grant_type, week_key)
  values (p_request_id, p_account_id, p_region, p_grant_type, p_week_key);

  return jsonb_build_object('status', 'granted', 'requestId', p_request_id);
end;
$$;

-- =============================================================================
-- RPC: open chest — consume 1 chest from inventory, record rolls. Idempotent.
-- Rolls are computed server-side (passed in by the Edge function), not generated
-- here. The DB only validates and persists.
-- =============================================================================
create or replace function private.regional_chest_open_server_v1(
  p_account_id  uuid,
  p_region      text,
  p_rolls       jsonb,
  p_request_id  text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_existing  private.regional_chest_receipt;
  v_qty       int;
begin
  -- Idempotency check
  select * into v_existing
  from private.regional_chest_receipt
  where request_id = p_request_id;
  if found then
    return jsonb_build_object('status', 'already_opened', 'rolls', v_existing.rolls, 'requestId', p_request_id);
  end if;

  if p_region not in ('Asterfall','Sunscar','Frostmarch') then
    raise exception 'invalid_chest_region';
  end if;

  -- Consume one chest from inventory
  update private.regional_chest_inventory
  set quantity = quantity - 1, updated_at = now()
  where account_id = p_account_id and region = p_region and quantity > 0;
  if not found then
    raise exception 'no_chest_available';
  end if;

  -- Record the opening receipt
  insert into private.regional_chest_receipt (request_id, account_id, region, rolls)
  values (p_request_id, p_account_id, p_region, p_rolls);

  return jsonb_build_object('status', 'opened', 'rolls', p_rolls, 'requestId', p_request_id);
end;
$$;

-- Grant execute to the service role used by Edge functions
grant execute on function private.regional_chest_snapshot_server_v1(uuid) to service_role;
grant execute on function private.regional_chest_grant_server_v1(uuid, text, text, text, int, text) to service_role;
grant execute on function private.regional_chest_open_server_v1(uuid, text, jsonb, text) to service_role;
