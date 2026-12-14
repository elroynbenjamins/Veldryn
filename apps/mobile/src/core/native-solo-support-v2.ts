import {gemFamilyV2,gemRolledValueV2,type GemGradeV2} from '../content/gems-v2';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {projectWornEffectGemCopiesV2} from './native-effect-worn-set-v2';
import type {GameState} from './types';
type Rank=1|2|3;
type Group={rank:Rank;value:number};
export type NativeSoloSupportV2={aegis?:Group;mercy?:Group&{renewalValue:number};benediction?:Group};
export function projectNativeSoloSupportV2(state:GameState):NativeSoloSupportV2|undefined{
 const copies=projectWornEffectGemCopiesV2(state),out:NativeSoloSupportV2={};
 for(const family of ['effect2_aegis','effect2_mercy','effect2_benediction'] as const){
  const rows=copies.filter(c=>c.gemId.startsWith('gem:'+family+':g'));
  if(!rows.length)continue;
  const rank=rows.length as Rank;
  let value=0,renewalValue=0;
  for(const row of rows){
   const grade=Number(row.gemId.slice(-1)) as GemGradeV2;
   value+=gemRolledValueV2(family,grade,row.rollPercent);
   if(family==='effect2_mercy')renewalValue+=mobileGemFamilyV1('effect_renewal')!.values[grade]*Math.min(1,gemFamilyV2(family)!.values[grade]/mobileGemFamilyV1('effect_mercy')!.values[grade])*row.rollPercent/100;
  }
  if(family==='effect2_aegis')out.aegis={rank,value};
  else if(family==='effect2_mercy')out.mercy={rank,value,renewalValue};
  else out.benediction={rank,value};
 }
 // Ally-only Guardian's Gift and Shared Resolve cannot trigger on oneself.
 return Object.keys(out).length?out:undefined;
}
export type NativeSupportOutputV2={directHealScale:number;shieldScale:number;shieldCapFraction:number;allowOverheal:boolean};
export function createNativeSoloSupportV2(snapshot?:NativeSoloSupportV2){
 const a=snapshot?.aegis,m=snapshot?.mercy,b=snapshot?.benediction;
 const valid=(g:Group|undefined,max:number)=>!g||([1,2,3].includes(g.rank)&&Number.isFinite(g.value)&&g.value>0&&g.value<=max*g.rank+1e-9);
 if(!valid(a,.02*1.2)||!valid(m,.075*1.2)||!valid(b,.014*1.2)||(m&&(!Number.isFinite(m.renewalValue)||m.renewalValue<=0||m.renewalValue>.02*1.2*m.rank+1e-9)))throw Error('invalid_native_solo_support');
 let charges:number[]=[],hasteUntil=0,barriers:{remaining:number;expiresAt:number}[]=[],renewals:{nextAt:number;expiresAt:number;amount:number}[]=[];
 const activeCharges=(now:number)=>charges.filter(t=>t>now).sort((x,y)=>x-y);
 const barrierTotal=(now:number)=>barriers.filter(r=>r.expiresAt>now).reduce((n,r)=>n+r.remaining,0);
 return {
  output(now:number):NativeSupportOutputV2{
   const empowered=1+(b&&activeCharges(now).length?b.value:0);
   return {directHealScale:empowered,shieldScale:empowered*(1+(a?.value??0)),shieldCapFraction:a?.rank===3?.35*1.05:.35,allowOverheal:!!m};
  },
  completeAction(now:number,eligible:boolean,qualifying:boolean){
   if(!b||!eligible)return;
   charges=activeCharges(now);
   if(qualifying&&charges.length){charges.shift();if(b.rank===3)hasteUntil=now+4000;}
   if(charges.length<(b.rank>=2?2:1))charges.push(now+10000);
  },
  haste(now:number){return b&&hasteUntil>now?.02:0;},
  barrierTotal,
  authoredStorageCap(now:number,maxHp:number){return Math.max(0,(a?.rank===3?.35*1.05:.35)-barrierTotal(now)/Math.max(1,maxHp));},
  directHeal(now:number,attempted:number,actual:number,maxHp:number,externalShield:number){
   if(!m||attempted<=0||actual<0||actual>attempted+1e-8||maxHp<=0)return {barrier:0};
   barriers=barriers.filter(r=>r.expiresAt>now);
   const grant=Math.min(Math.max(0,attempted-actual)*m.value,Math.max(0,maxHp*(m.rank>=2?.04:.03)-externalShield-barrierTotal(now)));
   if(grant>0)barriers.push({remaining:grant,expiresAt:now+(m.rank===3?10000:8000)});
   if(actual>0){const duration=m.rank>=2?6000:4000,limit=m.rank===3?2:1;
    renewals=renewals.filter(r=>r.expiresAt>=now).sort((x,y)=>x.expiresAt-y.expiresAt);
    while(renewals.length>=limit)renewals.shift();
    renewals.push({nextAt:now+2000,expiresAt:now+duration,amount:actual*m.renewalValue*(m.rank>=2?1.2:1)/(duration/2000)});
   }
   return {barrier:grant};
  },
  absorb(now:number,incoming:number){
   barriers=barriers.filter(r=>r.expiresAt>now).sort((x,y)=>x.expiresAt-y.expiresAt);
   let damage=incoming;
   for(const row of barriers){const amount=Math.min(row.remaining,damage);row.remaining-=amount;damage-=amount;}
   barriers=barriers.filter(r=>r.remaining>1e-8);return {damage,blocked:incoming-damage};
  },
  nextTick(){return renewals.reduce((n,r)=>Math.min(n,r.nextAt),Infinity);},
  tick(now:number,hp:number,maxHp:number){
   let restored=0;
   for(const row of renewals){while(row.nextAt<=now&&row.nextAt<=row.expiresAt){if(hp>0)restored+=Math.max(0,Math.min(maxHp-hp-restored,row.amount));row.nextAt+=2000;}}
   renewals=renewals.filter(r=>r.nextAt<=r.expiresAt);
   return restored;
  }
 };
}
