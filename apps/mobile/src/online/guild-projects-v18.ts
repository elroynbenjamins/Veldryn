import {supabase} from './supabase';
import {myGuild} from './social';
import {ShortLivedReadCache} from '../core/short-lived-read-cache';
import type {GuildActivityView,GuildProjectFocus,GuildProjectKind} from '../core/guild-projects-v18';
import {claimableGuildProjectRewardIds} from '../core/guild-project-reward-attention';
import type {GuildProjectDailyEffort} from '../core/guild-project-daily-effort';

type ProjectRow={
 id:string;guild_id:string;template_id:string;definition_snapshot:Record<string,unknown>|null;kind:GuildProjectKind;focus:GuildProjectFocus;slot_index:number;status:'active'|'completed'|'expired'|'cancelled';
 target_points:number|string;completion_points:number|string;combat_points:number|string;skilling_points:number|string;single_account_completion_share_cap:number|string;cycle_key?:string|null;meaningful_contributors:number;minimum_meaningful_contributors:number;meaningful_contributor_threshold:number;personal_reward_threshold:number;ends_at?:string|null;started_at:string;
};
type ProgressRow={project_instance_id:string;account_id:string;raw_points:number|string;completion_points:number|string;combat_points:number|string;skilling_points:number|string};
type ResourceRow={project_instance_id:string;resource_kind:'gold'|'item';resource_id:string;target_amount:number|string;contributed_amount:number|string};
type ActivityRow={id:string;kind:string;title:string;body?:string|null;created_at:string};
type EffortSourceRow={project_id:string;account_id:string;source:'combat'|'gathering'|'crafting'|'donation';points:number|string};
type DailyEffortRow={project_id:string;earned_day:string;credited_ms:number|string;cap_ms:number|string};
type RosterRow={account_id:string;display_name:string;role:string};
type CandidateRow={id:string;cycleKey:string;templateId:string;name:string;description:string;focus:'combat'|'skilling'|'mixed';expiresAt:string;guildXp:number|string;goldReward:number|string;mode:string;voteCount:number;myVote:boolean;difficulty?:string;effortPerMember?:number|string};

export interface OnlineGuildProjectResourceGoal{resourceKind:'gold'|'item';resourceId:string;label:string;target:number;current:number}
export interface OnlineGuildProjectMemberContribution{
 accountId:string;displayName:string;role:string;points:number;combatPoints:number;gatheringPoints:number;craftingPoints:number;donationPoints?:number;meaningful:boolean;
}
export interface OnlineGuildProjectSupplyItem{itemId:string;name:string;category:'wood'|'fish'|'ore';value:number;available:number}
/** Account-scoped snapshot: exact personal ceiling after this member's prior category donations. */
export interface OnlineGuildProjectSupplyAllowance{
 category:'wood'|'fish'|'ore';personalLimit:number;donated:number;remainingPersonal:number;remainingGoal:number;
}
export interface OnlineGuildProjectSummary{
 id:string;templateId:string;name:string;description:string;kind:GuildProjectKind;focus:GuildProjectFocus;slotIndex:number;status:'active'|'completed'|'expired'|'cancelled';
 targetPoints:number;completionPoints:number;combatPoints:number;skillingPoints:number;meaningfulContributors:number;minimumMeaningfulContributors:number;
 completionRewardClaimed?:boolean;launchWeekly?:boolean;rewardGold:number;rewardDestination:'character'|'guild_bank';guildXpReward?:number;hallProgress?:number;difficulty?:'easy'|'medium'|'hard';projectMode?:'effort'|'donation'|'hybrid';activityTotals:Record<'combat'|'gathering'|'crafting',number>&{donation?:number};personalPoints:number;personalRewardThreshold:number;dailyEffort?:GuildProjectDailyEffort;personalShareCap?:number;supplyAllowances?:OnlineGuildProjectSupplyAllowance[];endsAt?:string;startedAt:string;resourceGoals:OnlineGuildProjectResourceGoal[];memberContributions:OnlineGuildProjectMemberContribution[];
}
export interface OnlineGuildProjectCandidate{id:string;cycleKey:string;templateId:string;name:string;description:string;focus:'combat'|'skilling'|'mixed';expiresAt:string;voteCount:number;myVote:boolean;canStart:boolean;guildXpReward:number;rewardGold:number;mode:'effort'|'donation'|'hybrid';difficulty:'easy'|'medium'|'hard';effortPerMember:number}
export interface OnlineGuildProjectsSnapshot{guildId:string;projects:OnlineGuildProjectSummary[];candidates:OnlineGuildProjectCandidate[];choiceAvailable:boolean;activity:GuildActivityView[];supplyInventory?:OnlineGuildProjectSupplyItem[]}

