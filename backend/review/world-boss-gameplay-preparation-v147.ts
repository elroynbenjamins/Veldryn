/** Same-connection preparation. No REST, synthetic saves or client clocks.
 * Real host still certifies commerce and ordinary writer exclusivity. */
import type {WorldBossNormalGameplayPortV138} from './world-boss-normal-gameplay-v138';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {prepareGameplayStateV147,type LoadedGame} from '../online/gameplay-state-preparation-v147';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
export const WORLD_BOSS_GAMEPLAY_PREPARATION_V147_LIVE=false as const;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const parse=(x:unknown)=>typeof x==='string'?JSON.parse(x):x;
const digest=(x:unknown)=>enemyV2SnapshotDigest(x??null);
const ROUTES:Readonly<Record<string,{sql:string;character:boolean}>>={
 load_online_game_server_v1:{sql:'select public.load_online_game_server_v1($1::uuid) as value',character:false},
 guild_skill_effects_server_v1:{sql:'select public.guild_skill_effects_server_v1($1::uuid) as value',character:false},
 winter_hearth_2026_bonus_windows_server_v1:{sql:'select public.winter_hearth_2026_bonus_windows_server_v1($1::uuid) as value',character:false},
 scouting_ironwood_story_evidence_review_v1:{sql:'select public.scouting_ironwood_story_evidence_review_v1($1::uuid,$2::uuid) as value',character:true},
};
export interface WorldBossPreparationPolicyV147{
 earlyStarterChoiceAuthority:boolean;
 scoutingIronwoodStoryAuthority:boolean;
 randomRoll:()=>number;
 /** Optional staging-only launch policy. Absence leaves new ordinary hunts blocked. */
 ordinaryCombat?:{soloStatTreeAuthorityFromMs:number;compactSkillTreeAuthorityFromMs?:number};
 /** Explicit staging opt-in, after reciprocal Scouting custody proof. */
 companionCommands?:boolean;
 /** Same-transaction hosted Scouting/foreground settlement, off unless certified. */
 concurrentScouting?:boolean;
 /** Mixed queue support requires the ordinary combat authority cutover. */
 mixedActivityQueues?:boolean;
 /** Independent opt-in for mixed activity roster switching. Requires V163. */
 extendedRosterSwitch?:boolean;
 /** Permit cross-system writes with settled foreground queues and dormant parked lanes. */
 crossSystemQueues?:boolean;
 /** Narrow Scouting-only exception for already frozen parked gathering. */
 parkedGatheringScouting?:boolean;
 /** Separate default-off canonical roster-wide settlement before Scouting. */
 rosterSettlementScouting?:boolean;
 /** Narrow verified reward proof for ordinary gathering during V167 traversal. */
 rosterGatheringRewardProof?:boolean;
 /** Separate extension for ordinary hunts and finite timed craft reservations. */
 rosterNativeRewardProof?:boolean;
 /** Default-off Faith and mixed queue reward replay equivalence. */
 rosterQueueFaithRewardProof?:boolean;
 /** Independent reviewed story boss cutover. No client-controlled activation. */
 storyBoss?:{statTreeAuthorityFromMs:number;compactSkillTreeAuthorityFromMs?:number};
 /** Explicit opt-in after the unapplied regional receipt guard is installed. */
 regionalReceiptAuthority?:boolean;
 /** Separate regional API cutover, requires regional receipt guards and tree authority. */
 regionalCombat?:{statTreeAuthorityFromMs:number;regionalSkillTreeAuthorityFromMs?:number;compactSkillTreeAuthorityFromMs?:number;/** Separate opt-in after level-60 balance, story access and client validation. */frostWyrmV171?:boolean};
}
export function createWorldBossGameplayPreparationV147(policy:WorldBossPreparationPolicyV147):WorldBossNormalGameplayPortV138['prepare']{
 if(!policy||typeof policy.earlyStarterChoiceAuthority!=='boolean'||typeof policy.scoutingIronwoodStoryAuthority!=='boolean'||typeof policy.randomRoll!=='function')return fail('gameplay_preparation_policy_unverified');
 const flags={...policy};
 return async(sql:WorldBossSqlV110,scope,source,nowMs)=>{
  const rpc=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(!Object.prototype.hasOwnProperty.call(ROUTES,name))return fail('gameplay_preparation_rpc_unverified');
   const route=ROUTES[name];
   if(args.p_account_id!==scope.accountId||(route.character&&args.p_character_id!==scope.characterId)||
    Object.keys(args).length!==(route.character?2:1))return fail('gameplay_preparation_scope_mismatch');
   const r=await sql.query<{value:unknown}>(route.sql,route.character?[scope.accountId,scope.characterId]:[scope.accountId]);
   if(r.rows.length!==1||r.rows[0].value===undefined)return fail('gameplay_preparation_rpc_unverified');
   return parse(r.rows[0].value) as T;
  };
  const raw=await rpc<unknown>('load_online_game_server_v1',{p_account_id:scope.accountId});
  if(!object(raw)||!object(raw.state)||!object(raw.state.character)||raw.state.character.id!==scope.characterId||
   raw.characterId!==scope.characterId||raw.version!==source.revision||raw.walletGold!==source.characterGold||
   typeof raw.guildMember!=='boolean'||!object(raw.communityProgress)||
   Object.values(raw.communityProgress).some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>100)||
   !Object.prototype.hasOwnProperty.call(raw,'frostfallRedeemWindow')||
   digest(raw.state.activity)!==digest(source.state.activity))return fail('gameplay_preparation_projection_unverified');
  if(typeof raw.serverNow!=='number'||!Number.isSafeInteger(raw.serverNow)||raw.serverNow<nowMs||raw.serverNow-nowMs>15000)return fail('gameplay_preparation_clock_changed');
  if(object(raw.liveEvent)){
   for(const k of ['startsAtMs','endsAtMs','graceEndsAtMs']){
    const t=raw.liveEvent[k];
    if(typeof t==='number'&&t>nowMs&&t<=raw.serverNow)return fail('gameplay_preparation_window_changed');
   }
  }
  const loaded={...raw,serverNow:nowMs} as unknown as LoadedGame;
  const {state}=await prepareGameplayStateV147({loaded,accountId:scope.accountId,adminQa:false,privateGrants:false,forCommand:true,strictTransaction:true,
   services:{rpc,scoutingIronwoodStoryAuthority:flags.scoutingIronwoodStoryAuthority}});
  if(state.character?.id!==scope.characterId||state.character.gold!==source.characterGold||
   digest(state.activity)!==digest(source.state.activity))return fail('gathering_gameplay_prepare_changed');
  const roll=flags.randomRoll();
  if(!Number.isFinite(roll)||roll<0||roll>=1)return fail('gameplay_random_unverified');
  return {state,walletGold:source.characterGold,options:{earlyStarterChoice:flags.earlyStarterChoiceAuthority,randomRoll:roll}};
 };
}
