import {useCoopStyles} from '../../theme/useCoopStyles';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {IdentityArtwork} from '../SocialIdentity';
import {CoopCombatSetupPanel} from './CoopCombatSetupPanel';
import {CoopDungeonCompanionSelector,dungeonCompanionCounterLabel} from './CoopDungeonCompanionSelector';
import {CoopSocialEchoPicker} from './CoopSocialEchoPicker';
import {validateSelectedSocialEchoCharacterIds,type SocialEchoCandidate} from '../../core/coop-social-echoes';
import {dungeonCompanionOpportunity,type DungeonCompanionCounterId} from '../../../../../backend/src/server/coop/dungeon-companion-counters';
import {useSocialText} from '../../i18n/social';
import type {GameState} from '../../core/types';
import {combatPowerRating} from '../../core/combat-power';
import type {DungeonTonicPreference} from '../../core/coop-dungeon-tonic-preference';
import {buildCoopLoadoutIntent,presentCoopLoadout,type CoopEffectiveStats,type CoopLoadoutIntent,type CoopLoadoutProjection} from '../../core/coop-loadout-presentation';
import type {CoopMode} from '../../core/coop-presentation';
import {clt,ct,t,type CoopLoadoutMessageKey,type Language} from '../../i18n';
import {type CoopColors,coopSpacing,coopTypography} from '../../theme/coop-ui-theme';
import {ExpeditionScreenShell,FantasyPanel,PrimaryAction,RoleBadge,StateChip} from './CoopVisualKit';

