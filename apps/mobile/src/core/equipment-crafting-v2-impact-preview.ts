import {OUTPUT_BONUS_LABELS_V2,SIMPLIFIED_STAT_LABELS_V2} from './equipment-crafting-v2-output-labels';
/** Bounded private projection response. Never a live stat/CP authority. */
export type ImpactRowV2={stat:string;before:number;after:number;delta:number};
export type SetMilestoneV2={pieces:number;beforeReached:boolean;afterReached:boolean;change:'gained'|'lost'|'unchanged';kind:string;original:unknown;reauthored:unknown;staticCandidate:readonly {stat:string;mode:string;value:number}[]|null;simplifiedStaticCandidate?:readonly {thresholdId:string;stat:'speed'|'abilityPower';value:number}[];conditionalOnly?:boolean;appliedLive:false};
export type SetImpactV2={setId:string;before:number;after:number;memberCount:number|null;thresholdsVerified:boolean;milestones:readonly SetMilestoneV2[]};
export type FocusV2={classId:string;className:string;role:'tank'|'damage'|'support';specializationId:string|null;specializationName:string|null;priorityStats:readonly string[];scope:'display_priority_only'};
export type CharacterImpactV2={statPolicy?:'eq2-core-roll-candidate-v1'|'eq2-core-roll-candidate-v2';focus?:FocusV2|null;revision:number;selectedId:string;status:'set_effects_pending'|'base_and_affix_projection'|'static_set_candidate_projection'|'permanent_only_projection';stats:readonly ImpactRowV2[];effects:readonly ImpactRowV2[];setImpact:{sets:readonly SetImpactV2[];pending:readonly string[];conditionalPending?:readonly string[];blockingPending?:readonly string[];releaseEnabled:false};combatPowerDelta:null;released:false};
const labels:Record<string,string>={maxHp:'Maximum HP',attackPower:'Attack power',healingPower:'Healing power',defense:'Defense',accuracy:'Accuracy rating',evasion:'Evasion rating',critChance:'Critical chance',critMultiplier:'Critical damage',haste:'Haste',speed:SIMPLIFIED_STAT_LABELS_V2.speed,abilityPower:SIMPLIFIED_STAT_LABELS_V2.abilityPower,accuracyPp:'Accuracy',evasionPp:'Evasion',penetrationPp:'Penetration',wardPp:'Elemental Ward',abilityDamagePct:OUTPUT_BONUS_LABELS_V2.abilityDamage,forgeHealingPowerPct:OUTPUT_BONUS_LABELS_V2.healingAndShielding};
const percentagePoints=new Set(['critChance','haste','accuracyPp','evasionPp','penetrationPp','wardPp']);
const relative=new Set(['critMultiplier','abilityDamagePct','forgeHealingPowerPct','speed','abilityPower']);
const fmt=(n:number)=>String(Math.round(n*100)/100);
const sign=(n:number)=>(n>0?'+':'')+fmt(n);
const simpleLabels:Readonly<Record<string,string>>={maxHp:'Max HP',attackPower:'Attack',defense:'Defense',critChance:'Crit Rate',critMultiplier:'Crit Damage',accuracyPp:'Accuracy',wardPp:'Ward',penetrationPp:'Penetration',speed:'Speed',abilityPower:'Ability Power'};
export function formatImpactRowV2(r:ImpactRowV2,simplified=false){
 const pp=percentagePoints.has(r.stat),pct=relative.has(r.stat),mult=pp||pct?100:1;
 return {label:(simplified?simpleLabels[r.stat]:labels[r.stat])??r.stat,before:fmt(r.before*mult)+(pp||pct?'%':''),after:fmt(r.after*mult)+(pp||pct?'%':''),delta:sign(r.delta*mult)+(pp?' pp':r.stat==='critMultiplier'?' pp':pct?'%':''),direction:r.delta>0?'gain' as const:r.delta<0?'loss' as const:'same' as const};
}
export function milestoneDescriptionV2(m:SetMilestoneV2):string{
 const o=m.original;
 if(o&&typeof o==='object'&&'effect' in o&&typeof o.effect==='string')return o.effect;
 if(m.staticCandidate?.length)return m.staticCandidate.map(r=>sign(r.value*100)+(r.mode==='points'?' pp ':'% ')+(labels[r.stat]??r.stat)).join(' · ');
 if(o&&typeof o==='object'&&'affix' in o&&'percent' in o&&typeof o.affix==='string'&&typeof o.percent==='number')return 'Historical draft: '+sign(o.percent)+'% '+o.affix;
 return 'Effect pending definition';
}
export function characterImpactPresentationV2(payload:CharacterImpactV2|undefined,revision:number,selectedId:string){
 if(!payload||payload.released!==false||payload.setImpact?.releaseEnabled!==false||payload.combatPowerDelta!==null||payload.revision!==revision||payload.selectedId!==selectedId)return null;
 if(!['set_effects_pending','base_and_affix_projection','static_set_candidate_projection','permanent_only_projection'].includes(payload.status))return null;
 if(!Array.isArray(payload.stats)||!Array.isArray(payload.effects)||!Array.isArray(payload.setImpact.sets)||!Array.isArray(payload.setImpact.pending))return null;
 if(payload.status==='set_effects_pending'&&(payload.stats.length||payload.effects.length))return null;
 if(payload.statPolicy!==undefined&&!['eq2-core-roll-candidate-v1','eq2-core-roll-candidate-v2'].includes(payload.statPolicy))return null;
 const simplified=payload.statPolicy==='eq2-core-roll-candidate-v2';
 const all=[...payload.stats,...payload.effects];
 if(simplified&&payload.status!=='set_effects_pending'&&(all.length!==10||new Set(all.map(r=>r.stat)).size!==10||all.some(r=>!Object.hasOwn(simpleLabels,r.stat))))return null;
 if([...payload.stats,...payload.effects].some(r=>![r.before,r.after,r.delta].every(Number.isFinite)||Math.abs(r.after-r.before-r.delta)>0.000011))return null;
 const sets=payload.setImpact.sets.map((s:SetImpactV2)=>({...s,name:s.setId.replace(/^(EQ2_SET_|eq2_(?:rare_|combo_|dungeon_)?t[1-5]_)/,'').replace(/_/g,' '),milestones:s.milestones.map(m=>({...m,description:milestoneDescriptionV2(m)}))}));
 if(sets.some(s=>s.milestones.some(m=>m.appliedLive!==false||m.beforeReached!==(s.before>=m.pieces)||m.afterReached!==(s.after>=m.pieces)||m.change!==(m.beforeReached===m.afterReached?'unchanged':m.afterReached?'gained':'lost'))))return null;
 // Partial projection must enumerate every omitted reached conditional
 // threshold; never accept unknown or unresolved permanent effects.
 const conditionalIds=sets.flatMap(s=>s.milestones.filter(m=>m.conditionalOnly===true&&(m.beforeReached||m.afterReached)).map(m=>s.setId+':'+m.pieces)).sort();
 const pending=payload.setImpact.pending,conditional=payload.setImpact.conditionalPending??[],blocking=payload.setImpact.blockingPending??[];
 if(payload.status==='permanent_only_projection'){
  if(!simplified||!Array.isArray(pending)||!Array.isArray(conditional)||!Array.isArray(blocking)||!conditional.length||blocking.length||
   new Set(pending).size!==pending.length||new Set(conditional).size!==conditional.length||
   JSON.stringify([...conditional].sort())!==JSON.stringify(conditionalIds)||JSON.stringify([...pending].sort())!==JSON.stringify(conditionalIds)||
   sets.some(s=>!s.thresholdsVerified&&Math.max(s.before,s.after)>=2||s.milestones.some(m=>(m.beforeReached||m.afterReached)&&m.staticCandidate===null&&m.conditionalOnly!==true)))return null;
 }
 // A full simplified projection must have no outstanding set effects.
 // Otherwise the same incomplete result could bypass the stricter
 // permanent-only validation by changing only its status label.
 if(simplified&&payload.status!=='set_effects_pending'&&payload.status!=='permanent_only_projection'){
  if(!Array.isArray(pending)||!Array.isArray(conditional)||!Array.isArray(blocking)||pending.length||conditional.length||blocking.length||conditionalIds.length||
   sets.some(s=>!s.thresholdsVerified&&Math.max(s.before,s.after)>=2||s.milestones.some(m=>(m.beforeReached||m.afterReached)&&m.staticCandidate===null)))return null;
 }
 const focus=payload.focus?.scope==='display_priority_only'&&Array.isArray(payload.focus.priorityStats)?payload.focus:null;
 const retired=new Set(['shieldStrengthPct','hexPotencyPct','tenacityPp']);
 if([...payload.stats,...payload.effects].some(r=>retired.has(r.stat)&&(r.before!==0||r.after!==0)))return null;
 const supportedStats=payload.stats.filter(r=>!retired.has(r.stat));
 const supportedEffects=payload.effects.filter(r=>!retired.has(r.stat));
 const formatted=[...supportedStats,...supportedEffects].map(r=>({...formatImpactRowV2(r,simplified),stat:r.stat,priority:focus?.priorityStats.includes(r.stat)??false}));
 // Sorting is presentation only: retain every changed row, including losses.
 const rank=(stat:string)=>{const i=focus?.priorityStats.indexOf(stat)??-1;return i<0?Number.MAX_SAFE_INTEGER:i;};
 const ordered=[...formatted].sort((a,b)=>rank(a.stat)-rank(b.stat));
 return {status:payload.status,simplified,stats:supportedStats.map(r=>formatImpactRowV2(r,simplified)),effects:supportedEffects.map(r=>formatImpactRowV2(r,simplified)),ordered,focus,sets,pending:payload.setImpact.pending,conditionalPending:conditional};
}
