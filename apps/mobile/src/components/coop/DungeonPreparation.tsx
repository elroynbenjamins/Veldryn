import {contentText} from '../../i18n/content-text';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {FrostfallAmbient} from '../FrostfallAmbient';
import {useState,type ReactNode} from 'react';
import {Image,ImageBackground,Pressable,Text,View,type ImageSourcePropType} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {UiIcon} from '../UiIcon';
import {ExpeditionMarkIcon} from '../ExpeditionMarkIcon';
import {RoleBadge} from './CoopVisualKit';
import {t,type Language} from '../../i18n';
import {dungeonEnemyPortraitSource} from '../../theme/dungeon-enemy-art';

export function DungeonHero({source,label,description,title,facts,compact=false,onBack,backLabel='Back',frostfallSnow=false,reduceMotion=false}:{source?:ImageSourcePropType;label:string;description:string;title?:string;facts?:ReactNode;compact?:boolean;onBack?:()=>void;backLabel?:string;frostfallSnow?:boolean;reduceMotion?:boolean}){
 const C=useGameTheme();
 return <View style={{borderRadius:14,overflow:'hidden',borderWidth:1,borderColor:C.line,backgroundColor:C.panel}}>{source?<ImageBackground source={source} resizeMode="cover" accessibilityLabel={title??label} imageStyle={{width:'100%',height:'100%'}} style={{width:'100%',minHeight:compact?142:title?190:146,paddingTop:onBack?58:0,justifyContent:'flex-end'}}>{frostfallSnow?<FrostfallAmbient variant="snow" reduceMotion={reduceMotion}/>:null}<View style={{padding:14,gap:5,backgroundColor:'rgba(3,4,5,.66)'}}><Text style={{color:'#BFD4CA',fontSize:10,fontWeight:'600',letterSpacing:1.3}}>{label}</Text>{title?<Text accessibilityRole="header" style={{color:'#F1F4F5',fontSize:24,lineHeight:30,fontWeight:'600'}}>{title}</Text>:null}</View></ImageBackground>:<View style={{padding:14,paddingTop:onBack?58:14}}><Text accessibilityRole="header" style={{color:C.text,fontSize:24,fontWeight:'600'}}>{title??label}</Text></View>}{description?<Text style={{padding:12,fontSize:13,lineHeight:20,color:C.muted}}>{description}</Text>:null}{facts?<View style={{paddingHorizontal:10,paddingVertical:8,borderTopWidth:1,borderColor:C.line}}>{facts}</View>:null}{onBack?<Pressable accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={6} onPress={onBack} style={({pressed})=>({position:'absolute',top:10,left:10,width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1,borderColor:'rgba(255,255,255,.35)',backgroundColor:'rgba(6,9,12,.82)',opacity:pressed?.65:1})}><Text style={{fontSize:29,lineHeight:34,fontWeight:'600',color:'#F1F4F5'}}>‹</Text></Pressable>:null}</View>;
}
export function DungeonBossPreview({name,label}:{name:string;label:string}){
 const C=useGameTheme(),language=useGameLanguage(),shown=contentText(language,name),source=dungeonEnemyPortraitSource(name);
 return <View style={{flexDirection:'row',gap:12,alignItems:'center',padding:12,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel}}>{source?<Image source={source} accessibilityLabel={shown} resizeMode="contain" style={{width:64,height:64}}/>:<UiIcon name="dungeon" size={42}/>}<View style={{flex:1,gap:4}}><Text style={{fontSize:10,letterSpacing:1,color:C.special,fontWeight:'600'}}>{label}</Text><Text style={{fontSize:17,lineHeight:23,fontWeight:'600',color:C.text}}>{shown}</Text></View></View>;
}
export function DungeonDisclosure({title,children,initiallyOpen=false}:{title:string;children:ReactNode;initiallyOpen?:boolean}){
 const [open,setOpen]=useState(initiallyOpen),C=useGameTheme();
 return <View style={{borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel,overflow:'hidden'}}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} style={({pressed})=>({minHeight:48,padding:12,flexDirection:'row',gap:10,alignItems:'center',opacity:pressed?.7:1})}><Text style={{flex:1,color:C.text,fontSize:14,fontWeight:'500'}}>{title}</Text><Text style={{color:C.muted,fontSize:20}}>{open?'−':'+'}</Text></Pressable>{open?<View style={{padding:12,paddingTop:0,gap:12}}>{children}</View>:null}</View>;
}
export function DungeonPartyRoles({language,note}:{language:Language;note?:string}){
 const C=useGameTheme();return <View style={{gap:10}}><View style={{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between'}}>{(['tank','damage','damage','support'] as const).map((role,i)=><RoleBadge key={i} role={role} label={t(language,`coopUi.${role}`)}/>)}</View>{note?<Text style={{color:C.muted,fontSize:12,lineHeight:18}}>{note}</Text>:null}</View>;
}
export function DungeonReward({title,detail,source,currencyKind}:{title:string;detail?:string;source?:ImageSourcePropType;currencyKind?:'expedition'}){
 const C=useGameTheme(),isExpedition=currencyKind==='expedition'||title.toLowerCase().includes('expedition marks');return <View style={{flexDirection:'row',gap:12,alignItems:'center'}}><View style={{width:44,height:44,borderRadius:10,backgroundColor:isExpedition?C.accentSurface:C.specialSurface,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:isExpedition?C.accent:C.line}}>{source?<Image source={source} style={{width:36,height:36}} resizeMode="contain"/>:isExpedition?<ExpeditionMarkIcon/>:<UiIcon name="ward" size={28}/>}</View><View style={{flex:1,gap:3}}><Text style={{fontSize:16,lineHeight:22,fontWeight:'600',color:C.text}}>{title}</Text>{detail?<Text style={{fontSize:12,lineHeight:18,color:C.muted}}>{detail}</Text>:null}</View></View>;
}
