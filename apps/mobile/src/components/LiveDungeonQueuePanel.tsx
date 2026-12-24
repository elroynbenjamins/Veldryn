import {timeUnits} from '../i18n/duration-format';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {liveDungeonRoleText,useLiveDungeonUiText} from '../i18n/live-dungeon-ui';
import React from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {DungeonQueueStatusV20} from '../core/live-dungeon-sunscar-v20';
import {formatWait} from '../core/live-dungeon-sunscar-v20';
export function LiveDungeonQueuePanel({queue,onCancel}:{queue:DungeonQueueStatusV20;onCancel?:()=>void}){
 const st=useSocialText(),ui=useLiveDungeonUiText(),language=useGameLanguage();
 return <View style={s.card}><Text style={s.eyebrow}>{st("LIVE DUNGEON")}</Text><Text style={s.title}>{queue.contentName}</Text><View style={s.row}><View><Text style={s.label}>{st("ROLE")}</Text><Text style={s.value}>{liveDungeonRoleText(language,queue.role)}</Text></View><View><Text style={s.label}>{st("WAITING")}</Text><Text style={s.value}>{timeUnits(language,formatWait(queue.waitSeconds))}</Text></View><View><Text style={s.label}>{st("FOUND")}</Text><Text style={s.value}>{queue.playersFound}/4</Text></View></View><Text style={s.note}>{ui('Team: 1 Tank · 2 Damage · 1 Support. Loadout locks at ready check.')}</Text><Pressable onPress={onCancel} style={s.button}><Text style={s.buttonText}>{st("Leave Queue")}</Text></Pressable></View>
}
const s=StyleSheet.create({card:{margin:12,padding:14,borderRadius:10,borderWidth:1,borderColor:'#66533b',backgroundColor:'#151b20',gap:9},eyebrow:{fontSize:9,fontWeight:'900',color:'#c79e62',letterSpacing:1},title:{fontSize:20,fontWeight:'900',color:'#f1dfbd'},row:{flexDirection:'row',justifyContent:'space-between',gap:8},label:{fontSize:8,fontWeight:'900',color:'#82919a'},value:{fontSize:13,fontWeight:'900',color:'#eef1f2'},note:{fontSize:10,lineHeight:14,color:'#9aa8af'},button:{alignSelf:'flex-start',paddingHorizontal:12,paddingVertical:9,borderRadius:7,borderWidth:1,borderColor:'#485762',backgroundColor:'#202b32'},buttonText:{fontSize:10,fontWeight:'900',color:'#d8e0e4'}});
