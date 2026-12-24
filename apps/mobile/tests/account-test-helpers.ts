export function test(name:string,fn:()=>void){try{fn();console.log('PASS '+name);}catch(error){console.error('FAIL '+name,error);throw error;}}
export function equal(actual:any,expected:any,message:string){if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(`${message}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`);}
export const exactEqual=equal;
export function ok(value:unknown,message:string){if(!value)throw new Error(message);}
export function throws(fn:()=>unknown,message:string){let failed=false;try{fn();}catch{failed=true;}if(!failed)throw new Error(message);}
export function close(actual:number,expected:number,message:string){if(Math.abs(actual-expected)>.0001)throw new Error(`${message}: ${actual} !== ${expected}`);}
import {gatheringTotalXpAtLevel,totalXpAtLevel} from '../src/core/progression';
// The four gathering skills have their own XP curve since the 2.0.6 rebalance.
const GATHERING=new Set(['mining','woodcutting','fishing','herbalism']);
export function skillLevels(state:any,levels:number[]){const skills=state.skills.map((s:any,i:number)=>i<levels.length?{...s,level:levels[i],xp:(GATHERING.has(s.skillId)?gatheringTotalXpAtLevel:totalXpAtLevel)(levels[i])}:s);return {...state,skills};}
