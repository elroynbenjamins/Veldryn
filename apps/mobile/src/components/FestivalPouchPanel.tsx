import {countText} from '../i18n/context-text';
import {Image,StyleSheet,Text,View} from 'react-native';
import type {EventCandyKind} from '../content/live-events';
import {festivalPouch} from '../core/festival-pouch';
import type {GameState} from '../core/types';
import {consumableDurationLabel} from '../core/timed-consumable-presentation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {radii,spacing,typography} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {EventCandyPanel} from './EventCandyPanel';
import {Panel} from './Panel';

/**
 * Event candy in the bag. Charges are account-wide and occupy no inventory or bank slot, so the
 * pouch counts charges instead of capacity and reuses the festival's own activation rules.
 */
export function FestivalPouchPanel({state,now,busy=false,pendingKind,onUse}:{state:GameState;now:number;busy?:boolean;pendingKind?:EventCandyKind;onUse:(kind:EventCandyKind,companionId?:string,quantity?:number)=>unknown}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(text:string)=>localizeGameplay(language,text);
 const pouch=festivalPouch(state,now);
 if(!pouch)return null;
 const visuals=liveEventVisuals(pouch.definition.visualKey);
 return <View style={s.stack}>
  <Panel accentColor={C.lineStrong}>
   <View style={s.heading}><View style={s.flex}><Text style={[s.kicker,{color:C.accent}]}>{gl(pouch.definition.name)}</Text><Text style={[s.title,{color:C.text}]}>{gl('Festival pouch')}</Text><Text style={[s.copy,{color:C.muted}]}>{gl('Shared by every character on this account. Festival candy takes no inventory or bank slots.')}</Text></View>{visuals.candyIcon?<Image accessible={false} source={visuals.candyIcon} resizeMode="contain" style={s.icon}/>:null}</View>
   <Text style={[s.copy,{color:C.text}]}>{gl('Charges held')} · {pouch.charges.toLocaleString(language)}</Text>
  </Panel>
  {pouch.live
   ?<EventCandyPanel state={state} definition={pouch.definition} eventActive={pouch.eventActive} busy={busy} pendingKind={pendingKind} onUse={onUse}/>
   :<Panel>
     <Text style={[s.title,{color:C.text}]}>{gl('Between festivals')}</Text>
     <Text style={[s.copy,{color:C.muted}]}>{gl('Held candy waits here until its festival returns. Boosts already running keep their remaining time.')}</Text>
     {pouch.rows.filter(row=>row.charges>0||row.activeSeconds>0).map(row=><View key={row.kind} style={[s.row,{borderColor:C.line,backgroundColor:C.panel2}]}><View style={s.flex}><Text style={[s.name,{color:C.text}]}>{gl(row.candy.name)}</Text>{row.activeSeconds>0?<Text style={[s.status,{color:C.good}]}>{gl('ACTIVE')} · {countText(language,consumableDurationLabel(row.activeSeconds,language),gl('remaining'))}</Text>:null}</View><Text style={[s.count,{color:C.accent}]}>×{row.charges.toLocaleString(language)}</Text></View>)}
    </Panel>}
 </View>;
}

const s=StyleSheet.create({stack:{gap:spacing.sm},heading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0,gap:3},kicker:{fontSize:10,lineHeight:14,fontWeight:'900',letterSpacing:1.1},title:{...typography.title},copy:{...typography.body,lineHeight:19},icon:{width:52,height:52},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderRadius:radii.sm},name:{...typography.bodyStrong},status:{fontSize:11,lineHeight:16,fontWeight:'800'},count:{fontSize:15,fontWeight:'900'}});
