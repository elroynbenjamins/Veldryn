/** Controlled character picker. Real clients pass server-verified eligibility
 * and submit exact IDs. The recorded preview permits only recorded lineups. */
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import type {ClassId} from '../core/types';
export interface WorldBossHeroOptionV128{characterId:string;name:string;classId:string;role:string;level?:number;combatPower?:number;unavailableReason?:string;}
export function WorldBossHeroPickerV128({heroes,selected,onChange,disabled=false,allowedLineups}:{heroes:readonly WorldBossHeroOptionV128[];selected:readonly string[];onChange:(ids:string[])=>void;disabled?:boolean;allowedLineups?:readonly (readonly string[])[]}){
 const C=useGameTheme();
 const same=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(id=>b.includes(id));
 const valid=(ids:readonly string[])=>ids.length>=1&&ids.length<=3&&(!allowedLineups||allowedLineups.some(a=>same(a,ids)));
 return <View style={{gap:8}}>
  <View style={styles.row}><Text style={{color:C.text,fontWeight:'800',fontSize:16}}>Your raid party</Text><Text style={{color:C.accent,fontWeight:'800'}}>{selected.length} / 3</Text></View>
  <Text style={{color:C.muted,fontSize:12}}>Select one to three of your own characters. One attempt is used for the entire party.</Text>
  <View style={styles.grid}>{heroes.map(hero=>{
   const active=selected.includes(hero.characterId);
   const next=active?selected.filter(id=>id!==hero.characterId):[...selected,hero.characterId];
   const blocked=disabled||!!hero.unavailableReason||next.length>3;
   const art=classEmblemIconArtwork[hero.classId as ClassId];
   return <Pressable key={hero.characterId} accessibilityRole="checkbox" accessibilityState={{checked:active,disabled:blocked}} disabled={blocked}
    onPress={()=>onChange(next)} style={[styles.hero,{borderColor:active?C.selectionLine:C.line,backgroundColor:active?C.selection:C.panel2,opacity:blocked&&!active?.5:1}]}>
    <View style={styles.row}>{art?<Image source={art} style={styles.icon}/>:<Text style={{color:C.accent,fontSize:23}}>◇</Text>}<Text style={{color:active?C.good:C.muted,fontWeight:'800'}}>{active?'✓':'+'}</Text></View>
    <Text numberOfLines={1} style={{color:C.text,fontWeight:'800'}}>{hero.name}</Text>
    <Text style={{color:hero.role==='tank'?C.info:hero.role==='support'?C.good:C.warning,fontSize:12,fontWeight:'700'}}>{hero.role.charAt(0).toUpperCase()+hero.role.slice(1)}</Text>
    {hero.level!==undefined?<Text style={{color:C.muted,fontSize:11}}>Lv. {hero.level}</Text>:null}
    {hero.combatPower!==undefined?<Text style={{color:C.muted,fontSize:11}}>{hero.combatPower.toLocaleString()} CP</Text>:null}
    {hero.unavailableReason?<Text style={{color:C.warning,fontSize:11}}>{hero.unavailableReason}</Text>:null}
   </Pressable>;
  })}</View>
  {allowedLineups?<><Text style={{color:C.muted,fontSize:11}}>Recorded preview: only the saved lineups can be played. Select a preset to try one.</Text>
   <View style={styles.grid}>{allowedLineups.map((ids,i)=><Pressable key={i} accessibilityRole="button" disabled={disabled} onPress={()=>onChange([...ids])} style={[styles.preset,{borderColor:same(ids,selected)?C.accent:C.line}]}><Text style={{color:C.text,fontWeight:'700'}}>{ids.length} {ids.length===1?'hero':'heroes'}</Text></Pressable>)}</View></>:null}
  {!valid(selected)?<Text style={{color:C.warning,fontSize:12}}>{selected.length===0?'Choose at least one hero.':'This lineup is not recorded in the preview.'}</Text>:null}
 </View>;
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},grid:{flexDirection:'row',flexWrap:'wrap',gap:6},hero:{flexGrow:1,flexBasis:95,minWidth:88,padding:9,borderRadius:10,borderWidth:1,gap:4},icon:{width:34,height:34},preset:{flex:1,minHeight:44,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center'}});
