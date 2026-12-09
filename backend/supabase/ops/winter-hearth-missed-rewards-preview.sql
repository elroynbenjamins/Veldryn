-- READ ONLY. Unrewarded legacy receipts, evaluated at owner-approved rates.
-- Never re-submit old donations. Receipt ownership must be resolved to a character
-- using historical evidence before a compensating write is permitted.
with missing as (
 select item_id,quantity,account_id from public.guild_winter_hearth_2026_donations
 where track='logs' and not(receipt ? 'personalGold') and not(receipt ? 'personalWoodcuttingXp')
), rates(item_id,xp) as (values ('GREENWOOD_LOG',1),('IRONWOOD_LOG',2),('CROWNWOOD_LOG',3),('DUNEWOOD',4),('WHITEPINE_LOG',5),('CINDERWOOD_LOG',6))
select count(*) as receipts,count(distinct account_id) as accounts,coalesce(sum(quantity),0) as gold,coalesce(sum(quantity*xp),0) as woodcutting_xp,count(*) filter(where xp is null) as unknown_items
from missing left join rates using(item_id);
