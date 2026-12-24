-- Undo of migration 20261224160100. Apps fall back to v1 and the separate guild reads by themselves.
drop function if exists public.social_notification_snapshot_v2();
