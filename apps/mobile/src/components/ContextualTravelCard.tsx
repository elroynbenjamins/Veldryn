import {useMemo} from 'react';
import {StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {WorkingTowardDestination} from '../core/working-toward';
import {contextualTravelObjective} from '../core/contextual-travel';
import {useGameplayText} from '../i18n/gameplay';
import {localizedItemName} from '../i18n/starter-item-names';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {ResourceArtwork} from './ResourceArtwork';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';

export function ContextualTravelCard({state,destination,busy,onTravel,onStart,onCancel}:{state:GameState;destination:WorkingTowardDestination;busy:boolean;onTravel:(regionId:string)=>unknown;onStart:()=>unknown;onCancel:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gt,gl,language}=useGameplayText(),{width,fontScale}=useWindowDimensions();
 const objective=contextualTravelObjective(state,destination);
 if(!objective)return null;
 const {region,current,chapter,area,node,monster,canTravel,canStart,atDestination,reason,title}=objective;
 const verb=node?.skillId==='mining'?'Travel & Mine':node?.skillId==='woodcutting'?'Travel & Chop':node?.skillId==='fishing'?'Travel & Fish':node?'Travel & Gather':'Travel & Fight';
 const startLabel=atDestination?gt('Start selected activity'):gt(verb);
 return <View style={s.card} accessibilityLabel={gt('Travel objective')}>
   <View style={s.head}><Text style={s.kicker}>{gt('Travel objective')}</Text><GameButton compact tone="secondary" title={gt('Cancel travel objective')} disabled={busy} onPress={onCancel}/></View>
   <View style={s.row}>
     {node?<ResourceArtwork itemId={node.itemId} size={44}/>:<View style={s.art}><ZoneSceneArtwork regionId={area?.id??region.id}/></View>}
     <View style={s.flex}><Text style={s.title}>{gl(title)}</Text>
      <Text style={s.meta}>{node?localizedItemName(language,node.itemId)+' · '+gl(node.skillId)+' Lv '+node.unlockLevel:monster?gl(monster.name)+' · Lv '+monster.unlockLevel:gl(destination.detail)}</Text>
      <Text style={s.location}>{[chapter?.name,region.name,area?.name].filter((name,i,all)=>!!name&&all.indexOf(name)===i).map(name=>gl(name)).join(' · ')}</Text>
     </View>
   </View>
   <Text style={s.route}>{gl(current?.name??'')} → {gl(region.name)}</Text>
   {reason?<Text style={s.warning}>{gl(reason)}</Text>:<Text style={s.hint}>{canStart?gt('Travel stops regional activities; starting replaces your current activity.'):gt('Open the selected destination after travel.')}</Text>}
   <View style={[s.actions,(width<360||fontScale>=1.25)&&s.stack]}>
    <View style={s.flex}><GameButton compact tone="secondary" title={atDestination?gt('Open selected destination'):gt('Travel Only')} disabled={busy||!canTravel} onPress={()=>onTravel(region.id)}/></View>
    {canStart?<View style={s.flex}><GameButton compact title={startLabel} loading={busy} onPress={onStart} colors={{backgroundColor:C.goodSurface,borderColor:C.good,textColor:C.good}}/></View>:null}
   </View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 card:{gap:8,padding:10,borderWidth:1,borderColor:C.info,borderRadius:11,backgroundColor:C.infoSurface},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
 kicker:{fontSize:11,fontWeight:'900',letterSpacing:.5,color:C.info,textTransform:'uppercase'},
 row:{flexDirection:'row',gap:9,alignItems:'center'},flex:{flex:1,minWidth:0},
 art:{height:44,width:44,borderRadius:7,overflow:'hidden'},
 title:{fontSize:15,fontWeight:'800',color:C.text},meta:{fontSize:11,color:C.muted,marginTop:2},
 location:{fontSize:11,color:C.info,fontWeight:'700',marginTop:3},
 route:{fontSize:12,color:C.text,fontWeight:'700'},hint:{fontSize:11,lineHeight:15,color:C.muted},
 warning:{fontSize:11,lineHeight:15,color:C.warning},
 actions:{flexDirection:'row',gap:8},stack:{flexDirection:'column'}
});}
