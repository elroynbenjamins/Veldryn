import {RANKING_PAGE_TTL_MS,rankingReadKey,reusableOnlineCount,guildRewardAttentionCount} from '../src/core/screen-read-policy-v2';
let checks=0;
function eq(actual:unknown,expected:unknown){checks++;if(actual!==expected)throw Error('Expected '+String(expected)+' got '+String(actual));}
const stamp={accountId:'alice',count:0,receivedAt:1000};
for(const age of [-1,0,1,14999,15000,60000,NaN,Infinity])for(const account of ['alice','bob'])for(const details of [true,false])for(const force of [true,false])eq(reusableOnlineCount(stamp,account,1000+age,details,force),account==='alice'&&!details&&!force&&age>=0&&age<15000?0:null);
eq(reusableOnlineCount(null,'alice',1000,false,false),null);
eq(reusableOnlineCount({...stamp,count:7},'alice',1001,false,false),7);
const keys=new Set<string>();for(const id of ['a','b','a:b'])for(const board of ['total','mining','b:total'])for(const page of [0,1,2])keys.add(rankingReadKey(id,board,page));eq(keys.size,27);
eq(RANKING_PAGE_TTL_MS,20000);
eq(guildRewardAttentionCount([],[]),0);
eq(guildRewardAttentionCount([{eligible:true,claimed:false},{eligible:true,claimed:true},{eligible:false,claimed:false}],[{claimed:false},{claimed:true}]),2);
for(const [w,e] of [[null,[]],[[],null],[[null],[]],[[{eligible:1,claimed:false}],[]],[[{eligible:true}],[]],[[],[{claimed:'false'}]],[[],[[]]]]){
 let rejected=false;try{guildRewardAttentionCount(w,e);}catch(error){rejected=error instanceof Error&&error.message==='invalid_attention';}eq(rejected,true);
}
console.log('PASS '+checks+' screen freshness and attention projection assertions');
