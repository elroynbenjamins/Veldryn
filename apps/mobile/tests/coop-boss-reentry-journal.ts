function equal(actual:unknown,expected:unknown,message='Expected values to match'){if(actual!==expected)throw new Error(message+`: ${String(actual)} !== ${String(expected)}`);}
import {CoopCommandJournal,CoopRequestError,type PendingCoopCommand} from '../src/core/coop-command-journal';

async function main(){
 let saved:PendingCoopCommand|null={path:'/coop/runs/boss-run/choose',body:{requestId:'original-key',optionId:'boss'}};
 const sent:PendingCoopCommand[]=[];
 const journal=new CoopCommandJournal({
  read:async()=>saved,
  write:async value=>{saved=value;}
 },async command=>{sent.push(command);return {accepted:true};});
 equal(await journal.pendingForRun('boss-run'),true,'interrupted room choice must be recoverable');
 equal(await journal.pendingForRun('another-run'),false,'never replay an unrelated dungeon choice');
 await journal.execute();
 equal(sent.length,1);
 equal(sent[0].body.requestId,'original-key','retry must preserve original idempotency key');
 equal(saved,null,'confirmed replay clears the local journal');
 equal(await journal.pendingForRun('boss-run'),false);
 saved={path:'/coop/shop',body:{requestId:'shop-operation'}};
 equal(await journal.pendingForRun('boss-run'),false,'shop mutations are not resumed as dungeon choices');
 // A Party Event tap whose answer got lost: the next tap settles it instead of being refused.
 const answers:string[]=[],server=new Set<string>();let online=false;
 const party=new CoopCommandJournal({read:async()=>saved,write:async value=>{saved=value;}},async command=>{
  if(command.body.fails)throw new CoopRequestError('party_event_supply_closed',true);
  server.add(String(command.body.requestId));answers.push(String(command.body.requestId));
  if(!online)throw new CoopRequestError('no answer');return command.body.requestId;});
 const give=(requestId:string,quantity:number,more:object={})=>party.executeSettled('/coop/party-event/',{path:'/coop/party-event/donate',body:{orderId:'a',quantity,requestId,...more}});
 const refused=async(work:()=>Promise<unknown>)=>{try{await work();return '';}catch(error){return (error as Error).message;}};
 saved=null;
 equal(await refused(()=>give('first',5)),'no answer');online=true;
 equal(await give('second',5),'first','the same delivery again is the first one, not another');
 equal(server.size,1,'so the supplies are taken once');equal(saved,null);
 online=false;await refused(()=>give('third',5));online=true;
 equal(await give('fourth',7),'fourth','another delivery goes through after the lost one is settled');
 equal(answers.slice(-3).join(),'third,third,fourth');equal(saved,null);
 saved={path:'/coop/party-event/donate',body:{orderId:'a',quantity:1,requestId:'late',fails:true}};
 equal(await give('fifth',2),'fifth','a lost one the server now refuses does not stand in the way');
 saved={path:'/coop/runs/boss-run/choose',body:{requestId:'room'}};
 equal(/pending/.test(await refused(()=>give('sixth',2))),true,'a dungeon choice still waits for its own screen');
 equal((saved as PendingCoopCommand|null)?.body.requestId,'room');
 console.log('PASS dungeon boss re-entry only replays the original pending command for the same run');
}
void main();
