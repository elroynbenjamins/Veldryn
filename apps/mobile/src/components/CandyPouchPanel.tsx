import {useEffect,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {EventCandyKind} from '../content/live-events';
import {candyPouch} from '../core/candy-pouch';
import type {GameState} from '../core/types';
import {consumableDurationLabel} from '../core/timed-consumable-presentation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {typography} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {CandyCard} from './EventCandyPanel';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';

/** The Candy inventory: account-wide item tiles that open the candy's details and use action. */
export function CandyPouchPanel({state,busy=false,pendingKind,onUse}:{state:GameState;busy?:boolean;pendingKind?:EventCandyKind;onUse:(kind:EventCandyKind,companionId?:string,quantity?:number)=>unknown}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(text:string)=>localizeGameplay(language,text);
 const {height}=useWindowDimensions();
 const [now,setNow]=useState(()=>Date.now()),[openKind,setOpenKind]=useState<EventCandyKind|undefined>();
 useEffect(()=>{setNow(Date.now());const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[state]);
 const pouch=candyPouch(state,now);
 if(!pouch)return null;
 const rows=pouch.rows.filter(row=>row.charges>0||row.activeSeconds>0),open=pouch.rows.find(row=>row.kind===openKind);
 return <View>
  {rows.length?<View style={s.grid}>{rows.map(row=>{
   const icon=liveEventVisuals(row.candy.visualKey).candyIcon,active=row.activeSeconds>0;
   return <View key={row.kind} style={s.cell}>
    <Pressable accessibilityRole="button" accessibilityLabel={gl(row.name)+' ×'+row.charges.toLocaleString(language)+(active?' · '+gl('ACTIVE'):'')} onPress={()=>setOpenKind(row.kind)} style={({pressed})=>[s.tile,{borderColor:active?C.good:C.line,backgroundColor:active?C.goodSurface:C.panel2},pressed&&s.pressed]}>
     {icon?<Image accessible={false} source={icon} resizeMode="contain" style={s.icon}/>:null}
     <Text accessible={false} style={[s.quantity,{color:C.text,backgroundColor:C.panel}]}>×{row.charges.toLocaleString(language)}</Text>
    </Pressable>
    <Text accessible={false} numberOfLines={2} style={[s.name,{color:C.muted}]}>{gl(row.name)}</Text>
    {active?<Text accessible={false} numberOfLines={1} style={[s.name,{color:C.good}]}>{consumableDurationLabel(row.activeSeconds,language)}</Text>:null}
   </View>;
  })}</View>:<Text style={[s.empty,{color:C.muted}]}>{gl('Candy you earn at festivals is kept here.')}</Text>}
  <GameModalSurface visible={!!open} onClose={()=>setOpenKind(undefined)} surfaceStyle={{maxHeight:Math.min(height*.86,620)}}>
   {open?<>
    <GameModalHeader domain="inventory" eyebrow={gl('Candy')} title={gl(open.name)} onClose={()=>setOpenKind(undefined)} closeDisabled={busy}/>
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><CandyCard state={state} kind={open.kind} now={now} busy={busy} pendingKind={pendingKind} onUse={onUse}/></ScrollView>
   </>:null}
  </GameModalSurface>
 </View>;
}

const s=StyleSheet.create({grid:{flexDirection:'row',flexWrap:'wrap',gap:8},cell:{width:72,gap:4},tile:{width:72,height:72,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8},icon:{width:44,height:44},quantity:{position:'absolute',right:3,bottom:3,paddingHorizontal:4,borderRadius:7,overflow:'hidden',fontSize:9,lineHeight:14,fontWeight:'900'},name:{...typography.caption,fontSize:11,lineHeight:14},empty:{...typography.caption,textAlign:'center',paddingVertical:8},pressed:{opacity:.76}});
