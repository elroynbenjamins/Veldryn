\set ON_ERROR_STOP on
-- Runs after the starter candidate test installed the foundation and rolled
-- back its fixture data. The hosted database is never a valid target.
DO $$ BEGIN IF current_database()<>'scouting_review_ci' THEN RAISE EXCEPTION 'wrong database';END IF;END $$;
ALTER TABLE public.online_game_states ADD COLUMN character_id uuid, ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE public.characters(id uuid PRIMARY KEY,account_id uuid NOT NULL REFERENCES auth.users(id),gold bigint NOT NULL CHECK(gold>=0),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.character_wallets(character_id uuid PRIMARY KEY REFERENCES public.characters(id),gold bigint NOT NULL CHECK(gold>=0),updated_at timestamptz NOT NULL DEFAULT now());
\ir scouting-full-settlement-storage-review.sql
\ir scouting-achievement-settlement-review.sql
UPDATE public.scouting_runtime_config_v1 SET released=true WHERE singleton;
DO $$ BEGIN
 IF has_table_privilege('authenticated','scouting_qa.full_history_v1','SELECT') OR has_table_privilege('anon','scouting_qa.full_history_v1','SELECT') THEN RAISE EXCEPTION 'history exposed';END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='scouting_qa.full_history_v1'::regclass) THEN RAISE EXCEPTION 'history RLS missing';END IF;
END $$;

-- Apply the proposed rebase only in this disposable full-settlement fixture.
\ir ../backend/supabase/release-candidates/account-exploration-xp-curve-v2.sql
