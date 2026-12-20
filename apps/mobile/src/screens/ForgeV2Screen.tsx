import type {GameState} from '../core/types';
import {WorkshopV2} from '../components/WorkshopV2';

/** Forge 2.0: the Equipment 2.0 Workshop (Codex → Set → Piece) on its route under Inventory › Enhance.
 * Crafting, claiming and the queue share App's Forge actions with Skills › Forge, so local and
 * server play take the same path (the `craft`, `craft_claim` and `craft_claim_all` commands).
 */
export function ForgeV2Screen({state,now,onBack,onCraft,onClaimCraft,onClaimAllCrafts,claimFeedback,onNavigate,onOpenCompanions}:{
 state:GameState;now:number;onBack:()=>void;onNavigate?:(destination:import('../core/working-toward').WorkingTowardDestination)=>void;onOpenCompanions?:()=>void;
 onCraft:(recipeId:string,quantity:number)=>Promise<unknown>;onClaimCraft:(jobId:string)=>void;onClaimAllCrafts:()=>void;claimFeedback?:import('react').ReactNode;
}){
 return <WorkshopV2 state={state} onExit={onBack} onNavigate={onNavigate} onOpenCompanions={onOpenCompanions} exitLabel="Inventory" forge={{now,onCraft,onClaimCraft,onClaimAllCrafts,claimFeedback}}/>;
}
