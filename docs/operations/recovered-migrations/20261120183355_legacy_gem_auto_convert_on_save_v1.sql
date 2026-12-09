-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261120183355.
-- Original recorded SQL follows unchanged.
CREATE OR REPLACE FUNCTION private.legacy_gem_exchange_on_save_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'private', 'public'
AS $function$
declare
 v_pouch text;
 v_inventory text;
 v_bank text;
 v_overflow text;
begin
 if new.state is null then return new; end if;
 v_pouch := (new.state #> '{account,gemPouch,stacks}')::text;
 v_inventory := (new.state #> '{inventory,stacks}')::text;
 v_bank := (new.state #> '{bank,stacks}')::text;
 v_overflow := (new.state #> '{overflow,stacks}')::text;
 if coalesce(v_pouch,'') !~ '"itemId": "(EMBER_SHARD|EMBERHEART_GEM|WARD_SHARD|WARDHEART_GEM|VITALITY_SHARD|VITALITY_HEART_GEM|SWIFT_SIGIL|BOSSBANE_SIGIL|BULWARK_SIGIL|RENEWAL_SIGIL)"'
 and coalesce(v_inventory,'') !~ '"itemId": "(EMBER_SHARD|EMBERHEART_GEM|WARD_SHARD|WARDHEART_GEM|VITALITY_SHARD|VITALITY_HEART_GEM|SWIFT_SIGIL|BOSSBANE_SIGIL|BULWARK_SIGIL|RENEWAL_SIGIL)"'
 and coalesce(v_bank,'') !~ '"itemId": "(EMBER_SHARD|EMBERHEART_GEM|WARD_SHARD|WARDHEART_GEM|VITALITY_SHARD|VITALITY_HEART_GEM|SWIFT_SIGIL|BOSSBANE_SIGIL|BULWARK_SIGIL|RENEWAL_SIGIL)"'
 and coalesce(v_overflow,'') !~ '"itemId": "(EMBER_SHARD|EMBERHEART_GEM|WARD_SHARD|WARDHEART_GEM|VITALITY_SHARD|VITALITY_HEART_GEM|SWIFT_SIGIL|BOSSBANE_SIGIL|BULWARK_SIGIL|RENEWAL_SIGIL)"'
 then return new; end if;
 new.state := private.legacy_gem_exchange_state_v1(new.state);
 return new;
end
$function$
;
revoke all on function private.legacy_gem_exchange_on_save_v1() from public, anon, authenticated;
drop trigger if exists trg_legacy_gem_exchange_storage_v1 on public.online_game_states;
create trigger trg_legacy_gem_exchange_storage_v1 before insert or update of state on public.online_game_states
for each row execute function private.legacy_gem_exchange_on_save_v1();
