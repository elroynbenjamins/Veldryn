-- Applied in production on 24 Dec 2026 (owner approved).
-- Restore the co-op Grade III gem rate of November: 4.5% per boss clear, guaranteed on the 32nd.
-- 20261121234512 lowered it by patching the live function; 20261220130000 later replaced the whole
-- function from an older body and silently brought 18% / 8 clears back. This changes only those two
-- numbers in the CURRENT body, so the Frostmarch bosses (EXP_005) stay. Pity already collected is kept.
-- Safe to run twice; any other body is refused.
-- rebased-on: 20261220130000
do $coop_gem_rate$
declare
  v_old text:=pg_get_functiondef('public.settle_coop_gem_reward_v1()'::regprocedure);
  v_new text;
begin
  if position('v_pity+1>=32' in v_old)>0 and position(':gem-drop'')<0.045' in v_old)>0 then return;end if;
  if (length(v_old)-length(replace(v_old,'v_pity+1>=8)','')))/length('v_pity+1>=8)')<>1
     or (length(v_old)-length(replace(v_old,':gem-drop'')<0.18;','')))/length(':gem-drop'')<0.18;')<>1
     or position('when ''EXP_005'' then' in v_old)=0 then
    raise exception 'Unexpected co-op gem drop/pity contract; refusing migration';
  end if;
  v_new:=replace(v_old,'v_pity+1>=8)','v_pity+1>=32)');
  v_new:=replace(v_new,':gem-drop'')<0.18;',':gem-drop'')<0.045;');
  v_new:=replace(v_new,'18% Grade III, source pity at 8','4.5% Grade III, source pity at 32');
  v_new:=replace(v_new,'an eight-clear gem pity','a 32-clear gem pity');
  execute v_new;
end
$coop_gem_rate$;
