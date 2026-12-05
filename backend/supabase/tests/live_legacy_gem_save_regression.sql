-- Staging-only, rollback-only regression for the live legacy gem conversion bug.
-- Use a disposable staging QA account, supplied explicitly by the test runner.
-- Never use a real player account. The test must fail on an unpatched save
-- conversion trigger and pass once normal saves preserve gem identities.
-- Requires: SET LOCAL veldryn.qa_account_id = '<disposable QA account UUID>';
-- The setting can instead be supplied at connection startup by the test runner.
begin;
do $regression$
declare
  qa_account uuid := nullif(current_setting('veldryn.qa_account_id', true),'')::uuid;
  original_state jsonb;
  sample_state jsonb;
  saved_state jsonb;
  expected_stacks jsonb := '[
    {"itemId":"EMBER_SHARD","quantity":3},
    {"itemId":"EMBERHEART_GEM","quantity":1},
    {"itemId":"WARD_SHARD","quantity":2},
    {"itemId":"VITALITY_SHARD","quantity":2},
    {"itemId":"gem:stat_might:g1","quantity":7},
    {"itemId":"raw_gem:stat_might:g1","quantity":4}
  ]'::jsonb;
  save_no integer;
  actual_count bigint;
  expected_row jsonb;
begin
  if qa_account is null then
    raise exception 'Supply an explicitly designated disposable staging QA account';
  end if;
  select state into strict original_state
    from public.online_game_states where account_id=qa_account for update;
  if jsonb_typeof(original_state->'account') is distinct from 'object' then
    raise exception 'QA save requires an account object';
  end if;
  sample_state := jsonb_set(original_state,'{account,gemPouch}',
    jsonb_build_object('capacity',30,'stacks',expected_stacks),true);

  for save_no in 1..3 loop
    update public.online_game_states set state=sample_state, revision=revision+1
      where account_id=qa_account;
    select state into strict saved_state from public.online_game_states
      where account_id=qa_account;
    for expected_row in select value from jsonb_array_elements(expected_stacks) loop
      select coalesce(sum((s->>'quantity')::bigint),0) into actual_count
        from jsonb_array_elements(coalesce(saved_state#>'{account,gemPouch,stacks}','[]')) s
        where s->>'itemId'=expected_row->>'itemId';
      if actual_count is distinct from (expected_row->>'quantity')::bigint then
        raise exception 'Save % changed item %: expected %, got %',
          save_no,expected_row->>'itemId',expected_row->>'quantity',actual_count;
      end if;
    end loop;
    if saved_state#>'{account,gemPouch,capacity}' is distinct from '30'::jsonb then
      raise exception 'Save changed pouch capacity';
    end if;
    if (select coalesce(sum((s->>'quantity')::bigint),0)
        from jsonb_array_elements(saved_state#>'{account,gemPouch,stacks}') s)
      is distinct from 19::bigint then
      raise exception 'Save changed aggregate gem quantity';
    end if;
    sample_state := saved_state;
  end loop;
end
$regression$;
rollback;
