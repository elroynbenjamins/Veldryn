import {SocialScreen} from './SocialScreen';
import type {PartyEventStatus} from '../core/party-events-live';
/** Dedicated Party route. Keep shared server-authoritative party operations in SocialScreen. */
export function PartyScreen({characterLevel,partyUnlocked,onAccount,onRecruitment,onInvitationsChanged,onRewardsChanged,onEventStatus,initialEventStatus,ownedItemCount,partyRenown}:{partyRenown?:number;initialEventStatus?:PartyEventStatus|null;onEventStatus?:(status:PartyEventStatus|null)=>void;onRewardsChanged?:()=>void|Promise<unknown>;ownedItemCount?:(itemId:string)=>number;characterLevel:number;partyUnlocked:boolean;onAccount:()=>void;onRecruitment:(area:'party'|'guild')=>void;onInvitationsChanged?:()=>void}){
 return <SocialScreen mode="party" initialTab="party" characterLevel={characterLevel} partyUnlocked={partyUnlocked} onAccount={onAccount} onGuild={()=>onRecruitment('guild')} onRecruitment={onRecruitment} onInvitationsChanged={onInvitationsChanged} onRewardsChanged={onRewardsChanged} onEventStatus={onEventStatus} initialEventStatus={initialEventStatus} ownedItemCount={ownedItemCount} partyRenown={partyRenown}/>;
}
