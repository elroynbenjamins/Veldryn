-- Fix guild companion shop quality: Oathbound Seeker and Dawncall Herald
-- should be Epic tier, not Prestige.
update public.guild_shop_reward_catalogue
  set quality_tier = 'epic'
  where item_id in ('guild_companion_02', 'guild_companion_03')
    and quality_tier = 'prestige';
