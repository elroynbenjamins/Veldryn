/** Public ranking presentation is not the frozen scoring row. Never send its account id,
 * last party, private save or attempt metadata to clients requesting this version. */
import type {WorldBossBoardViewV108,WorldBossRankedRowV108} from './world-boss-rankings-v108';
import type {WorldBossPgV110} from './world-boss-store-pg-v110';
// The public wire DTO is structurally compatible with the mobile preference,
// but must not import account entitlement and native UI modules into the
// standalone server build.
export interface WorldBossPublicNameStyleV114 {
 readonly mode:'default'|'solid'|'gradient';
 readonly solidColor?:string;
 readonly gradientColors?:string[];
 readonly animation?:'none'|'flow'|'prismatic';
}

export const WORLD_BOSS_PUBLIC_RANK_LIMIT_V114=25 as const;
export interface WorldBossPublicRankRowV114 {
 readonly rank:number;readonly isViewer:boolean;readonly creditedDamage:number;readonly displayName:string;
 readonly guildTag?:string;readonly guildTagColorId?:string;readonly nameStyle?:WorldBossPublicNameStyleV114;
}
export interface WorldBossPublicBoardV114 extends Pick<WorldBossBoardViewV108,'board'|'totalRanked'|'viewerTopPercent'> {
 readonly schema:'wb_public_ranks_v114';readonly top:readonly WorldBossPublicRankRowV114[];
 readonly viewer:WorldBossPublicRankRowV114|null;readonly aroundViewer:readonly WorldBossPublicRankRowV114[];
}
interface PublicIdentity {account_id:string;display_name:string;guild_tag:string|null;guild_tag_color_id:string|null;player_name_style:unknown;}
const HEX=/^#[0-9a-f]{6}$/i;
function safeStyle(raw:unknown):WorldBossPublicNameStyleV114|undefined{
 if(!raw||typeof raw!=='object')return undefined;
 const row=raw as Record<string,unknown>;
 if(row.mode==='solid'&&typeof row.solidColor==='string'&&HEX.test(row.solidColor))return {mode:'solid',solidColor:row.solidColor,animation:'none'};
 if(row.mode==='gradient'&&Array.isArray(row.gradientColors)&&row.gradientColors.length>=2&&row.gradientColors.length<=3&&row.gradientColors.every(c=>typeof c==='string'&&HEX.test(c))){
  return {mode:'gradient',gradientColors:row.gradientColors,animation:row.animation==='flow'||row.animation==='prismatic'?row.animation:'none'};
 }
 return undefined;
}
export function projectWorldBossPublicBoardV114(board:WorldBossBoardViewV108,identities:readonly PublicIdentity[]):WorldBossPublicBoardV114{
 const lookup=new Map(identities.map(row=>[row.account_id.toLowerCase(),row]));
 const project=(row:WorldBossRankedRowV108):WorldBossPublicRankRowV114=>{
  const id=lookup.get(row.accountId.toLowerCase()),displayName=id?.display_name?.trim().slice(0,64)||'Adventurer';
  const guildTag=id?.guild_tag&&/^[A-Z]{3}$/.test(id.guild_tag)?id.guild_tag:undefined;
  const guildTagColorId=guildTag&&id?.guild_tag_color_id&&/^[a-zA-Z0-9_-]{1,80}$/.test(id.guild_tag_color_id)?id.guild_tag_color_id:undefined;
  const nameStyle=safeStyle(id?.player_name_style);
  return {rank:row.rank,isViewer:row.isViewer,creditedDamage:row.creditedDamage,displayName,...(guildTag?{guildTag}:{}),...(guildTagColorId?{guildTagColorId}:{}),...(nameStyle?{nameStyle}:{})};
 };
 return {schema:'wb_public_ranks_v114',board:board.board,totalRanked:board.totalRanked,viewerTopPercent:board.viewerTopPercent,
  top:board.top.map(project),viewer:board.viewer?project(board.viewer):null,aroundViewer:board.aroundViewer.map(project)};
}
/** Only the existing already-ranked page and nearby rows may be enriched, never arbitrary client ids.
 * Respect the same public/guild/private and bilateral block policy as profile_public_v43.
 * The social name style is account-wide (not the currently worn or selected hero). The canonical
 * first character is the earliest created public character row; require its existence but never
 * expose its ID/level/name. Resolve colors through the same authoritative guild_identities
 * function used in normal social UI, including membership expiration and owned styles.
 * Transaction-local viewer claim is derived solely from verified Edge principal; never persists on pooled connection. */
export async function readWorldBossPublicBoardV114(pg:WorldBossPgV110,viewerId:string,board:WorldBossBoardViewV108):Promise<WorldBossPublicBoardV114>{
 const ids=[...new Set([...board.top,...board.aroundViewer,...(board.viewer?[board.viewer]:[])].map(row=>row.accountId))];
 if(!ids.length)return projectWorldBossPublicBoardV114(board,[]);
 return pg.transaction(async sql=>{
  await sql.query("select set_config('request.jwt.claim.sub',$1,true)",[viewerId]);
  const result=await sql.query<PublicIdentity>(`with visible as materialized (
    select p.account_id,coalesce(nullif(btrim(p.social_name),''),nullif(btrim(p.display_name),''),'Adventurer') as display_name
    from public.player_profiles p
    join lateral(select c.id from public.characters c where c.account_id=p.account_id order by c.created_at,c.id limit 1) first_character on true
    left join public.player_profile_extensions ext on ext.account_id=p.account_id
    where p.account_id=any($2::uuid[]) and not exists(select 1 from public.player_blocks b
      where (b.blocker_id=$1::uuid and b.blocked_id=p.account_id) or (b.blocker_id=p.account_id and b.blocked_id=$1::uuid))
    and (p.account_id=$1::uuid or coalesce(ext.visibility,'public')='public' or (ext.visibility='guild' and exists(
      select 1 from public.guild_members mine join public.guild_members theirs on theirs.guild_id=mine.guild_id
      where mine.account_id=$1::uuid and theirs.account_id=p.account_id)))
   )
   select v.account_id::text,v.display_name,i.guild_tag,i.guild_tag_color_id,i.player_name_style
   from visible v left join public.guild_identities(array(select account_id from visible)) i on i.account_id=v.account_id`,[viewerId,ids]);
  return projectWorldBossPublicBoardV114(board,result.rows);
 });
}
