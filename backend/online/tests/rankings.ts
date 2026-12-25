import assert from 'node:assert/strict';
import {coopHandler} from '../coop';
import {rankingsHandler} from '../rankings';
import {GameplayError,type GameplayServices} from '../gameplay';

async function main(){
 const calls:Array<{name:string;args:Record<string,unknown>}>=[];
 let fail:Error|undefined;
 const services={authenticate:async(token:string)=>token==='valid'?'verified-account':null,rpc:async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  calls.push({name,args});if(fail)throw fail;
  return {board:args.p_board,title:'Gold',description:'',unit:'gold',prestigeOnly:true,generatedAtMs:1,entries:[],self:{listed:false,value:0}} as T;
 }};
 const handler=rankingsHandler(services);
 const get=(query:string,token='valid',method='GET')=>new Request('https://test.invalid/functions/v1/coop/rankings'+query,{method,headers:{authorization:'Bearer '+token}});
 assert.equal((await handler(get('?board=gold','forged'))).status,401);
 assert.equal((await handler(get('?board=gold','valid','POST'))).status,405);
 for(const query of ['','?board=nope','?board=gold&limit=101','?board=gold&offset=-1','?board=dungeon_speed','?board=gold&scope=EXP_001:3'])
  assert.equal((await handler(get(query))).status,400,query);
 assert.equal(calls.length,0,'refused requests never reach the database');
 const board=await handler(get('?board=gold&limit=10&offset=20&accountId=someone-else'));
 assert.equal(board.status,200);assert.equal((await board.json()).board,'gold');
 assert.deepEqual(calls[0],{name:'rankings_board_server_v3',args:{p_requester:'verified-account',p_board:'gold',p_limit:10,p_offset:20}},'the requester comes from the token');
 await handler(get('?board=dungeon_speed&scope=EXP_001:3'));
 assert.equal(calls[1].args.p_scope,'EXP_001:3');
 fail=new GameplayError('RANKINGS_NOT_READY');
 const early=await handler(get('?board=gold'));
 assert.equal(early.status,503);assert.equal((await early.json()).error,'rankings_not_ready');
 fail=new Error('secret database detail');
 const broken=await handler(get('?board=gold'));
 assert.equal(broken.status,503);assert.ok(!(await broken.text()).includes('secret'));
 // The co-op function is where the client reaches it.
 fail=undefined;
 const mounted=await coopHandler(services as unknown as GameplayServices)(get('?board=guild'));
 assert.equal(mounted.status,200);assert.equal(calls.at(-1)!.args.p_board,'guild');
 console.log('rankings route PASS');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
