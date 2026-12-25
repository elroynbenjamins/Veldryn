-- Opens the Indonesian World chat channel (world-5, new in app 2.0.7).
-- English, Spanish, French and World keep world-1 to world-4: app 2.0.6 uses them.
-- Only the channel list changes, inside the CURRENT text of the two send functions and the two
-- policies. Everything else in them, their owner and their grants stay as they are.
-- Apply before the 2.0.7 app reaches players; 2.0.6 never asks for world-5. Safe to run twice.
-- An object whose list does not look as expected is refused, and then nothing is changed.
do $world_chat_indonesian$
declare
 -- The end of the list, in a function: 'world-4')   and in a stored policy: 'world-4'::text])
 v_end constant text:='''world-4''(::text)?(\s*\]?\s*\))';
 v_signature text;v_policy text;v_old text;v_new text;v_field text;
begin
 perform set_config('lock_timeout','5s',true);
 foreach v_signature in array array[
  'public.send_world_chat(text,text,text)',
  'public.send_world_chat_v2(text,text,text,text)'
 ] loop
  v_old:=pg_get_functiondef(v_signature::regprocedure);
  if position('''world-5''' in v_old)>0 then continue;end if;
  if regexp_count(v_old,'''world-4''')<>1 or regexp_count(v_old,v_end)<>1 then
   raise exception 'Unexpected World chat channel list in %; refusing migration',v_signature;
  end if;
  v_new:=regexp_replace(v_old,v_end,'''world-4''\1,''world-5''\1\2');
  execute v_new;
 end loop;

 foreach v_policy in array array['world chat readable','world chat sender can post'] loop
  select case when p.polcmd='a' then 'with check' else 'using' end,
   pg_get_expr(case when p.polcmd='a' then p.polwithcheck else p.polqual end,p.polrelid)
  into v_field,v_old
  from pg_policy p
  where p.polrelid='public.chat_messages'::regclass and p.polname=v_policy and p.polcmd in('r','a');
  if not found then raise exception 'Policy "%" on chat_messages is missing; refusing migration',v_policy;end if;
  if position('''world-5''' in v_old)>0 then continue;end if;
  if v_old is null or regexp_count(v_old,'''world-4''')<>1 or regexp_count(v_old,v_end)<>1 then
   raise exception 'Unexpected World chat channel list in policy "%"; refusing migration',v_policy;
  end if;
  v_new:=regexp_replace(v_old,v_end,'''world-4''\1,''world-5''\1\2');
  execute format('alter policy %I on public.chat_messages %s (%s)',v_policy,v_field,v_new);
 end loop;
end
$world_chat_indonesian$;
