import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {EventMilestone,EventReward,LiveEventDef} from '../content/live-events';
import {eventCandies} from '../content/live-events';
import {eventRewardDurationLabel} from '../core/event-shop-presentation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {eventRewardText} from '../i18n/event-rewards';
import {formatLocalizedNumber} from '../i18n/translator';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {RewardArt,eventRewardRarity} from './EventRewardArt';

export function kindLabel(reward:EventReward){
 const names:Record<EventReward['kind'],string>={pet:'Pet',companion:'Companion',emote:'Emote',title:'Title',candy:'Consumable',gold:'Gold',companion_essence:'Companion Essence',bondstones:'Bondstone',crafting_material:'Equipment resource',profile_icon:'Profile icon',background:'Personal profile background',border:'Border',guild_name_color:'Guild name color',guild_frame:'Guild frame',guild_banner:'Guild banner'};
 return names[reward.kind];
}
export function description(reward:EventReward,definition:LiveEventDef){
 if(reward.kind==='candy')return eventCandies(definition).find(row=>row.id===reward.id)?.description??'Event consumable.';
 if(reward.kind==='gold')return `Adds ${(reward.quantity??0).toLocaleString()} Gold to this character.`;
 if(reward.kind==='companion_essence')return `Adds ${(reward.quantity??0).toLocaleString()} Companion Essence to your account.`;
 if(reward.kind==='bondstones')return `Adds ${(reward.quantity??0).toLocaleString()} Bondstone to your account.`;
 if(reward.kind==='crafting_material')return `Adds ${reward.quantity??100} ${reward.name.replace(/ ×100$/,'')} to the shared Bank. Requires unlocked Tier ${reward.tier} equipment crafting; one bundle per UTC week.`;
 if(reward.kind==='background')return 'Permanent background for your personal profile card. Equip it from Character → Customize → Backgrounds after unlocking.';
 return `Permanent ${kindLabel(reward).toLowerCase()} · Account unlock`;
}

export function EventRewardDetails({milestone,definition,onClose,progress,status,reduceMotion}:{milestone:EventMilestone|null;definition:LiveEventDef;onClose:()=>void;progress?:number;status?:string;reduceMotion?:boolean}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(value:string)=>localizeGameplay(language,value),n=(value:number)=>formatLocalizedNumber(language,value);
 return <GameModalSurface visible={milestone!==null} presentation="sheet" reduceMotion={reduceMotion} onClose={onClose}>
 {milestone?<View style={s.shell}><GameModalHeader domain="events" eyebrow={gl(kindLabel(milestone.reward))} title={gl(milestone.reward.name)} onClose={onClose}/>
 <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.body}><View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
 <View style={s.row}><RewardArt reward={milestone.reward} definition={definition} size={92}/><View style={s.grow}><Text style={[s.rarity,{color:eventRewardRarity[milestone.reward.rarity]}]}>{gl(milestone.reward.rarity).toLocaleUpperCase(language)} · {gl(kindLabel(milestone.reward))}{eventRewardDurationLabel(milestone.reward,definition,language)?' · '+eventRewardDurationLabel(milestone.reward,definition,language).toLocaleUpperCase(language):''}</Text><Text style={[s.copy,{color:C.text}]}>{gl(description(milestone.reward,definition))}</Text>{milestone.reward.quantity!=null?<Text style={[s.copy,{color:C.text}]}>×{n(milestone.reward.quantity)}</Text>:null}</View></View>
 <View style={[s.requirement,{backgroundColor:C.panel2}]}><Text style={[s.copy,{color:C.text}]}>{eventRewardText(language,'{points} reputation',{points:n(milestone.points)})}</Text>{progress!=null?<Text style={[s.copy,{color:C.muted}]}>{n(progress)} / {n(milestone.points)}</Text>:null}<Text style={[s.copy,{color:C.muted}]}>{status??gl('Preview only')}</Text></View>
 </View></ScrollView></View>:null}
 </GameModalSurface>;
}
const s=StyleSheet.create({shell:{flexShrink:1},body:{paddingTop:8,paddingBottom:16},card:{borderWidth:1,borderRadius:12,padding:12,gap:12},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:12},grow:{flex:1,minWidth:120,gap:5},rarity:{fontSize:12,lineHeight:17,fontWeight:'800'},copy:{fontSize:13,lineHeight:19},requirement:{padding:10,borderRadius:8,gap:4}});
