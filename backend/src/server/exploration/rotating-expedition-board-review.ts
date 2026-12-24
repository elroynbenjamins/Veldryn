/** Server-side candidate: persist the returned board under the account lock before exposing it.
 * The caller must compute team eligibility from authoritative owned companions and route access.
 * Do not regenerate an existing rotation because eligibility, character, or roster changes.
 */
import {createHmac} from 'node:crypto';
import {ROTATING_EXPEDITION_TEMPLATES,type ExpeditionDifficulty,type ExpeditionTemplate} from './rotating-expedition-catalogue-review';
export const ROTATING_EXPEDITION_POLICY='rotating-expedition-v1';
export const EXPEDITION_ROTATION_MS=8*60*60*1000;
export const EXPEDITION_BOARD_LIMIT=6;
export const ROTATING_EXPEDITIONS_RELEASED=false as const;
export type ExpeditionOffer={offerId:string;template:ExpeditionTemplate;rareDiscoveryBps:number;startedAssignmentId?:string};
export type ExpeditionBoard={accountId:string;rotation:number;expiresAt:number;offers:ExpeditionOffer[];policy:typeof ROTATING_EXPEDITION_POLICY};
function rotationAt(now:number){
 if(!Number.isSafeInteger(now)||now<0)throw Error('invalid_expedition_time');
 return Math.floor(now/EXPEDITION_ROTATION_MS);
}
function key(secret:string){if(typeof secret!=='string'||secret.length<32)throw Error('invalid_expedition_entropy');return secret;}
function hash(secret:string,parts:readonly unknown[]){return createHmac('sha256',key(secret)).update(JSON.stringify(parts)).digest();}
export function expeditionRareDiscoveryBps(minutes:number){
 if(!Number.isSafeInteger(minutes)||minutes<=0||minutes>720)throw Error('invalid_expedition_duration');
 return Math.min(200,Math.max(1,Math.floor(minutes/3)));
}
export function generateExpeditionBoard(input:{accountId:string;now:number;secret:string;unlockedRouteIds:readonly string[];explorationLevel:number;campLevel:number;eligibleTemplateIds:readonly string[];requirementsFor?:(template:ExpeditionTemplate)=>NonNullable<ExpeditionTemplate['requirements']>;previous?:ExpeditionBoard}):ExpeditionBoard{
 const rotation=rotationAt(input.now);key(input.secret);
 if(!input.accountId)throw Error('invalid_expedition_account');
 if(input.previous){
  if(input.previous.accountId!==input.accountId||input.previous.rotation>rotation)throw Error('invalid_expedition_board');
  if(input.previous.rotation===rotation)return structuredClone(input.previous);
 }
 const unlocked=new Set(input.unlockedRouteIds),eligible=new Set(input.eligibleTemplateIds);
 const candidates=ROTATING_EXPEDITION_TEMPLATES.filter(t=>unlocked.has(t.routeId)&&t.minimumExplorationLevel<=input.explorationLevel&&t.minimumCampLevel<=input.campLevel&&eligible.has(t.id)).map(template=>({template,rank:hash(input.secret,[ROTATING_EXPEDITION_POLICY,input.accountId,rotation,template.id]).toString('hex')})).sort((a,b)=>a.rank.localeCompare(b.rank)||a.template.id.localeCompare(b.template.id)).map(x=>x.template);
 const picked:ExpeditionTemplate[]=[];
 const take=(allowed:readonly ExpeditionDifficulty[])=>{
  const available=candidates.filter(t=>!picked.some(p=>p.id===t.id)&&allowed.includes(t.difficulty));
  // Prefer a region not represented yet without overriding the difficulty slot.
  const next=available.find(t=>!picked.some(p=>p.region===t.region))??available[0];
  if(next)picked.push(next);
 };
 take(['easy']);take(['easy']);take(['normal']);take(['normal']);take(['advanced']);take(['elite','legendary']);
 while(picked.length<Math.min(EXPEDITION_BOARD_LIMIT,candidates.length))take(['easy','normal','advanced','elite','legendary']);
 const withRequirements=(template:ExpeditionTemplate):ExpeditionTemplate=>{const requirements=input.requirementsFor?.(template)??[];return structuredClone(requirements.length?{...template,requirements}:template);};
 return {accountId:input.accountId,rotation,expiresAt:(rotation+1)*EXPEDITION_ROTATION_MS,policy:ROTATING_EXPEDITION_POLICY,offers:picked.map(template=>({offerId:'exp2:'+rotation+':'+template.id,template:withRequirements(template),rareDiscoveryBps:expeditionRareDiscoveryBps(template.minutes)}))};
}
/** Call under the same account transaction as the real dispatch; persist both or neither.
 * Already-started assignments replay by their original request/assignment identity before expiry checks.
 */
export function consumeExpeditionOffer(board:ExpeditionBoard,input:{accountId:string;offerId:string;assignmentId:string;now:number}):ExpeditionBoard{
 if(board.accountId!==input.accountId||!input.assignmentId)throw Error('invalid_expedition_account');
 const offer=board.offers.find(o=>o.offerId===input.offerId);
 if(!offer)throw Error('expedition_offer_unavailable');
 if(offer.startedAssignmentId===input.assignmentId)return structuredClone(board);
 if(offer.startedAssignmentId||rotationAt(input.now)!==board.rotation||input.now>=board.expiresAt)throw Error('expedition_offer_unavailable');
 if(board.offers.some(o=>o.startedAssignmentId===input.assignmentId))throw Error('expedition_assignment_reused');
 return {...board,offers:board.offers.map(o=>o.offerId===offer.offerId?{...o,startedAssignmentId:input.assignmentId}:o)};
}
/** Freeze this private independent roll at dispatch; only settle after completion.
 * The caller must supply a server-generated secret and never expose negative or positive outcomes early.
 * Actual regional discovery reward resolution and receipt persistence are integration work.
 */
export function rollExpeditionRareDiscovery(input:{accountId:string;assignmentId:string;offer:ExpeditionOffer;secret:string}):boolean{
 if(!input.accountId||!input.assignmentId||input.offer.rareDiscoveryBps!==expeditionRareDiscoveryBps(input.offer.template.minutes))throw Error('invalid_expedition_rare_terms');
 const draw=hash(input.secret,[ROTATING_EXPEDITION_POLICY,'rare',input.accountId,input.assignmentId,input.offer.offerId]).readUInt32BE(0);
 return draw<Math.floor(input.offer.rareDiscoveryBps*0x100000000/10000);
}
