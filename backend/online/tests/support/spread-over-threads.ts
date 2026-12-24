import {availableParallelism} from 'node:os';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';

/** Runs independent cases of a long simulation on all CPUs and returns the results in case order.
 * Call it once, at the top level of the test, with __filename: every thread loads the same file, works
 * through its share of the cases and stops here, so only the main thread reaches the assertions.
 * Every case must be deterministic on its own; then the outcome does not depend on the CPU count. */
export async function spreadOverThreads<Case,Result>(file:string,cases:readonly Case[],run:(value:Case)=>Result):Promise<Result[]>{
 if(!isMainThread){
  const {part,parts}=workerData as {part:number;parts:number};
  for(let index=part;index<cases.length;index+=parts)parentPort!.postMessage({index,result:run(cases[index])});
  process.exit(0);
 }
 const parts=Math.min(cases.length,availableParallelism()),results:Result[]=new Array(cases.length);let received=0;
 await Promise.all(Array.from({length:parts},(_,part)=>new Promise<void>((resolve,reject)=>{
  const worker=new Worker(file,{workerData:{part,parts}});
  worker.on('message',({index,result}:{index:number;result:Result})=>{results[index]=result;received++;});
  worker.on('error',reject);
  worker.on('exit',code=>code===0?resolve():reject(Error('A simulation thread stopped with code '+code)));
 })));
 if(received!==cases.length)throw Error(`Only ${received} of ${cases.length} cases were simulated`);
 return results;
}
