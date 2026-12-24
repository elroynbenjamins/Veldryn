import {contentText} from '../i18n/content-text';
import {Animated,Image,Pressable,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textA} from '../i18n/screen-copy-a';
import {companionArtSource} from '../theme/companion-art';
import {IdentityArtwork} from './SocialIdentity';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {uiIcons} from '../theme/ui-icons';
import {regionalMonsterPortraitAtlas,REGIONAL_MONSTER_CELL,REGIONAL_MONSTER_SHEET_SIZE} from '../theme/monster-assets';
import {dungeonEnemyPortraitSource,dungeonEnemyRegionalPortraitCell} from '../theme/dungeon-enemy-art';
import {dungeonCombatAvatar} from '../core/dungeon-combat-avatars';
import {dungeonCombatPortraitSource} from '../theme/dungeon-combat-art';
import {PARTY_CARD_HEIGHT_V2,partyVisualPortraitSizeV2} from '../content/party-visual-anchors-v2';
import type {projectCombatCardStateV2} from '../content/combat-card-state-v2';
import {combatPortraitPolicyV2,type CombatPortraitActorV2} from '../content/combat-portrait-policy-v2';
/** Render existing bundled portraits only. No account lookup: explicit null
 * is passed to IdentityArtwork when a public icon was not supplied.
 * Combat class is always the encounter class, not the profile's class.
 */
