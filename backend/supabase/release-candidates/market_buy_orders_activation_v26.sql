-- Switches buy orders on. Apply after market_release_activation_v18.sql, and only after the owner said yes. Players still
-- see nothing: orders work only for whom the Market itself is open. To switch them off again set orders_enabled=false:
-- waiting orders then stay where they are, and their players can cancel them or let them expire.
begin;
do $$ begin
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then raise exception 'MARKET_V26_NEEDS_THE_OPEN_MARKET: apply market_release_activation_v18.sql first';end if;
end $$;
update private.market_order_guard_v26 set orders_enabled=true,updated_at=now() where singleton;
commit;
