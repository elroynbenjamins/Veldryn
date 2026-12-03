/** Local-only fixture presentation. No stock, custody, settlement or trade authority. */
import {estimateMarketPreviewQuote} from './market-preview-quote';
import type {MarketPreviewItem} from './market-preview-filter';
export type StorageV2='inventory'|'bank'|'equipment'|'gems';
export type AssetV2='resource'|'equipment'|'gem';
export type StockV2={key:string;itemId:string;name:string;asset:AssetV2;location:StorageV2;quantity:number;rarity?:string;quality?:number;instanceId?:string;protectedBy?:string;generation?:'legacy'|'eq2_fixture';sourceReviewed:boolean};
export type OfferV2=MarketPreviewItem&{itemId:string;asset:AssetV2;minimum:number;sourceReviewed:boolean;generation?:'eq2_fixture';instanceId?:string;quality?:number};
export const STOCK_V2:readonly StockV2[]=[
 {key:'inv-copper',itemId:'COPPER_ORE',name:'Copper Ore',asset:'resource',location:'inventory',quantity:1050,sourceReviewed:true},
 {key:'inv-fibre',itemId:'MOSS_FIBER',name:'Moss Fiber',asset:'resource',location:'inventory',quantity:280,protectedBy:'Reserved for a crafting goal',sourceReviewed:true},
 {key:'bank-logs',itemId:'GREENWOOD_LOG',name:'Greenwood Log',asset:'resource',location:'bank',quantity:2400,sourceReviewed:true},
 {key:'bank-clasps',itemId:'METAL_CLASPS',name:'Metal Clasps',asset:'resource',location:'bank',quantity:12,sourceReviewed:false},
 {key:'gear-example-a',itemId:'EQ2_REVIEW_EXAMPLE',name:'Example 2.0 blade',asset:'equipment',location:'equipment',quantity:1,rarity:'rare',quality:68,instanceId:'fixture-a',generation:'eq2_fixture',sourceReviewed:true},
 {key:'gear-example-b',itemId:'EQ2_REVIEW_EXAMPLE',name:'Example 2.0 blade',asset:'equipment',location:'equipment',quantity:1,rarity:'epic',quality:85,instanceId:'fixture-b',generation:'eq2_fixture',sourceReviewed:true,protectedBy:'Saved loadout'},
 {key:'gear-legacy',itemId:'REVIEW_LEGACY_EXAMPLE',name:'Example legacy blade',asset:'equipment',location:'equipment',quantity:1,rarity:'rare',generation:'legacy',sourceReviewed:false},
 {key:'gem-example',itemId:'REVIEW_GEM_EXAMPLE',name:'Example gem',asset:'gem',location:'gems',quantity:5,sourceReviewed:false}
];
export const OFFERS_V2:readonly OfferV2[]=[
 {id:'offer-copper',itemId:'COPPER_ORE',name:'Copper Ore',type:'Resources',asset:'resource',amount:1050,unit:8,minimum:100,sourceReviewed:true},
 {id:'offer-logs',itemId:'GREENWOOD_LOG',name:'Greenwood Log',type:'Resources',asset:'resource',amount:2500,unit:5,minimum:100,sourceReviewed:true},
 {id:'offer-fibre',itemId:'MOSS_FIBER',name:'Moss Fiber',type:'Resources',asset:'resource',amount:500,unit:12,minimum:100,sourceReviewed:true},
 {id:'offer-gear',itemId:'EQ2_REVIEW_EXAMPLE',name:'Example 2.0 blade',type:'Equipment',asset:'equipment',amount:1,unit:2200,minimum:1,sourceReviewed:true,instanceId:'offer-copy-fixture',generation:'eq2_fixture',rarity:'epic',quality:82,tier:2,slot:'Weapon'},
 {id:'offer-gem',itemId:'REVIEW_GEM_EXAMPLE',name:'Example gem lot',type:'Gems',asset:'gem',amount:3,unit:160,minimum:3,sourceReviewed:true}
];
export function listingIssueV2(item:StockV2){
 if(item.protectedBy)return item.protectedBy;
 if(item.asset==='equipment'&&(item.generation!=='eq2_fixture'||!item.instanceId||item.quantity!==1))return 'Legacy or unverified equipment cannot enter Market 2.0';
 if(!item.sourceReviewed)return 'Source policy not approved in this fixture';
 return null;
}
export function purchasePreviewV2(offer:OfferV2,text:string,wallet:number){
 const quote=estimateMarketPreviewQuote(text,String(offer.unit)),q=quote.quantity,remainder=offer.amount-q;
 const issue=!offer.sourceReviewed?'Source policy unavailable':offer.asset==='equipment'&&(offer.generation!=='eq2_fixture'||!offer.instanceId||offer.amount!==1)?'Exact-copy proof unavailable':!quote.valid?'Enter a valid whole quantity':q>offer.amount?'Not enough stock':offer.asset!=='resource'&&q!==offer.amount?'This asset requires the whole lot':q<offer.minimum?'Below fixture minimum lot':remainder>0&&remainder<offer.minimum?'Remaining lot would be below minimum':quote.gross>wallet?'Not enough Gold in fixture wallet':null;
 return {quantity:q,total:quote.gross,remainder:quote.valid?remainder:null,issue,canTradeNow:false as const};
}
export function salePreviewV2(item:StockV2,quantity:string,unit:string){
 const quote=estimateMarketPreviewQuote(quantity,unit);
 const issue=listingIssueV2(item)??(!quote.valid?quote.issue:quote.quantity>item.quantity?'Quantity exceeds fixture stock':item.asset==='equipment'&&quote.quantity!==1?'Select one exact copy':null);
 return {...quote,issue,canTradeNow:false as const};
}
