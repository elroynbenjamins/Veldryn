/** Companions away on a scouting trip: the save trigger's raw database text never
 * reaches a player. Such a companion can be equipped, directly and by a saved build. */
import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {equipCombatCompanion,unlockCombatCompanion} from '../../../apps/mobile/src/core/combat-companions';
import {ITEMS} from '../../../apps/mobile/src/content/items';
import {isReleasedEquipmentItemId} from '../../../apps/mobile/src/content/equipment-release';
import type {CharacterLoadoutPreset,GameState} from '../../../apps/mobile/src/core/types';

const now=Date.UTC(2026,11,24),account='11111111-1111-4111-8111-111111111111';
const helmet=ITEMS.find(i=>i.type==='gear'&&i.slot==='helmet'&&i.classRestriction==='IRONWARDEN'&&(i.requiredLevel??1)<=1&&isReleasedEquipmentItemId(i.id))!;
function player(){
 let state=createCharacter(newGame(now),'IRONWARDEN','Scout Tester');
 for(const id of ['UNIT_001','UNIT_002'])state=unlockCombatCompanion(state,id,now);
 state=equipCombatCompanion({...state,quests:state.quests.map(q=>({...q,status:'claimed' as const}))},'UNIT_001');
 const preset={id:'loadout-1',slotIndex:0,name:'Away',classId:'IRONWARDEN',equipment:{helmet:helmet.id},companionId:'UNIT_002',createdAtMs:1,updatedAtMs:1} as CharacterLoadoutPreset;
 return {...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,{itemId:helmet.id,quantity:1}]},character:{...state.character!,savedLoadouts:[preset]}} as GameState;
}
function server(options:{hosted?:boolean;prepare?:(state:GameState)=>void;reserved?:unknown;refusal?:string}={}){
 let state=player(),version=1;options.prepare?.(state);const calls:string[]=[];
 const services:GameplayServices={authenticate:async()=>account,randomId:()=>'character-a',randomRoll:()=>.5,scoutingHostedCustodyAuthority:options.hosted,rpc:async<T>(name:string,a:Record<string,unknown>):Promise<T>=>{
  calls.push(name);
  if(name==='read_online_game_receipt_server_v1')return null as T;
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow:now+7_200_000,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
  if(name==='scouting_reserved_ids_server_v1'){assert.equal(a.p_account_id,account);return options.reserved as T;}
  if(name==='commit_online_game_guild_pve_v1'){if(options.refusal)throw new Error(options.refusal);const r=a.p_response as {state:GameState;version:number};state=r.state;version=r.version;return r as T;}
  throw new Error(name);
 }};
 const handle=gameplayHandler(services);
 return {calls,saved:()=>state,send:async(command:unknown)=>{const r=await handle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer x'},body:JSON.stringify({command,requestId:'scout-request-1',expectedVersion:version})}));return {status:r.status,body:await r.json() as Record<string,any>};}};
}
async function main(){
 assert.ok(helmet,'fixture needs a starter helmet');
 for(const text of ['SCOUTING_COMPANION_RESERVED','SCOUTING_COMPANION_OWNERSHIP_RESERVED','SCOUTING_CHARACTER_RESERVED']){
  const answer=await server({refusal:text}).send({type:'companion_equip',args:{id:'UNIT_002'}});
  assert.equal(answer.status,400,`${text} is a refusal, not an outage`);
  assert.equal(answer.body.error,text.toLowerCase());
 }
 // Equipping a companion that is away works; what needs the companion itself is still refused.
 {
  const s=server({hosted:true,reserved:['UNIT_002']}),answer=await s.send({type:'companion_equip',args:{id:'UNIT_002'}});
  assert.equal(answer.status,200,JSON.stringify(answer.body.error));
  assert.equal(s.saved().character!.equippedCombatCompanionId,'UNIT_002');
  assert.equal('scoutingCustody' in s.saved(),false,'the reservation list is never saved');
  for(const type of ['companion_level','companion_ascend','companion_master']){
   const refused=await server({hosted:true,reserved:['UNIT_002']}).send({type,args:{id:'UNIT_002'}});
   assert.equal(refused.status,400);assert.equal(refused.body.error,'scouting_companion_reserved',type);
  }
 }
 // A build puts it on as well, and pays for no reservation read.
 {
  const s=server({hosted:true,reserved:['UNIT_002']}),answer=await s.send({type:'loadout_apply',args:{id:'loadout-1'}});
  assert.equal(answer.status,200,JSON.stringify(answer.body.error));
  assert.equal(answer.body.skippedCompanionId,undefined);
  assert.equal(s.saved().character!.equipment.helmet,helmet.id);
  assert.equal(s.saved().character!.equippedCombatCompanionId,'UNIT_002');
  assert.equal(s.calls.includes('scouting_reserved_ids_server_v1'),false);
  assert.equal('scoutingCustody' in s.saved(),false);
 }
 // So does the build a hunt switches to.
 {
  const s=server({hosted:true,reserved:['UNIT_002'],prepare:state=>{state.character!.activityLoadoutAutoSwitch=true;state.character!.activityLoadoutBindings=[{category:'combat',slotIndex:0,presetId:'loadout-1'}];}});
  const answer=await s.send({type:'start',args:{kind:'combat',id:'ROADSIDE_BOAR'}});
  assert.equal(answer.status,200,JSON.stringify(answer.body.error));
  assert.equal(s.saved().character!.equippedCombatCompanionId,'UNIT_002');
  assert.equal(s.calls.includes('scouting_reserved_ids_server_v1'),false);
 }
 // Only an old Sanctuary Expedition in the save keeps a build's companion off, and the answer says which one.
 {
  const s=server({prepare:state=>{state.account.companionAssignments=[{assignmentId:'old',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_002'],status:'active',startedAt:new Date(now).toISOString(),endsAt:new Date(now+86_400_000).toISOString()}] as unknown as GameState['account']['companionAssignments'];}});
  const answer=await s.send({type:'loadout_apply',args:{id:'loadout-1'}});
  assert.equal(answer.status,200,JSON.stringify(answer.body.error));
  assert.equal(answer.body.skippedCompanionId,'UNIT_002');
  assert.equal(s.saved().character!.equipment.helmet,helmet.id);
  assert.equal(s.saved().character!.equippedCombatCompanionId,'UNIT_001');
  assert.equal('scoutingCustody' in s.saved(),false);
 }
 // The save trigger stays the authority and its refusal readable.
 {
  const s=server({refusal:'SCOUTING_COMPANION_RESERVED'}),answer=await s.send({type:'loadout_apply',args:{id:'loadout-1'}});
  assert.equal(answer.status,400);assert.equal(answer.body.error,'scouting_companion_reserved');
 }
 // One companion on a trip closes only what needs that companion.
 {
  const prepare=(state:GameState)=>{state.account.companionSanctuary={...state.account.companionSanctuary!,trainingGroundLevel:1,lastTrainingClaimAtMs:now-86_400_000};};
  const s=server({hosted:true,reserved:['UNIT_002'],prepare}),before=structuredClone(s.saved().account.combatCompanionProgress!);
  const answer=await s.send({type:'companion_training'});
  assert.equal(answer.status,200,JSON.stringify(answer.body.error));
  const after=s.saved().account.combatCompanionProgress!,total=(row:{level:number;xp:number})=>row.level*1e9+row.xp;
  assert.ok(total(after.UNIT_001)>total(before.UNIT_001),'the companion at home trains');
  assert.equal(total(after.UNIT_002),total(before.UNIT_002),'the one that is away does not, as on an expedition');
  assert.equal('scoutingCustody' in s.saved(),false);
  const fight=(ids:string[]|undefined,change?:(state:GameState)=>void)=>server({hosted:true,reserved:['UNIT_002'],prepare:change}).send({type:'companion_trial_fight',args:{requestId:'trial-1',...(ids?{ids}:{})}});
  assert.notEqual((await fight(['UNIT_001','UNIT_003','UNIT_004'])).body.error,'scouting_companion_reserved');
  assert.equal((await fight(['UNIT_001','UNIT_002','UNIT_003'])).body.error,'scouting_companion_reserved');
  assert.equal((await fight(undefined,state=>{state.account.companionTrialFormationIds=['UNIT_001','UNIT_002','UNIT_003'];})).body.error,'scouting_companion_reserved','a saved formation is checked too');
 }
 // Commands that cannot change the companion pay for no extra read, and the
 // simulation is announced without anything that identifies the player.
 {
  const lines:unknown[][]=[],info=console.info;console.info=(...args:unknown[])=>{lines.push(args);};
  try{
   const s=server({reserved:['UNIT_002']});
   assert.equal((await s.send({type:'start',args:{kind:'combat',id:'ROADSIDE_BOAR'}})).status,200);
   assert.equal((await s.send({type:'claim'})).status,200);
   assert.equal(s.calls.includes('scouting_reserved_ids_server_v1'),false);
   const starts=lines.filter(line=>line[0]==='gameplay_simulation_start').map(line=>line[1] as Record<string,unknown>);
   assert.deepEqual(starts.map(row=>row.command),['start','claim']);
   assert.deepEqual(Object.keys(starts[1]).sort(),['activity','command','goal','queued','seconds']);
   assert.equal(starts[1].activity,'combat');assert.equal(typeof starts[1].seconds,'number');
   const text=JSON.stringify(starts);
   for(const secret of [account,s.saved().character!.id,'Scout Tester','scout-request-1'])assert.equal(text.includes(secret),false);
  }finally{console.info=info;}
 }
 console.log('PASS scouting custody refusals, partial loadouts and the simulation log line');
}
void main().catch(error=>{console.error(error);process.exit(1);});
