import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {contentText} from '../../i18n/content-text';
import {useCoopStyles} from '../../theme/useCoopStyles';
import {useSocialText} from '../../i18n/social';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameTextInput} from '../GameTextInput';
import type {CoopDungeonView} from '../../core/coop-dungeon-browsing';
import {activeCoopLiveRecruitment,coopLiveRecruitmentTime,type CoopLiveRecruitmentPost} from '../../core/coop-live-recruitment';
import {type CoopColors,coopSpacing,coopTypography} from '../../theme/coop-ui-theme';
import {FantasyPanel,PrimaryAction,StateChip} from './CoopVisualKit';
import {IdentityArtwork} from '../SocialIdentity';

export function CoopLiveRecruitmentBoard({
 posts,dungeons,nowMs,busy=false,notice,showQuickMatch=true,onQuickMatch,onJoin,onPublish,onCloseMine,onRefresh,
}:{posts:CoopLiveRecruitmentPost[];dungeons:CoopDungeonView[];nowMs:number;busy?:boolean;notice?:string;showQuickMatch?:boolean;onQuickMatch:()=>void;onJoin:(dungeonId:string)=>void;onPublish:(dungeonId:string,note:string)=>void;onCloseMine:()=>void;onRefresh:()=>void}){
 const language=useGameLanguage();
 const {colors:coopColors,styles:s}=useCoopStyles(makeStyles);
 const st=useSocialText();
 const [clock,setClock]=useState(nowMs);useEffect(()=>{setClock(nowMs);const started=Date.now(),timer=setInterval(()=>setClock(nowMs+(Date.now()-started)),15000);return()=>clearInterval(timer)},[nowMs]);
 const available=useMemo(()=>dungeons.filter(dungeon=>dungeon.available),[dungeons]),visible=useMemo(()=>activeCoopLiveRecruitment(posts,clock),[posts,clock]),mine=visible.find(post=>post.mine);
 const [composer,setComposer]=useState(false),[dungeonId,setDungeonId]=useState(available[0]?.id??''),[note,setNote]=useState('');
 const names=useMemo(()=>new Map(dungeons.map(dungeon=>[dungeon.id,dungeon.name])),[dungeons]);
 return <View style={s.stack}>
  {showQuickMatch?<FantasyPanel variant="selected">
   <View style={s.head}><View style={s.flex}><Text style={s.kicker}>{st("LIVE QUICK MATCH")}</Text><Text style={s.title}>{st("Any eligible dungeon")}</Text></View><StateChip label={st("FASTEST POOL")} tone="success"/></View>
   <Text style={s.copy}>{st("Uses your verified role and sends you to the eligible dungeon where your role helps matchmaking most. The matched party still uses Auto Tier.")}</Text>
   <PrimaryAction label={st("Quick Match")} disabled={busy} onPress={onQuickMatch}/>
  </FantasyPanel>:null}
  <FantasyPanel>
   <View style={s.head}><View style={s.flex}><Text style={s.kicker}>{st("LIVE GROUP BOARD")}</Text><Text style={s.title}>{st("30-minute LFG posts")}</Text></View><StateChip label={st('{count} LIVE',{count:visible.length})} tone={visible.length?'selected':'neutral'}/></View>
   <Text style={s.copy}>{st("Short-lived dungeon adverts only. Posts disappear after 30 minutes and never create a second Party system.")}</Text>
   {notice?<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>:null}
   <View style={s.actions}><View style={s.flex}><PrimaryAction label={mine?st("Replace my post"):st("Post LFG")} tone="secondary" selected={composer} disabled={busy||!available.length} onPress={()=>setComposer(value=>!value)}/></View><View style={s.flex}><PrimaryAction label={st("Refresh")} tone="secondary" disabled={busy} onPress={onRefresh}/></View></View>
   {composer?<View style={s.composer}><Text style={s.label}>{st("DUNGEON")}</Text><View style={s.chips}>{available.map(dungeon=><Pressable key={dungeon.id} accessibilityRole="button" accessibilityState={{selected:dungeonId===dungeon.id}} onPress={()=>setDungeonId(dungeon.id)} style={[s.chip,dungeonId===dungeon.id&&s.chipOn]}><Text style={[s.chipText,dungeonId===dungeon.id&&s.chipTextOn]}>{dungeon.name}</Text></Pressable>)}</View><Text style={s.label}>{st("OPTIONAL NOTE")}</Text><GameTextInput accessibilityLabel={st("Co-op LFG note")} value={note} maxLength={140} placeholder={st("Starting now, chill run, learning boss…")} placeholderTextColor={coopColors.textMuted} style={s.input} onChangeText={setNote}/><Text style={s.meta}>{st('{count}/140 · expires 30 minutes after posting',{count:note.length})}</Text><PrimaryAction label={mine?st("Replace 30m post"):st("Publish 30m post")} disabled={busy||!dungeonId} onPress={()=>{onPublish(dungeonId,note.trim());setComposer(false)}}/></View>:null}
   {mine?<View style={s.mineRow}><Text style={s.mineText}>{st("Your post · {name} · {time}",{name:names.get(mine.dungeonId)??mine.dungeonId,time:contentText(language,coopLiveRecruitmentTime(mine,clock))})}</Text><View style={s.close}><PrimaryAction label={st("Remove")} tone="secondary" disabled={busy} onPress={onCloseMine}/></View></View>:null}
   <View style={s.posts}>{visible.filter(post=>!post.mine).map(post=><View key={post.id} style={s.post}><View style={s.head}><IdentityArtwork name={post.ownerName} profileIconId={post.profileIconId} className={post.iconClassId} size={36}/><View style={s.flex}><Text numberOfLines={2} style={s.postName}>{post.ownerName}</Text><Text style={s.dungeon}>{names.get(post.dungeonId)??post.dungeonId}</Text></View><StateChip label={contentText(language,post.role[0].toUpperCase()+post.role.slice(1)).toLocaleUpperCase(language)} tone={post.role==='tank'?'selected':post.role==='support'?'success':'neutral'}/></View><View style={s.metaRow}><Text style={s.meta}>{st('Auto Tier ≤ {tier}',{tier:post.maxTier})}</Text><Text style={s.time}>{contentText(language,coopLiveRecruitmentTime(post,clock))}</Text></View>{post.note?<Text style={s.note}>{post.note}</Text>:null}<PrimaryAction label={st("Join this search")} tone="secondary" disabled={busy} onPress={()=>onJoin(post.dungeonId)}/></View>)}</View>
   {!visible.filter(post=>!post.mine).length?<Text style={s.empty}>{st("No other Live LFG posts right now. Quick Match is still available.")}</Text>:null}
  </FantasyPanel>
 </View>;
}