function client(){if(!supabase)throw new Error('Online services are not configured in this build.');return supabase;}
function num(value:unknown){const n=Number(value);return Number.isFinite(n)?Math.max(0,n):0}
function humanize(value:string){return value.replace(/^guild_(?:weekly|dev|event)_/,'').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}
function definitionText(snapshot:Record<string,unknown>|null,key:string,fallback:string){const value=snapshot?.[key];return typeof value==='string'&&value.trim()?value.trim():fallback}
function resourceLabel(snapshot:Record<string,unknown>|null,resourceId:string,kind:'gold'|'item'){
 const requirements=[...(Array.isArray(snapshot?.donationRequirements)?snapshot!.donationRequirements as Array<Record<string,unknown>>:[]),...(Array.isArray(snapshot?.supplyGoals)?snapshot!.supplyGoals as Array<Record<string,unknown>>:[])];
 const match=requirements.find(row=>row.resourceId===resourceId||'supply:'+row.category===resourceId);
 const label=match?.label;
 if(typeof label==='string'&&label.trim())return label.trim();
 return kind==='gold'?'Gold':humanize(resourceId);
}

const projectReads=new ShortLivedReadCache<OnlineGuildProjectsSnapshot>(20_000);
const voteReminderReads=new ShortLivedReadCache<boolean>(120_000);
const claimRewardReads=new ShortLivedReadCache<number>(25_000);

/** Lightweight account-scoped attention read. Unlike the full Guild Projects
 * screen, the nav badge does not hydrate rosters, ballots, supplies or activity
 * feeds, nor does it run project-preparation RPCs on every background poll. */
export async function claimableOnlineGuildProjectRewardCount(membership:Awaited<ReturnType<typeof myGuild>>,force=false):Promise<number>{
 if(!membership){claimRewardReads.clear();return 0;}
 return claimRewardReads.read(membership.account_id+':'+membership.guild_id,async()=>{
  const db=client();
  // One authenticated scalar read replaces project, progress and claim hydration.
  // Only an explicitly missing RPC permits fallback during staged rollout.
  const snapshot=await db.rpc('guild_project_reward_attention_v1',{p_guild_id:membership.guild_id});
  if(!snapshot.error){
   if(typeof snapshot.data!=='number'||!Number.isSafeInteger(snapshot.data)||snapshot.data<0)throw new Error('Invalid guild reward attention response.');
   return snapshot.data;
  }
  if(snapshot.error.code!=='PGRST202')throw snapshot.error;
  const cutoff=new Date(Date.now()-7*86400000).toISOString();
  const result=await db.from('guild_project_instances')
   .select('id,template_id,slot_index,cycle_key,status,ends_at,personal_reward_threshold')
   .eq('guild_id',membership.guild_id).eq('status','completed')
   .gte('ends_at',cutoff).order('ends_at',{ascending:false}).limit(24);
  if(result.error)throw result.error;
  const rows=(result.data??[]) as Array<{
   id:string;template_id:string;slot_index:number;cycle_key?:string|null;status:'completed';ends_at?:string|null;personal_reward_threshold:number|string;
  }>;
  if(!rows.length)return 0;
  const ids=rows.map(row=>row.id);
  const [progressResult,claimResult]=await Promise.all([
   db.from('guild_project_member_progress').select('project_instance_id,raw_points')
    .eq('account_id',membership.account_id).in('project_instance_id',ids),
   db.from('guild_project_reward_claims').select('project_instance_id')
    .eq('account_id',membership.account_id).eq('reward_key','completion').in('project_instance_id',ids),
  ]);
  if(progressResult.error)throw progressResult.error;
  if(claimResult.error)throw claimResult.error;
  const points=new Map((progressResult.data??[]).map(row=>[row.project_instance_id,num(row.raw_points)]));
  const claimed=new Set((claimResult.data??[]).map(row=>row.project_instance_id));
  return claimableGuildProjectRewardIds(rows.map(row=>({
   id:row.id,launchWeekly:row.template_id==='guild_weekly_shared_effort'||(row.slot_index===2&&row.cycle_key?.startsWith('choice:')===true),
   status:row.status,completionRewardClaimed:claimed.has(row.id),
   personalPoints:points.get(row.id)??0,personalRewardThreshold:num(row.personal_reward_threshold),endsAt:row.ends_at??undefined,
  }))).length;
 },force);
}

