import {useMemo} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {useSocialText} from '../i18n/social';
import {itemDef} from '../content/items';
import {gearStatsAtRank} from '../core/equipment-enhancement';
import {forgeInspectBaseStats,forgeInspectBonusStats,type ForgeBaseStats,type LiveForgeChatRow} from '../core/live-forge-chat';
import {rarityMeta,rarityNameColor} from '../core/item-rarity';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {StatIcon} from './StatIcon';

export function ForgeChatInspectModal({row,onClose,reduceMotion=false}:{row:LiveForgeChatRow;onClose:()=>void;reduceMotion?:boolean}){
 const st=useSocialText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const single=row.items.length===1;
 return <GameModalSurface visible onClose={onClose} reduceMotion={reduceMotion} presentation="dialog" surfaceStyle={s.surface}>
  <GameModalHeader title={single?row.forge.equipmentName:st('Crafted equipment ({count})',{count:row.items.length})} titleColor={single?rarityNameColor(row.forge.rarity,C.dark,C.text):C.text} onClose={onClose}/>
  <Text style={s.meta}>{st('Crafted by {name}',{name:row.forge.characterName})}</Text>
  <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
   {row.items.map(entry=>{
    let base:ForgeBaseStats|undefined;
    if(entry.itemId)try{const item=itemDef(entry.itemId);if(item.type==='gear'&&!entry.itemId.startsWith('WB64_'))base=gearStatsAtRank(entry.itemId,0);}catch{/* Unknown catalogue item: no guessed stats. */}
    const stats=entry.inspection?forgeInspectBaseStats(entry.inspection,base):[];
    const bonuses=entry.inspection?forgeInspectBonusStats(entry.inspection):[];
    const color=rarityNameColor(entry.forge.rarity,C.dark,C.text);
    return <View key={entry.id} style={[s.item,{borderLeftColor:rarityMeta(entry.forge.rarity).color}]}>
     {!single&&<Text style={[s.name,{color}]}>{entry.forge.equipmentName}</Text>}
     <Text style={s.meta}><Text style={{color,fontWeight:'700'}}>{rarityMeta(entry.forge.rarity).label}</Text> · {st('Quality')} {entry.forge.quality}/100</Text>
     {stats.length>0&&<View style={s.stats}>
      {stats.map(stat=><View key={stat.kind} style={s.stat} accessible accessibilityLabel={st(stat.label)+': '+stat.value}>
       <StatIcon kind={stat.kind} size={16}/><Text style={s.value}>{stat.value}</Text>
      </View>)}
     </View>}
     {entry.inspection&&!base&&<Text style={s.meta}>{st('Base stats unavailable for this equipment.')}</Text>}
     {bonuses.length>0&&<View style={s.bonuses}>
      {bonuses.map((bonus,index)=><View key={bonus.stat+':'+index} style={s.bonus}>
       <Text style={s.bonusLabel}>{st(bonus.label)}</Text><Text style={s.bonusValue}>{bonus.value}</Text>
      </View>)}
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
 name:{fontSize:13,lineHeight:18,fontWeight:'700'},
 meta:{fontSize:11,lineHeight:16,color:C.muted},
 stats:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:14,rowGap:4},
 stat:{flexDirection:'row',alignItems:'center',gap:4},
 value:{fontSize:13,lineHeight:18,fontWeight:'700',color:C.text,fontVariant:['tabular-nums']},
 bonuses:{flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:3},
 bonus:{flexDirection:'row',alignItems:'center',gap:4},
 bonusLabel:{fontSize:11,lineHeight:16,color:C.muted},
 bonusValue:{fontSize:11,lineHeight:16,fontWeight:'700',color:C.good},
 });}
