import {gemFamilyV2,gemRolledValueV2,type GemGradeV2} from '../content/gems-v2';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {projectWornEffectGemCopiesV2} from './native-effect-worn-set-v2';
import type {GameState} from './types';

type Rank=1|2|3;
type Execution={rank:Rank;value:number};
type Predator={rank:Rank;value:number;openingValue:number};
type Momentum={rank:Rank;value:number;hasteValue:number};
/** Frozen, server-derived candidate. Only the implemented offensive
 * families are projected. The public effect gate stays closed. */
export type NativeSoloOffenseV2={execution?:Execution;predator?:Predator;momentum?:Momentum;ruin?:Execution;cadence?:Momentum;opportunist?:Execution};
export function projectNativeSoloOffenseV2(state:GameState):NativeSoloOffenseV2|undefined{
 const copies=projectWornEffectGemCopiesV2(state),out:NativeSoloOffenseV2={};
 for(const familyId of ['effect2_execution','effect2_predator','effect2_momentum','effect2_ruin','effect2_cadence','effect2_opportunist'] as const){
  const rows=copies.filter(c=>c.gemId.startsWith('gem:'+familyId+':g'));
  if(!rows.length)continue;
  const rank=rows.length as Rank;
  let value=0,openingValue=0,hasteValue=0;
  for(const row of rows){
   const grade=Number(row.gemId.slice(-1)) as GemGradeV2;
   const rolled=gemRolledValueV2(familyId,grade,row.rollPercent);
   value+=rolled;
   if(familyId==='effect2_predator'){
    const base=gemFamilyV2(familyId)!.values[grade],primary=mobileGemFamilyV1('effect_predator')!.values[grade],secondary=mobileGemFamilyV1('effect_opening_strike')!.values[grade];
    openingValue+=secondary*Math.min(1,base/primary)*row.rollPercent/100;
   }else if(familyId==='effect2_momentum'){
    const base=gemFamilyV2(familyId)!.values[grade],primary=mobileGemFamilyV1('effect_momentum')!.values[grade],secondary=mobileGemFamilyV1('effect_critical_surge')!.values[grade];
    hasteValue+=secondary*Math.min(1,base/primary)*row.rollPercent/100;
   }else if(familyId==='effect2_cadence'){
    const base=gemFamilyV2(familyId)!.values[grade],primary=mobileGemFamilyV1('effect_battle_rhythm')!.values[grade],secondary=mobileGemFamilyV1('effect_flow')!.values[grade];
    hasteValue+=secondary*Math.min(1,base/primary)*row.rollPercent/100;
   }
  }
  if(familyId==='effect2_execution')out.execution={rank,value};
  else if(familyId==='effect2_predator')out.predator={rank,value,openingValue};
  else if(familyId==='effect2_momentum')out.momentum={rank,value,hasteValue};
  else if(familyId==='effect2_ruin')out.ruin={rank,value};
  else if(familyId==='effect2_cadence')out.cadence={rank,value,hasteValue};
  else out.opportunist={rank,value};
 }
 return Object.keys(out).length?out:undefined;
}
/** Encounter-relative clock. Search time is not combat time. Use before damage
 * and record first successful direct hit only afterwards; periodic damage
 * receives the bonus but cannot trigger the first-hit window. */
