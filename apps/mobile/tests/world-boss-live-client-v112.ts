/** How the World Boss screen reads the server: refusals, request IDs after a failure, overlapping reads and the party taps. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import type {WorldBossPublicNameStyleV114} from '../../../backend/src/server/combat/v2/world-boss-public-rankings-v114';
import type {PlayerNameStylePreference} from '../src/core/player-name-style';
// Compile both directions in the mobile test project, not the standalone server
// project, so the wire DTO can never drift from the rendering preference.
type Assert<T extends true>=T;
export type PublicNameStyleWireCompatible=Assert<WorldBossPublicNameStyleV114 extends PlayerNameStylePreference?true:false>;
export type MobileNameStyleWireCompatible=Assert<PlayerNameStylePreference extends WorldBossPublicNameStyleV114?true:false>;
import {worldBossAfterFailure as after,worldBossLiveErrorKind as kind,worldBossOrder,worldBossPartyToggle,worldBossPersonalDraft,worldBossPersonalReady,worldBossPersonalStock,type WorldBossLivePreparation} from '../src/core/world-boss-live';

for(const [code,expected] of Object.entries({feature_disabled:'hidden',world_boss_v110_no_event:'no_event',world_boss_v109_unknown_event:'no_event',world_boss_v109_no_attempts_left:'no_attempts',
 world_boss_v109_event_closed:'closed',world_boss_v109_attempt_released:'released',world_boss_v112_tonic_not_carried:'tonic',world_boss_v112_supplies_missing:'supplies',
 world_sigil_shop_v108_insufficient_sigils:'sigils',world_boss_v112_character_busy:'in_dungeon',world_boss_unavailable:'offline',network:'offline',
 // The four codes the screen used to answer with "Unavailable", and the refused save write.
 world_boss_v110_busy:'crowded',world_boss_v109_attempt_in_progress:'pending',world_boss_v109_two_characters_required:'two_characters',world_boss_v112_character_required:'character',
 world_boss_v112_save_refused:'save',something_new:'other'}))assert.equal(kind(code),expected,code);

// The ID survives only while the outcome is unknown; every refusal ends it, and a 409 also reloads the screen.
assert.deepEqual(after(409,'world_boss_v109_event_closed'),{keepId:false,reload:true});
assert.deepEqual(after(400,'invalid_json'),{keepId:false,reload:false});
for(const [status,code] of [[0,'network'],[503,'world_boss_unavailable'],[500,'x'],[504,'x'],[429,'x'],[408,'x'],[401,'auth_required']] as const)
 assert.deepEqual(after(status,code),{keepId:true,reload:false},status+' '+code);

// Two reads that overtake each other: the late answer of the older one is not shown.
{
 const order=worldBossOrder(),first=order.next(),second=order.next();
 assert.equal(order.accept(second),true);assert.equal(order.accept(first),false);
 const read=order.next(),command=order.next();
 assert.equal(order.accept(command),true,'the answer of a command is newer than any read sent before it arrived');
 assert.equal(order.accept(read),false);assert.equal(order.accept(order.next()),true);
}
// Quick taps build on each other.
let party:readonly string[]=['a','b','c'];
for(const id of ['c','d','a'])party=worldBossPartyToggle(party,id);
assert.deepEqual(party,['b','d']);

// Two fighters, owned mission-active companions, optional personal tonic and selected stock.
const prep:WorldBossLivePreparation={party:[
 {characterId:'a',name:'Aldric',classId:'IRONWARDEN',role:'tank',level:25,combatPower:100,companionId:'UNIT_001'},
 {characterId:'b',name:'Mirelle',classId:'DAWNKEEPER',role:'support',level:25,combatPower:100,companionId:'UNIT_002'}],
 tonics:[{itemId:'WARD_TONIC',name:'Ward Tonic',quantity:99}],personalTonics:[{itemId:'WARD_TONIC',name:'Ward Tonic',quantity:2,bagQuantity:1,bankQuantity:1}],saveRevision:7,supplies:[],campBundles:null,campGoals:null,
 personalSetupVersion:'wb_personal_v113',personalCompanions:[{id:'UNIT_001',expedition:true,scouting:false},{id:'UNIT_002',expedition:false,scouting:true}],
 personalLoadouts:[{characterId:'a',defaultId:'build1',companionId:'UNIT_001',loadouts:[{id:'build1',name:'Boss build'}]},{characterId:'b',defaultId:null,companionId:'UNIT_002',loadouts:[]}]};
const selected=worldBossPersonalDraft(prep,{a:{tonicItemId:'WARD_TONIC'},b:{tonicItemId:'WARD_TONIC'}});
assert.deepEqual(selected.fighters.map(f=>[f.companionId,f.loadoutId,f.tonicItemId]),[['UNIT_001','build1','WARD_TONIC'],['UNIT_002',null,'WARD_TONIC']]);
assert.equal(worldBossPersonalReady(selected,prep.personalTonics!,prep),true);
assert.equal(worldBossPersonalStock(selected,prep.personalTonics!)[0].selected,2);
assert.equal(worldBossPersonalStock(selected,prep.personalTonics!,'a')[0].selected,1);
assert.equal(worldBossPersonalReady(selected,[],prep),false);
assert.equal(worldBossPersonalStock(selected,[])[0].quantity,0,'exhausted selected item remains visible');
const duplicate=worldBossPersonalDraft(prep,{b:{companionId:'UNIT_001'}});
assert.equal(duplicate.fighters[1].companionId,'');
assert.equal(worldBossPersonalReady(duplicate,prep.personalTonics!,prep),false,'duplicate companion cannot be submitted');
const stale=worldBossPersonalDraft(prep,{a:{loadoutId:'deleted'}});
assert.equal(stale.fighters[0].loadoutId,'deleted','do not silently switch a deleted chosen build to worn gear');
assert.equal(worldBossPersonalReady(stale,prep.personalTonics!,prep),false);
const two=worldBossPersonalDraft(prep,{});assert.equal(worldBossPersonalReady(two,[],prep),true,'bare tonic selection remains optional');
// The screen: one request per action, and a render of the app never reloads it.
const source=readFileSync(join(process.cwd(),'src/screens/WorldBossScreen.tsx'),'utf8');
assert.match(source,/app\.current=\{onHidden,onSaveChanged\}/);
assert.equal((source.match(/==='hidden'\)\{app\.current\.onHidden\(\);return;\}/g)??[]).length,2,'a mode closed by the server leaves through onHidden, from a read and from a command');
assert.doesNotMatch(source,/\[on(Close|Hidden|SaveChanged)/,'no effect or callback depends on the function the app passes');
for(const command of ['api.attack','api.donate','api.buy'])assert.ok(source.includes('requestId=>'+command+'('),command+' is sent under a kept request ID');
assert.equal((source.match(/await load\(\)/g)??[]).length,2,'commands bring their own refreshed screen; reading again is for refusals and replies without one');
// Hooks come before the first early return of the component.
const body=source.slice(source.indexOf('export function WorldBossScreen('),source.indexOf('const styles='));
const firstReturn=body.indexOf("if(status!=='ready'||!overview)return");
assert.ok(firstReturn>0);assert.doesNotMatch(body.slice(firstReturn),/\buse(State|Effect|Ref|Memo|Callback)\(/);
// A tester without an attempt limit: the server says so, the screen never works it out, and the count is not the length of the bounded list.
assert.match(source,/const unlimited=overview\.unlimitedAttempts===true;/);assert.match(source,/overview\.attemptsUsed\?\?overview\.attempts\.length/);
assert.match(source,/unlimited\?live\('Unlimited test attempts'\)/);assert.match(source,/overview\.attempts\.slice\(-3\)/);
assert.doesNotMatch(source,/overview\.attempts\[used-1\]/);
console.log('world-boss-live-client-v112: ok');
