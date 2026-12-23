import {useState} from 'react';
import {Image,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {PartyEventFinaleReplay} from './PartyEventFinaleReplay';
import {
 PARTY_EVENT_FINALE_TIERS,partyEventClock,partyEventDamageShares,partyEventTierSummaries,partyFinaleReplayTiers,partyEventTierLadder,partyEventTiersToNextBand,type PartyEventInstance,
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
 const [watching,setWatching]=useState(false),[allTiers,setAllTiers]=useState(false);
 const canWatch=partyFinaleReplayTiers(finale.replay).length>0;
 // The tiers that decided the result come first; the easy early ones are one tap away.
 const summaries=partyEventTierSummaries(finale.tiers),shownTiers=allTiers?summaries:summaries.slice(-3);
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

  {canWatch?<GameButton title={gl('Watch the finale')} onPress={()=>setWatching(true)}/>:null}
  {canWatch?<PartyEventFinaleReplay event={event} visible={watching} onClose={()=>setWatching(false)} gl={gl} n={n}/>:null}

  {summaries.length?<View style={s.section}>
   <View style={s.between}><Text style={s.label}>{gl('Tier by tier')}</Text>
    {summaries.length>3?<GameButton compact tone="secondary" title={gl(allTiers?'Show the last 3':'Show all {count}').replace('{count}',String(summaries.length))} onPress={()=>setAllTiers(value=>!value)}/>:null}</View>
   {shownTiers.map(row=>{
    const text=row.cleared?gl('Cleared in {time}').replace('{time}',partyEventClock(row.seconds*1000))
     :row.reason==='wipe'?gl('The party fell with {percent}% of the boss down').replace('{percent}',String(row.percentDown))
     :gl('Time ran out with {percent}% of the boss down').replace('{percent}',String(row.percentDown));
    return <View key={row.tier} style={s.member} accessible accessibilityLabel={gl('Tier {tier}').replace('{tier}',String(row.tier))+', '+text}>
     <View style={s.between}><Text style={s.optionTitle}>{gl('Tier {tier}').replace('{tier}',String(row.tier))}</Text>
      <Text style={row.cleared?s.meta:s.warn}>{text}</Text></View>
     <View style={s.memberTrack}><View style={[s.fill,row.cleared&&s.fillGood,{width:`${row.percentDown}%`}]}/></View>
    </View>;})}
  </View>:null}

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
