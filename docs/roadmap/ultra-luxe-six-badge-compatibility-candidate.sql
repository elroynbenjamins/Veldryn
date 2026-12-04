-- Six-set badge compatibility: apply only with the verified collection grant
-- authority. Existing ownership checks, limits, and independent legacy badges remain.
do $badge_compat$
declare c record; d text; original text:='''ascendant_beyond_existence''::text';
 extended text:='''ascendant_beyond_existence''::text, ''ascendant_sakura_blossom_crest''::text, ''ascendant_stormforged_wolf_crest''::text';
 old_token text:='''ascendant_beyond_existence''';
 new_tokens text:='''ascendant_beyond_existence'',''ascendant_sakura_blossom_crest'',''ascendant_stormforged_wolf_crest''';
begin
 for c in select conname,conrelid::regclass as rel,pg_get_constraintdef(oid) as def
   from pg_constraint where (conrelid,conname) in (
    ('private.player_badge_preferences_v1'::regclass,'player_badge_one_selection_v2'),
    ('private.player_badge_preferences_v1'::regclass,'player_profile_badges_v3'),
    ('private.player_collectible_badges_v1'::regclass,'player_collectible_badges_v1_badge_id_check')) loop
  if position('ascendant_sakura_blossom_crest' in c.def)>0 and position('ascendant_stormforged_wolf_crest' in c.def)>0 then continue;end if;
  if length(c.def)-length(replace(c.def,original,''))<>length(original)
     or position('ascendant_sakura_blossom_crest' in c.def)>0 or position('ascendant_stormforged_wolf_crest' in c.def)>0 then
    raise exception 'LUXE_BADGE_CONSTRAINT_DRIFT_%',c.conname;
  end if;
  execute format('alter table %s drop constraint %I, add constraint %I %s',c.rel,c.conname,c.conname,replace(c.def,original,extended));
 end loop;
 if (select count(*) from pg_constraint where (conrelid,conname) in (
    ('private.player_badge_preferences_v1'::regclass,'player_badge_one_selection_v2'),
    ('private.player_badge_preferences_v1'::regclass,'player_profile_badges_v3'),
    ('private.player_collectible_badges_v1'::regclass,'player_collectible_badges_v1_badge_id_check'))
    and position('ascendant_sakura_blossom_crest' in pg_get_constraintdef(oid))>0
    and position('ascendant_stormforged_wolf_crest' in pg_get_constraintdef(oid))>0)<>3 then raise exception 'LUXE_BADGE_CONSTRAINTS_MISSING';end if;
 d:=pg_get_functiondef('public.update_player_equipped_badge_v2(text)'::regprocedure);
 if position('ascendant_sakura_blossom_crest' in d)=0 and position('ascendant_stormforged_wolf_crest' in d)=0 then
  if length(d)-length(replace(d,old_token,''))<>2*length(old_token)
     or position('private.player_badge_unlocks_v1(v_uid)' in d)=0
     or position('BADGE_NOT_OWNED' in d)=0 or position('auth.uid()' in d)=0 then raise exception 'LUXE_BADGE_EQUIP_DRIFT';end if;
  execute replace(d,old_token,new_tokens);
 elsif length(d)-length(replace(d,new_tokens,''))<>2*length(new_tokens) then raise exception 'LUXE_BADGE_PARTIAL_PATCH';
 end if;
end $badge_compat$;
