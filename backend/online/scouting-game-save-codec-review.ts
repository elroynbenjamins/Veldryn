import {isDeepStrictEqual} from 'node:util';
/** Canonical saved-game bridge for the isolated Scouting transaction adapter.
 * Never persist the ledger's duplicated wallet/authority projections. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {ScoutLedger} from '../../apps/mobile/src/core/exploration-scouting-settlement-review';
import type {AccountExploration} from '../../apps/mobile/src/core/exploration-account-review';
import type {ScoutState} from '../../apps/mobile/src/core/exploration-scouting-review';
import {companionOwned} from '../../apps/mobile/src/core/companion-runtime';
import {reconcileCombatCompanionUnlocks} from '../../apps/mobile/src/core/combat-companions';
import {routeRewards,refreshQuests} from '../../apps/mobile/src/core/game';
import {SCOUT_ROUTES} from '../../apps/mobile/src/core/exploration-scouting-review';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {ITEMS} from '../../apps/mobile/src/content/items';
import {scoutingProvisionStackSpendable} from '../../apps/mobile/src/core/companion-provisions';
import {recordSeasonalActivity} from '../../apps/mobile/src/core/seasonal-quests';
import type {ScoutingTransactionState} from './scouting-settlement-transaction-review';
const fail=(s:string):never=>{throw Error('scouting_save_'+s);};
const same=isDeepStrictEqual;
const amount=(n:number)=>{if(!Number.isSafeInteger(n)||n<0)return fail('invalid_amount');return n;};
const foodIds=new Set(ITEMS.filter(i=>i.type==='food').map(i=>i.id));
const gathered=new Set(GATHERING.map(r=>r.itemId));
type History=Pick<ScoutLedger,'training'|'camps'|'claims'|'companionXp'|'bondXp'|'specialMissions'|'specialClaims'|'expeditionBoard'>;
export type ScoutingDurableHistory={version:1;ledger:History;surveys:ScoutingTransactionState['surveys'];surveyOutcomes:ScoutingTransactionState['surveyOutcomes'];claims:ScoutingTransactionState['claims'];claimRequests:ScoutingTransactionState['claimRequests'];cancelledRequests?:ScoutingTransactionState['cancelledRequests'];rolloutSettlement?:ScoutingTransactionState['rolloutSettlement']};
export const emptyScoutingHistory=():ScoutingDurableHistory=>({version:1,ledger:{training:[],camps:[],claims:[],companionXp:{},bondXp:{},specialMissions:[],specialClaims:[]},surveys:{},surveyOutcomes:{},claims:{},claimRequests:[],cancelledRequests:[]});
export function durableScoutingHistory(s:ScoutingTransactionState):ScoutingDurableHistory{
 const {training,camps,claims,companionXp,bondXp,specialMissions=[],specialClaims=[],expeditionBoard}=s.ledger;
 return {version:1,ledger:{training,camps,claims,companionXp,bondXp,specialMissions,specialClaims,...(expeditionBoard?{expeditionBoard}: {})},surveys:s.surveys,surveyOutcomes:s.surveyOutcomes,claims:s.claims,claimRequests:s.claimRequests,cancelledRequests:s.cancelledRequests??[],...(s.rolloutSettlement?{rolloutSettlement:s.rolloutSettlement}:{})};
}
const protectedItem=(s:GameState,id:string)=>!!s.settings.lockedItemIds?.includes(id)||!!s.settings.favoriteItemIds?.includes(id);
const spendableStack=(s:GameState,row:{itemId:string;instanceId?:string;locked?:boolean})=>scoutingProvisionStackSpendable(row,s.settings);
export function canonicalScoutingWallet(s:GameState,gold:number){
 const materials:Record<string,number>={};
 // Food in a historical companion-only ledger is not usable provisions.
 for(const [id,n] of Object.entries(s.account.companionMaterials??{}))if(!foodIds.has(id)&&!protectedItem(s,id))materials[id]=amount(n);
 for(const row of [...s.inventory.stacks,...s.bank.stacks])if(spendableStack(s,row))materials[row.itemId]=amount((materials[row.itemId]??0)+amount(row.quantity));
 return {gold:amount(gold),materials};
}
export function loadScoutingGameReview(s:GameState,account:AccountExploration,characters:Record<string,ScoutState>,areas:Record<string,string[]>,history:ScoutingDurableHistory,walletGold:number):ScoutingTransactionState{
 const active=s.character?.id;
 if(!s.character||!active||!characters[active]||s.account.longTermAccountScopeId&&s.account.longTermAccountScopeId!==account.accountId||history.version!==1)return fail('owner_mismatch');
 const roster=[s.character,...(s.otherCharacters??[]).map(r=>r.character)];
 // The canonical migration intentionally retains access for deleted characters.
 // Require every live character's own access row, but keep historical rows
 // separate: they are only evidence for exact receipt recovery, never access.
 const ids=new Set(roster.map(c=>c.id));
 if(ids.size!==roster.length||roster.some(c=>!characters[c.id])||Object.entries(characters).some(([id,row])=>row.accountId!==account.accountId||row.characterId!==id))return fail('roster_reconciliation_required');
 const liveCharacters=Object.fromEntries(roster.map(c=>[c.id,characters[c.id]]));
 const historicalCharacters=Object.fromEntries(Object.entries(characters).filter(([id])=>!ids.has(id)));
 const liveAreas=Object.fromEntries(roster.map(c=>[c.id,areas[c.id]??[]]));
 const equipped=new Set(roster.flatMap(c=>c.equippedCombatCompanionId?[c.equippedCombatCompanionId]:[]));
 const trialLocked=new Set(s.account.companionTrialProgress?.season.activeRun?.teamCompanionIds??[]);
 if(s.account.companionTrialProjection?.activeRunId)for(const id of s.account.companionTrialProjection.teamCompanionIds??[])trialLocked.add(id);
 const ledger:ScoutLedger={...history.ledger,specialMissions:history.ledger.specialMissions??[],specialClaims:history.ledger.specialClaims??[],account,characters:liveCharacters,wallets:{[active]:canonicalScoutingWallet(s,walletGold)},
  authority:{owned:companionOwned(s),legacyAssignments:s.account.companionAssignments??[],equipped,trialLocked,unavailable:new Set()},
  pensLevel:s.account.companionSanctuary?.expeditionPensLevel??0,essence:amount(s.account.companionEssence??0),bondstones:amount(s.account.bondstones??0),
  bondstoneWeek:s.account.companionAssignmentBondstoneWeek?{week:s.account.companionAssignmentBondstoneWeek,used:amount(s.account.companionAssignmentBondstones??0)}:undefined,
  companionOverflow:s.account.companionOverflow,companionMasteryXp:s.account.companionMasteryXp,housingTiers:s.account.companionHousingTiers,bondHallLevel:s.account.companionSanctuary?.bondHallLevel,companionUnlockProgress:s.account.companionUnlockProgress};
 return {activeCharacterId:active,retainedAreaIdsByCharacter:liveAreas,historicalCharacters,ledger,surveys:history.surveys,surveyOutcomes:history.surveyOutcomes,claims:history.claims,claimRequests:history.claimRequests,cancelledRequests:history.cancelledRequests??[],...(history.rolloutSettlement?{rolloutSettlement:history.rolloutSettlement}:{})};
}
export function applyScoutingGameReview(game:GameState,before:ScoutingTransactionState,after:ScoutingTransactionState,now:number):GameState{
 const id=game.character?.id,b=before.ledger,a=after.ledger;
 if(!id||before.activeCharacterId!==id||after.activeCharacterId!==id||b.account.accountId!==a.account.accountId)return fail('owner_mismatch');
 const w=b.wallets[id],next=a.wallets[id];
 if(!w||!next||!same(Object.keys(a.wallets),[id])||!same(Object.keys(b.authority.owned).sort(),Object.keys(a.authority.owned).sort()))return fail('invalid_projection');
 // Read-only route claims never manufacture material changes. Camp deltas are
 // applied to the real inventory/bank/companion storage, not a second wallet.
 let result:GameState={...game,character:{...game.character!,gold:amount(next.gold)}};
 // Only newly settled, character-scoped route discoveries enter the canonical
 // game save. Account collection and inherited travel are never map discoveries.
 // The existing world/quest reducers retain their normal combat and boss gates.
 const previous=b.characters[id]?.discoveredRouteIds,discovered=a.characters[id]?.discoveredRouteIds;
 if(!previous||!discovered||previous.some(route=>!discovered.includes(route)))return fail('discovery_regression');
 if(Object.keys(b.characters).length!==Object.keys(a.characters).length||Object.keys(b.characters).some(cid=>cid!==id&&!same(b.characters[cid],a.characters[cid])))return fail('foreign_discovery_change');
 const newlyMapped=discovered.filter(route=>!previous.includes(route));
 if(newlyMapped.some(route=>!SCOUT_ROUTES.some(r=>r.released&&r.legacyId===route)))return fail('unreleased_discovery');
 if(newlyMapped.length)result=refreshQuests({...result,exploredRouteIds:[...new Set([...(game.exploredRouteIds??[]),...newlyMapped])]});
 const materials={...(game.account.companionMaterials??{})};
 let inventory=game.inventory.stacks.map(x=>({...x})),bank=game.bank.stacks.map(x=>({...x}));
 const loot:{itemId:string;quantity:number}[]=[];
 const specialLoot=new Set((a.specialClaims??[]).filter(r=>!(b.specialClaims??[]).some(p=>p.requestId===r.requestId)).flatMap(r=>r.materials.map(m=>m.itemId)));
 for(const itemId of new Set([...Object.keys(w.materials),...Object.keys(next.materials)])){
  const delta=amount(next.materials[itemId]??0)-amount(w.materials[itemId]??0);
  if(delta<0){
   let left=-delta;
   // Match the existing companion-material debit order except that provisions
   // must originate from usable inventory/bank, never companion-only storage.
   if(!foodIds.has(itemId)&&!protectedItem(game,itemId)){const take=Math.min(left,materials[itemId]??0);if(take)materials[itemId]-=take;left-=take;}
   for(const stacks of [inventory,bank])for(const stack of stacks)if(stack.itemId===itemId&&spendableStack(game,stack)&&left){const take=Math.min(left,stack.quantity);stack.quantity-=take;left-=take;}
   if(left)return fail('material_debit_conflict');
  }else if(delta>0){
   if(gathered.has(itemId)||foodIds.has(itemId)||specialLoot.has(itemId))loot.push({itemId,quantity:delta});
   else materials[itemId]=amount((materials[itemId]??0)+delta);
  }
 }
 result={...result,inventory:{...game.inventory,stacks:inventory.filter(x=>x.quantity>0)},bank:{...game.bank,stacks:bank.filter(x=>x.quantity>0)},account:{...game.account,companionMaterials:materials}};
 if(loot.length)result={...result,...routeRewards(result,loot,now)};
 if(!same(b.authority.owned,a.authority.owned)){
  const progress={...result.account.combatCompanionProgress};
  for(const [companionId,row] of Object.entries(a.authority.owned)){const {masteryStatMultiplier:_m,housingStatMultiplier:_h,...persisted}=row;progress[companionId]={...progress[companionId],...persisted};}
  result.account={...result.account,combatCompanionProgress:progress};
 }
 if(b.essence!==a.essence)result.account.companionEssence=amount(a.essence);
 if(b.bondstones!==a.bondstones)result.account.bondstones=amount(a.bondstones??0);
 if(!same(b.bondstoneWeek,a.bondstoneWeek)&&a.bondstoneWeek){result.account.companionAssignmentBondstoneWeek=a.bondstoneWeek.week;result.account.companionAssignmentBondstones=amount(a.bondstoneWeek.used);}
 if(!same(b.companionOverflow,a.companionOverflow))result.account.companionOverflow=a.companionOverflow;
 if(b.companionMasteryXp!==a.companionMasteryXp)result.account.companionMasteryXp=a.companionMasteryXp;
 if(!same(b.companionUnlockProgress,a.companionUnlockProgress)){
  result.account.companionUnlockProgress=a.companionUnlockProgress;
  // Recruitment is part of the same authoritative save as the claimed scouting
  // receipt. Never grant from dispatch, a read-only snapshot or a replay.
  result=reconcileCombatCompanionUnlocks(result,now);
 }
 result.account={...result.account,longTermAccountScopeId:a.account.accountId,explorationProgress:{version:1,accountId:a.account.accountId,xp:amount(a.account.xp),retainedSlots:a.account.retainedSlots}};
 // A Trail Survey unit is one newly settled, claimed canonical assignment.
 // Include mapping, surveys, normal/rotating camps and special missions,
 // regardless of reward grade or optional Exploration XP. The first claim
 // belongs to the collecting character (training is already character-bound).
 // The durable receipt and this character's counters commit atomically.
 // Existing claims, retry bindings, dispatches, previews and tombstones
 // cannot increase progress; the transaction must have an active→claimed transition.
 const pending=new Set([...b.training,...b.camps,...(b.specialMissions??[])].filter(r=>r.status==='active').map(r=>r.requestId));
 const completed=[...a.training,...a.camps,...(a.specialMissions??[])].filter(r=>r.status==='claimed'&&pending.has(r.requestId)&&!Object.hasOwn(before.claims,r.requestId)&&Object.hasOwn(after.claims,r.requestId));
 for(const assignment of completed){
  const firstClaim=after.claimRequests.find(r=>r.assignmentId===assignment.requestId);
  if(!firstClaim||firstClaim.characterId!==id||after.claims[assignment.requestId].assignmentId!==assignment.requestId)return fail('mission_claim_binding');
 }
 if(completed.length)result=recordSeasonalActivity(result,'exploration',completed.length,now);
 // Install the authoritative account marker before evaluating the starter objective.
 return refreshQuests(result);
}
