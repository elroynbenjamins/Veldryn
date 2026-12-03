import type {RewardProgressionMoment} from './reward-game-feel';
/** Read-only presentation model. No claims, rolls or unlock authority. */
export type ProgressNoticeV2={key:string;title:string;detail:string;major:boolean};
export function progressionNoticeRowsV2(moments:readonly RewardProgressionMoment[],extra:readonly ProgressNoticeV2[]){
 const progression=moments.filter(m=>m.afterLevel>m.beforeLevel).map(m=>{
  const mastery=m.kind==='mastery_rank',prefix=mastery?'R':'Lv ';
  const transition=prefix+m.beforeLevel+' → '+prefix+m.afterLevel;
  return {key:m.kind+':'+m.id,title:m.mastered?'Action mastered · '+m.label:m.label,detail:transition+(m.unlocks.length?' · '+m.unlocks.length+' unlocked':''),major:m.kind==='character_level'||!!m.mastered||m.unlocks.length>0};
 });
 const seen=new Set<string>();
 return [...progression,...extra].filter(n=>{if(seen.has(n.key))return false;seen.add(n.key);return true;}).sort((a,b)=>Number(b.major)-Number(a.major));
}
export function splitProgressNoticesV2(rows:readonly ProgressNoticeV2[]){
 const featured=rows.find(row=>row.major);
 return {featured,remaining:rows.filter(row=>row!==featured)};
}
