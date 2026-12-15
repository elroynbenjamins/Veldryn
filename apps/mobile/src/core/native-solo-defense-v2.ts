import {gemFamilyV2,gemRolledValueV2,type GemGradeV2} from '../content/gems-v2';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {projectWornEffectGemCopiesV2} from './native-effect-worn-set-v2';
import type {GameState} from './types';
type Rank=1|2|3;
type Group={rank:Rank;value:number};
export type NativeSoloDefenseV2={bulwark?:Group&{armorValue:number};lastStand?:Group;retaliation?:Group};
export type NativeSoloDefenseCheckpointV2={bulwarkUntil:number;armorExpiries:number[];armorReady:number;lastStandUsed:boolean;lastStandUntil:number;retaliationUntil:number;retaliationReady:number;healReady:number};
export function projectNativeSoloDefenseV2(state:GameState):NativeSoloDefenseV2|undefined{
 const copies=projectWornEffectGemCopiesV2(state),out:NativeSoloDefenseV2={};
 for(const family of ['effect2_bulwark','effect2_last_stand','effect2_retaliation'] as const){
  const rows=copies.filter(c=>c.gemId.startsWith('gem:'+family+':g'));
  if(!rows.length)continue;
  const rank=rows.length as Rank;
  let value=0,armorValue=0;
  for(const row of rows){
   const grade=Number(row.gemId.slice(-1)) as GemGradeV2;
   value+=gemRolledValueV2(family,grade,row.rollPercent);
   if(family==='effect2_bulwark')armorValue+=mobileGemFamilyV1('effect_unyielding')!.values[grade]*Math.min(1,gemFamilyV2(family)!.values[grade]/mobileGemFamilyV1('effect_bulwark')!.values[grade])*row.rollPercent/100;
  }
  if(family==='effect2_bulwark')out.bulwark={rank,value,armorValue};
  else if(family==='effect2_last_stand')out.lastStand={rank,value};
  else out.retaliation={rank,value};
 }
 return Object.keys(out).length?out:undefined;
}
const empty=():NativeSoloDefenseCheckpointV2=>({bulwarkUntil:0,armorExpiries:[],armorReady:0,lastStandUsed:false,lastStandUntil:0,retaliationUntil:0,retaliationReady:0,healReady:0});
export function normalizeNativeSoloDefenseCheckpointV2(raw:unknown,atMs:number):NativeSoloDefenseCheckpointV2|undefined{
 if(raw===undefined)return undefined;
 const r=raw as NativeSoloDefenseCheckpointV2;
 const keys=['bulwarkUntil','armorReady','lastStandUntil','retaliationUntil','retaliationReady','healReady'] as const;
 if(!r||typeof r!=='object'||!Number.isFinite(atMs)||keys.some(k=>!Number.isFinite(r[k])||r[k]<0||r[k]>atMs+10000)||typeof r.lastStandUsed!=='boolean'||(!r.lastStandUsed&&r.lastStandUntil!==0)||!Array.isArray(r.armorExpiries)||r.armorExpiries.length>5||r.armorExpiries.some(n=>!Number.isFinite(n)||n<0||n>atMs+7000))throw Error('invalid_native_defense_checkpoint');
 return {...r,armorExpiries:[...r.armorExpiries]};
}
/** Apply mitigation before a hit; triggers earned by that hit only affect
 * later actions. No food, fatigue, misses or lethal hits arm HP triggers. */
export function createNativeSoloDefenseV2(snapshot?:NativeSoloDefenseV2,checkpoint?:NativeSoloDefenseCheckpointV2,atMs=0){
 const b=snapshot?.bulwark,l=snapshot?.lastStand,r=snapshot?.retaliation;
 const valid=(g:Group|undefined,max:number)=>!g||([1,2,3].includes(g.rank)&&Number.isFinite(g.value)&&g.value>0&&g.value<=max*g.rank+1e-9);
 if(!valid(b,.011*1.2)||!valid(l,.032*1.2)||!valid(r,.032*1.2)||(b&&(!Number.isFinite(b.armorValue)||b.armorValue<=0||b.armorValue>.0035*1.2*b.rank+1e-9)))throw Error('invalid_native_defense');
 let s=normalizeNativeSoloDefenseCheckpointV2(checkpoint,atMs)??empty();
 return {
  reset(){s=empty();},
  checkpoint(){return {...s,armorExpiries:[...s.armorExpiries]};},
  armor(now:number){return b?s.armorExpiries.filter(t=>t>now).length*b.armorValue:0;},
  reduction(now:number){return (b&&s.bulwarkUntil>now?b.value:0)+(l&&s.lastStandUntil>now?l.value:0);},
  defensive(now:number,kind:'ability'|'block'){
   if(b&&(kind==='ability'||s.bulwarkUntil<=now||b.rank===3))s.bulwarkUntil=now+(b.rank>=2?5000:4000);
  },
  damageTaken(now:number,before:number,after:number,maxHp:number,eligible=true){
   if(!eligible||after<=0||after>=before||maxHp<=0)return;
   if(b&&now>=s.armorReady){s.armorExpiries=s.armorExpiries.filter(t=>t>now);if(s.armorExpiries.length<(b.rank>=2?5:4))s.armorExpiries.push(now+(b.rank===3?7000:5000));s.armorReady=now+750;}
   const threshold=l?.rank===1?.30:.35;
   if(l&&!s.lastStandUsed&&before/maxHp>=threshold&&after/maxHp<threshold){s.lastStandUsed=true;s.lastStandUntil=now+(l.rank===3?8000:6000);}
   if(r&&(before-after)/maxHp>=(r.rank>=2?.10:.12)&&now>=s.retaliationReady){s.retaliationUntil=now+8000;s.retaliationReady=now+8000;}
  },
  retaliationBonus(now:number,authoredDamage:boolean){return r&&authoredDamage&&s.retaliationUntil>now?r.value:0;},
  consumeRetaliation(now:number,hp:number,maxHp:number,authoredDamage:boolean){
   if(!r||!authoredDamage||hp<=0||s.retaliationUntil<=now)return 0;
   s.retaliationUntil=0;
   if(r.rank!==3||now<s.healReady)return 0;
   s.healReady=now+10000;return Math.min(maxHp-hp,maxHp*.01);
  }
 };
}
export function nativeWardDamageRatioV2(ward:number,armorFraction:number){
 return Math.max(.5,1-ward*(1+armorFraction))/Math.max(.5,1-ward);
}
