import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {caravanStageText} from '../../i18n/context-text';
import {Image,Text,View} from 'react-native';
import {PARTY_EVENT_FAMILY_STAGE_NAMES,PARTY_EVENT_STAGE_NAMES} from '../../content/party-event-content';
import {partyEventBannerArt,partyEventFamilyTint,partySigilArt} from '../../theme/party-event-art';
import type {PartyEventFamily} from '../../core/party-events-live';
import type {PartyEventShared} from './party-event-styles';

/** The event's face: its picture, name and pitch, the time left and the Sigil balance. A story
 * without a picture yet gets a tinted placeholder with the Sigil as a watermark. */
export function PartyEventBanner({family,eyebrow,title,pitch,chips,sigils,s,gl,n}:PartyEventShared&{family:PartyEventFamily|null;eyebrow:string;title:string;
 pitch?:string;chips:readonly string[];sigils:number}){
 const art=partyEventBannerArt(family),tint=partyEventFamilyTint(family);
 return <View style={s.banner}>
  {art?<Image source={art} resizeMode="cover" style={s.bannerArt} accessibilityElementsHidden importantForAccessibility="no"/>
   :<><View style={[s.bannerTint,{backgroundColor:tint}]}/><Image source={partySigilArt} resizeMode="contain" style={s.bannerMark} accessibilityElementsHidden importantForAccessibility="no"/></>}
  {art?<View style={s.bannerScrim}/>:null}
  <View style={s.bannerTop}>
   <Text style={[s.eyebrow,{color:tint}]}>{eyebrow}</Text>
   <View style={s.wallet} accessible accessibilityLabel={gl('Party Sigils')+': '+n(sigils)}><Image source={partySigilArt} style={s.sigil}/><Text style={s.walletText}>{n(sigils)}</Text></View>
  </View>
  <View style={s.bannerBottom}>
   <Text style={s.bannerTitle} accessibilityRole="header">{title}</Text>
   {pitch?<Text style={s.bannerPitch}>{pitch}</Text>:null}
   {chips.length?<View style={s.bannerChips}>{chips.map(chip=><View key={chip} style={s.bannerChip}><Text style={s.bannerChipText}>{chip}</Text></View>)}</View>:null}
  </View>
 </View>;
}

/** The one line that says what to do now. */
export function PartyEventNextStepCard({text,s,gl}:Pick<PartyEventShared,'s'|'gl'>&{text:string}){
 return <View style={s.next} accessible accessibilityLabel={gl('Next step')+': '+text}>
  <View style={s.nextBar}/>
  <View style={s.flex}><Text style={s.nextEyebrow}>{gl('NEXT STEP')}</Text><Text style={s.nextText}>{text}</Text></View>
 </View>;
}

/** Gather, Decide, Prepare, Finale drawn as a road. `progress` is how far along each of the
 * three stages the party is (0 to 1); `stage` is the one in play, 4 once the goal is met, 0 for
 * a road shown only as an explanation. It is a picture of progress, not a control. */
export function PartyEventStageRoad({stage,progress,finaleDone=false,family,s,gl}:Pick<PartyEventShared,'s'|'gl'>&{stage:0|1|2|3|4;progress:readonly [number,number,number];finaleDone?:boolean;
 /** Names the stages after this story. Left out, the road uses the general names. */family?:PartyEventFamily|null}){
 const names=[...(family?PARTY_EVENT_FAMILY_STAGE_NAMES[family]:PARTY_EVENT_STAGE_NAMES),'Finale'];
 const half=(segment:number,second:boolean)=>{const value=progress[segment]??0;return Math.round(Math.max(0,Math.min(1,second?value*2-1:value*2))*100);};
 const language=useGameLanguage(),label=(name:string)=>caravanStageText(language,name,gl(name));
 const summary=stage===0?names.map(label).join(', '):gl('Stage {stage} of 4: {name}').replace('{stage}',String(stage)).replace('{name}',label(names[stage-1]));
 return <View style={s.road} accessible accessibilityLabel={summary}>
  {names.map((name,index)=>{
   const done=index<3?(progress[index]??0)>=1&&stage>index+1:finaleDone,on=stage===index+1;
   return <View key={name} style={s.roadStep}>
    <View style={s.roadLine}>
     <View style={[s.roadHalf,index===0&&s.roadHalfHidden]}>{index>0?<View style={[s.roadFill,{width:`${half(index-1,true)}%`}]}/>:null}</View>
     <View style={[s.roadNode,on&&s.roadNodeOn,done&&s.roadNodeDone]}>
      <Text style={[s.roadNodeText,on&&s.roadNodeTextOn,done&&s.roadNodeTextDone]}>{done?'✓':index===3?'★':String(index+1)}</Text></View>
     <View style={[s.roadHalf,index===3&&s.roadHalfHidden]}>{index<3?<View style={[s.roadFill,{width:`${half(index,false)}%`}]}/>:null}</View>
    </View>
    <Text style={[s.roadLabel,(on||done)&&s.roadLabelOn]} numberOfLines={1}>{label(name)}</Text>
   </View>;})}
 </View>;
}