export async function loadOnlineGuildProjectsV18(force=false):Promise<OnlineGuildProjectsSnapshot|null>{
 // Check the current authoritative membership on every visit/read, including
 // cache hits. A stale guild projection must not outlive access revocation.
 const membership=await myGuild(!force);if(!membership){projectReads.clear();return null;}
 return projectReads.read(membership.account_id+':'+membership.guild_id,()=>readGuildProjects(membership),force);
}
async function readGuildProjects(membership:NonNullable<Awaited<ReturnType<typeof myGuild>>>):Promise<OnlineGuildProjectsSnapshot>{
 const db=client();
 const prepared=await db.rpc('prepare_guild_projects_v2');if(prepared.error)throw prepared.error;
 const [projectResult,candidateResult,rosterResult,supplyResult,dailyResult]=await Promise.all([
  db.from('guild_project_instances')
   .select('id,guild_id,template_id,definition_snapshot,kind,focus,slot_index,cycle_key,status,target_points,completion_points,combat_points,skilling_points,meaningful_contributors,minimum_meaningful_contributors,meaningful_contributor_threshold,personal_reward_threshold,single_account_completion_share_cap,ends_at,started_at')
   .eq('guild_id',membership.guild_id).in('status',['active','completed']).order('started_at',{ascending:false}).limit(12),
  db.rpc('guild_project_choice_ballot_v1'),
  db.rpc('guild_roster',{p_guild_id:membership.guild_id}),
  db.rpc('guild_project_supply_inventory_v1'),
  // Optional during staged releases; the RPC only returns this member's UTC day.
  db.rpc('guild_project_my_daily_effort_v1'),
 ]);
 if(projectResult.error)throw projectResult.error;
 // During a staged rollout the main project must remain available until the
 // optional second project has been deployed. Only missing-RPC errors degrade.
 const missingRpc=(error:unknown)=>!!error&&/PGRST202|could not find the function|function .* does not exist/i.test(String((error as {message?:unknown}).message??error));
 if(candidateResult.error&&!missingRpc(candidateResult.error))throw candidateResult.error;
 if(supplyResult.error&&!missingRpc(supplyResult.error))throw supplyResult.error;
 if(rosterResult.error)throw rosterResult.error;
 const projectData=projectResult.data,candidateData=candidateResult.error?[]:candidateResult.data;
 const rows=(projectData??[]) as ProjectRow[],ids=rows.map(row=>row.id),roster=(rosterResult.data??[]) as RosterRow[];
 const allowancesByProject=new Map<string,OnlineGuildProjectSupplyAllowance[]>();
 // Read only the viewer's own category totals for active supply projects.
 // Missing RPCs are expected when an older backend is still serving this build:
 // the existing conservative quantity cap remains usable during rollout.
 const allowanceProjects=rows.filter(row=>row.status==='active'&&row.slot_index===2&&
  (row.definition_snapshot?.mode==='donation'||row.definition_snapshot?.mode==='hybrid'));
 if(allowanceProjects.length){
  const reads=await Promise.all(allowanceProjects.map(async row=>({
   id:row.id,result:await db.rpc('guild_project_supply_allowance_v1',{p_project:row.id}),
  })));
  for(const {id,result} of reads){
   if(result.error){if(missingRpc(result.error))continue;throw result.error;}
   if(!Array.isArray(result.data))continue;
   const parsed:OnlineGuildProjectSupplyAllowance[]=[];
   let valid=true;
   for(const item of result.data as unknown[]){
    if(!item||typeof item!=='object'){valid=false;break;}
    const row=item as Record<string,unknown>;
    if(row.category!=='wood'&&row.category!=='fish'&&row.category!=='ore'){valid=false;break;}
    if(!['personalLimit','donated','remainingPersonal','remainingGoal'].every(key=>
      Number.isSafeInteger(Number(row[key]))&&Number(row[key])>=0)){valid=false;break;}
    if(parsed.some(entry=>entry.category===row.category)){valid=false;break;}
    parsed.push({category:row.category,personalLimit:Number(row.personalLimit),
     donated:Number(row.donated),remainingPersonal:Number(row.remainingPersonal),
     remainingGoal:Number(row.remainingGoal)});
   }
   if(valid&&parsed.length)allowancesByProject.set(id,parsed);
  }
 }
 let progress:ProgressRow[]=[],resources:ResourceRow[]=[],activitySources:EffortSourceRow[]=[];
 let activityData:ActivityRow[]=[],claimData:Array<{project_instance_id:string}>=[];
 const details=await db.rpc('guild_project_board_details_v1',{p_guild_id:membership.guild_id,p_project_ids:ids});
 if(!details.error){
  const payload=details.data;
  if(!payload||!['progress','resources','sources','activity','claims'].every(key=>Array.isArray(payload[key])))throw new Error('Invalid guild project details response.');
  progress=payload.progress;resources=payload.resources;activitySources=payload.sources;activityData=payload.activity;claimData=payload.claims;
 }else{
  // Only a missing endpoint permits legacy reads. Never multiply a failed request.
  if(details.error.code!=='PGRST202')throw details.error;
  const [detailRows,activityResult,claims]=await Promise.all([
   ids.length?Promise.all([
    db.from('guild_project_member_progress').select('project_instance_id,account_id,raw_points,completion_points,combat_points,skilling_points').in('project_instance_id',ids),
    db.from('guild_project_resource_progress').select('project_instance_id,resource_kind,resource_id,target_amount,contributed_amount').in('project_instance_id',ids),
    db.from('guild_project_effort_sources_v1').select('project_id,account_id,source,points').in('project_id',ids),
   ]):Promise.resolve(null),
   db.from('guild_activity_feed').select('id,kind,title,body,created_at').eq('guild_id',membership.guild_id).order('created_at',{ascending:false}).limit(30),
   db.from('guild_project_reward_claims').select('project_instance_id').eq('account_id',membership.account_id).eq('reward_key','completion'),
  ]);
  if(detailRows){
   const [progressResult,resourceResult,sourceResult]=detailRows;
   if(progressResult.error)throw progressResult.error;if(resourceResult.error)throw resourceResult.error;
   progress=(progressResult.data??[]) as ProgressRow[];resources=(resourceResult.data??[]) as ResourceRow[];
   if(!sourceResult.error)activitySources=(sourceResult.data??[]) as EffortSourceRow[];
  }
  if(activityResult.error)throw activityResult.error;if(claims.error)throw claims.error;
  activityData=(activityResult.data??[]) as ActivityRow[];claimData=claims.data??[];
 }
 const claimed=new Set(claimData.map(row=>row.project_instance_id));
 const progressByProjectAndAccount=new Map(progress.map(row=>[row.project_instance_id+':'+row.account_id,row]));
 // Optional read: an unavailable RPC must never block the Guild board or invent 0.
 const dailyByProject=new Map<string,GuildProjectDailyEffort>((dailyResult.error?[]:(dailyResult.data??[]) as DailyEffortRow[]).map(row=>[
  row.project_id,{earnedDay:row.earned_day,creditedMs:num(row.credited_ms),capMs:num(row.cap_ms)},
 ]));
 const projects=rows.map(row=>{
  const activityTotals={combat:0,gathering:0,crafting:0,donation:0};
  for(const source of activitySources.filter(e=>e.project_id===row.id))activityTotals[source.source]+=num(source.points);
  const snapshot=row.definition_snapshot??{},personal=progressByProjectAndAccount.get(row.id+':'+membership.account_id);
  const memberContributions=roster.map(member=>{
   const contribution=progressByProjectAndAccount.get(row.id+':'+member.account_id);
   const sources={combat:0,gathering:0,crafting:0,donation:0};
   const memberSources=activitySources.filter(entry=>entry.project_id===row.id&&entry.account_id===member.account_id);
   for(const source of memberSources)sources[source.source]+=num(source.points);
   // During a staged rollout, the source breakdown may not be available yet.
   // Existing skilling points were gathering-only before crafting was added.
   const hasSkillingSource=memberSources.some(source=>source.source==='gathering'||source.source==='crafting');
   return {accountId:member.account_id,displayName:member.display_name||'Adventurer',role:member.role||'member',points:num(contribution?.raw_points),combatPoints:sources.combat||num(contribution?.combat_points),gatheringPoints:sources.gathering||(hasSkillingSource?0:num(contribution?.skilling_points)),craftingPoints:sources.crafting,donationPoints:sources.donation,meaningful:num(contribution?.raw_points)>=num(row.meaningful_contributor_threshold||250)};
  }).sort((a,b)=>b.points-a.points||a.displayName.localeCompare(b.displayName));
  return {
   id:row.id,templateId:row.template_id,launchWeekly:row.template_id==='guild_weekly_shared_effort'||(row.slot_index===2&&row.cycle_key?.startsWith('choice:')===true),completionRewardClaimed:claimed.has(row.id),
   name:definitionText(snapshot,'name',humanize(row.template_id)),activityTotals,
   rewardGold:num(snapshot.goldReward)||500,rewardDestination:snapshot.rewardDestination==='guild_bank'?'guild_bank':'character',
   guildXpReward:num(snapshot.guildXpReward),hallProgress:num(snapshot.guildHallProgress)||200,
   difficulty:row.slot_index===2?(snapshot.difficulty==='easy'||snapshot.difficulty==='medium'||snapshot.difficulty==='hard'?snapshot.difficulty:row.focus==='combat'?'easy':row.focus==='skilling'?'medium':'hard'):undefined,
   projectMode:snapshot.mode==='donation'?'donation':snapshot.mode==='hybrid'?'hybrid':'effort',
   description:definitionText(snapshot,'description','Shared Guild project.'),
   kind:row.kind,focus:row.focus,slotIndex:row.slot_index,status:row.status,
   targetPoints:num(row.target_points),completionPoints:num(row.completion_points),combatPoints:num(row.combat_points),skillingPoints:num(row.skilling_points),
   meaningfulContributors:Math.max(0,Math.floor(row.meaningful_contributors||0)),minimumMeaningfulContributors:Math.max(0,Math.floor(row.minimum_meaningful_contributors||0)),
   personalPoints:num(personal?.raw_points),personalRewardThreshold:num(row.personal_reward_threshold),dailyEffort:dailyByProject.get(row.id),
   personalShareCap:Math.min(1,num(row.single_account_completion_share_cap)),
   supplyAllowances:allowancesByProject.get(row.id),
   endsAt:row.ends_at??undefined,startedAt:row.started_at,memberContributions,
   resourceGoals:resources.filter(goal=>goal.project_instance_id===row.id).map(goal=>({resourceKind:goal.resource_kind,resourceId:goal.resource_id,label:resourceLabel(snapshot,goal.resource_id,goal.resource_kind),target:num(goal.target_amount),current:num(goal.contributed_amount)})),
  } satisfies OnlineGuildProjectSummary;
 });
 const candidates=(Array.isArray(candidateData)?candidateData as CandidateRow[]:[]).map(row=>({
  id:row.id,cycleKey:row.cycleKey,templateId:row.templateId,name:row.name,description:row.description,
  focus:row.focus,expiresAt:row.expiresAt,voteCount:num(row.voteCount),
  myVote:row.myVote===true,canStart:false,guildXpReward:num(row.guildXp),rewardGold:num(row.goldReward),
  mode:row.mode==='donation'?'donation':row.mode==='hybrid'?'hybrid':'effort',
  difficulty:row.difficulty==='easy'||row.difficulty==='medium'||row.difficulty==='hard'?row.difficulty:row.focus==='combat'?'easy':row.focus==='skilling'?'medium':'hard',
  effortPerMember:num(row.effortPerMember),
 } satisfies OnlineGuildProjectCandidate));
 const supplyInventory=(Array.isArray(supplyResult.data)?supplyResult.data as Array<Record<string,unknown>>:[])
  .filter(row=>typeof row.itemId==='string'&&typeof row.name==='string'&&['wood','fish','ore'].includes(String(row.category)))
  .map(row=>({itemId:String(row.itemId),name:String(row.name),category:row.category as 'wood'|'fish'|'ore',
    value:num(row.value),available:num(row.available)}));
 const activity=(activityData??[]).map((row:ActivityRow):GuildActivityView=>({id:row.id,kind:row.kind,title:row.title,body:row.body??undefined,createdAt:row.created_at}));
 return{guildId:membership.guild_id,projects,candidates,choiceAvailable:!candidateResult.error,activity,supplyInventory};
}

/** One lightweight, viewer-scoped ballot read for the Guild Home vote reminder.
 * It reuses the protected member-only ballot RPC; no new polling worker is needed. */
export async function guildChoiceVoteReminder(force=false):Promise<boolean>{
 const membership=await myGuild(!force);
 if(!membership){voteReminderReads.clear();return false;}
 return voteReminderReads.read(membership.account_id+':'+membership.guild_id,async()=>{
  const {data,error}=await client().rpc('guild_project_choice_ballot_v1');
  if(error)throw error;
  const candidates=Array.isArray(data)?data as Array<{myVote?:boolean}>:[];
  return candidates.length>0&&!candidates.some(row=>row.myVote===true);
 },force);
}

export async function voteOnlineGuildProjectCandidate(candidateId:string){const db=client();const {data,error}=await db.rpc('guild_project_vote_v1',{p_candidate_id:candidateId});if(error)throw error;projectReads.clear();voteReminderReads.clear();return data as string;}

export async function claimOnlineGuildProjectReward(id:string){const {data,error}=await client().rpc('claim_guild_project_reward_v2',{p_project:id});if(error)throw error;projectReads.clear();claimRewardReads.clear();return data;}
