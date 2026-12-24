/** One listing of a material, cheapest first as the server sent them. */
export interface MarketBookOffer{units:number;unitGold:number;mine:boolean;seller:string;/** Not for this player today: a daily limit with that seller. */closed?:boolean}
/** What this player can buy from. */
export const openMarketOffers=(offers:readonly MarketBookOffer[],maxUnitGold=0)=>offers.filter(offer=>!offer.mine&&!offer.closed&&(maxUnitGold<1||offer.unitGold<=maxUnitGold));
/** One waiting buy order, or a price level of the book: best price first as the server sent them. */
export interface MarketBookOrder{units:number;unitGold:number;mine:boolean}
export interface MarketPurchasePlan{
 units:number;
 listings:number;
 totalGold:number;
 unitGoldHigh:number;
 /** Fewer units than asked for: the listings ran out, or `capped`: ten listings were not enough. */
 short:boolean;
 capped:boolean;
}
/** private.market_resource_fill_plan_v21 takes from this many listings at most. */
export const MARKET_LISTINGS_PER_PURCHASE=10;

/** What an amount costs: the same plan the server settles, cheapest listings first, the last one in part, never one's
 * own. The server gets the total along with the purchase and refuses to charge more, so a listing that changed meanwhile
 * can only lead to a refusal. */
export function planMarketPurchase(offers:readonly MarketBookOffer[],units:number,maxUnitGold=0):MarketPurchasePlan{
 const open=openMarketOffers(offers,maxUnitGold);
 const plan:MarketPurchasePlan={units:0,listings:0,totalGold:0,unitGoldHigh:0,short:false,capped:false};
 for(const offer of open.slice(0,MARKET_LISTINGS_PER_PURCHASE)){
  const take=Math.min(units-plan.units,offer.units);
  if(take<1)break;
  plan.units+=take;plan.listings++;plan.totalGold+=take*offer.unitGold;plan.unitGoldHigh=offer.unitGold;
 }
 plan.short=plan.units<units;
 plan.capped=plan.short&&open.length>MARKET_LISTINGS_PER_PURCHASE;
 return plan;
}
/** The most one purchase can bring for this much Gold. */
export function mostMarketUnits(offers:readonly MarketBookOffer[],gold:number,maxUnitGold=0):number{
 let units=0,left=gold;
 for(const offer of openMarketOffers(offers,maxUnitGold).slice(0,MARKET_LISTINGS_PER_PURCHASE)){
  const take=Math.min(offer.units,Math.max(0,Math.floor(left/offer.unitGold)));
  units+=take;left-=take*offer.unitGold;
  if(take<offer.units)break;
 }
 return units;
}
/** The most units that can be bought and ordered together at one highest price. */
export function mostMarketOrder(offers:readonly MarketBookOffer[],gold:number,unitGold:number):number{
 const now=mostMarketUnits(offers,gold,unitGold),plan=planMarketPurchase(offers,now+1,unitGold);
 if(plan.capped)return now;
 return now+Math.max(0,Math.floor((gold-planMarketPurchase(offers,now,unitGold).totalGold)/unitGold));
}
/** What a sale brings at once: waiting orders at the seller's price or more, best first, the same way the server fills them. The
 * fee is rounded up per order. `more`: ten orders were not enough and others wait; the rest then stays with the seller. */
export function planMarketSale(orders:readonly MarketBookOrder[],units:number,leastUnitGold:number,feeBasisPoints:number):{units:number;gold:number;net:number;more:boolean}{
 const plan={units:0,gold:0,net:0,more:false},open=orders.filter(row=>!row.mine&&row.unitGold>=leastUnitGold);
 for(const order of open.slice(0,MARKET_LISTINGS_PER_PURCHASE)){
  const take=Math.min(units-plan.units,order.units);
  if(take<1)break;
  const gross=take*order.unitGold;
  plan.units+=take;plan.gold+=gross;plan.net+=gross-Math.ceil(gross*feeBasisPoints/10_000);
 }
 plan.more=plan.units<units&&open.length>MARKET_LISTINGS_PER_PURCHASE;
 return plan;
}
/** The rows of one side of the book added up per price, in the order they came. */
export function marketLevels(rows:readonly MarketBookOrder[],most:number):MarketBookOrder[]{
 const levels=new Map<number,MarketBookOrder>();
 for(const row of rows){const level=levels.get(row.unitGold);if(level){level.units+=row.units;level.mine||=row.mine;}else levels.set(row.unitGold,{units:row.units,unitGold:row.unitGold,mine:row.mine});}
 return [...levels.values()].slice(0,most);
}
