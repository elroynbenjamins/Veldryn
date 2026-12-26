import {useState} from 'react';
import {Image,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {PartyEventClassIdentity,partyEventCompanionName} from './PartyEventCombatCards';
import {PartyEventFinaleReplay} from './PartyEventFinaleReplay';
import {
 PARTY_EVENT_FINALE_TIERS,partyEventClock,partyEventTierSummaries,partyFinaleReplayTiers,partyEventTierLadder,partyEventTiersToNextBand,type PartyEventInstance,
} from '../../core/party-events-live';
import {PARTY_EVENT_BOSS_TAGLINE,PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_ROLE_COPY} from '../../content/party-event-content';
import {partyEventBannerArt,partyEventFamilyTint} from '../../theme/party-event-art';
import type {PartyEventShared} from './party-event-styles';

const capital=(text:string)=>text.replace(/^./,letter=>letter.toUpperCase());

/** The finale as a fight: the boss, how far up the twelve tiers the party climbed, where it
 * fell, and what each member did. */
export function PartyEventFinaleCard({event,n,s,gl,reduceMotion=false}:PartyEventShared&{reduceMotion?:boolean;event:PartyEventInstance}){
 const finale=event.finale!,names=new Map(event.members.map(member=>[member.accountId,member.name] as const));
 const art=partyEventBannerArt(event.family),tint=partyEventFamilyTint(event.family);
 const ladder=partyEventTierLadder(finale.tiersCleared),toNext=partyEventTiersToNextBand(finale.tiersCleared);
 const contributions=finale.contributions??[];
 const recorded=new Map((partyFinaleReplayTiers(finale.replay).slice(-1)[0]?.party??[]).map(member=>[member.by,member] as const));
 const cleared=finale.tiersCleared>=PARTY_EVENT_FINALE_TIERS;
 const [watching,setWatching]=useState(false),[allTiers,setAllTiers]=useState(false),[showTiers,setShowTiers]=useState(false);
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

  {toNext>0?<Text style={s.meta}>{gl(toNext===1?'One more tier would have reached reward level {band}.':'{tiers} more tiers would have reached reward level {band}.').replace('{tiers}',String(toNext)).replace('{band}',String(finale.rewardBand+1))}</Text>:null}

  {canWatch?<GameButton title={gl('Watch the finale')} onPress={()=>setWatching(true)}/>:null}
  {canWatch?<PartyEventFinaleReplay reduceMotion={reduceMotion} event={event} visible={watching} onClose={()=>setWatching(false)} gl={gl} n={n}/>:null}

  {contributions.length?<View style={s.section}>
   <Text style={s.cardTitle}>{gl('Combat performance')}</Text>
   {contributions.map(row=>{
    const actor=recorded.get(row.accountId),member=event.members.find(candidate=>candidate.accountId===row.accountId);
    const metrics=[{label:gl('damage'),value:row.damage},{label:gl('Damage taken'),value:row.damageTaken},{label:gl('healing'),value:row.healing},{label:gl('shield'),value:row.shielding},{label:gl('absorbed'),value:row.absorbedDamage},{label:gl('interrupts'),value:row.interrupts}];
    return <View key={row.accountId} style={s.lineupDetail}>
     <View style={s.between}><PartyEventClassIdentity classId={actor?.c} companionId={actor?.companionId} size={36}/>
      <View style={s.flex}><Text style={s.optionTitle}>{member?.name??names.get(row.accountId)??gl('Adventurer')}</Text><Text style={s.meta}>{gl(PARTY_EVENT_ROLE_COPY[row.role])}{actor?.companionId?' · '+partyEventCompanionName(actor.companionId):''}</Text></View>

     </View>
     <View style={s.contributionGrid}>{metrics.map(metric=><View key={metric.label} style={s.contributionCell}><Text style={s.label}>{metric.label}</Text><Text style={s.value}>{typeof metric.value==='number'&&Number.isFinite(metric.value)?n(Math.max(0,Math.round(metric.value))):'—'}</Text></View>)}</View>
    </View>;})}
   <Text style={s.meta}>{gl('Absorbed damage is not total damage tanked.')}</Text>
   <Text style={s.meta}>{gl('Companion contributions are not recorded separately.')}</Text>
  </View>:null}
  {summaries.length?<View style={s.section}><GameButton compact tone="secondary" title={gl(showTiers?'Hide tier details':'View tier details')} onPress={()=>setShowTiers(value=>!value)}/>
   {showTiers?<>
   <View style={s.between}><Text style={s.label}>{gl('Tier by tier')}</Text>
    {summaries.length>3?<GameButton compact tone="secondary" title={gl(allTiers?'Show the last 3':'Show all {count}').replace('{count}',String(summaries.length))} onPress={()=>setAllTiers(value=>!value)}/>:null}</View>
   {shownTiers.map(row=>{
    const text=row.cleared?gl('Cleared in {time}').replace('{time}',partyEventClock(row.seconds*1000))
     :row.reason==='wipe'?gl(row.formation?'The party fell after removing {percent}% of enemy health.':'The party fell with {percent}% of the boss down').replace('{percent}',String(row.percentDown))
     :gl(row.formation?'Time ran out after removing {percent}% of enemy health.':'Time ran out with {percent}% of the boss down').replace('{percent}',String(row.percentDown));
    return <View key={row.tier} style={s.member} accessible accessibilityLabel={gl('Tier {tier}').replace('{tier}',String(row.tier))+', '+text}>
     <View style={s.between}><Text style={[s.optionTitle,s.keep]}>{gl('Tier {tier}').replace('{tier}',String(row.tier))}</Text>
      <Text style={[row.cleared?s.meta:s.warn,s.remark]}>{text}</Text></View>
     <View style={s.memberTrack}><View style={[s.fill,row.cleared&&s.fillGood,{width:`${row.percentDown}%`}]}/></View>
    </View>;})}
  </>:null}</View>:null}

 </View>;
}