type Props={state:GameState;language:Language;dungeonId:string;dungeonName:string;tier:1|2|3|4|5;mode:CoopMode;loadouts:CoopLoadoutProjection[];possibleCounterIds?:readonly DungeonCompanionCounterId[];onBack:()=>void;onIntent:(intent:CoopLoadoutIntent)=>void;onRefresh:()=>void;onEquipCompanion?:(id:string|null)=>Promise<void>;tonicPreference?:DungeonTonicPreference;onTonicPreferenceChange?:(next:DungeonTonicPreference)=>void;onSelectHealingPotion?:(id:string)=>Promise<void>;refreshing?:boolean;notice?:string;socialEchoes?:SocialEchoCandidate[];socialEchoLoading?:boolean;socialEchoError?:string;onRefreshSocialEchoes?:()=>void;};
const statRows:Array<[keyof CoopEffectiveStats,CoopLoadoutMessageKey]>=[['maxHp','hp'],['attackPower','attack'],['healingPower','healing'],['defense','defense']];
function status(loadout:ReturnType<typeof presentCoopLoadout>,language:Language){
  if(loadout.status==='pending')return {label:clt(language,'pending'),tone:'warning' as const};
  if(loadout.status==='stale')return {label:clt(language,'stale'),tone:'warning' as const};
  if(loadout.status==='failed')return {label:clt(language,'failed'),tone:'danger' as const};
  if(loadout.selectable)return {label:clt(language,'ready'),tone:'success' as const};
  return {label:clt(language,'ineligible'),tone:'danger' as const};
}
export function CoopLoadoutSelection({state,language,dungeonId,dungeonName,tier,mode,loadouts,possibleCounterIds=[],onBack,onIntent,onRefresh,onEquipCompanion,tonicPreference,onTonicPreferenceChange,onSelectHealingPotion,refreshing=false,notice,socialEchoes=[],socialEchoLoading=false,socialEchoError,onRefreshSocialEchoes}:Props){
 const {styles:s}=useCoopStyles(makeStyles),st=useSocialText();
  const views=useMemo(()=>loadouts.map(loadout=>presentCoopLoadout(loadout,state.character!.id)),[loadouts,state.character]);
  const [selectedId,setSelectedId]=useState(views.find(loadout=>loadout.selectable)?.id??views[0]?.id);
  const [showDetails,setShowDetails]=useState(false),[showCompanions,setShowCompanions]=useState(false),[showMatchup,setShowMatchup]=useState(false);
  const [selectedSocialCharacterIds,setSelectedSocialCharacterIds]=useState<string[]>([]);
  // Revoked sharing, removed friendships and new guild membership all invalidate
  // formerly visible selections. Keep the next commit entirely server-authorized.
  useEffect(()=>{
   if(socialEchoLoading)return;
   const valid=new Set(socialEchoes.map(candidate=>candidate.characterId));
   setSelectedSocialCharacterIds(previous=>previous.every(id=>valid.has(id))?previous:previous.filter(id=>valid.has(id)));
  },[socialEchoes,socialEchoLoading]);
  const matchup=state.character?.equippedCombatCompanionId?dungeonCompanionOpportunity(state.character.equippedCombatCompanionId,possibleCounterIds):undefined;
  const selected=views.find(loadout=>loadout.id===selectedId)??views[0];
  // A class/role change can make an earlier selection illegal even while the
  // contact list itself is unchanged. Retain only the still-legal choices.
  useEffect(()=>{
   if(socialEchoLoading||!selected||!state.character)return;
   setSelectedSocialCharacterIds(previous=>{
    const kept:string[]=[];
    for(const id of previous){
     try{
      validateSelectedSocialEchoCharacterIds([...kept,id],socialEchoes,state.character!.classId,selected.role);
      kept.push(id);
     }catch{/* Role or donor changed; leave that seat automatic. */}
    }
    return kept.length===previous.length?previous:kept;
   });
  },[socialEchoes,socialEchoLoading,selected?.role,state.character?.classId]);

  const cta=mode==='live'?clt(language,'liveCta'):clt(language,'qmodeCta');
  return <><ExpeditionScreenShell compactHeader titleInHero eyebrow={clt(language,'kicker')} title={clt(language,'title')} onBack={onBack} backLabel={clt(language,'back')} stickyAction={<View style={s.sticky}>{notice?<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>:null}<PrimaryAction label={selected?.selectable?cta:clt(language,'refresh')} loading={refreshing} disabled={refreshing} onPress={()=>selected?.selectable?onIntent({...buildCoopLoadoutIntent({mode,dungeonId,tier,loadout:selected}),...(mode==='qmode'&&selectedSocialCharacterIds.length?{preferredEchoCharacterIds:selectedSocialCharacterIds}:{})}):onRefresh()}/></View>}>
    <FantasyPanel variant="selected" contentStyle={s.heroPanel}><View style={s.hero}><IdentityArtwork name={state.character!.name} profileIconId={state.character!.profileIconId??null} className={state.character!.classId} size={76}/><View style={s.heroCopy}><Text accessibilityRole="header" style={s.character} numberOfLines={2}>{state.character!.name}</Text><Text style={s.dungeonName}>{mode==='live'?`${dungeonName} · ${clt(language,'liveAuto')} · T${tier}`:`${dungeonName} · T${tier}`}</Text><View style={s.heroBadges}>{selected?<RoleBadge compact role={selected.role} label={t(language,`coopUi.${selected.role}`)}/>:null}{selected?.selectable?<StateChip compact label={clt(language,'ready')} tone="success" style={s.readyChip}/>:null}</View>{selected?.selectable&&selected.blockingReasons.length===0?<Text style={s.selectedLoadout}>{selected.name} · {clt(language,'effectiveLevel')} {selected.effectiveLevel??'—'}</Text>:null}</View></View></FantasyPanel>
    {!views.length?<FantasyPanel variant="danger"><Text style={s.copy}>{clt(language,'empty')}</Text></FantasyPanel>:null}
    {views.length>1&&views.map(loadout=>{const stateLabel=status(loadout,language),wrongCharacter=loadout.characterId!==state.character!.id;return <Pressable key={loadout.id} accessibilityRole="button" accessibilityState={{selected:selected?.id===loadout.id,disabled:wrongCharacter}} disabled={wrongCharacter} onPress={()=>{setSelectedId(loadout.id);setShowDetails(false)}} style={({pressed})=>pressed&&s.pressed}><FantasyPanel variant={selected?.id===loadout.id?'selected':loadout.selectable?'default':'disabled'}><View style={s.cardHead}><View style={s.grow}><Text style={s.loadout}>{loadout.name}</Text><Text style={s.copy}>{loadout.className} · {loadout.characterName}</Text></View><StateChip label={stateLabel.label} tone={stateLabel.tone}/></View></FantasyPanel></Pressable>})}
    {selected?<>
      {!selected.selectable||selected.blockingReasons.length>0?<FantasyPanel variant={selected.selectable?'success':'danger'}><View style={s.cardHead}><View style={s.grow}><Text style={s.section}>{selected.name}</Text><Text style={s.copy}>{clt(language,'effectiveLevel')} {selected.effectiveLevel??'—'}</Text></View><StateChip {...status(selected,language)}/></View>{selected.blockingReasons.map(reason=><Text key={reason} style={s.failure}>• {clt(language,(reason in ({different_character:1,stale_revision:1,verification_pending:1,verification_failed:1,not_eligible:1,missing_server_snapshot:1,below_role_readiness_floor:1,missing_tank_capability:1,missing_support_capability:1,missing_damage_capability:1,character_below_min_level:1,invalid_loadout_revision:1})?reason:'not_eligible') as CoopLoadoutMessageKey)}</Text>)}</FantasyPanel>:null}
    </>:null}
    {mode==='live'?    <View style={s.partyPreparation}><View style={s.partyPreparationHeader}><Text style={s.section}>{st('Party & formation')}</Text><Text style={s.copy}>{mode==='live'?ct(language,'details.live'):ct(language,'details.qmode')}</Text></View><Text style={s.copy}>{ct(language,'details.partyValue')}</Text><View style={s.partyRoleStrip}><RoleBadge role="tank" label={t(language,'coopUi.tank')}/><RoleBadge role="damage" label={t(language,'coopUi.damage')}/><RoleBadge role="damage" label={t(language,'coopUi.damage')}/><RoleBadge role="support" label={t(language,'coopUi.support')}/></View></View>:null}
    {mode==='qmode'&&selected?<CoopSocialEchoPicker language={language} candidates={socialEchoes} selectedIds={selectedSocialCharacterIds} onChange={setSelectedSocialCharacterIds} hostRole={selected.role} hostClassId={state.character!.classId} hostCombatPower={combatPowerRating(state).total} loading={socialEchoLoading} error={socialEchoError} onRefresh={onRefreshSocialEchoes??(()=>{})}/>:null}
    <CoopCombatSetupPanel state={state} compact onChooseCompanion={onEquipCompanion?()=>setShowCompanions(true):undefined} companionDisabled={refreshing} tonicPreference={tonicPreference} onTonicPreferenceChange={onTonicPreferenceChange} onSelectHealingPotion={onSelectHealingPotion} companionMatchup={onEquipCompanion?<View style={s.matchupInline}><Pressable accessibilityRole="button" accessibilityState={{expanded:showMatchup}} onPress={()=>setShowMatchup(value=>!value)} style={s.matchupToggle}><Text style={s.section}>{st('Companion matchup')}</Text><Text style={s.matchupChevron}>{showMatchup?'−':'+'}</Text></Pressable>{showMatchup?<View style={s.matchupDetails}><Text style={s.copy}>{matchup?dungeonCompanionCounterLabel(matchup,st):st('No special encounter counter selected. Every legal companion still assists.')}</Text><Text style={s.copy}>{possibleCounterIds.length?st('Matchups are possible, not guaranteed. Rooms are randomized.'):st('Your companion choice can still provide damage, shielding or recovery.')}</Text></View>:null}</View>:null}/>
    {selected?<>
      {(selected.effectiveStats&&selected.beforeStats)||selected.skills.length||selected.equipment.length?<PrimaryAction label={`${showDetails?'▾':'›'} ${clt(language,'stats')}`} tone="secondary" selected={showDetails} onPress={()=>setShowDetails(value=>!value)}/>:null}
      {showDetails&&selected.effectiveStats&&selected.beforeStats?<FantasyPanel><View style={s.statHeader}><Text style={s.statLabel}/><Text style={s.statValue}>{clt(language,'before')}</Text><Text style={s.statValue}>{clt(language,'effective')}</Text></View><View style={s.statHeader}><Text style={s.statLabel}>{clt(language,'level')}</Text><Text style={s.statValue}>{selected.level}</Text><Text style={s.statValue}>{selected.effectiveLevel}</Text></View>{statRows.map(([key,label])=><View key={key} style={s.statHeader}><Text style={s.statLabel}>{clt(language,label)}</Text><Text style={s.statValue}>{Math.round(selected.beforeStats![key])}</Text><Text style={s.statValue}>{Math.round(selected.effectiveStats![key])}</Text></View>)}</FantasyPanel>:null}
      {showDetails?<><Summary title={clt(language,'skills')} values={selected.skills} empty={clt(language,'noSummary')}/><Summary title={clt(language,'equipment')} values={selected.equipment} empty={clt(language,'noSummary')}/></>:null}
    </>:null}
  </ExpeditionScreenShell>{onEquipCompanion?<CoopDungeonCompanionSelector state={state} visible={showCompanions} busy={refreshing} possibleCounterIds={possibleCounterIds} onSelect={onEquipCompanion} onClose={()=>setShowCompanions(false)}/>:null}</>;
}
function Summary({title,values,empty}:{title:string;values:string[];empty:string}){
 const {styles:s}=useCoopStyles(makeStyles);return <FantasyPanel><Text style={s.section}>{title}</Text><Text style={s.copy}>{values.length?values.join(' · '):empty}</Text></FantasyPanel>}
