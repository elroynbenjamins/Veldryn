export type GuildTutorialDestination='Home'|'Muster'|'Projects'|'PvE'|'Hall';
export function guildTutorialContext(destination:GuildTutorialDestination,role:'member'|'officer'|'leader'){
 if(destination==='Home')return role==='member'?'You can read the notice. Leaders and officers manage guild announcements.':'Your role can manage announcements. Start by checking the current guild priority.';
 if(destination==='Muster')return 'Starting at zero is normal. Everyday combat and skilling build your contribution.';
 if(destination==='Projects')return role==='member'?'As a member, help with active projects. Leadership manages project selection and upgrades.':'Coordinate project choices with your guild. Check costs before committing shared resources.';
 if(destination==='PvE')return 'Joined recently? If the current boss excludes you, wait for the next encounter. No claim is required now.';
 return role==='member'?'You benefit from unlocked facilities without managing them. Guild Token purchases can wait until you earn enough.':'Review facilities and available funds before upgrading. Purchases are not part of this guide.';
}
export const GUILD_TUTORIAL_STEPS:readonly {destination:GuildTutorialDestination;title:string;body:string;tip:string;action:string}[]=[
 {destination:'Home',title:'Welcome to your guild',body:"Read the Notice Board for your guild’s current plans. If it is empty, check Guild Chat for priorities.",tip:'This tour shows you around. You can explore each section before continuing, or pause and resume later.',action:'Show Guild Hub'},
 {destination:'Muster',title:'Make your everyday play count',body:"In Activities → Muster, see your daily contribution and weekly Rally progress.",tip:'You do not need to play at the same time as everyone else. Missing a day does not erase your qualifying days for the week.',action:'Show daily Muster'},
 {destination:'Projects',title:'Help build something together',body:"Open Activities → Guild Projects to see shared progress and contribution requirements.",tip:'Some actions need a leadership role. Review requirements before donating resources, and check completed projects for available rewards.',action:'Show Guild Projects'},
 {destination:'PvE',title:'Take part in guild bosses',body:"Open Raid to choose Weekly Boss or Event Boss, then check eligibility and reward deadlines.",tip:'New members may not be on the current encounter’s fixed roster. You can join the next encounter. Claim eligible milestone rewards before their deadline.',action:'Show guild bosses'},
 {destination:'Hall',title:'You are ready to get involved',body:"Progression shows Guild Skills, Construction and lasting bonuses. Your first routine: read the notice, play a useful activity, then check progress.",tip:'Progression → All upgrades → Guild Shop uses Guild Tokens. Guild Bank donations fund released Construction and Guild Skills and cannot be withdrawn. Construction unlocks benefits and shop access, not free cosmetics. Replay this guide from Hub.',action:'Explore Progression'},
];
export interface GuildTutorialProgress{step:number;status:'new'|'active'|'paused'|'complete'}
export function normalizeGuildTutorialProgress(value:unknown):GuildTutorialProgress{
 const row=value&&typeof value==='object'?value as Partial<GuildTutorialProgress>:{};
 return {step:typeof row.step==='number'&&Number.isInteger(row.step)?Math.max(0,Math.min(GUILD_TUTORIAL_STEPS.length-1,row.step)):0,status:row.status==='active'||row.status==='paused'||row.status==='complete'?row.status:'new'};
}
export function advanceGuildTutorial(progress:GuildTutorialProgress):GuildTutorialProgress{
 const current=normalizeGuildTutorialProgress(progress);
 return current.step===GUILD_TUTORIAL_STEPS.length-1?{...current,status:'complete'}:{step:current.step+1,status:'active'};
}
/** Account-scoped presentation state, separate from gameplay and guild membership. */
export function createGuildTutorialStore(storage:{getItem(key:string):Promise<string|null>;setItem(key:string,value:string):Promise<void>}){
 const memory=new Map<string,GuildTutorialProgress>(),writes=new Map<string,Promise<void>>();
 const key=(accountId:string)=>'veldryn.guild-tutorial.v2:'+accountId;
 const legacyKey=(accountId:string)=>'veldryn.guild-tutorial.v1:'+accountId;
 const legacyStepMap=[0,1,1,1,2,3,4] as const;
 async function load(accountId:string){
  if(!accountId)return normalizeGuildTutorialProgress(null);
  if(memory.has(accountId))return {...memory.get(accountId)!};
  let value:unknown;
  try{
   const raw=await storage.getItem(key(accountId));
   if(raw)value=JSON.parse(raw);
   else{
    // Preserve the seven-screen tutorial's completion and nearest destination.
    const old=await storage.getItem(legacyKey(accountId));
    const legacy=old?JSON.parse(old) as Partial<GuildTutorialProgress>:null;
    const previousStep=Number.isInteger(legacy?.step)?Math.max(0,Math.min(6,legacy!.step!)):0;
    value=legacy?{step:legacyStepMap[previousStep],status:legacy.status}:null;
   }
  }catch{/* Keep the guide usable if preferences are unavailable. */}
  const next=memory.get(accountId)??normalizeGuildTutorialProgress(value);memory.set(accountId,next);return {...next};
 }
 function save(accountId:string,progress:GuildTutorialProgress){
  if(!accountId)return Promise.resolve();
  const next=normalizeGuildTutorialProgress(progress);memory.set(accountId,next);
  const task=(writes.get(accountId)??Promise.resolve()).then(async()=>{try{await storage.setItem(key(accountId),JSON.stringify(next))}catch{/* Retry with the latest progress on the next action. */}});
  writes.set(accountId,task);
  return task.finally(()=>{if(writes.get(accountId)===task)writes.delete(accountId)});
 }
 return {load,save};
}
