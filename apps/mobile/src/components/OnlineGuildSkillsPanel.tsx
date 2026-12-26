import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {SectionHeadingV2} from './GameUiV2';
import {useGameplayText} from '../i18n/gameplay';
import {AppState,Platform,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {LoadingState} from './LoadingState';
import {GuildSpecializationPaths} from './GuildSpecializationPaths';
import {GuildContributionSheet,guildContributionAvailable} from './GuildContributionSheet';
import type {GameState} from '../core/types';
import {loadOnlineGuildSkills,upgradeOnlineGuildSkill,type GuildSkillsSnapshot} from '../online/guild-skills';
import {typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {openStoreListing} from '../online/app-version-gate';

/** Server-verified skill ranks and bank balances become the metrics record the
 * presentation reads, so nothing is invented on-device. */
function snapshotMetrics(snapshot:GuildSkillsSnapshot):Record<string,number>{
 const metrics:Record<string,number>={};
 for(const node of snapshot.nodes)metrics[`guild_skill_${node.id}`]=node.rank;
 for(const row of snapshot.bank)metrics[`guild_bank_${row.resourceId}`]=row.amount;
 return metrics;
}

const upgradeError:Record<string,string>={
 guild_skill_not_released:'This bonus is being finalised and cannot be purchased yet.',
 guild_skill_not_leader:'Only Officers and Leaders can allocate Guild Skills.',
 guild_skill_max_rank:'That skill is already at its maximum rank.',
 insufficient_skill_points:'No Guild Skill points remaining.',
 insufficient_guild_bank_materials:'The Guild Bank is missing required materials.',
 guild_membership_required:'Join a Guild to allocate Guild Skills.',
 guild_skill_request_conflict:'That upgrade is already being processed. Refresh to confirm.',
 guild_skill_officer_required:'Only Officers and Leaders can allocate Guild Skills.',
 guild_skill_points_exhausted:'No Guild Skill points remaining.',
 guild_skill_bank_materials_missing:'The Guild Bank is missing required materials.',
 guild_skill_service_unavailable:'The Guild upgrade service is temporarily unavailable. Refresh Guild Skills before retrying.',
};

export function OnlineGuildSkillsPanel({onViewBank,playerState,onRefreshInventory,initialSkillId,onSkillSelected}:{onViewBank?:()=>void;playerState?:GameState;onRefreshInventory?:()=>void|Promise<unknown>;initialSkillId?:string;onSkillSelected?:(id:string|null)=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {language}=useGameplayText();
 const de=(value:string)=>contentText(language,value);
 const [snapshot,setSnapshot]=useState<GuildSkillsSnapshot|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[noticeSuccess,setNoticeSuccess]=useState(false);
 const mounted=useRef(true),upgradeFlight=useRef(false),loadGeneration=useRef(0);
 const [donation,setDonation]=useState<{skillId:string;rank:number;resourceId:string}|null>(null);

 const load=async()=>{
  if(!mounted.current)return false;
  const generation=++loadGeneration.current;
  setLoading(true);
  try{
   const next=await loadOnlineGuildSkills();
   if(mounted.current&&generation===loadGeneration.current){setSnapshot(next);setError('');return true;}
  }catch(reason){if(mounted.current&&generation===loadGeneration.current)setError(gameErrorText(language,reason,'Unable to load Guild Skills.'));}
  finally{if(mounted.current&&generation===loadGeneration.current)setLoading(false);}
  return false;
 };

 useEffect(()=>{
  mounted.current=true;
  void load();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void load()});
  return()=>{mounted.current=false;loadGeneration.current++;listener.remove();};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);

 useEffect(()=>{
  if(donation&&snapshot&&!snapshot.nodes.some(n=>n.id===donation.skillId&&n.released&&n.rank+1===donation.rank&&n.rank<n.maxRank&&n.costs.some(c=>c.rank===donation.rank&&c.resourceId===donation.resourceId)))setDonation(null);
 },[donation,snapshot]);

 const releasedIds=useMemo(()=>new Set((snapshot?.nodes??[]).filter(n=>n.released).map(n=>n.id)),[snapshot]);
 const metrics=useMemo(()=>snapshot?snapshotMetrics(snapshot):undefined,[snapshot]);

 const spend=async(skillId:string)=>{
  if(!snapshot||busy||loading||error||donation||upgradeFlight.current)return;
  const node=snapshot.nodes.find(n=>n.id===skillId);
  if(!node)return;
  if(!node.released){setNotice(de(upgradeError.guild_skill_not_released));setNoticeSuccess(false);return;}
  const costs=node.costs.filter(cost=>cost.rank===node.rank+1);
  if(!snapshot.canUpgrade||snapshot.skillPoints<1||node.rank>=node.maxRank||costs.length===0||costs.some(cost=>(snapshot.bank.find(row=>row.resourceId===cost.resourceId)?.amount??0)<cost.amount))return;
  upgradeFlight.current=true;
  setBusy(true);setNotice('');setNoticeSuccess(false);
  // Idempotent per (skill, target rank): a retry reuses the key, so a dropped
  // response can never charge the Guild Bank twice for the same rank.
  const requestKey=`${skillId}-r${node.rank+1}`;
  try{
   const result=await upgradeOnlineGuildSkill(skillId,requestKey);
   setNotice(result.alreadyProcessed?de('Already applied. Synced your ranks.'):contentText(language,'{name} upgraded to rank {rank}.',{name:de(node.name),rank:result.rank}));
   setNoticeSuccess(true);
   await load();
  }catch(reason){
   const code=reason instanceof Error?reason.message:'';
   setNotice(de(upgradeError[code]??'Could not confirm this Guild upgrade. Refresh Guild Skills before retrying.'));setNoticeSuccess(false);
  }finally{upgradeFlight.current=false;if(mounted.current)setBusy(false);}
 };

 if(loading&&!snapshot)return <LoadingState label={de('Loading Guild Skills…')} detail={de('Loading skill points, ranks and Guild Bank materials.')}/>;
 if(error&&!snapshot){
  const updateRequired=error==='app_update_required';
  return <Panel>
   <Text style={s.title}>{de('Guild Skills')}</Text>
   <Text accessibilityRole="alert" style={updateRequired?s.copy:s.error}>{updateRequired?de('A newer version of VELDRYN is needed to view Guild Skills. Your other Guild activities are still available.'):de(error)}</Text>
   {updateRequired&&Platform.OS==='android'?<GameButton compact title={de('Check Google Play for update')} onPress={()=>openStoreListing()}/>:null}
   <GameButton compact tone="secondary" title={de(updateRequired?'Check again':'Retry')} loading={loading} disabled={loading} onPress={()=>void load()}/>
  </Panel>;
 }
 if(!snapshot)return <Panel><SectionHeadingV2 domain="social">{de('Guild Skills')}</SectionHeadingV2><Text style={s.copy}>{de('Join a Guild to shape shared Skill Trees.')}</Text></Panel>;

 const noneReleased=releasedIds.size===0;
 const target=donation?snapshot.nodes.find(n=>n.id===donation.skillId&&n.released&&n.rank+1===donation.rank&&n.rank<n.maxRank):undefined;
 const targetCost=target?.costs.find(cost=>cost.rank===donation?.rank&&cost.resourceId===donation?.resourceId);
 const bankAmount=targetCost?snapshot.bank.find(row=>row.resourceId===targetCost.resourceId)?.amount??0:0;
 const openDonation=(skillId:string,rank:number,resourceId:string)=>{
  if(!playerState||!onRefreshInventory||busy||loading||error||upgradeFlight.current||donation)return;
  const node=snapshot.nodes.find(n=>n.id===skillId&&n.released&&n.rank+1===rank&&n.rank<n.maxRank);
  const cost=node?.costs.find(row=>row.rank===rank&&row.resourceId===resourceId);
  const bank=snapshot.bank.find(row=>row.resourceId===resourceId)?.amount??0;
  if(!cost||cost.amount<=bank||(guildContributionAvailable(playerState,resourceId)??0)<=0)return;
  setDonation({skillId,rank,resourceId});
 };
 return <View style={s.root}>
  {noneReleased?<View accessibilityRole="summary" style={[s.releaseNotice,{borderLeftColor:gameplayAccentV2(C,'social')}]}><Text accessibilityRole="header" style={s.kicker}>{de('Bonuses activating soon')}</Text><Text style={s.copy}>{de('Skill ranks and materials can be reviewed. Upgrades remain disabled until released.')}</Text></View>:null}
  <GuildSpecializationPaths
   guildLevel={snapshot.guildLevel}
   skillPoints={snapshot.skillPoints}
   metrics={metrics}
   nodeCosts={Object.fromEntries(snapshot.nodes.map(node=>[node.id,node.costs]))}
   canUpgrade={snapshot.canUpgrade&&!busy&&!loading&&!error&&!donation}
   isReleased={id=>releasedIds.has(id)}
   onSpend={id=>void spend(id)}
   onViewBank={onViewBank}
   initialSkillId={initialSkillId}
   onSkillSelected={onSkillSelected}
   personalAvailable={playerState?resourceId=>guildContributionAvailable(playerState,resourceId):undefined}
   onDonate={playerState&&onRefreshInventory&&!busy&&!loading&&!error&&!donation?openDonation:undefined}
  />
  <GuildContributionSheet targetName={de(target?.name??'Guild Skills')} resourceId={targetCost?.resourceId??null}
   required={targetCost?.amount??0} bankAmount={bankAmount} playerState={playerState} onClose={()=>setDonation(null)}
   onReload={async()=>{if(!await load())throw new Error('Unable to load Guild Skills.');}} onRefreshInventory={onRefreshInventory}/>
  {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
  {busy?<Text accessibilityRole="alert" style={s.copy}>{de('Processing upgrade…')}</Text>:null}
  {notice?<Text accessibilityRole="alert" style={[s.notice,{color:noticeSuccess?C.good:C.warning}]}>{notice}</Text>:null}
  <GameButton compact tone="secondary" title={de(loading?'Refreshing…':'Refresh Guild Skills')} loading={loading} disabled={loading||busy||!!donation} onPress={()=>void load()}/>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:16,minWidth:0},
 releaseNotice:{gap:4,padding:12,borderLeftWidth:3,borderRadius:12,backgroundColor:C.panelRaised},
 title:{...typography.title,color:C.text},
 kicker:{fontSize:14,lineHeight:19,color:gameplayAccentV2(C,'social'),fontWeight:'800'},
 copy:{fontSize:13,lineHeight:19,color:C.muted},
 error:{fontSize:13,color:C.bad},
 notice:{fontSize:12.5,fontWeight:'700'},
});}
