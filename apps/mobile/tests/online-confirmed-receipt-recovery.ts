import {OnlineGameRepository,type OnlineSnapshot,type PendingGameCommand} from '../src/core/online-game-repository';
import {newGame} from '../src/core/game';
function ok(value:unknown,message:string){if(!value)throw Error(message);}
async function main(){
 const newer:OnlineSnapshot={accountId:'alice',state:newGame(0),version:20,serverNow:100};
 const command:PendingGameCommand['command']={type:'event_purchase',args:{id:'example-offer',quantity:1}};
 const old:OnlineSnapshot={...newer,version:19,serverNow:50,message:'Purchase confirmed'};
 let pending:PendingGameCommand|null={requestId:'paid-request',expectedVersion:18,command};
 let reads=0,keys=0,sends=0,clears=0;
 const repo=new OnlineGameRepository('alice',{
  read:async()=>{reads++;throw Error('offline');},
  send:async request=>{sends++;ok(request.requestId==='paid-request','replay exact persisted request');return old;},
 },{read:async()=>pending,write:async value=>{pending=value;if(!value)clears++;}},()=>`new-${++keys}`);
 repo.snapshot=newer;
 const receipt=await repo.execute(command);
 ok(receipt.version===20&&receipt.state===newer.state,'preserve newer confirmed snapshot');
 ok(receipt.message===old.message&&receipt.executedCommand===command,'retain original command receipt metadata');
 ok(reads===0&&keys===0&&sends===1&&clears===1&&pending===null,'confirmed replay requires no refresh or new paid action');
 console.log('PASS: confirmed older receipt succeeds with a newer snapshot even if reads are unavailable');
}
void main();
