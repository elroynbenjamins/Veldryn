SET LOCAL lock_timeout = '2s';
ALTER TABLE public.characters DROP CONSTRAINT characters_name_check, ADD CONSTRAINT characters_name_check CHECK (char_length(name) BETWEEN 2 AND 20);