export function createNativeSoloOffenseV2(snapshot:NativeSoloOffenseV2|undefined,startedAtMs:number,target:'normal'|'elite'|'champion'|'miniboss'|'boss'){
 const e=snapshot?.execution,p=snapshot?.predator,m=snapshot?.momentum,r=snapshot?.ruin,c=snapshot?.cadence,o=snapshot?.opportunist;
 const valid=(g:Execution|undefined,max:number)=>!g||([1,2,3].includes(g.rank)&&Number.isFinite(g.value)&&g.value>0&&g.value<=max*g.rank+1e-9);
 if(!Number.isFinite(startedAtMs)||!valid(e,.018*1.2)||!valid(p,.013*1.2)||(p&&(!Number.isFinite(p.openingValue)||p.openingValue<=0||p.openingValue>.015*1.2*p.rank+1e-9)))throw Error('invalid_native_solo_offense');
 if(!valid(m,.0033*1.2)||!valid(r,.005*1.2)||(m&&(!Number.isFinite(m.hasteValue)||m.hasteValue<=0||m.hasteValue>.004*1.2*m.rank+1e-9)))throw Error('invalid_native_solo_stacks');
 if(!valid(c,.009*1.2)||!valid(o,.015*1.2)||(c&&(!Number.isFinite(c.hasteValue)||c.hasteValue<=0||c.hasteValue>.003*1.2*c.rank+1e-9)))throw Error('invalid_native_hybrid');
 const duration=p?.rank===1?8000:10000;
 let openingUntil=startedAtMs+duration,phaseUsed=false,firstHitAt:number|undefined;
 const eligible=!!p&&(target==='boss'||target==='elite'||p.rank>=2&&(target==='champion'||target==='miniboss'));
 let damageExpiries:number[]=[],hasteExpiries:number[]=[],damageReady=0,hasteReady=0;
 const active=(rows:readonly number[],now:number)=>rows.filter(expiry=>expiry>now).sort((a,b)=>a-b);
 let previousAbility:string|undefined,previousCategory:'offense'|'support'|undefined,alternationUntil=0,alternationReady=0,alternationHasteUntil=0,flow:number[]=[];
 let opportunistReady=0,opportunistUntil=0,opportunistEffect:string|undefined;
 const cadenceBonus=(now:number,category:'offense'|'support'|'neutral')=>c&&category!=='neutral'&&previousCategory&&previousCategory!==category&&now<alternationUntil&&now>=alternationReady?c.value:0;
 const opportunistBonus=(now:number)=>o&&opportunistUntil>now?o.value:0;
 return {
  multiplier(now:number,hp:number,maxHp:number,periodic=false,negativeCategories:readonly string[]=[]){
   if(!e&&!p&&!m&&!r)return 1;
   const ratio=hp/Math.max(1,maxHp);let bonus=0;
   if(e&&hp>0&&ratio<(e.rank>=2?.35:.30))bonus+=e.value*(e.rank===3&&ratio<.15?1.25:1);
   if(p&&eligible)bonus+=p.value*(p.rank===3&&firstHitAt!==undefined&&now>=firstHitAt&&now<firstHitAt+8000?1.2:1);
   if(p&&now>=startedAtMs&&now<openingUntil)bonus+=p.openingValue;
   if(m&&!periodic)bonus+=active(damageExpiries,now).length*m.value;
   if(r)bonus+=Math.min(r.rank>=2?3:2,new Set(negativeCategories).size)*r.value;
   return 1+bonus;
  },
  haste(now:number){return (m?active(hasteExpiries,now).length*m.hasteValue:0)+(c?active(flow,now).length*c.hasteValue+(alternationHasteUntil>now?.02:0):0);},
  cadenceBonus,
  completeAbility(now:number,id:string,category:'offense'|'support'|'neutral',successful:boolean){
   if(!c||!id||!successful)return;
   if(previousAbility&&previousAbility!==id){flow=active(flow,now);if(flow.length<(c.rank>=2?4:3))flow.push(now+6000);flow=flow.map((_,i)=>now+6000+(c.rank===3?i*2000:0));}
   previousAbility=id;
   if(category==='neutral')return;
   if(cadenceBonus(now,category)){alternationReady=now+6000;if(c.rank===3)alternationHasteUntil=now+4000;}
   previousCategory=category;alternationUntil=now+(c.rank>=2?12000:8000);
  },
  opportunistBonus,
  freshDebuff(now:number,id:string){if(o&&id&&now>=opportunistReady){opportunistEffect=id;opportunistUntil=now+4000;opportunistReady=now+(o.rank>=2?3000:4000);}},
  consumeOpportunist(now:number,critical:boolean,extend:(id:string,ms:number)=>void){if(!opportunistBonus(now))return;opportunistUntil=0;if(critical&&o?.rank===3&&opportunistEffect)extend(opportunistEffect,1000);},
  directHit(now:number,critical=false,primaryAction=true){
   if(p?.rank===3&&eligible&&firstHitAt===undefined)firstHitAt=now;
   if(!m||!primaryAction)return;
   if(now>=damageReady){damageExpiries=active(damageExpiries,now);if(damageExpiries.length<(m.rank>=2?6:5))damageExpiries.push(now+4000);damageExpiries=damageExpiries.map((_,i)=>now+4000+(m.rank===3?i*2000:0));damageReady=now+500;}
   if(critical&&now>=hasteReady){hasteExpiries=active(hasteExpiries,now);let triggered=false;if(hasteExpiries.length<(m.rank>=2?4:3)){hasteExpiries.push(now+5000);triggered=true;}else if(m.rank===3){hasteExpiries[0]=now+5000;triggered=true;}if(triggered&&m.rank===3)hasteExpiries=hasteExpiries.map((_,i)=>now+5000+i*2000);hasteReady=now+750;}
  },
  bossPhase(now:number){if(target==='boss'&&p?.rank===3&&!phaseUsed){openingUntil=Math.max(openingUntil,now+duration);phaseUsed=true;}}
 };
}

