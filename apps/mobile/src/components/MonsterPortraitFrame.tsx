import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {visualText} from '../i18n/visuals';
import {useEffect,useMemo,useRef} from 'react';
import {balanceZone} from '../core/balance-zone';
import {Animated,Easing,Image,StyleSheet,Text,View} from 'react-native';
import type {MonsterDef} from '../content/monsters';
import {monsterPortraitSource,regionalMonsterPortraitAtlas,regionalMonsterPortraitCell,REGIONAL_MONSTER_CELL,REGIONAL_MONSTER_SHEET_SIZE,newRegionalMonsterPortraitAtlas,newRegionalMonsterPortraitCell,NEW_REGIONAL_MONSTER_CELL,NEW_REGIONAL_MONSTER_SHEET_SIZE} from '../theme/monster-assets';
import {radii,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function MonsterPortraitFrame({monster,size=96,active=false,framed=true,reduceMotion=false,silhouette=false}:{monster:MonsterDef;size?:number;active?:boolean;framed?:boolean;reduceMotion?:boolean;/** Draw only the dark outline shape, for an enemy that has not appeared yet. */silhouette?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const language=useGameLanguage(),tr=(source:string,params?:Record<string,string|number>)=>visualText(language,source,params);
  const accent=monster.boss?'#e2ad52':balanceZone(monster.zone)==='Sunscar'?'#d7a164':balanceZone(monster.zone)==='Frostmarch'?'#8fc4dd':monster.level>=20?'#a783d8':monster.level>=10?'#5ea3c7':C.good;
  const portrait=monsterPortraitSource(monster.id),regionalCell=regionalMonsterPortraitCell(monster.id);
  const newCell=newRegionalMonsterPortraitCell(monster.id);
  const activeCell=newCell??regionalCell;
  const activeAtlas=newCell?newRegionalMonsterPortraitAtlas:regionalMonsterPortraitAtlas;
  const activeCellSize=newCell?NEW_REGIONAL_MONSTER_CELL:REGIONAL_MONSTER_CELL;
  const activeSheetSize=newCell?NEW_REGIONAL_MONSTER_SHEET_SIZE:REGIONAL_MONSTER_SHEET_SIZE;
  const pulse=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    pulse.setValue(0);
    if(!active||reduceMotion)return;
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(pulse,{toValue:1,duration:620,easing:Easing.inOut(Easing.quad),useNativeDriver:true}),
      Animated.timing(pulse,{toValue:0,duration:620,easing:Easing.inOut(Easing.quad),useNativeDriver:true}),
    ]));
    loop.start();return()=>loop.stop();
  },[active,pulse,reduceMotion]);
  const scale=pulse.interpolate({inputRange:[0,1],outputRange:[1,1.035]});
  const shade=silhouette?{tintColor:'#04080C'}:undefined;
  return <Animated.View accessibilityLabel={tr('{name} pixel portrait',{name:monster.name})} style={[s.frame,!framed&&s.unframed,{width:size,height:size,borderColor:active?C.accent:accent},active&&framed&&s.active,{transform:[{scale}]}]}>
    {portrait?<Image source={portrait} resizeMode="contain" fadeDuration={0} style={[{width:size-10,height:size-10},shade]}/>:activeCell?<View style={{width:size-10,height:size-10,overflow:'hidden'}}><Image source={activeAtlas} resizeMode="stretch" fadeDuration={0} style={[{position:'absolute',width:(size-10)/activeCellSize*activeSheetSize,height:(size-10)/activeCellSize*activeSheetSize,left:-activeCell.column*(size-10),top:-activeCell.row*(size-10)},shade]}/></View>:<View style={[s.fallback,{width:size-10,height:size-10,borderColor:accent}]}><Text style={[s.fallbackMark,{color:accent}]}>{monster.name.slice(0,1).toUpperCase()}</Text></View>}
    {active&&!reduceMotion&&<Animated.View pointerEvents="none" style={[s.activeGlow,{opacity:pulse.interpolate({inputRange:[0,1],outputRange:[.08,.28]})}]}/>}
    {framed&&<View style={[s.level,{backgroundColor:accent}]}><Text style={s.levelText}>{monster.boss?tr('BOSS'):tr('LV {level}',{level:monster.level})}</Text></View>}
  </Animated.View>;
}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({fallback:{alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm,backgroundColor:'#0e1720'},fallbackMark:{fontSize:30,fontWeight:'900',opacity:.78},unframed:{borderWidth:0,backgroundColor:'transparent'},frame:{alignItems:'center',justifyContent:'center',overflow:'hidden',borderWidth:2,borderRadius:radii.md,backgroundColor:'#09121a'},active:{borderWidth:3},activeGlow:{...StyleSheet.absoluteFill,borderWidth:2,borderColor:C.accent,borderRadius:radii.md},corner:{position:'absolute',width:9,height:9,borderWidth:1},topLeft:{left:3,top:3,borderRightWidth:0,borderBottomWidth:0},topRight:{right:3,top:3,borderLeftWidth:0,borderBottomWidth:0},bottomLeft:{left:3,bottom:3,borderRightWidth:0,borderTopWidth:0},bottomRight:{right:3,bottom:3,borderLeftWidth:0,borderTopWidth:0},level:{position:'absolute',right:3,bottom:3,borderRadius:3,paddingHorizontal:4,paddingVertical:1},levelText:{fontSize:8,color:'#071018',fontWeight:'900'}});