export function CombatActorPortraitV2({actor,enemy,focused,width,onPress,state,feedback,companionAssistId,enemyArtwork,focusLabel='Focused'}:{actor:CombatPortraitActorV2;enemy:boolean;focused:boolean;width:number;onPress?:()=>void;state?:ReturnType<typeof projectCombatCardStateV2>;companionAssistId?:string;enemyArtwork?:ImageSourcePropType;focusLabel?:string;feedback?:{text:string;color:string;opacity:number|Animated.AnimatedInterpolation<number>;lift:number|Animated.AnimatedInterpolation<number>}}){
 const p=combatPortraitPolicyV2(actor,enemy,focused);
 const size=partyVisualPortraitSizeV2(width);
 const borderColor=p.focused?'#D9BF78':enemy?'#C87979':'#46596C';
 const artwork=p.kind==='enemy'?(enemyArtwork??dungeonEnemyPortraitSource(p.name)):p.kind==='npc'?dungeonCombatPortraitSource(p.classId):undefined;
 const enemyCell=enemy&&!artwork?dungeonEnemyRegionalPortraitCell(p.name):undefined;
 const atlasSize=size/REGIONAL_MONSTER_CELL*REGIONAL_MONSTER_SHEET_SIZE;
 const role=p.role??dungeonCombatAvatar(p.classId)?.role;
 const language=useGameLanguage(),w=(source:string,params?:Record<string,string|number>)=>textA(language,source,params);
 const roleName=enemy?'Enemy':role==='tank'?'Tank':role==='damage'?'Damage':role==='support'?'Support':'';
 const roleLabel=roleName?w(roleName):'';
 const assistArt=!enemy&&companionAssistId?companionArtSource(companionAssistId):undefined;
 const shownName=p.kind==='player'||p.kind==='echo'?p.name:contentText(language,p.name);
 const label=[shownName,p.classId,roleLabel,state?w('{current} of {max} health',{current:Math.round(state.hp),max:Math.round(state.maxHp)}):undefined,state?.downed?w('Down'):undefined,state&&state.shield>0?w('{amount} shield',{amount:Math.round(state.shield)}):undefined,state?.buffs.length?w('Buffs: {list}',{list:state.buffs.join(', ')}):undefined,state?.debuffs.length?w('Debuffs: {list}',{list:state.debuffs.join(', ')}):undefined,p.kind==='echo'?w('Echo'):undefined,p.kind==='npc'?'NPC':undefined,p.friend?w('Friend'):undefined,p.guildMember?w('Guild member'):undefined,p.focused?focusLabel:undefined,assistArt?w('Companion assist'):undefined].filter(Boolean).join(', ');
 const body=<><View style={s.header}><View style={[s.portrait,{width:size+4,height:size+4,borderColor}]}>
  {p.kind==='player'||p.kind==='echo'?<IdentityArtwork name={p.name} profileIconId={p.profileIconId??null} className={p.classId} size={size}/>:enemyCell?<View style={{width:size,height:size,overflow:'hidden'}}><Image accessible={false} source={regionalMonsterPortraitAtlas} resizeMode="stretch" style={{position:'absolute',width:atlasSize,height:atlasSize,left:-enemyCell.column*size,top:-enemyCell.row*size}}/></View>:<Image accessible={false} source={artwork??(enemy?uiIcons.dungeon:uiIcons.account)} resizeMode="contain" style={{width:size,height:size}}/>}
  {p.classId?<View style={s.classBadge}><Image accessible={false} source={classEmblemIconArtwork[p.classId]} resizeMode="contain" style={s.classIcon}/></View>:null}
  <View style={s.relationships}>
   {p.friend?<View style={[s.badge,{borderColor:'#8DBDF5'}]}><Image accessible={false} source={uiIcons.friends} style={s.badgeIcon}/></View>:null}
   {p.guildMember?<View style={[s.badge,{borderColor:'#BCA0ED'}]}><Image accessible={false} source={uiIcons.guild} style={s.badgeIcon}/></View>:null}
  </View>
 </View><View style={s.identity}><Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[s.name,p.focused&&s.self]}>{shownName}</Text><Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={s.kind}>{state?.downed?w('Down'):p.kind==='echo'?w('Echo · {role}',{role:roleLabel}):p.kind==='npc'?'NPC · '+roleLabel:roleLabel}</Text><Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={s.hpText}>{state?(width<138?Math.round(state.hpRatio*100)+'% HP':Math.round(state.hp)+' / '+Math.round(state.maxHp)+' HP'):'—'}</Text></View></View><View pointerEvents="none" style={s.feedbackLane} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{assistArt?<Image accessible={false} source={assistArt} resizeMode="contain" style={s.assistIcon}/>:null}{feedback?<Animated.Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[s.feedback,{color:feedback.color,opacity:feedback.opacity,transform:[{translateY:feedback.lift}]}]}>{feedback.text}</Animated.Text>:null}</View><View style={s.hpTrack}><View style={[s.hpFill,{width:((state?.hpRatio??0)*100)+'%' as `${number}%`,backgroundColor:enemy?'#BE626D':'#78C49A'}]}/><View style={[s.shieldFill,{width:((state?.shieldRatio??0)*100)+'%' as `${number}%`}]}/></View><View style={s.statusRow}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[s.status,{color:'#9CD7AC'}]}>{state?.buffs.length?state.buffs.join(' · '):'—'}</Text><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[s.status,{color:'#EE9698'}]}>{state?.debuffs.length?state.debuffs.join(' · '):'—'}</Text></View></>;
 return onPress?<Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.slot,{width,borderColor,borderWidth:2},state?.downed&&s.down]}>{body}</Pressable>:<View accessible accessibilityLabel={label} style={[s.slot,{width,borderColor},state?.downed&&s.down]}>{body}</View>;
}
const s=StyleSheet.create({
 slot:{height:PARTY_CARD_HEIGHT_V2,borderWidth:2,borderRadius:8,backgroundColor:'#192431',paddingHorizontal:5,paddingVertical:2,gap:3,justifyContent:'center'},
 header:{flexDirection:'row',alignItems:'center',gap:6,height:52},identity:{flex:1,minWidth:0,gap:0},hpText:{fontSize:9,lineHeight:11,color:'#D2DDE8'},feedbackLane:{height:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,overflow:'hidden'},assistIcon:{width:16,height:16},feedback:{fontSize:11,lineHeight:14,fontWeight:'800',textAlign:'center',fontVariant:['tabular-nums']},hpTrack:{height:6,borderRadius:3,backgroundColor:'#33404E',overflow:'hidden'},hpFill:{height:6},shieldFill:{position:'absolute',top:0,left:0,height:2,backgroundColor:'#8DDCFF'},statusRow:{height:12,flexDirection:'row',gap:5},status:{flex:1,fontSize:9,lineHeight:12},down:{opacity:.58},
 portrait:{borderWidth:1,borderRadius:6,backgroundColor:'#192431',alignItems:'center',justifyContent:'center'},
 classBadge:{position:'absolute',right:-4,bottom:-3,width:16,height:16,borderWidth:1,borderColor:'#9CAFC5',borderRadius:4,backgroundColor:'#101722',alignItems:'center',justifyContent:'center'},
 classIcon:{width:13,height:13},
 relationships:{position:'absolute',top:-5,left:-4,flexDirection:'row',gap:2},
 badge:{width:13,height:13,borderWidth:1,borderRadius:3,alignItems:'center',justifyContent:'center',backgroundColor:'#101722'},
 badgeIcon:{width:10,height:10},
 name:{fontSize:12,lineHeight:15,color:'#DCE5EE',fontWeight:'700',maxWidth:'100%'},
 self:{color:'#D9BF78'},kind:{fontSize:10,lineHeight:12,color:'#A8B6C7',maxWidth:'100%'},
});
