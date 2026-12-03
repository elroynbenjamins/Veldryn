// Hidden review, not equipment custody, a live stat resolver, or an authorization.
import {catalogue} from './gathering-v2-resource-review.mjs';
const skills=['mining','woodcutting','fishing','herbalism'];
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const XP_RANGES=freeze([[2,4],[3,5],[4,6],[5,8],[6,9],[7,10],[8,11],[9,12],[10,14]]);
// Existing hidden #1644 XP policy. Speed and rare ranges below are candidate
// budgets, not replacements for legacy minted rolls or their denominators.
const speedRanges=[[2,4],[3,5],[4,6],[5,7],[6,8]];
const rareRanges=[[2,4],[3,5],[4,6],[5,7],[6,8]];
const floors=[1,12,26,40,46];
const names=['Copper','Aster-Iron','Sunstone','Glassbound','Frostiron'];
const suffix={mining:'Pickaxe',woodcutting:'Hatchet',fishing:'Rod',herbalism:'Sickle'};
export const TOOL_CANDIDATES=freeze(skills.flatMap(skill=>floors.map((level,i)=>{
 const tier=i+1,rows=catalogue.resources.filter(r=>r.tier===tier);
 const id=(s,f)=>rows.find(r=>r.skill===s&&r.family===f).itemId;
 return {id:'EQ2_GATHER_TOOL_'+skill.toUpperCase()+'_T'+tier,name:names[i]+' '+suffix[skill],skill,tier,level,craftProfession:'smithing',requiresCombatLevel:false,requiresSecondarySkill:false,
 inputs:[{itemId:id('mining','ore'),quantity:6+tier*2},{itemId:id('woodcutting','timber'),quantity:4+tier*2},{itemId:id('herbalism','fibre'),quantity:3+tier}],
 ranges:{xp:XP_RANGES[i],speed:speedRanges[i],rare:rareRanges[i]},mayEquip:false,mayCraft:false,mayMint:false};
})));
const tools=new Map(TOOL_CANDIDATES.map(x=>[x.id,x]));
const profiles={
 mining:[['prospector','Mineral Prospector'],['excavator','Deep Excavator'],['gemseeker','Gemseeker']],
 woodcutting:[['forester','Forester'],['timberwright','Timberwright'],['heartwood_seeker','Heartwood Seeker']],
 fishing:[['angler','Angler'],['netmaster','Netmaster'],['pearlseeker','Pearlseeker']],
 herbalism:[['botanist','Botanist'],['cultivator','Cultivator'],['wildseeker','Wildseeker']]
};
// One selectable style per profession. No separate XP grind; level milestones
// enhance that style and existing per-node mastery remains independent.
export const SPECIALIZATIONS=freeze(skills.flatMap(skill=>profiles[skill].map(([id,name],i)=>({id,name,skill,unlockLevel:25,focus:['speed','yield','rare'][i]}))));
const specs=new Map(SPECIALIZATIONS.map(x=>[x.id,x]));
const seasons=['spring','summer','autumn','winter'];
const weathers=['clear','rain','mist','storm','bloomwind','heatwave','harvest_wind','snow','frost'];
const deny=reason=>({reason,releaseEnabled:false,mayEquip:false,mayGrant:false,mayCommit:false,balanceApproved:false});
const pct=(x)=>Math.round(x*100);
const add=(a,b)=>{for(const k of ['speed','yield','rare','xp'])a[k]+=(b[k]??0);};
// Additive basis-point budget; rare is relative, never flat percentage points.
// Review weather policy REPLACES the existing environment effect for new nodes,
// rather than adding a second multiplier to it. Legacy weather is untouched.
export function reviewModifiers({skill,level,activeTools=[],specialization=null,season=null,weather=null}={}){
 if(!skills.includes(skill)||!Number.isSafeInteger(level)||level<1||level>100||!Array.isArray(activeTools)||activeTools.length>5)return deny('invalid_profile');
 const b={speed:0,yield:0,rare:0,xp:0},tiers=new Set(),copies=new Set();
 for(const row of activeTools){
  const t=tools.get(row?.definitionId);
  if(!t||t.skill!==skill||level<t.level||tiers.has(t.tier)||typeof row.copyId!=='string'||!/^[A-Za-z0-9_:-]{1,128}$/.test(row.copyId)||copies.has(row.copyId)||row.slot!=='active')return deny('tool_identity');
  tiers.add(t.tier);copies.add(row.copyId);
  // One genuine candidate roll, or no roll. Never invent legacy bonuses.
  if(row.roll==null)continue;
  const {kind,value}=row.roll;
  if(!Object.hasOwn(t.ranges,kind)||!Number.isSafeInteger(value)||value<t.ranges[kind][0]||value>t.ranges[kind][1])return deny('affix_range');
  b[kind]+=pct(value);
 }
 if(specialization!==null){
  const s=specs.get(specialization);if(!s||s.skill!==skill||level<s.unlockLevel)return deny('specialization_locked');
  const rank=level>=75?3:level>=50?2:1;
  add(b,s.focus==='rare'?{rare:[0,1000,1800,2500][rank]}:s.focus==='speed'?{speed:[0,300,500,700][rank],xp:[0,200,300,400][rank]}:{yield:[0,400,700,1000][rank]});
 }
 if(season!==null&&!seasons.includes(season)||weather!==null&&!weathers.includes(weather))return deny('invalid_environment');
 if(season==='spring')add(b,{yield:500});
 if(season==='summer')add(b,{speed:500});
 if(season==='autumn')add(b,{yield:300});
 if(weather==='rain'&&skill==='herbalism')add(b,{yield:800});
 if(weather==='rain'&&skill==='fishing')add(b,{speed:600,yield:400});
 if(weather==='mist'&&skill==='herbalism')add(b,{rare:1000});
 if(weather==='storm'&&skill==='mining')add(b,{yield:800});
 if(weather==='bloomwind'&&skill==='woodcutting')add(b,{yield:800});
 if(weather==='bloomwind'&&skill==='herbalism')add(b,{rare:1500});
 if(weather==='heatwave'&&skill==='mining'||weather==='harvest_wind'&&skill==='woodcutting')add(b,{speed:600});
 if(weather==='frost'&&skill==='mining')add(b,{yield:600});
 const capped={speed:Math.min(b.speed,4500),yield:Math.min(b.yield,2500),rare:Math.min(b.rare,7500),xp:Math.min(b.xp,6000)};
 return {...deny('review_only'),skill,level,bonusesBps:capped,rawBps:b,activeTiers:[...tiers],environmentPolicy:'replace_for_new_nodes_only',requiresExactCopyReceipts:true};
}
export function expectedModifiedRate(itemId,profile){
 const r=catalogue.resources.find(x=>x.itemId===itemId);
 if(!r||r.source.kind!=='targeted_node'||r.skill!==profile?.skill)return deny('resource_mismatch');
 const loc=r.source.authoredLocation??r.source.locationCandidate;
 if(profile.level<loc.unlockLevel)return deny('profession_level');
 const m=reviewModifiers(profile);if(!m.bonusesBps)return m;
 const b=m.bonusesBps,actions=3600/r.preview.seconds*(1+b.speed/10000);
 const rare=catalogue.resources.find(x=>x.skill===r.skill&&x.tier===r.tier&&x.source.kind==='bonus_discovery');
 return {...m,actionsPerHour:actions,expectedUnitsPerHour:actions*(r.preview.quantityMin+r.preview.quantityMax)/2*(1+b.yield/10000),rareChance:rare.preview.bonusChance*(1+b.rare/10000),expectedRarePerHour:actions*rare.preview.bonusChance*(1+b.rare/10000),xpMultiplier:1+b.xp/10000};
}
