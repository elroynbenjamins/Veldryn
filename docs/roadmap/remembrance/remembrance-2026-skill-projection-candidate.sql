-- Review only. Derived from the shared progression.ts and combat-xp-curve-v2.ts
-- at the branch base. The committed parity fixture must be refreshed if either curve changes.
begin;
create function private.chronicle_skill_level_2026(p_xp numeric,p_combat boolean default false)
returns integer language sql immutable set search_path='' as $$
 select case when p_xp is null or p_xp<0 then null else (
  select max(ord)::int from unnest(case when p_combat then array[0,1000,3816,9064,17272,28912,44432,64240,88728,118272,153232,198011,254172,323339,407250,507696,626568,765834,927525,1113752,1326712,1568669,1841951,2148946,2492139,2874073,3297347,3764636,4278665,4842232,5458206,6129505,6859139,7650142,8505609,9428736,10422726,11490881,12636535,13863122,15174077,16572898,18063178,19648542,21332676,23119293,25012203,27015240,29132336,31367408,33724470,36207557,38820799,41568347,44454410,47483251,50659193,53986618,57469869,61113440]::bigint[]
   else array[0,200,696,1548,2802,4496,6665,9338,12544,16308,20655,25607,31184,37408,44299,51875,60153,69149,78883,89369,100623,112659,125494,139140,153613,168925,185091,202123,220033,238834,258538,279157,300702,323186,346619,371014,396380,422728,450070,478415,507773,538155,569571,602031,635544,670120,705768,742497,780317,819238,859268,900415,942688,986097,1030650,1076355,1123220,1171255,1220467,1270865,1322457,1375250,1429251,1484470,1540914,1598590,1657506,1717670,1779090,1841773,1905726,1970958,2037474,2105282,2174389,2244801,2316527,2389573,2463945,2539652,2616700,2695095,2774845,2855955,2938433,3022285,3107517,3194136,3282148,3371560,3462379,3554611,3648262,3743337,3839844,3937788,4037176,4138014,4240306,4344061]::bigint[] end) with ordinality t(floor,ord) where floor<=p_xp
 ) end;
$$;
-- Highest level and roster total follow accountSkillLevel: ordinary skills
-- per character, one combined class combat skill, account Faith/Exploration once.
-- Omit the projection if the roster or a source XP shape is incomplete.
create function private.chronicle_skill_projection_2026(s jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare slot jsonb;row_data jsonb; c jsonb;id text; k text;skill_id text;pair text[];seen text[]:='{}';skills_seen text[];total int:=0;highest int:=0;n int;xp numeric; combat_xp numeric;faith jsonb:=s#>'{account,faithProgress}';exploration jsonb:=s#>'{account,explorationProgress}';shared_faith boolean:=false;shared_exploration boolean:=false;
begin
 if jsonb_typeof(s->'character') is distinct from 'object' or jsonb_typeof(s->'otherCharacters') is distinct from 'array' or jsonb_typeof(s->'account') is distinct from 'object' then return '{}'::jsonb;end if;
 if jsonb_typeof(faith)='object' then
  if faith->'version'='1'::jsonb and jsonb_typeof(faith->'earnedXp')='number' and faith->>'earnedXp' ~ '^[0-9]{1,16}$' and (faith->>'earnedXp')::numeric<=9007199254740991 then shared_faith:=true;else return '{}'::jsonb;end if;
 end if;
 if jsonb_typeof(exploration)='object' then
  if exploration->'version'='1'::jsonb and nullif(exploration->>'accountId','') is not null and length(exploration->>'accountId')<=128 and exploration->>'accountId'=s#>>'{account,longTermAccountScopeId}'
   and jsonb_typeof(exploration->'xp')='number' and exploration->>'xp' ~ '^[0-9]{1,16}$' and (exploration->>'xp')::numeric<=9007199254740991 and exploration->>'retainedSlots' ~ '^[1-5]$' then shared_exploration:=true;else return '{}'::jsonb;end if;
 end if;
 for slot in select s union all select value from jsonb_array_elements(s->'otherCharacters') loop
  c:=slot->'character';id:=c->>'id';
  if nullif(id,'') is null or id=any(seen) or jsonb_typeof(slot->'skills') is distinct from 'array' then return '{}'::jsonb;end if;
  seen:=array_append(seen,id);skills_seen:='{}';
  for row_data in select value from jsonb_array_elements(slot->'skills') loop
   k:=row_data->>'skillId';
   if k is null or k not in ('mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','exploration','tailoring','enchanting','faith','forge') or k=any(skills_seen) or (k='faith' and shared_faith) or (k='exploration' and shared_exploration) then continue;end if;
   if jsonb_typeof(row_data->'xp') is distinct from 'number' or row_data->>'xp' !~ '^[0-9]{1,16}$' or (row_data->>'xp')::numeric>9007199254740991 then return '{}'::jsonb;end if;
   skills_seen:=array_append(skills_seen,k);
   n:=private.chronicle_skill_level_2026((row_data->>'xp')::numeric,false);total:=total+n;highest:=greatest(highest,n);
  end loop;
  pair:=case c->>'classId'
   when 'IRONWARDEN' then array['guardcraft','warding'] when 'BASTION' then array['guardcraft','warding']
   when 'DREADGUARD' then array['might','warding'] when 'DAWNKEEPER' then array['restoration','sanctity']
   when 'WAYFINDER' then array['marksmanship','tracking'] when 'RAVAGER' then array['might','breaking']
   when 'HEXWEAVER' then array['spellcraft','hexcraft'] when 'KNIFE_DANCER' then array['blade_rhythm','precision']
   when 'STONECALLER' then array['resonance','geomancy'] else null end;
  if pair is null then return '{}'::jsonb;end if;
  combat_xp:=0;
  foreach skill_id in array pair loop
   select value into row_data from jsonb_array_elements(case when jsonb_typeof(c->'classSkills')='array' then c->'classSkills' else '[]'::jsonb end) where value->>'skillId'=skill_id limit 1;
   if found then
    if jsonb_typeof(row_data->'xp') is distinct from 'number' or row_data->>'xp' !~ '^[0-9]{1,16}$' or (row_data->>'xp')::numeric>9007199254740991 then return '{}'::jsonb;end if;
    combat_xp:=combat_xp+least(69726011,(row_data->>'xp')::numeric);
   end if;
  end loop;
  n:=private.chronicle_skill_level_2026(combat_xp,true);total:=total+n;highest:=greatest(highest,n);
 end loop;
 if shared_faith then n:=private.chronicle_skill_level_2026((faith->>'earnedXp')::numeric,false);total:=total+n;highest:=greatest(highest,n);end if;
 if shared_exploration then n:=private.chronicle_skill_level_2026((exploration->>'xp')::numeric,false);total:=total+n;highest:=greatest(highest,n);end if;
 return jsonb_build_object('highestSkillLevel',highest,'totalSkillLevels',total);
end$$;
revoke all on function private.chronicle_skill_level_2026(numeric,boolean),private.chronicle_skill_projection_2026(jsonb) from public,anon,authenticated,service_role;
commit;