/** The compact compiler supplies only the player's authored modifiers.
 * Match the reviewed full-engine Mark classification: own, live, positive
 * enemy damage_taken debuff. No display-name matching. One extra category
 * for a fresh Mark (strictly under four seconds), only at Resonance III.
 * Multiple applications of that same category never count separately. */
export function nativeSoloNegativeCategoriesV2(modifiers:readonly {subject:string;tag:string;value:number;startsAtMs:number;endsAtMs:number}[],dots:readonly {endAtMs:number}[],now:number,rankThree=false){
 const active=modifiers.filter(m=>m.subject==='enemy'&&m.startsAtMs<=now&&now<m.endsAtMs&&(m.tag==='damage_taken'||m.tag==='crit_taken'?m.value>0:m.value<0));
 const tags=active.map(m=>m.tag);
 if(rankThree&&active.some(m=>m.tag==='damage_taken'&&now-m.startsAtMs<4000))tags.push('fresh_mark_bonus');
 if(dots.some(d=>d.endAtMs>=now))tags.push('periodic_damage');
 return [...new Set(tags)];
}

type NativeDebuffModifierV2={id:string;index:number;subject:string;tag:string;value:number;startsAtMs:number;endsAtMs:number};
type NativeDebuffDotV2={id:string;index:number;endAtMs:number;appliedAtMs?:number};
const modifierKey=(row:{id:string;index:number})=>'modifier:'+row.id+':'+row.index;
const dotKey=(row:{id:string;index:number})=>'dot:'+row.id+':'+row.index;
const modifierApplication=(row:{id:string;index:number;startsAtMs:number})=>modifierKey(row)+'@'+row.startsAtMs;
const dotApplication=(row:NativeDebuffDotV2)=>dotKey(row)+'@'+row.appliedAtMs;
function nativeDebuffApplicationsV2(modifiers:readonly NativeDebuffModifierV2[],dots:readonly NativeDebuffDotV2[],now:number){
 return [
  ...modifiers.filter(m=>m.subject==='enemy'&&m.startsAtMs<=now&&m.endsAtMs>now&&(m.tag==='damage_taken'||m.tag==='crit_taken'?m.value>0:m.value<0)).map(m=>({key:modifierKey(m),identity:modifierApplication(m)})),
  ...dots.filter(d=>d.appliedAtMs!==undefined&&d.appliedAtMs<=now&&d.endAtMs>now).map(d=>({key:dotKey(d),identity:dotApplication(d)}))
 ];
}
/** A refresh of a live authored effect is not a new debuff. The logical
 * key is used only for freshness, never for Resonance III extension. */
export function nativeDebuffIdsV2(modifiers:readonly NativeDebuffModifierV2[],dots:readonly NativeDebuffDotV2[],now:number){
 return nativeDebuffApplicationsV2(modifiers,dots,now).map(row=>row.key);
}
export function freshNativeDebuffApplicationV2(before:readonly string[],modifiers:readonly NativeDebuffModifierV2[],dots:readonly NativeDebuffDotV2[],now:number){
 return nativeDebuffApplicationsV2(modifiers,dots,now).find(row=>!before.includes(row.key))?.identity;
}
/** Extend exactly the application that armed the window, not a refreshed,
 * expired or subsequently reapplied effect in the same authored slot. */
export function extendNativeDebuffV2(id:string,ms:number,now:number,modifiers:{id:string;index:number;startsAtMs:number;endsAtMs:number}[],dots:NativeDebuffDotV2[]){
 for(const row of modifiers)if(id===modifierApplication(row)&&row.startsAtMs<=now&&row.endsAtMs>now){row.endsAtMs+=ms;return;}
 for(const row of dots)if(row.appliedAtMs!==undefined&&id===dotApplication(row)&&row.appliedAtMs<=now&&row.endAtMs>now){row.endAtMs+=ms;return;}
}
