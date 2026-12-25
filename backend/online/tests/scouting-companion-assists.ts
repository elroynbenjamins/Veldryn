/**
 * A companion on a scouting trip can be equipped and assists right away. One check per place that puts a companion
 * into a fight, and the database rule that guards the save, so that app, gateway and database cannot drift apart.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {companionCombatContribution,equipCombatCompanion,unlockCombatCompanion} from '../../../apps/mobile/src/core/combat-companions';
import {scoutingReservedCompanionIds} from '../../../apps/mobile/src/core/exploration-scouting-review';
import {saveCharacterLoadoutFull,setActivityLoadoutAutoSwitch,setActivityLoadoutBinding} from '../../../apps/mobile/src/core/character-loadouts';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {activityBuildStateV1} from '../activity-build-v1';
import {deriveOnlineCoopLoadout,deriveOnlineCoopSavedLoadout} from '../coop-loadout';
import {freezeTrustedPartyEventLoadoutV4} from '../party-event-loadout-v4';
import {wbAccountState} from './world-boss-fixtures-v112';

const ACCOUNT='00000000-0000-4000-8000-00000000aaaa',now=Date.UTC(2026,11,24);
const services={rpc:async()=>{throw Error('no_rpc_expected');}} as never;
/** UNIT_001 at home and equipped, UNIT_002 on a trip and only named by the build. */
const base=unlockCombatCompanion(wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_002'}]),'UNIT_001',now);
const account=():GameState=>({...structuredClone(base),quests:base.quests.map(quest=>({...quest,status:'claimed' as const})),scoutingCustody:{reservedCompanionIds:['UNIT_002']}});
const withBuild=(activity:'dungeon'|'combat')=>equipCombatCompanion(setActivityLoadoutAutoSwitch(setActivityLoadoutBinding(saveCharacterLoadoutFull(account(),0,'Scout kit',1),activity,0),true),'UNIT_001');
const onExpedition=(state:GameState):GameState=>({...state,account:{...state.account,companionAssignments:[{assignmentId:'old',companionIds:['UNIT_002'],status:'active'}] as unknown as GameState['account']['companionAssignments']}});

async function database(){
 const root=join(process.cwd(),'supabase'),foundation=readFileSync(join(root,'migrations/20261209093403_exploration_hosted_dormant_foundation_v1.sql'),'utf8');
 const start=foundation.indexOf('create or replace function private.scouting_saved_busy_ids_v1'),end=foundation.indexOf('revoke all on function private.scouting_saved_busy_ids_v1');
 assert.ok(start>0&&end>start);
 const db=new PGlite();
 await db.exec(`create schema private;
  create table public.online_game_states(account_id uuid primary key,state jsonb);
  create table public.scouting_runtime_config_v1(singleton boolean primary key,released boolean);insert into public.scouting_runtime_config_v1 values(true,true);
  create table public.scouting_assignments_v1(account_id uuid,character_id uuid,companion_ids text[],status text);`);
 await db.exec(foundation.slice(start,end));
 await db.exec(readFileSync(join(root,'migrations/20261224150000_equip_scouting_companions_v1.sql'),'utf8'));
 const home=equipCombatCompanion(account(),'UNIT_001'),save=(state:GameState)=>db.query('insert into public.online_game_states values($1,$2::jsonb) on conflict(account_id) do update set state=excluded.state',[ACCOUNT,JSON.stringify(state)]);
 await save(home);
 await db.query("insert into public.scouting_assignments_v1 values($1,$2,array['UNIT_002'],'active')",[ACCOUNT,home.character!.id]);
 await save(equipCombatCompanion(home,'UNIT_002'));
 // What a build or a hunt that switches to one writes is accepted as well.
 await save(activityBuildStateV1(withBuild('dungeon'),'dungeon').state);
 const trial=structuredClone(home);trial.account.companionTrialProgress={season:{activeRun:{teamCompanionIds:['UNIT_002']}}} as unknown as GameState['account']['companionTrialProgress'];
 await assert.rejects(save(trial),/SCOUTING_COMPANION_RESERVED/,'a Trial team still may not hold it');
 await assert.rejects(save(onExpedition(home)),/SCOUTING_COMPANION_RESERVED/);
 await db.close();
}
async function main(){
 // Hunts: the equip command passes, the companion adds its assist, and a build bound to hunting puts it on.
 const command=(state:GameState,type:string,args?:Record<string,unknown>)=>executeGameCommand(state,{type,args} as Parameters<typeof executeGameCommand>[1],now,{characterId:state.character!.id,randomRoll:.5}).state;
 const equipped=command(equipCombatCompanion(account(),'UNIT_001'),'companion_equip',{id:'UNIT_002'});
 assert.equal(equipped.character!.equippedCombatCompanionId,'UNIT_002');
 assert.ok(companionCombatContribution(equipped).contributionPct>0);
 assert.throws(()=>command(equipped,'companion_level',{id:'UNIT_002'}),/Companion is busy/,'training still waits for the report');
 assert.equal(command(withBuild('combat'),'start',{kind:'combat',id:'MOSS_RAT'}).character!.equippedCombatCompanionId,'UNIT_002');
 // Dungeons: worn, and through the build assigned to dungeons.
 assert.equal(deriveOnlineCoopLoadout(ACCOUNT,equipped,1).stats.combatCompanion?.companionId,'UNIT_002');
 assert.equal((await deriveOnlineCoopSavedLoadout(services,ACCOUNT,withBuild('dungeon'),1,1)).stats.combatCompanion?.companionId,'UNIT_002');
 assert.throws(()=>deriveOnlineCoopLoadout(ACCOUNT,onExpedition(equipped),1),/Companion is busy/,'an old Sanctuary Expedition still blocks');
 // Party Events freeze the same character for the finale.
 const finale=freezeTrustedPartyEventLoadoutV4({accountId:ACCOUNT,serverLoadedState:equipped,serverGameVersion:1,expectedGameVersion:1,characterId:equipped.character!.id,
  eventStartsAtMs:now-1,eventEndsAtMs:now+1,nowMs:now});
 assert.ok(JSON.stringify(finale.frozen).includes('UNIT_002'));
 // Dispatch keeps refusing a companion that is already equipped, so the pickers must too.
 assert.equal(scoutingReservedCompanionIds(ACCOUNT,{owned:{},legacyAssignments:[],equipped:new Set(['UNIT_002']),trialLocked:new Set(),unavailable:new Set()},[]).has('UNIT_002'),true);
 await database();
 console.log('PASS a companion on a scouting trip assists in hunts, dungeons and Party Events, and its save is accepted');
}
void main().catch(error=>{console.error(error);process.exit(1);});
