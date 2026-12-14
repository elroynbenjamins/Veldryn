import {gemFamilyV2,gemRolledValueV2,type GemGradeV2} from '../content/gems-v2';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {projectWornEffectGemCopiesV2} from './native-effect-worn-set-v2';
import type {GameState} from './types';

type Rank=1|2|3;
type Execution={rank:Rank;value:number};
type Predator={rank:Rank;value:number;openingValue:number};
/** Frozen, server-derived candidate. Only Execution and Predator are
 * executable in this solo lane so far. The public effect gate stays closed. */
export type NativeSoloOffenseV2={execution?:Execution;predator?:Predator};
export function projectNativeSoloOffenseV2(state:GameState):NativeSoloOffenseV2|undefined{
 const copies=projectWornEffectGemCopiesV2(state),out:NativeSoloOffenseV2={};
 for(const familyId of ['effect2_execution','effect2_predator'] as const){
  const rows=copies.filter(c=>c.gemId.startsWith('gem:'+familyId+':g'));
  if(!rows.length)continue;
  const rank=rows.length as Rank;
  let value=0,openingValue=0;
  for(const row of rows){
   const grade=Number(row.gemId.slice(-1)) as GemGradeV2;
   const rolled=gemRolledValueV2(familyId,grade,row.rollPercent);
   value+=rolled;
   if(familyId==='effect2_predator'){
    const base=gemFamilyV2(familyId)!.values[grade],primary=mobileGemFamilyV1('effect_predator')!.values[grade],secondary=mobileGemFamilyV1('effect_opening_strike')!.values[grade];
    openingValue+=secondary*Math.min(1,base/primary)*row.rollPercent/100;
   }
  }
  if(familyId==='effect2_execution')out.execution={rank,value};
  else out.predator={rank,value,openingValue};
 }
 return out.execution||out.predator?out:undefined;
}
/** Encounter-relative clock. Search time is not combat time. Use before damage
 * and record first successful direct hit only afterwards; periodic damage
 * receives the bonus but cannot trigger the first-hit window. */
export function createNativeSoloOffenseV2(snapshot:NativeSoloOffenseV2|undefined,startedAtMs:number,target:'normal'|'elite'|'champion'|'miniboss'|'boss'){
 const e=snapshot?.execution,p=snapshot?.predator;
 const valid=(g:Execution|undefined,max:number)=>!g||([1,2,3].includes(g.rank)&&Number.isFinite(g.value)&&g.value>0&&g.value<=max*g.rank+1e-9);
 if(!Number.isFinite(startedAtMs)||!valid(e,.018*1.2)||!valid(p,.013*1.2)||(p&&(!Number.isFinite(p.openingValue)||p.openingValue<=0||p.openingValue>.015*1.2*p.rank+1e-9)))throw Error('invalid_native_solo_offense');
 const duration=p?.rank===1?8000:10000;
 let openingUntil=startedAtMs+duration,phaseUsed=false,firstHitAt:number|undefined;
 const eligible=!!p&&(target==='boss'||target==='elite'||p.rank>=2&&(target==='champion'||target==='miniboss'));
 return {
  multiplier(now:number,hp:number,maxHp:number){
   if(!e&&!p)return 1;
   const ratio=hp/Math.max(1,maxHp);let bonus=0;
   if(e&&hp>0&&ratio<(e.rank>=2?.35:.30))bonus+=e.value*(e.rank===3&&ratio<.15?1.25:1);
   if(p&&eligible)bonus+=p.value*(p.rank===3&&firstHitAt!==undefined&&now>=firstHitAt&&now<firstHitAt+8000?1.2:1);
   if(p&&now>=startedAtMs&&now<openingUntil)bonus+=p.openingValue;
   return 1+bonus;
  },
  directHit(now:number){if(p?.rank===3&&eligible&&firstHitAt===undefined)firstHitAt=now;},
  bossPhase(now:number){if(target==='boss'&&p?.rank===3&&!phaseUsed){openingUntil=Math.max(openingUntil,now+duration);phaseUsed=true;}}
 };
}
