import {OUTPUT_BONUS_LABELS_V2,SIMPLIFIED_STAT_LABELS_V2} from './equipment-crafting-v2-output-labels';
/** Private UI contract. Exact instance data only, no live actions or CP guesses. */
export type InspectCopyV2={instanceId:string;itemId:string;name:string;tier:number;slot:string;role:string;material:string;setId:string|null;classRestriction:string|null;hands:string|null;wearLevel:number;rarity:string;quality:number;baseStats:{attack:number;defense:number;hp:number};affixes:readonly {id:string;unit:string;percent:number;grade:number}[];innate:readonly {stat:string;unit:string;value:number}[];location:'inventory'|'equipment_pouch'|'deferred'|'equipped';expiresAtMs:null;mayEquip:false;mayTrade:false;stagingOnly:true};
type Delta={stat:string;before:number;after:number;delta:number;unit?:string};
export type InspectionV2={comparisonTarget?:'equipped'|'already_equipped'|'empty_slot'|'legacy_slot';selectedId?:string;revision:number;items:readonly InspectCopyV2[];comparison:null|{comparable:false;reason:string}|{comparable:true;baseStats:readonly Delta[];affixes:readonly Delta[];innate:readonly Delta[];handConfigurationChanged:boolean;setChanged:boolean;combatPowerDelta:null;effectiveStatsCalculated:false};released:false};
const labels:Record<string,string>={attack:'Attack',defense:'Defense',hp:'HP',defense_pct:'Defense',max_hp_pct:'Maximum HP',ward_pp:'Elemental Ward',crit_rate_pp:'Critical chance',crit_damage_pct:'Critical damage',haste_pp:'Haste',speed_pp:SIMPLIFIED_STAT_LABELS_V2.speed,ability_power_pct:SIMPLIFIED_STAT_LABELS_V2.abilityPower,penetration_pp:SIMPLIFIED_STAT_LABELS_V2.penetration,accuracy_pp:'Accuracy',ability_damage_pct:OUTPUT_BONUS_LABELS_V2.abilityDamage,forge_healing_power_pct:OUTPUT_BONUS_LABELS_V2.healingAndShielding};
const label=(s:string)=>labels[s]??s.replace(/_/g,' ');
const fmt=(n:number)=>String(Math.round(n*100)/100);
const suffix=(unit?:string)=>unit==='percentage_points'?' pp':unit==='relative_percent'?'%':unit?' '+unit:'';
export const inspectionLocationV2=(v:InspectCopyV2['location'])=>v==='equipped'?'Equipped':v==='equipment_pouch'?'Equipment pouch':v==='deferred'?'Deferred · no expiry':'Inventory';
const row=(r:Delta)=>{const unit=r.stat==='speed_pp'?'%':suffix(r.unit);return {label:label(r.stat),before:fmt(r.before)+unit,after:fmt(r.after)+unit,delta:(r.delta>0?'+':'')+fmt(r.delta)+unit,direction:r.delta>0?'gain' as const:r.delta<0?'loss' as const:'same' as const};};
export function inspectionPresentationV2(payload:InspectionV2,selectedId:string){
 if(payload.released!==false||!Number.isSafeInteger(payload.revision)||payload.items.length<1||payload.items.length>2||payload.items.some(i=>i.stagingOnly!==true||i.mayEquip!==false||i.mayTrade!==false)||new Set(payload.items.map(i=>i.instanceId)).size!==payload.items.length)return null;
 const selected=payload.items.find(i=>i.instanceId===selectedId);if(!selected)return null;
 const other=payload.items.find(i=>i.instanceId!==selectedId);
 const comparison=payload.comparison;
 const reverse=payload.items[0].instanceId!==selectedId;
 const orient=(r:Delta)=>reverse?{...r,before:r.after,after:r.before,delta:-r.delta}:r;
 const valid=(r:Delta)=>[r.before,r.after,r.delta].every(Number.isFinite)&&Math.abs(Math.round((r.after-r.before)*100)/100-r.delta)<1e-8;
 if(other&&comparison?.comparable&&selected.slot===other.slot){
  const sections=[{title:'Base stats',rows:comparison.baseStats},{title:'Random affixes',rows:comparison.affixes},{title:'Innate bonuses',rows:comparison.innate}];
  if(sections.some(s=>s.rows.some(r=>!valid(r))))return null;
  const groups=sections.map(s=>({title:s.title,rows:s.rows.map(orient).map(row)}));
  const all=groups.flatMap(g=>g.rows),gains=all.filter(r=>r.direction==='gain').length,losses=all.filter(r=>r.direction==='loss').length;
  return {selected,other,groups,gains,losses,summary:gains&&losses?'Trade-off':gains?'Higher listed stats':losses?'Lower listed stats':'Equal listed stats',setChanged:comparison.setChanged,handsChanged:comparison.handConfigurationChanged,comparable:true as const};
 }
 const groups=[{title:'Base stats',rows:Object.entries(selected.baseStats).filter(([,v])=>v!==0).map(([stat,value])=>row({stat,before:0,after:value,delta:value}))},{title:'Random affixes',rows:selected.affixes.map(a=>row({stat:a.id,unit:a.unit,before:0,after:a.percent,delta:a.percent}))},{title:'Innate bonuses',rows:selected.innate.map(a=>row({stat:a.stat,unit:a.unit,before:0,after:a.value,delta:a.value}))}];
 return {selected,other,groups,gains:0,losses:0,summary:other?'Different slot · no direct comparison':'Exact item stats',setChanged:false,handsChanged:false,comparable:false as const};
}
// Local review data only. The server payload uses the same structural contract.
const a:InspectCopyV2={instanceId:'fixture-a',itemId:'EQ2_REVIEW_EXAMPLE',name:'Example 2.0 blade',tier:2,slot:'weapon',role:'damage',material:'iron',setId:null,classRestriction:null,hands:'one',wearLevel:12,rarity:'rare',quality:68,baseStats:{attack:32,defense:8,hp:0},affixes:[{id:'crit_rate_pp',unit:'percentage_points',percent:3,grade:60},{id:'accuracy_pp',unit:'percentage_points',percent:4,grade:70}],innate:[],location:'equipment_pouch',expiresAtMs:null,mayEquip:false,mayTrade:false,stagingOnly:true};
const b:InspectCopyV2={...a,instanceId:'fixture-b',rarity:'epic',quality:85,baseStats:{attack:41,defense:6,hp:0},affixes:[{id:'crit_rate_pp',unit:'percentage_points',percent:5,grade:80},{id:'ability_damage_pct',unit:'relative_percent',percent:7,grade:80}],innate:[{stat:'max_hp_pct',unit:'relative_percent',value:3}],location:'inventory'};
const d=(stat:string,before:number,after:number,unit?:string):Delta=>({stat,before,after,delta:after-before,unit});
export const FIXTURE_INSPECTION_V2:InspectionV2={revision:1,items:[b,a],comparison:{comparable:true,baseStats:[d('attack',32,41),d('defense',8,6),d('hp',0,0)],affixes:[d('crit_rate_pp',3,5,'percentage_points'),d('accuracy_pp',4,0,'percentage_points'),d('ability_damage_pct',0,7,'relative_percent')],innate:[d('max_hp_pct',0,3,'relative_percent')],setChanged:false,handConfigurationChanged:false,combatPowerDelta:null,effectiveStatsCalculated:false},released:false};
