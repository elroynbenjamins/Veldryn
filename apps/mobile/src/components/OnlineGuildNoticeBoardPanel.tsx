import {gameErrorText} from '../i18n/game-error-text';
import {gameAlert} from '../core/game-alerts';
import {SectionHeadingV2} from './GameUiV2';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGuildHallUiText} from '../i18n/guild-hall-ui';
import type {Language} from '../i18n/languages';
import {useEffect,useMemo,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {GameTextInput} from './GameTextInput';
import {LoadingState} from './LoadingState';
import {Panel} from './Panel';
import {StatusPill} from './StatusPill';
import {guildNoticeBoardState,updateGuildNoticeBoard,type GuildNoticeBoardState} from '../online/social';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

function normalized(value:string){return value.trim().slice(0,280)}
function updatedLabel(value:string|null|undefined,language:Language,ui:ReturnType<typeof useGuildHallUiText>){
 if(!value)return ui('No notice posted yet');
 const date=new Date(value);
 return Number.isFinite(date.getTime())?ui('Updated {date}',{date:date.toLocaleString(language)}):ui('Updated recently');
}

export function OnlineGuildNoticeBoardPanel({compact=false}:{compact?:boolean}={}){
 const st=useSocialText(),ui=useGuildHallUiText(),language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [board,setBoard]=useState<GuildNoticeBoardState|null>(null),[draft,setDraft]=useState(''),[editing,setEditing]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=async()=>{setLoading(true);setError('');try{const next=await guildNoticeBoardState();setBoard(next);setDraft(next?.body??'');setEditing(false)}catch(reason){setError(gameErrorText(language,reason,"Unable to load the Guild Notice Board."))}finally{setLoading(false)}};
 useEffect(()=>{void load()},[]);
 const clean=normalized(draft),dirty=clean!==(board?.body??'');
 const save=async()=>{if(!board?.canEdit||busy||!dirty)return;setBusy(true);setError('');try{const next=await updateGuildNoticeBoard(clean);setBoard(next);setDraft(next.body);setEditing(false)}catch(reason){const message=gameErrorText(language,reason,"Unable to update the Guild Notice Board.");setError(message);gameAlert.alert(st("Guild Notice Board"),message)}finally{setBusy(false)}};

 if(loading&&!board)return <LoadingState label={st("Loading Guild Notice Board…")} detail={st("Syncing the private member bulletin.")} compact/>;
 if(!board)return <Panel><SectionHeadingV2 domain="social">{st("Guild Notice Board")}</SectionHeadingV2><Text style={s.copy}>{error||ui('Join a Guild to view its member-only Notice Board.')}</Text><GameButton compact title={st("Retry")} tone="secondary" onPress={()=>load()}/></Panel>;

 return <Panel style={compact&&!editing?s.compactPanel:undefined}>
  <View style={s.head}><View style={s.flex}><Text style={s.kicker}>{st("MEMBER NOTICE BOARD")}</Text>{!compact?<><Text style={s.title}>{st("Guild Notice Board")}</Text><Text style={s.meta}>{updatedLabel(board.updatedAt,language,ui)}</Text></>:null}</View>{!compact?<StatusPill label={st("MEMBERS ONLY")} tone="good"/>:null}</View>
  {!editing?<View style={[s.notice,!board.body&&s.noticeEmpty,compact&&s.compactNotice]}>{board.body?<Text style={s.noticeText}>{board.body}</Text>:<><Text style={s.emptyTitle}>{st("No notice posted")}</Text>{!compact?<Text style={s.copy}>{st("Guild leadership can post a short member-only notice here.")}</Text>:null}</>}</View>:<View style={s.editor}>
   <GameTextInput accessibilityLabel={st("Guild Notice Board text")} multiline value={draft} onChangeText={value=>setDraft(value.slice(0,280))} maxLength={280} placeholder={st("Raid notes, weekly priorities, Guild reminders…")} placeholderTextColor={C.muted} style={s.input}/>
   <View style={s.editorMeta}><Text style={s.hint}>{st("Visible to Guild members only · blank text clears the notice.")}</Text><Text style={[s.counter,draft.length>=260&&s.counterWarn]}>{draft.length}/280</Text></View>
   <View style={s.actions}><View style={s.flex}><GameButton compact title={busy?st("Saving…"):dirty?st("Save Notice"):st("No Changes")} disabled={busy||!dirty} onPress={()=>save()}/></View><View style={s.cancel}><GameButton compact title={st("Cancel")} tone="secondary" disabled={busy} onPress={()=>{setDraft(board.body);setEditing(false)}}/></View></View>
  </View>}
  {board.canEdit&&!editing?<GameButton compact title={board.body?st("Edit Notice"):st("Post Notice")} tone="secondary" onPress={()=>setEditing(true)}/>:null}
  {!compact&&!board.canEdit?<Text style={s.readOnly}>{st("Read-only · Your Guild role cannot edit the Notice Board.")}</Text>:null}
  {!!error&&<View accessibilityRole="alert" style={s.errorCard}><Text style={s.error}>{error}</Text></View>}
 </Panel>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 compactPanel:{padding:10,gap:5},compactNotice:{minHeight:0,padding:0,borderWidth:0,borderRadius:0,backgroundColor:'transparent'},
 head:{flexDirection:'row',alignItems:'flex-start',gap:8},flex:{flex:1,minWidth:0},kicker:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},title:{...typography.title,color:C.text},meta:{fontSize:11,lineHeight:15,color:C.muted,marginTop:2},
 notice:{minHeight:96,justifyContent:'center',padding:12,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},noticeEmpty:{alignItems:'center',gap:6},noticeText:{fontSize:13,lineHeight:19,color:C.text},emptyTitle:{...typography.bodyStrong,color:C.text},copy:{fontSize:12,lineHeight:17,color:C.muted,textAlign:'center'},
 editor:{gap:7},input:{minHeight:104,textAlignVertical:'top',paddingTop:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.inputBg,color:C.text},editorMeta:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:8},hint:{flex:1,fontSize:11,lineHeight:15,color:C.muted},counter:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'800'},counterWarn:{color:C.warning},
 actions:{flexDirection:'row',gap:6},cancel:{width:92},readOnly:{fontSize:11,lineHeight:15,color:C.muted,fontStyle:'italic'},errorCard:{padding:9,borderWidth:1,borderColor:C.bad,borderRadius:radii.sm,backgroundColor:C.badSurface},error:{fontSize:12,lineHeight:17,color:C.bad,fontWeight:'800'},
});}
