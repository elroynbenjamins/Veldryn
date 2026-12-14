import {gemRolledValueV2,type GemGradeV2} from '../content/gems-v2';
import {projectWornEffectGemCopiesV2} from './native-effect-worn-set-v2';
import type {GameState} from './types';
export type NativeSustenanceV2={rank:1|2|3;value:number};
export type NativeSustenanceCheckpointV2={readyAt:number;barrierFraction:number};
export function projectNativeSustenanceV2(state:GameState):NativeSustenanceV2|undefined{
 const rows=projectWornEffectGemCopiesV2(state).filter(c=>c.gemId.startsWith('gem:effect2_sustenance:g'));
 if(!rows.length)return undefined;
 return {rank:rows.length as 1|2|3,value:rows.reduce((n,r)=>n+gemRolledValueV2('effect2_sustenance',Number(r.gemId.slice(-1)) as GemGradeV2,r.rollPercent),0)};
}
export function normalizeNativeSustenanceCheckpointV2(raw:unknown,atMs:number):NativeSustenanceCheckpointV2|undefined{
 if(raw===undefined)return undefined;
 const r=raw as NativeSustenanceCheckpointV2;
 if(!r||!Number.isFinite(r.readyAt)||r.readyAt<0||r.readyAt>atMs+3001||!Number.isFinite(r.barrierFraction)||r.barrierFraction<0||r.barrierFraction>.020000001)throw Error('invalid_native_sustenance_checkpoint');
 return {readyAt:r.readyAt,barrierFraction:r.barrierFraction};
}
export function createNativeSustenanceV2(g?:NativeSustenanceV2,checkpoint?:NativeSustenanceCheckpointV2,atMs=0){
 if(g&&(![1,2,3].includes(g.rank)||!Number.isFinite(g.value)||g.value<=0||g.value>.0035*1.2*g.rank+1e-9))throw Error('invalid_native_sustenance');
 let state=g?(normalizeNativeSustenanceCheckpointV2(checkpoint,atMs)??{readyAt:0,barrierFraction:0}):{readyAt:0,barrierFraction:0};
 return {
  checkpoint(){return {...state};},
  shieldTotal(maxHp:number){return state.barrierFraction*maxHp;},
  absorb(damage:number,maxHp:number){const blocked=Math.min(Math.max(0,damage),state.barrierFraction*maxHp);state.barrierFraction=Math.max(0,state.barrierFraction-blocked/maxHp);return {damage:damage-blocked,blocked};},
  kill(now:number,hp:number,maxHp:number,elite:boolean,externalShield=0){
   if(!g||hp<=1||maxHp<=0||now<state.readyAt)return {heal:0,barrier:0};
   const amount=maxHp*g.value*(g.rank>=2&&elite?3:1),heal=Math.min(Math.max(0,maxHp-hp),amount);
   const barrier=g.rank===3?Math.min(Math.max(0,maxHp*(.02-state.barrierFraction)-externalShield),(amount-heal)*.25):0;
   state={readyAt:now+3000,barrierFraction:state.barrierFraction+barrier/maxHp};
   return {heal,barrier};
  }
 };
}
