import {Text,StyleSheet,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileT} from '../i18n/profile';
import {useGameTheme} from '../theme/ThemeContext';
import {typography} from '../theme/theme';
import {UiIcon} from './UiIcon';

export function accountCreationDayFromSession(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const timestamp=new Date(value);
 return Number.isFinite(timestamp.getTime())?timestamp.toISOString().slice(0,10):null;
}
export function formatProfileAccountDay(value:unknown,language:string):string|null{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const date=new Date(value+'T00:00:00.000Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return null;
 return date.toLocaleDateString(language,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
}
export function ProfileAccountSince({day}:{day?:string|null}){
 const language=useGameLanguage(),C=useGameTheme(),date=formatProfileAccountDay(day,language);
 if(!date)return null;
 const label=language==='ru'?`Искатель приключений с ${date}`:language==='tr'?`${date} tarihinden beri maceracı`:profileT(language,'Adventurer since {date}',{date});
 return <View style={s.row}><UiIcon name="calendar" size={18}/><Text style={[s.label,{color:C.muted}]}>{label}</Text></View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:4},label:{...typography.caption,flexShrink:1}});
