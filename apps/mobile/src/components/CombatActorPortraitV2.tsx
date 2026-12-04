import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {IdentityArtwork} from './SocialIdentity';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {uiIcons} from '../theme/ui-icons';
import {regionalMonsterPortraitAtlas,REGIONAL_MONSTER_CELL,REGIONAL_MONSTER_SHEET_SIZE} from '../theme/monster-assets';
import {dungeonEnemyPortraitSource,dungeonEnemyRegionalPortraitCell} from '../theme/dungeon-enemy-art';
import {dungeonCombatAvatar} from '../core/dungeon-combat-avatars';
import {dungeonCombatPortraitSource} from '../theme/dungeon-combat-art';
import {combatPortraitPolicyV2,type CombatPortraitActorV2} from '../content/combat-portrait-policy-v2';
/** Render existing bundled portraits only. No account lookup: explicit null
 * is passed to IdentityArtwork when a public icon was not supplied.
 * Combat class is always the encounter class, not the profile's class.
 */
export function CombatActorPortraitV2({actor,enemy,focused,width,onPress}:{actor:CombatPortraitActorV2;enemy:boolean;focused:boolean;width:number;onPress?:()=>void}){
 const p=combatPortraitPolicyV2(actor,enemy,focused);
 const size=Math.max(24,Math.min(36,width-6));
 const borderColor=p.focused?'#D9BF78':enemy?'#C87979':'#46596C';
 const artwork=p.kind==='enemy'?dungeonEnemyPortraitSource(p.name):p.kind==='npc'?dungeonCombatPortraitSource(p.classId):undefined;
 const enemyCell=enemy&&!artwork?dungeonEnemyRegionalPortraitCell(p.name):undefined;
 const atlasSize=size/REGIONAL_MONSTER_CELL*REGIONAL_MONSTER_SHEET_SIZE;
 const role=p.role??dungeonCombatAvatar(p.classId)?.role;
 const roleLabel=role==='tank'?'Tank':role==='damage'?'Damage':role==='support'?'Support':'';
 const label=[p.name,p.classId,roleLabel,p.kind==='echo'?'Echo':undefined,p.kind==='npc'?'NPC':undefined,p.friend?'Friend':undefined,p.guildMember?'Guild member':undefined,p.focused?'You':undefined].filter(Boolean).join(', ');
 const body=<><View style={[s.portrait,{width:size+4,height:size+4,borderColor}]}>
  {p.kind==='player'||p.kind==='echo'?<IdentityArtwork name={p.name} profileIconId={p.profileIconId??null} className={p.classId} size={size}/>:enemyCell?<View style={{width:size,height:size,overflow:'hidden'}}><Image accessible={false} source={regionalMonsterPortraitAtlas} resizeMode="stretch" style={{position:'absolute',width:atlasSize,height:atlasSize,left:-enemyCell.column*size,top:-enemyCell.row*size}}/></View>:<Image accessible={false} source={artwork??(enemy?uiIcons.dungeon:uiIcons.account)} resizeMode="contain" style={{width:size,height:size}}/>}
  {p.classId?<View style={s.classBadge}><Image accessible={false} source={classEmblemIconArtwork[p.classId]} resizeMode="contain" style={s.classIcon}/></View>:null}
  <View style={s.relationships}>
   {p.friend?<View style={[s.badge,{borderColor:'#8DBDF5'}]}><Image accessible={false} source={uiIcons.friends} style={s.badgeIcon}/></View>:null}
   {p.guildMember?<View style={[s.badge,{borderColor:'#BCA0ED'}]}><Image accessible={false} source={uiIcons.guild} style={s.badgeIcon}/></View>:null}
  </View>
 </View><Text numberOfLines={1} style={[s.name,p.focused&&s.self]}>{p.name}</Text><Text numberOfLines={1} style={s.kind}>{p.kind==='echo'?'Echo':p.kind==='npc'?'NPC':roleLabel}</Text></>;
 return onPress?<Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.slot,{width}]}>{body}</Pressable>:<View accessible accessibilityLabel={label} style={[s.slot,{width}]}>{body}</View>;
}
const s=StyleSheet.create({
 slot:{height:64,alignItems:'center',justifyContent:'flex-start'},
 portrait:{borderWidth:1,borderRadius:6,backgroundColor:'#192431',alignItems:'center',justifyContent:'center'},
 classBadge:{position:'absolute',right:-4,bottom:-3,width:16,height:16,borderWidth:1,borderColor:'#9CAFC5',borderRadius:4,backgroundColor:'#101722',alignItems:'center',justifyContent:'center'},
 classIcon:{width:13,height:13},
 relationships:{position:'absolute',top:-5,left:-4,flexDirection:'row',gap:2},
 badge:{width:13,height:13,borderWidth:1,borderRadius:3,alignItems:'center',justifyContent:'center',backgroundColor:'#101722'},
 badgeIcon:{width:10,height:10},
 name:{fontSize:10,lineHeight:12,color:'#DCE5EE',fontWeight:'700',maxWidth:'100%'},
 self:{color:'#D9BF78'},kind:{fontSize:9,lineHeight:10,color:'#A8B6C7',maxWidth:'100%'},
});
