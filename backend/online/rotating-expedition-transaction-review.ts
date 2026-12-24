/** Inactive server transaction adapter. The caller must hold the existing
 * account lock and commit the returned ledger, wallet, board and receipt
 * together. Never call with a client-supplied board or reward definition.
 */
import type {ScoutLedger} from '../../apps/mobile/src/core/exploration-scouting-settlement-review';
import {dispatchCampReview} from '../../apps/mobile/src/core/exploration-scouting-settlement-review';
import {SCOUT_ROUTES} from '../../apps/mobile/src/core/exploration-scouting-review';
import {ITEMS} from '../../apps/mobile/src/content/items';
import type {TrustedScoutingMission} from '../../apps/mobile/src/core/exploration-scouting-missions-review';
import type {CompanionStaminaFoodSelection} from '../../apps/mobile/src/core/companion-stamina-selection';
import {generateExpeditionBoard,consumeExpeditionOffer,rollExpeditionRareDiscovery,EXPEDITION_ROTATION_MS} from '../src/server/exploration/rotating-expedition-board-review';
import {eligibleRotatingExpeditionTemplates,rotatingExpeditionDefinition} from '../src/server/exploration/rotating-expedition-reservation-review';
import {expeditionRequirementsForRoster} from '../src/server/exploration/rotating-expedition-definition';
import {ROTATING_EXPEDITION_TEMPLATES,type ExpeditionRegion,type ExpeditionTemplate} from '../src/server/exploration/rotating-expedition-catalogue-review';
const itemIds=new Set(ITEMS.filter(i=>i.type==='material').map(i=>i.id));
/** Candidate regional finds. Ordinary bonus rolls, elite survey unlocks and
 * the weekly Bondstone budget remain separate mechanisms. */
export const EXPEDITION_RARE_FIND:Readonly<Record<ExpeditionRegion,string>>={Asterfall:'ECHO_QUARTZ',Sunscar:'ASTRAL_SCRIPT',Frostmarch:'RIMEGLASS',Ashlands:'BLACKGLASS_CORE'};
const hasMaterials=(t:ExpeditionTemplate)=>itemIds.has(EXPEDITION_RARE_FIND[t.region])&&Object.keys(t.rewards.materials).every(id=>itemIds.has(id));
export function refreshRotatingExpeditionLedger(l:ScoutLedger,accountId:string,now:number,secret:()=>string,withRequirements=false):ScoutLedger{
 if(l.account.accountId!==accountId||!Number.isSafeInteger(now)||now<0)throw Error('owner_or_clock_invalid');
 const previous=l.expeditionBoard,rotation=Math.floor(now/EXPEDITION_ROTATION_MS);
 if(previous&&previous.accountId!==accountId)throw Error('invalid_expedition_board');
 if(previous?.rotation===rotation&&previous.offers.length>0)return l;
 // Stable account-wide route eligibility, not the current character's UI.
 // Temporary custody does not permanently empty a new eight-hour board.
 // Actual dispatch must still revalidate all custody and character routes.
 const released=new Set(SCOUT_ROUTES.filter(r=>r.released).map(r=>r.legacyId));
 const routes=[...new Set(Object.values(l.characters).filter(c=>c.accountId===accountId).flatMap(c=>c.discoveredRouteIds))].filter(id=>released.has(id));
 const validItems=new Set(ROTATING_EXPEDITION_TEMPLATES.filter(hasMaterials).map(t=>t.id));
 const eligible=eligibleRotatingExpeditionTemplates({owned:l.authority.owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:l.pensLevel,releasedDiscoveredRoutes:routes,explorationLevel:l.account.level}).filter(id=>validItems.has(id));
 // A board which has never offered anything may populate when the starter
 // route/camp/companion becomes available. Never replace a visible offer.
 if(previous?.rotation===rotation&&!eligible.length)return l;
 const expeditionBoard=generateExpeditionBoard({accountId,now,secret:secret(),unlockedRouteIds:routes,explorationLevel:l.account.level,campLevel:l.pensLevel,eligibleTemplateIds:eligible,...(withRequirements?{requirementsFor:t=>expeditionRequirementsForRoster(t,l.authority.owned)}:{}),previous:previous?.rotation===rotation?undefined:previous});
 return {...l,expeditionBoard};
}
export function dispatchRotatingExpeditionLedger(l:ScoutLedger,accountId:string,characterId:string,request:{requestId:string;offerId:string;missionId:string;companionIds:string[];earnExplorationXp:boolean;food:CompanionStaminaFoodSelection[]},now:number,serverSeed:()=>string,withRequirements=true){
 if(l.account.accountId!==accountId||l.characters[characterId]?.accountId!==accountId)throw Error('owner_mismatch');
 // The original durable receipt is authoritative even after the board resets.
 if(l.camps.some(c=>c.requestId===request.requestId))return dispatchCampReview(l,accountId,characterId,request,now,serverSeed);
 const board=l.expeditionBoard,offer=board?.offers.find(o=>o.offerId===request.offerId);
 if(!board||!offer||offer.template.id!==request.missionId||!hasMaterials(offer.template))throw Error('expedition_offer_unavailable');
 const nextBoard=consumeExpeditionOffer(board,{accountId,offerId:request.offerId,assignmentId:request.requestId,now});
 const t=offer.template,base=rotatingExpeditionDefinition(withRequirements?t:{...t,requirements:undefined});
 const mission:TrustedScoutingMission={missionId:t.id,routeId:'scout2:'+t.routeId,name:t.name,originId:t.originId,requiredExplorationLevel:t.minimumExplorationLevel,durationMs:base.durationMs,minimumPenLevel:t.minimumCampLevel,base};
 const result=dispatchCampReview(l,accountId,characterId,request,now,serverSeed,{mission,offerId:offer.offerId,rareDiscovery:()=>rollExpeditionRareDiscovery({accountId,assignmentId:request.requestId,offer,secret:serverSeed()})?{itemId:EXPEDITION_RARE_FIND[t.region],quantity:1}:undefined});
 return {...result,ledger:{...result.ledger,expeditionBoard:nextBoard}};
}
