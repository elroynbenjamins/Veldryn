import {Text,View} from 'react-native';
import {useSocialText} from '../i18n/social';
import {useGameTheme} from '../theme/ThemeContext';
import type {GuildBossGearView} from '../core/guild-boss-attempt';

/**
 * One line above the Guild bosses: what the character's gear does to raid damage, and which build it is read from.
 * 100% is ordinary gear for the level; the number comes from the gear's stats and rolls, never from its tier.
 */
export function GuildBossGearStrip({gear}:{gear:GuildBossGearView}){
 const st=useSocialText(),C=useGameTheme();
 const tone=gear.percent>100?C.good:gear.percent<100?C.bad:C.text;
 const source=gear.buildName?st('Loadout: {name}',{name:gear.buildName}):st('Worn gear');
 return <View accessible accessibilityLabel={st('Gear damage {percent}%',{percent:gear.percent})+'. '+source+'. '+st('Better stats and rolls on your gear raise raid damage, from 80% to 125%.')}
  style={{borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel2,paddingHorizontal:12,paddingVertical:10,gap:4}}>
  <View style={{flexDirection:'row',alignItems:'baseline',gap:8}}>
   <Text style={{color:C.muted,fontSize:12,fontWeight:'800',letterSpacing:.4,textTransform:'uppercase'}}>{st('Gear damage')}</Text>
   <Text style={{color:tone,fontSize:18,fontWeight:'900',fontVariant:['tabular-nums']}}>{gear.percent}%</Text>
   <Text numberOfLines={1} style={{color:C.text,fontSize:13,fontWeight:'700',flex:1,textAlign:'right'}}>{source}</Text>
  </View>
  <Text style={{color:C.muted,fontSize:12,lineHeight:17}}>{st('Better stats and rolls on your gear raise raid damage, from 80% to 125%.')}</Text>
 </View>;
}
