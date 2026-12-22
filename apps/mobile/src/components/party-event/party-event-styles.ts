import {StyleSheet} from 'react-native';
import {radii,spacing,typography,type ThemeColors} from '../../theme/theme';
import {PARTY_EVENT_BANNER_INK as INK} from '../../theme/party-event-art';

/** One style sheet for every Party Event screen, so the banner, cards and rows stay in step. */
export function makePartyEventStyles(C:ThemeColors){return StyleSheet.create({
 panel:{gap:spacing.md},flex:{flex:1,minWidth:0},body:{gap:spacing.md},section:{gap:spacing.xs},
 // Header banner
 banner:{minHeight:136,borderRadius:radii.lg,overflow:'hidden',backgroundColor:INK.placeholder,justifyContent:'space-between'},
 bannerArt:{position:'absolute',left:0,right:0,top:0,bottom:0,width:'100%',height:'100%'},
 bannerScrim:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:INK.scrim},
 bannerTint:{position:'absolute',left:0,right:0,top:0,bottom:0,opacity:0.22},
 bannerMark:{position:'absolute',right:-18,bottom:-22,width:150,height:150,opacity:0.16},
 bannerTop:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:spacing.sm,padding:spacing.md,paddingBottom:0},
 bannerBottom:{gap:spacing.xs,padding:spacing.md,paddingTop:spacing.lg},
 eyebrow:{...typography.caption,color:INK.soft,fontWeight:'800',letterSpacing:1},
 bannerTitle:{...typography.hero,color:INK.text},
 bannerPitch:{...typography.body,color:INK.soft},
 bannerChips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs,marginTop:2},
 bannerChip:{paddingHorizontal:spacing.sm,paddingVertical:3,borderRadius:radii.sm,borderWidth:1,borderColor:INK.chipLine,backgroundColor:INK.chip},
 bannerChipText:{...typography.caption,color:INK.text,fontWeight:'700'},
 wallet:{flexDirection:'row',alignItems:'center',gap:spacing.xs,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderRadius:radii.md,borderWidth:1,borderColor:INK.chipLine,backgroundColor:INK.chip},
 sigil:{width:20,height:20},sigilSmall:{width:16,height:16},walletText:{...typography.bodyStrong,color:INK.text,fontVariant:['tabular-nums']},
 // Tabs: plain words with an underline, so they never read as one more row of chips
 tabs:{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line},
 tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderBottomWidth:2,borderBottomColor:'transparent',marginBottom:-1},
 tabOn:{borderBottomColor:C.accent},tabText:{...typography.bodyStrong,color:C.muted},tabTextOn:{color:C.text},
 // Text
 copy:{...typography.body,color:C.muted},strong:{...typography.bodyStrong,color:C.text},label:{...typography.caption,color:C.muted,fontWeight:'700'},
 meta:{...typography.caption,color:C.muted},error:{...typography.body,color:C.bad},notice:{...typography.body,color:C.accentSoft},
 warn:{...typography.caption,color:C.warning,fontWeight:'700'},
 value:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 // Next step
 next:{flexDirection:'row',gap:spacing.sm,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderColor:C.accent,backgroundColor:C.accentSurface},
 nextBar:{width:3,borderRadius:2,backgroundColor:C.accent},
 nextEyebrow:{...typography.caption,color:C.accentSoft,fontWeight:'800',letterSpacing:1},
 nextText:{...typography.bodyStrong,color:C.text,fontSize:15,lineHeight:21},
 // Stage road
 road:{flexDirection:'row'},roadStep:{flex:1,alignItems:'center',gap:spacing.xs},
 roadLine:{flexDirection:'row',alignItems:'center',alignSelf:'stretch'},
 roadHalf:{flex:1,height:4,backgroundColor:C.line,overflow:'hidden'},roadHalfHidden:{backgroundColor:'transparent'},
 roadFill:{height:4,backgroundColor:C.accent},
 roadNode:{width:28,height:28,borderRadius:14,borderWidth:2,borderColor:C.line,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 roadNodeDone:{borderColor:C.accent,backgroundColor:C.accent},roadNodeOn:{borderColor:C.accent,backgroundColor:C.accentSurface},
 roadNodeText:{...typography.caption,color:C.muted,fontWeight:'800'},roadNodeTextDone:{color:C.bg},roadNodeTextOn:{color:C.text},
 roadLabel:{...typography.caption,color:C.muted,fontWeight:'700',textAlign:'center'},roadLabelOn:{color:C.text},
 // Cards
 card:{gap:spacing.sm,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 cardTitle:{...typography.bodyStrong,color:C.accentSoft},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:spacing.sm},
 gate:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 gateMark:{width:20,height:20,borderRadius:10,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},
 gateMarkDone:{borderColor:C.good,backgroundColor:C.good},gateMarkText:{fontSize:11,lineHeight:14,fontWeight:'900',color:C.bg},
 gateText:{...typography.body,color:C.text,flex:1},gateTextDone:{color:C.muted},
 track:{height:6,borderRadius:3,backgroundColor:C.line,overflow:'hidden'},fill:{height:6,backgroundColor:C.accent},fillGood:{backgroundColor:C.good},
 // Options (difficulty, vote, reward cache)
 option:{minHeight:52,flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 optionOn:{borderColor:C.accent,backgroundColor:C.accentSurface},optionTitle:{...typography.bodyStrong,color:C.text},dim:{opacity:0.45},
 radio:{width:18,height:18,borderRadius:9,borderWidth:2,borderColor:C.lineStrong,alignItems:'center',justifyContent:'center'},
 radioOn:{borderColor:C.accent},radioDot:{width:8,height:8,borderRadius:4,backgroundColor:C.accent},
 badge:{paddingHorizontal:spacing.sm,paddingVertical:2,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 badgeText:{...typography.caption,color:C.accentSoft,fontWeight:'800'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 chip:{minHeight:44,paddingHorizontal:spacing.md,justifyContent:'center',borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 chipOn:{borderColor:C.accent,backgroundColor:C.accentSurface},chipText:{...typography.caption,color:C.muted,fontWeight:'700'},
 // Supplies and party
 order:{flexDirection:'row',alignItems:'center',gap:spacing.sm},give:{flexDirection:'row',gap:spacing.xs},
 done:{...typography.bodyStrong,color:C.good},
 member:{gap:3},memberTrack:{height:6,borderRadius:3,backgroundColor:C.line,overflow:'hidden'},
 memberTick:{position:'absolute',top:0,bottom:0,width:2,backgroundColor:C.panel2},
 // Finale
 boss:{borderRadius:radii.md,overflow:'hidden',backgroundColor:INK.placeholder,borderLeftWidth:4},
 bossBody:{gap:2,padding:spacing.md},bossName:{...typography.title,color:INK.text},bossLine:{...typography.caption,color:INK.soft},
 big:{...typography.hero,color:C.text,fontVariant:['tabular-nums']},
 ladder:{flexDirection:'row',gap:3},
 rung:{flex:1,height:22,borderRadius:4,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,alignItems:'center',justifyContent:'center'},
 rungCleared:{borderColor:C.accent,backgroundColor:C.accent},rungFell:{borderColor:C.bad,backgroundColor:C.badSurface},
 rungText:{fontSize:10,lineHeight:13,fontWeight:'800',color:C.muted},rungTextCleared:{color:C.bg},rungTextFell:{color:C.bad},
 roleTag:{...typography.caption,color:C.muted,fontWeight:'700'},
 sigilLine:{flexDirection:'row',alignItems:'center',gap:spacing.xs},
 // Resting week
 howRow:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},
 actions:{flexDirection:'row',gap:spacing.sm},
 // Shop
 offer:{gap:spacing.xs,paddingVertical:spacing.sm,borderTopWidth:1,borderTopColor:C.line},offerFirst:{borderTopWidth:0},
 offerRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 offerInfo:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:44},
 offerArt:{width:48,height:48,borderRadius:radii.sm},
 offerWide:{width:84,height:48,borderRadius:radii.sm,overflow:'hidden',backgroundColor:C.panel},
 offerFill:{position:'absolute',left:0,top:0,width:84,height:48},offerBacking:{opacity:0.45},
 swatch:{width:48,height:48,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,alignItems:'center',justifyContent:'center'},
 swatchText:{...typography.title,fontWeight:'800'},swatchBars:{flexDirection:'row',height:5,width:28,borderRadius:3,overflow:'hidden'},swatchBar:{flex:1},
 link:{...typography.caption,color:C.accentSoft,fontWeight:'700'},
 contents:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs,padding:spacing.sm,borderRadius:radii.sm,backgroundColor:C.panel},
 confirm:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderRadius:radii.sm,borderWidth:1,borderColor:C.accent,backgroundColor:C.accentSurface},
 // Rankings
 segments:{flexDirection:'row',borderRadius:radii.md,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 segment:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},segmentOn:{backgroundColor:C.accentSurface},
 segmentDivider:{borderLeftWidth:1,borderLeftColor:C.line},
 metrics:{flexDirection:'row',flexWrap:'wrap',columnGap:spacing.md},
 metric:{minHeight:44,justifyContent:'center',borderBottomWidth:2,borderBottomColor:'transparent'},metricOn:{borderBottomColor:C.accent},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.sm,paddingHorizontal:spacing.sm,borderRadius:radii.md},
 rowOwn:{backgroundColor:C.accentSurface,borderWidth:1,borderColor:C.accent},
 rank:{width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 rankText:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},rankTextPodium:{color:C.bg},
 right:{alignItems:'flex-end'},
});}
export type PartyEventStyles=ReturnType<typeof makePartyEventStyles>;
export type PartyEventShared={s:PartyEventStyles;gl:(value:string|undefined)=>string;n:(value:number)=>string};
