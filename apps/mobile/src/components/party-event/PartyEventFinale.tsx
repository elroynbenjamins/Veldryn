import {Image,Text,View} from 'react-native';
import {
 PARTY_EVENT_FINALE_TIERS,partyEventDamageShares,partyEventTierLadder,partyEventTiersToNextBand,type PartyEventInstance,
} from '../../core/party-events-live';
import {PARTY_EVENT_APPROACH_EFFECT,partyEventVoteLabel,PARTY_EVENT_BOSS_TAGLINE,PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_ROLE_COPY} from '../../content/party-event-content';
import {partyEventBannerArt,partyEventFamilyTint} from '../../theme/party-event-art';
import type {PartyEventShared} from './party-event-styles';

const capital=(text:string)=>text.replace(/^./,letter=>letter.toUpperCase());

/** The finale as a fight: the boss, how far up the twelve tiers the party climbed, where it
 * fell, and what each member did. */
export function PartyEventFinaleCard({event,n,s,gl}:PartyEventShared&{event:PartyEventInstance}){
 const finale=event.finale!,names=new Map(event.members.map(member=>[member.accountId,member.name] as const));
 const art=partyEventBannerArt(event.family),tint=partyEventFamilyTint(event.family);
 const ladder=partyEventTierLadder(finale.tiersCleared),toNext=partyEventTiersToNextBand(finale.tiersCleared);
 const contributions=finale.contributions??[],shares=partyEventDamageShares(contributions);
 const cleared=finale.tiersCleared>=PARTY_EVENT_FINALE_TIERS;
 const outcome=cleared?gl('Your party cleared all {total} tiers.').replace('{total}',String(PARTY_EVENT_FINALE_TIERS))
  :gl('Your party cleared {cleared} of {total} tiers and fell on tier {fell}.').replace('{cleared}',n(finale.tiersCleared)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS)).replace('{fell}',n(finale.tiersCleared+1));
 return <View style={s.card}>
  <View style={[s.boss,{borderLeftColor:tint}]}>
   {art?<><Image source={art} resizeMode="cover" style={s.bannerArt} accessibilityElementsHidden importantForAccessibility="no"/><View style={s.bannerScrim}/></>
    :<View style={[s.bannerTint,{backgroundColor:tint}]}/>}
   <View style={s.bossBody}>
    <Text style={[s.eyebrow,{color:tint}]}>{gl('FINALE')} · {gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name).toUpperCase()}</Text>
    <Text style={s.bossName}>{capital(gl(PARTY_EVENT_FAMILY_COPY[event.family].boss))}</Text>
    <Text style={s.bossLine}>{gl(PARTY_EVENT_BOSS_TAGLINE[event.family])}</Text>
   </View>
  </View>

  <View style={s.between}><Text style={s.big}>{n(finale.tiersCleared)} / {PARTY_EVENT_FINALE_TIERS}</Text>
   <View style={s.badge}><Text style={s.badgeText}>{gl('Reward level {band} of 6').replace('{band}',String(finale.rewardBand))}</Text></View></View>
  <View style={s.ladder} accessible accessibilityLabel={outcome}>
   {ladder.map((state,index)=><View key={index} style={[s.rung,state==='cleared'&&s.rungCleared,state==='fell'&&s.rungFell]}>
    <Text style={[s.rungText,state==='cleared'&&s.rungTextCleared,state==='fell'&&s.rungTextFell]}>{index+1}</Text></View>)}
  </View>
  <Text style={s.strong}>{outcome}</Text>
  {finale.approach&&PARTY_EVENT_APPROACH_EFFECT[finale.approach]?<Text style={s.meta}>{gl('Your approach')}: {gl(partyEventVoteLabel(finale.approach))}. {gl(PARTY_EVENT_APPROACH_EFFECT[finale.approach])}</Text>:null}
  {toNext>0?<Text style={s.meta}>{gl(toNext===1?'One more tier would have reached reward level {band}.':'{tiers} more tiers would have reached reward level {band}.').replace('{tiers}',String(toNext)).replace('{band}',String(finale.rewardBand+1))}</Text>:null}

  {contributions.length?<View style={s.section}>
   <Text style={s.label}>{gl('Who did what')}</Text>
   {contributions.map(row=>{
    const share=Math.round((shares.get(row.accountId)??0)*100),support=Math.round(row.healing+row.shielding);
    const parts=[n(Math.round(row.damage))+' '+gl('damage'),support>0?n(support)+' '+gl('healed'):'',row.absorbedDamage>0?n(Math.round(row.absorbedDamage))+' '+gl('absorbed'):'',
     row.interrupts>0?n(row.interrupts)+' '+gl(row.interrupts===1?'interrupt':'interrupts'):''].filter(Boolean).join(' · ');
    return <View key={row.accountId} style={s.member}>
     <View style={s.between}><Text style={s.optionTitle} numberOfLines={1}>{names.get(row.accountId)??gl('Adventurer')}</Text>
      <Text style={s.roleTag}>{gl(PARTY_EVENT_ROLE_COPY[row.role])} · {share}% {gl('of damage')}</Text></View>
     <View style={s.memberTrack}><View style={[s.fill,{width:`${share}%`}]}/></View>
     <Text style={s.meta}>{parts}</Text>
    </View>;})}
  </View>:null}
 </View>;
}