const makeStyles=(coopColors:CoopColors)=>StyleSheet.create({copy:{...coopTypography.body,color:coopColors.textSecondary},heroPanel:{padding:10},hero:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},heroCopy:{flex:1,minWidth:0,gap:3},selectedLoadout:{...coopTypography.meta,color:coopColors.textSecondary},dungeonName:{fontSize:13,lineHeight:18,color:coopColors.textSecondary},heroBadges:{flexDirection:'row',gap:6,alignItems:'center',flexWrap:'wrap'},readyChip:{alignSelf:'center',paddingHorizontal:8},partyPreparation:{paddingHorizontal:9,paddingVertical:7,gap:5,borderColor:coopColors.goldDim,borderWidth:1,borderRadius:10,backgroundColor:coopColors.surface},partyPreparationHeader:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},partyRoleStrip:{flexDirection:'row',flexWrap:'wrap',gap:4},matchupToggle:{flexDirection:'row',alignItems:'center',minHeight:44,gap:6},matchupChevron:{color:coopColors.cyan,fontWeight:'800',fontSize:20},matchupInline:{borderTopWidth:1,borderTopColor:coopColors.line},matchupDetails:{gap:5,paddingBottom:6},character:{fontSize:18,lineHeight:23,fontWeight:'800',color:coopColors.text},section:{...coopTypography.section,color:coopColors.gold,flex:1},loadout:{...coopTypography.section,color:coopColors.text},cardHead:{flexDirection:'row',flexWrap:'wrap',gap:coopSpacing.sm,alignItems:'center'},grow:{flex:1,minWidth:0},failure:{...coopTypography.body,color:coopColors.danger},statHeader:{flexDirection:'row',gap:coopSpacing.sm,paddingVertical:coopSpacing.xs,borderBottomWidth:1,borderColor:coopColors.goldDim},statLabel:{...coopTypography.meta,color:coopColors.textSecondary,flex:1},statValue:{...coopTypography.meta,color:coopColors.text,textAlign:'right',minWidth:76,flexShrink:1,fontWeight:'800'},sticky:{gap:coopSpacing.xs},notice:{...coopTypography.meta,color:coopColors.gold,textAlign:'center'},pressed:{opacity:.72}});
