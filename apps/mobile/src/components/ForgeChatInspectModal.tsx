import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import {useMemo} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSocialText} from '../i18n/social';
import {itemDef,type ItemDef} from '../content/items';
import {gearStatsAtRank} from '../core/equipment-enhancement';
import {forgeInspectBaseStats,forgeInspectBonusStats,type ForgeBaseStats,type LiveForgeChatRow} from '../core/live-forge-chat';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {StatIcon} from './StatIcon';
import {EquipmentArtwork} from './EquipmentArtwork';
import {forgeChatRollQuality} from '../core/forge-chat-roll-quality';

function forgeGear(itemId:string|null):ItemDef|undefined{
 if(!itemId)return undefined;
 try{const item=itemDef(itemId);return item.type==='gear'?item:undefined;}catch{return undefined;}
}

export function ForgeChatInspectModal({row,onClose,reduceMotion=false}:{row:LiveForgeChatRow;onClose:()=>void;reduceMotion?:boolean}){
 const language=useGameLanguage();
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const single=row.items.length===1;
 const singleGear=single?forgeGear(row.items[0].itemId):undefined;
 return <GameModalSurface visible onClose={onClose} reduceMotion={reduceMotion} presentation="dialog" surfaceStyle={s.surface}>
  <GameModalHeader title={single?contentText(language,row.forge.equipmentName):st('Crafted equipment ({count})',{count:row.items.length})} titleColor={single?rarityNameColor(row.forge.rarity,C.dark,C.text):C.text} onClose={onClose}/>
  <Text style={s.meta}>{st('Crafted by {name}',{name:row.forge.characterName})}</Text>
  <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   {row.items.map(entry=>{
    const gear=single?singleGear:forgeGear(entry.itemId);
    let base:ForgeBaseStats|undefined;
    if(gear&&!gear.id.startsWith('WB64_'))base=gearStatsAtRank(gear.id,0);
    const stats=entry.inspection?forgeInspectBaseStats(entry.inspection,base):[];
    const bonuses=entry.inspection?forgeInspectBonusStats(entry.inspection):[];
    const color=rarityNameColor(entry.forge.rarity,C.dark,C.text);
    return <View key={entry.id} style={[s.item,{borderLeftColor:rarityMeta(entry.forge.rarity).color}]}>
     <View style={s.itemHeading}>
      {gear&&<EquipmentArtwork item={gear} rarity={entry.forge.rarity} size={48} framed/>}
      <View style={s.itemCopy}>
       {!single&&<Text style={[s.name,{color}]}>{contentText(language,entry.forge.equipmentName)}</Text>}
       <Text style={[s.meta,{color,fontWeight:'700'}]}>{contentText(language,rarityMeta(entry.forge.rarity).label)}</Text>
       <Text style={s.meta}>{st('Quality')} {entry.forge.quality}/100</Text>
      </View>
      {stats.length>0&&<View style={s.stats}>
       {stats.map(stat=><View key={stat.kind} style={s.stat} accessible accessibilityLabel={st(stat.label)+': '+stat.value}>
        <StatIcon kind={stat.kind} size={20}/><Text style={s.value}>{stat.value}</Text>
       </View>)}
      </View>}
     </View>
     {entry.inspection&&!base&&<Text style={s.meta}>{st('Base stats unavailable for this equipment.')}</Text>}
     {bonuses.length>0&&<View style={s.bonuses}>
      {bonuses.map((bonus,index)=>{
       const grade=forgeChatRollQuality(entry.itemId,entry.forge.rarity,bonus);
       const rollColor=grade?rarityNameColor(grade.quality,C.dark,C.text):C.text;
       return <View key={bonus.stat+':'+index} style={s.bonus}>
        <View style={s.bonusLine} accessible accessibilityLabel={st(bonus.label)+': '+bonus.value+(grade?', '+contentText(language,rarityMeta(grade.quality).label):'')}>
         <Text style={s.bonusLabel}>{st(bonus.label)}</Text><Text style={[s.bonusValue,{color:rollColor}]}>{bonus.value}</Text>
        </View>
        {grade&&<View style={s.rollTrack} accessible={false}><View style={[s.rollFill,{width:`${grade.percent}%`,backgroundColor:rarityMeta(grade.quality).color}]}/></View>}
       </View>;
      })}
     </View>}
     {!entry.inspection&&<Text style={s.meta}>{st('Detailed rolls unavailable for this announcement.')}</Text>}
    </View>;
   })}
  </ScrollView>
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 surface:{gap:6,maxWidth:400},scroll:{flexShrink:1},content:{gap:6,paddingBottom:2},
 item:{borderLeftWidth:2,paddingLeft:8,paddingVertical:5,gap:5},
 itemHeading:{flexDirection:'row',alignItems:'flex-start',gap:8},itemCopy:{flex:1,minWidth:0,gap:2},
 name:{fontSize:13,lineHeight:18,fontWeight:'700'},
 meta:{fontSize:11,lineHeight:16,color:C.muted},
 stats:{alignItems:'flex-end',gap:3,flexShrink:0},
 stat:{flexDirection:'row',alignItems:'center',gap:4},
 value:{fontSize:15,lineHeight:20,fontWeight:'700',color:C.text,fontVariant:['tabular-nums']},
 bonuses:{gap:6},
 bonus:{gap:3},bonusLine:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 rollTrack:{height:4,borderRadius:2,backgroundColor:C.line,overflow:'hidden'},rollFill:{height:4,borderRadius:2},
 bonusLabel:{fontSize:11,lineHeight:16,color:C.muted,flexShrink:1},
 bonusValue:{fontSize:11,lineHeight:16,fontWeight:'700',color:C.text},
 });}
