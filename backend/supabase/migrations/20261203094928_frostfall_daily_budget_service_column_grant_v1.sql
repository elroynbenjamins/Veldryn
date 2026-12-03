-- The daily budget RPC is SECURITY INVOKER and reads pending completed runs.
-- Only the trusted backend needs these columns; do not grant client roles access.
grant select (run_id, state_json) on public.coop_run_private_state to service_role;
