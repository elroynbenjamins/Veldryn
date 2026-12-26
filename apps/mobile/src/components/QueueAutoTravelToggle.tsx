import {useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {activityQueueCrossRegionAllowed} from '../core/activity-queue';
import {useGameplayText} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {queueUiText} from '../i18n/activity-queue-ui';
import {accountText} from '../i18n/account';
export function QueueAutoTravelToggle({state,onChange,disabled=false}:{state:GameState;onChange?:(value:boolean)=>Promise<boolean>;disabled?:boolean}){
 const C=useGameTheme(),{gt,gl,language}=useGameplayText();const [busy,setBusy]=useState(false),[error,setError]=useState(false),lock=useRef(false);
 const entitled=activityQueueCrossRegionAllowed(state),on=entitled&&state.settings.autoTravelQueuedActivities===true;
 if(!entitled)return <View style={{padding:8,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel}}><Text style={{color:C.text,fontWeight:'700',fontSize:12}}>{queueUiText(language,'Current region only')}</Text><Text style={{color:C.muted,fontSize:11}}>{gt('VIP, VIP+ and Supporter can plan activities in unlocked regions.')}</Text></View>;
 const unavailable=disabled||busy||!onChange;
 const change=async()=>{if(unavailable||lock.current||!onChange)return;lock.current=true;setBusy(true);setError(false);try{if(!await onChange(!on))setError(true);}catch{setError(true);}finally{lock.current=false;setBusy(false);}};
 return <View style={{gap:3}}><Pressable accessibilityRole="switch" accessibilityLabel={accountText(language,'Auto-travel between queued activities')} accessibilityState={{checked:on,disabled:unavailable,busy}} disabled={unavailable} onPress={()=>void change()} style={{minHeight:56,padding:8,flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel}}><View style={{flex:1,minWidth:0,gap:2}}><Text style={{color:on?C.good:C.warning,fontSize:13,fontWeight:'800'}}>{queueUiText(language,'Auto-travel')} · {accountText(language,on?'On':'Off')}</Text><Text style={{color:C.muted,fontSize:11}}>{gt('VIP, VIP+ and Supporter can plan activities in unlocked regions.')}</Text></View><View accessible={false} style={{width:42,height:24,borderWidth:1,borderColor:on?C.selectionLine:C.lineStrong,backgroundColor:on?C.selection:C.panel2,borderRadius:12,padding:3,justifyContent:'center'}}><View style={{width:16,height:16,borderRadius:8,backgroundColor:on?C.good:C.muted,alignSelf:on?'flex-end':'flex-start'}}/></View></Pressable>{error?<Text accessibilityRole="alert" style={{fontSize:12,color:C.warning}}>{gl('Settings save was not confirmed. Please try again.')}</Text>:null}</View>;
}
