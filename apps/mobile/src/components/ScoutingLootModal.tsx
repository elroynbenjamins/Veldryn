import {useEffect,useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {ITEMS} from '../content/items';
import type {ScoutingClaimLoot} from '../core/scouting-claim-loot';
import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {scoutingAdventureText} from '../i18n/scouting-adventure-copy';
import {SCOUTING_LOOT_COPY} from '../i18n/scouting-loot-copy';
import {playSound} from '../storage/audio';
import {companionArtSource} from '../theme/companion-art';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ResourceIcon} from './ResourceIcon';

/** Everything one Scouting claim paid out, in one place. */
export function ScoutingLootModal({loot,title,discovery,reduceMotion,onClose,onInventory}:{loot:ScoutingClaimLoot;title:string;discovery?:string;reduceMotion:boolean;onClose:()=>void;onInventory?:()=>void}){
 const C=useGameTheme(),language=useGameLanguage(),copy=SCOUTING_LOOT_COPY[language],s=useMemo(()=>makeStyles(C),[C]),{height,fontScale,width}=useWindowDimensions();
 useEffect(()=>{playSound(loot.rare?'rare_drop':'reward_collect');},[loot]); // eslint-disable-line react-hooks/exhaustive-deps
 const itemName=(itemId:string)=>contentText(language,ITEMS.find(i=>i.id===itemId)?.name??itemId.replace(/_/g,' '));
 const n=(value:number)=>value.toLocaleString(language);
 // Tiles stay wordless; a tap shows that item's name for a moment.
 const [named,setNamed]=useState<string>();
 useEffect(()=>{if(!named)return;const timer=setTimeout(()=>setNamed(undefined),2500);return()=>clearTimeout(timer);},[named]);
 // Shared labels say "(each)"; here every companion has its own line.
 const perCompanion=(key:'companionXp'|'bondXp')=>scoutingAdventureText(language,key).replace(/\s*\(.*\)$/,'');
 const tiles=[
  ...loot.items.map(row=>({id:row.itemId,label:itemName(row.itemId),quantity:row.quantity})),
  ...(loot.gold?[{id:'gold',label:scoutingAdventureText(language,'gold'),quantity:loot.gold}]:[]),
  ...(loot.essence?[{id:'essence',label:scoutingAdventureText(language,'essence'),quantity:loot.essence}]:[]),
  ...(loot.bondstones?[{id:'bondstones',label:copy.bondstones,quantity:loot.bondstones}]:[]),
 ];
 const xp=[
  ...(loot.explorationXp?['+'+n(loot.explorationXp)+' '+scoutingAdventureText(language,'explorationXp')]:[]),
  ...(loot.masteryXp?['+'+n(loot.masteryXp)+' '+scoutingAdventureText(language,'masteryXp')]:[]),
 ];
 const hasInventoryLoot=!!loot.rare||loot.items.length>0;
 const stack=width<360||fontScale>=1.25;
 return <GameModalSurface visible presentation="dialog" reduceMotion={reduceMotion} onClose={onClose} backdropLabel={copy.next} surfaceStyle={s.dialog}>
  <GameModalHeader eyebrow={copy.title+(loot.grade?' · '+copy.grade+' '+loot.grade:'')} title={title} onClose={onClose}/>
  <ScrollView style={{maxHeight:Math.max(160,height*0.62),flexGrow:0}} contentContainerStyle={s.content} persistentScrollbar showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   {discovery?<Text style={s.discovery}>{discovery}</Text>:null}
   {loot.rare?<View accessible accessibilityLabel={scoutingAdventureText(language,'rareDiscovery')+': '+itemName(loot.rare.itemId)+' ×'+n(loot.rare.quantity)} style={s.rare}><ResourceIcon resourceId={loot.rare.itemId} size={40}/><View style={s.grow}><Text style={s.rareLabel}>{scoutingAdventureText(language,'rareDiscovery')}</Text><Text style={s.name}>{itemName(loot.rare.itemId)} ×{n(loot.rare.quantity)}</Text></View></View>:null}
   {tiles.length?<><Text style={s.section}>{copy.items}</Text><View style={s.grid}>{tiles.map((tile,index)=>{const open=named===tile.id,column=index%4;return <Pressable key={tile.id} accessibilityRole="button" accessibilityLabel={tile.label+' ×'+n(tile.quantity)} onPress={()=>setNamed(open?undefined:tile.id)} style={[s.tile,open&&s.tileOpen]}><ResourceIcon resourceId={tile.id} size={36}/><Text style={s.quantity}>×{n(tile.quantity)}</Text>{open?<View pointerEvents="none" style={[s.bubbleAnchor,column===0?s.bubbleLeft:column===3?s.bubbleRight:s.bubbleCenter]}><Text numberOfLines={2} style={s.bubble}>{tile.label}</Text></View>:null}</Pressable>;})}</View></>:null}
   {loot.companions.map(row=>{const art=companionArtSource(row.companionId),name=contentText(language,companionServerDefinition(row.companionId)?.name??row.companionId);return <View key={row.companionId} style={s.companion}>{art?<Image accessible={false} source={art} resizeMode="contain" style={s.companionArt}/>:null}<View style={s.grow}><Text style={s.name}>{name}</Text><Text style={s.meta}>{[row.companionXp?'+'+n(row.companionXp)+' '+perCompanion('companionXp'):'',row.bondXp?'+'+n(row.bondXp)+' '+perCompanion('bondXp'):''].filter(Boolean).join(' · ')}</Text></View></View>;})}
   {xp.length?<View style={s.xp}>{xp.map(line=><Text key={line} style={s.xpLine}>{line}</Text>)}</View>:null}
  </ScrollView>
  <View style={[s.actions,stack&&s.actionsStack]}>
   {onInventory&&hasInventoryLoot?<View style={[s.action,stack&&s.actionStack]}><GameButton title={copy.inventory} tone="secondary" onPress={onInventory}/></View>:null}
   <View style={[s.action,stack&&s.actionStack]}><GameButton testID="scouting-loot-continue" title={copy.next} onPress={onClose}/></View>
  </View>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 dialog:{gap:spacing.sm},content:{gap:spacing.sm},grow:{flex:1,minWidth:0},
 discovery:{...typography.bodyStrong,color:C.good},
 rare:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:2,borderColor:C.accent,borderRadius:radii.sm,backgroundColor:C.panel2},
 rareLabel:{...typography.caption,color:C.accent,fontWeight:'900'},
 name:{...typography.bodyStrong,color:C.text},meta:{...typography.caption,color:C.muted},
 section:{...typography.caption,color:C.muted,fontWeight:'900',marginBottom:2},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tile:{width:'23%',flexGrow:0,alignItems:'center',gap:2,paddingVertical:6,paddingHorizontal:3,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 quantity:{...typography.bodyStrong,color:C.text,fontWeight:'900'},
 tileOpen:{borderColor:C.accent,zIndex:1},
 bubbleAnchor:{position:'absolute',bottom:'100%',marginBottom:-10,width:160},bubbleLeft:{left:0,alignItems:'flex-start'},bubbleCenter:{alignItems:'center',alignSelf:'center'},bubbleRight:{right:0,alignItems:'flex-end'},
 bubble:{fontSize:11,lineHeight:14,fontWeight:'800',color:C.text,textAlign:'center',paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.accent,borderRadius:radii.sm,backgroundColor:C.panel,overflow:'hidden'},
 companion:{flexDirection:'row',alignItems:'center',gap:spacing.sm},companionArt:{width:36,height:36},
 xp:{gap:2,borderTopWidth:1,borderTopColor:C.line,paddingTop:spacing.sm},xpLine:{...typography.caption,color:C.accent,fontWeight:'800'},
 actions:{flexDirection:'row',gap:spacing.sm},actionsStack:{flexDirection:'column'},action:{flex:1},actionStack:{flex:0,width:'100%'},
});}
