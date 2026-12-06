import {groupShopOffers} from '../src/core/shop-sections';
import {eventRewardDurationLabel,eventShopPurchaseStatus,eventShopSection,EVENT_SHOP_SECTIONS} from '../src/core/event-shop-presentation';
import {eventOfferPurchaseCount,eventShopOffers,purchaseEventOffer,setLocalEventEnabled} from '../src/core/live-events';
import {eventCandies,LIVE_EVENT_CATALOG} from '../src/content/live-events';
import {consumableDurationLabel} from '../src/core/timed-consumable-presentation';
import {createCharacter,newGame} from '../src/core/game';
import {playerFacingGameplayError} from '../src/core/feature-unlocks';

function ok(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
ok(/server needs an update/i.test(playerFacingGameplayError('Unknown event-shop offer.')),'older backend rejection is explained as a deployment mismatch');
const now=Date.UTC(2026,9,30),eventId='EVT_ANNUAL_010_2026';
let state=setLocalEventEnabled(createCharacter(newGame(now),'IRONWARDEN','EventShopTest'),true,now,eventId);
state={...state,character:{...state.character!,level:20},account:{...state.account,
 eventPrestigeBalanceById:{...state.account.eventPrestigeBalanceById,[eventId]:50},
 eventCurrencyBalanceById:{...state.account.eventCurrencyBalanceById,[eventId]:40000},
}};
const offers=eventShopOffers(state,now);
const one=offers.find(x=>x.id==='laughing_crow'),candy=offers.find(x=>x.id==='prestige_candy_pet');
ok(one&&candy,'Shop includes permanent and Pet Luck offers');
ok(eventShopPurchaseStatus(one,0).label==='1 AVAILABLE','one-time item shows available initially');
ok(eventShopPurchaseStatus(one,1).label==='✓ OWNED','purchased permanent reward visibly owned');
ok(eventShopPurchaseStatus(one,1).complete,'permanent ownership disables repeat buying');
ok(eventShopPurchaseStatus(candy,0).label==='5 AVAILABLE','consumable starts with visible per-event quantity');
ok(eventShopPurchaseStatus(candy,2).label==='2 / 5 BOUGHT','partial purchases show purchase count');
ok(eventShopPurchaseStatus(candy,5).label==='✓ LIMIT REACHED','capped consumable visibly at limit');
ok(eventShopPurchaseStatus(candy,999).remaining===0,'erroneously large count cannot unlock more purchases');
ok(eventShopPurchaseStatus(candy,-5).bought===0,'negative count is clamped');
state=purchaseEventOffer(state,one.id,now);
ok(eventShopPurchaseStatus(one,eventOfferPurchaseCount(state,eventId,one.id)).label==='✓ OWNED','actual permanent purchase reflected in status');
for(let i=0;i<5;i++)state=purchaseEventOffer(state,candy.id,now);
const status=eventShopPurchaseStatus(candy,eventOfferPurchaseCount(state,eventId,candy.id));
ok(status.complete&&status.bought===5&&status.remaining===0,'five actual Pet Luck purchases marked completed');
ok((state.account.eventCandyChargesById?.[`${eventId}:candy:pet`]??0)===5,'Pet Luck charges granted');
let rejected=false;try{purchaseEventOffer(state,candy.id,now);}catch(e){rejected=true;ok((e as Error).message==='Purchase limit reached.','server-authoritative sixth buy rejected');}
ok(rejected,'purchase limit is enforced');
console.log('PASS Event Shop: distinct owned/capped/partly purchased statuses and authoritative Pet Luck allowance');

const grouped=groupShopOffers(offers,offer=>eventShopSection(offer.reward),EVENT_SHOP_SECTIONS);
ok(grouped.flatMap(group=>group.items).length===offers.length,'all offers remain visible exactly once');
ok(new Set(grouped.flatMap(group=>group.items.map(offer=>offer.id))).size===offers.length,'no duplicated offer ids');
ok(grouped.every(group=>group.items.length>0&&group.items.every(offer=>eventShopSection(offer.reward)===group.key)),'only matching nonempty sections render');
ok(eventShopSection({kind:'title'})==='Titles'&&eventShopSection({kind:'emote'})==='Emotes','title and emote categories are distinct');
ok(eventShopSection({kind:'crafting_material'})==='Resources & Materials'&&eventShopSection({kind:'candy'})==='Consumables','materials and consumables remain distinct');
ok(groupShopOffers([],()=> 'Titles',EVENT_SHOP_SECTIONS).length===0,'empty filtered catalogues have no headings');
const testRows=[{id:1,kind:'title'},{id:2,kind:'emote'},{id:3,kind:'title'},{id:4,kind:'future'}];
const testGroups=groupShopOffers(testRows,row=>row.kind,['emote','title','empty']);
ok(testGroups.map(group=>group.key).join(',')==='emote,title,future','ordered sections retain unknown future categories and skip empty sections');
ok(testGroups[1].items.map(row=>row.id).join(',')==='1,3','catalogue order remains stable within categories');
console.log('PASS grouped reward shop sections');

const definition=LIVE_EVENT_CATALOG.find(row=>row.id===eventId);
ok(definition,'event definition is registered');
for(const item of eventCandies(definition)){
 const reward={kind:'candy' as const,id:item.id};
 ok(eventRewardDurationLabel(reward,definition)===(item.kind==='companion'?'':'2 hours'),'only timed candy shows configured per-use duration: '+item.kind);
}
ok(eventRewardDurationLabel(one.reward,definition)==='','permanent reward has no duration');
ok(eventRewardDurationLabel({kind:'candy',id:'unknown'},definition)==='','unknown candy has no invented duration');
ok(consumableDurationLabel(3600)==='1 hour'&&consumableDurationLabel(5400)==='1 hour 30 minutes'&&consumableDurationLabel(60)==='1 minute','duration uses exact units and singular/plural');
ok(consumableDurationLabel(7200,'nl')==='2 uur'&&consumableDurationLabel(7200,'ru')==='2 часа','duration is localized');
ok(consumableDurationLabel(0)===''&&consumableDurationLabel(NaN)==='','invalid duration omitted');
console.log('PASS per-use timed consumable duration labels');
