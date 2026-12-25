
/** Disposable PostgreSQL only. Uses real exact-copy listings and tester access. */
import assert from 'node:assert/strict';
import {copy,GEAR,market,stackOf} from './market-v24-pg-harness.mjs';
const m=await market({db:'market_v28_sort'});
const ranks=['common','uncommon','rare','epic','legendary','mythic'];
const browse=(who,sort='price_asc',offset=0,limit=30,ids=null,fn='market_equipment_browse_v28')=>m.call(who?.id??null,fn,{p_item_ids:ids,p_sort:sort,p_limit:limit,p_offset:offset});
try{
 // Both migrations own BEGIN/COMMIT and must use one reserved physical connection.
 const migrationConnection=await m.sql.reserve();
 try {
  await migrationConnection.unsafe(m.read('migrations/20261226000100_market_dual_trade_tax_v27.sql'));
  await migrationConnection.unsafe(m.read('migrations/20261226000300_market_equipment_browse_sort_v28.sql'));
 }finally{migrationConnection.release();}
 const buyer=await m.account(),outsider=await m.account(),sellers=[];
 for(let i=0;i<6;i++){
  const gear=Array.from({length:6},(_,j)=>copy('sort-'+i+'-'+j,{rarity:ranks[(i+j)%6]}));
  sellers.push({who:await m.account({pouch:gear.map(x=>stackOf(x.id)),gear}),gear});
 }
 await m.testers([buyer.id,...sellers.map(x=>x.who.id)]);
 assert.equal(await m.value("select has_function_privilege('anon','public.market_equipment_browse_v28(text[],text,integer,integer)','execute')"),false);
 assert.equal(await m.value("select has_function_privilege('authenticated','public.market_equipment_browse_v28(text[],text,integer,integer)','execute')"),true);
 assert.equal(await m.value("select has_function_privilege('service_role','public.market_equipment_browse_v28(text[],text,integer,integer)','execute')"),false);
 await m.refused(browse(null),/permission denied/);
 await m.refused(browse(outsider),/market_|LIVE_MODE/);
 for(const {who,gear} of sellers)for(let j=0;j<gear.length;j++){
  const item=gear[j],guide=await m.call(who.id,'market_equipment_price_guide_v23',{p_item_id:GEAR,p_attributes:{exactReceipt:item}});
  const unit=Math.min(guide.maxUnitPrice,guide.minUnitPrice+guide.tick*(j%3));
  const result=await m.call(who.id,'market_list_equipment_v23',{p_location:'equipment_pouch',p_holder:who.character,p_index:0,p_item_id:GEAR,p_instance_id:item.id,p_unit_price:unit,p_request_key:m.key('sort')});
  assert.ok(result.offerId);
 }
 // Tie timestamps in this synthetic database so the last UUID key is exercised;
 // no real accounts and no mutation during browse.
 await m.sql.unsafe("update private.market_sale_offers_v3 set created_at=date_trunc('day',now())-interval '2 days'+case when right(offer_id::text,1) in ('0','1','2','3','4','5','6','7') then interval '1 second' else interval '0 seconds' end where offer_id in (select offer_id from private.market_eligible_equipment_offers_v23)");
 const all=(await browse(buyer,'price_asc',0,60)).entries;
 assert.equal(all.length,36);
 assert.ok(all.every(x=>!('sellerAccountId' in x)&&!('instanceId' in x)));
 const time=x=>Date.parse(x.listedAt),id=(a,b)=>a.offerId<b.offerId?-1:a.offerId>b.offerId?1:0;
 const newer=(a,b)=>time(b)-time(a),price=(a,b)=>a.unitGold-b.unitGold,rarity=(a,b)=>ranks.indexOf(b.rarity)-ranks.indexOf(a.rarity);
 const compare={price_asc:(a,b)=>price(a,b)||newer(a,b)||id(a,b),price_desc:(a,b)=>price(b,a)||newer(a,b)||id(a,b),rarity_desc:(a,b)=>rarity(a,b)||price(a,b)||newer(a,b)||id(a,b),newest:(a,b)=>newer(a,b)||id(a,b),oldest:(a,b)=>newer(b,a)||id(a,b)};
 for(const sort of Object.keys(compare)){
  const a=await browse(buyer,sort,0,30,[GEAR]),b=await browse(buyer,sort,30,30,[GEAR]);
  assert.equal(a.total,36);assert.equal(b.total,36);assert.equal(b.offset,30);assert.equal(a.entries.length,30);assert.equal(b.entries.length,6);
  assert.deepEqual([...a.entries,...b.entries].map(x=>x.offerId),[...all].sort(compare[sort]).map(x=>x.offerId),sort);
  assert.equal(new Set([...a.entries,...b.entries].map(x=>x.offerId)).size,36);
 }
 assert.equal((await browse(buyer,'rarity_desc',0,30,[])).total,0);
 assert.equal((await browse(buyer,'oldest',0,30,['UNLISTED_GEAR'])).total,0);
 await m.refused(browse(buyer,'random'), 'invalid_market_request');
 await m.refused(browse(buyer,'oldest',0,30,null,'market_equipment_browse_v23'),'invalid_market_request');
 assert.equal((await browse(buyer,'price_asc',0,30,null,'market_equipment_browse_v23')).total,36);
 assert.equal((await browse(sellers[0].who,'newest',0,60)).entries.filter(x=>x.mine).length,6);
 assert.equal((await m.call(buyer.id,'market_status_v18')).tradeTaxVersion,22);
 await m.gate({mode:'accounts',accounts:[outsider.id]});
 await m.refused(browse(buyer),/market_|LIVE_MODE/);
 console.log('V28 equipment browse sorts, paging, eligibility, privacy and backward compatibility passed');
}finally{await m.close();}