const makeStyles=(coopColors:CoopColors)=>StyleSheet.create({
 stack:{gap:coopSpacing.sm},head:{flexDirection:'row',alignItems:'flex-start',gap:coopSpacing.sm},flex:{flex:1,minWidth:0},kicker:{...coopTypography.meta,color:coopColors.gold,fontWeight:'900',letterSpacing:.8},title:{...coopTypography.section,color:coopColors.text},copy:{...coopTypography.body,color:coopColors.textSecondary},notice:{...coopTypography.meta,color:coopColors.gold},actions:{flexDirection:'row',gap:coopSpacing.sm},composer:{gap:coopSpacing.sm,paddingTop:coopSpacing.sm,borderTopWidth:1,borderTopColor:coopColors.goldDim},label:{...coopTypography.meta,color:coopColors.gold,fontWeight:'900'},chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{minHeight:44,justifyContent:'center',paddingHorizontal:9,borderWidth:1,borderColor:coopColors.goldDim,borderRadius:4,backgroundColor:coopColors.surfaceRaised},chipOn:{borderColor:coopColors.cyan,backgroundColor:coopColors.selection},chipText:{fontSize:11,color:coopColors.textSecondary,fontWeight:'800'},chipTextOn:{color:coopColors.cyan},input:{minHeight:46,color:coopColors.text,backgroundColor:coopColors.surfaceRaised,borderColor:coopColors.goldDim},meta:{...coopTypography.meta,color:coopColors.textMuted},mineRow:{flexDirection:'row',alignItems:'center',gap:coopSpacing.sm,paddingTop:coopSpacing.sm,borderTopWidth:1,borderTopColor:coopColors.goldDim},mineText:{...coopTypography.meta,color:coopColors.cyan,flex:1},close:{width:96},posts:{gap:coopSpacing.sm},post:{gap:6,padding:9,borderWidth:1,borderColor:coopColors.goldDim,borderRadius:5,backgroundColor:coopColors.surfaceRaised},postName:{...coopTypography.section,color:coopColors.text},dungeon:{...coopTypography.meta,color:coopColors.gold,fontWeight:'800'},metaRow:{flexDirection:'row',justifyContent:'space-between',gap:8},time:{...coopTypography.meta,color:coopColors.cyan,fontWeight:'900'},note:{...coopTypography.body,color:coopColors.textSecondary},empty:{...coopTypography.meta,color:coopColors.textMuted,textAlign:'center',paddingVertical:8},
});
