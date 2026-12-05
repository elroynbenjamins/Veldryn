import {CompanionPhase2Application,type CompanionPhase2Aggregate,type CompanionServerClock} from '../phase2-application';
import type {CompanionCombatExecutor,OwnedCompanionSnapshot} from '../domain';
import type {CompanionIdempotentTransactionRepository} from '../idempotency';
const ok=(v:unknown,m:string)=>{if(!v)throw new Error(m)};const eq=(a:unknown,b:unknown,m:string)=>{if(a!==b)throw new Error(`${m}: expected ${String(b)}, got ${String(a)}`)};
const p=(id:string,level=25):OwnedCompanionSnapshot=>({companionId:id,level,xp:0,ascensionTier:3,bondLevel:8,bondXp:0,bondTraitUnlocked:false});
class Repo implements CompanionIdempotentTransactionRepository<CompanionPhase2Aggregate>{
 state:CompanionPhase2Aggregate={owned:{UNIT_001:p('UNIT_001',20),UNIT_002:p('UNIT_002',20),UNIT_003:p('UNIT_003',20),UNIT_004:p('UNIT_004',25)},economy:{gold:100000,companionEssence:5000,bondstones:10,materials:{IRONWOOD_FANG:99,SUPPLIES:99}},sanctuary:{trainingGroundLevel:1,essenceBasinLevel:1,bondHallLevel:1,expeditionPensLevel:3,masteryChamberLevel:1},assignments:[],equippedCompanionIds:[],trialsUnlocked:true,profile:{showcaseCompanionIds:[]},assignmentBondstonesClaimedThisWeek:0,specialBossClears:[]};
 receipts=new Map<string,{fp:string,result:any}>();
 async transact<T>(i:{accountId:string;action:string;requestId:string;fingerprint:string},work:(s:CompanionPhase2Aggregate)=>Promise<{state:CompanionPhase2Aggregate;result:T}>|{state:CompanionPhase2Aggregate;result:T}){const key=`${i.accountId}|${i.action}|${i.requestId}`,prior=this.receipts.get(key);if(prior){if(prior.fp!==i.fingerprint)throw new Error('request_id_conflict');return structuredClone(prior.result) as T;}const done=await work(structuredClone(this.state));this.state=done.state;this.receipts.set(key,{fp:i.fingerprint,result:structuredClone(done.result)});return done.result;}
}
const combat:CompanionCombatExecutor={simulate(input){return {victory:true,durationMs:22000,reason:'victory',players:input.players.map(x=>({definition:{id:x.id},alive:true}))};}};
async function run(){const repo=new Repo();const clock:CompanionServerClock={nowMs:()=>Date.UTC(2026,8,11,12)};const app=new CompanionPhase2Application(repo,combat,clock);
 let trialRetired=false;try{await app.startTrial('A1',{requestId:'REQ_TRIAL',teamIds:['UNIT_001','UNIT_002','UNIT_003'],seed:'APP'})}catch(e){trialRetired=(e as Error).message==='companion_trials_retired'}ok(trialRetired,'Retired trials should reject startTrial');
 const gold=repo.state.economy.gold;const mission=await app.startAssignment('A1',{requestId:'REQ_MISSION',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_004']});const missionReplay=await app.startAssignment('A1',{requestId:'REQ_MISSION',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_004']});eq(mission.assignment.assignmentId,missionReplay.assignment.assignmentId,'Assignment idempotency returned different mission');eq(repo.state.assignments.length,1,'Assignment replay duplicated assignment');eq(repo.state.economy.gold,gold-300,'Assignment replay charged twice');
 console.log('companion-phase2-application: PASS');}
void run();
