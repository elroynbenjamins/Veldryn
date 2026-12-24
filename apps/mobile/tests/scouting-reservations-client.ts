/** The app learns from scouting answers and refusals which companions are away,
 * and never shows a database text or an internal code to a player. */
import assert from 'node:assert/strict';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {companionContent} from '../src/i18n/companions';
import {serverRefusalText,skippedCompanionText} from '../src/i18n/server-refusals';
import {readableError} from '../src/core/readable-error';
import {rememberReservedCompanion,rememberScoutingAssignments,scoutingReservationsFor,subscribeScoutingReservations,withScoutingReservations} from '../src/core/scouting-reservations';
import {coopErrorMessage} from '../src/online/coop-error-message';

// Reservations -----------------------------------------------------------------
let changes=0;const stop=subscribeScoutingReservations(()=>{changes++;});
const trips=[{status:'active',companionIds:['UNIT_003','UNIT_002']},{status:'completed',companionIds:['UNIT_005']},{status:'claimed',companionIds:['UNIT_009']}];
rememberScoutingAssignments('alice',trips);
assert.deepEqual(scoutingReservationsFor('alice'),['UNIT_002','UNIT_003','UNIT_005'],'away until the report is collected');
assert.deepEqual([scoutingReservationsFor('bob'),scoutingReservationsFor(undefined)],[[],[]],'never another account');
const same=scoutingReservationsFor('alice');rememberScoutingAssignments('alice',[...trips].reverse());
assert.equal(scoutingReservationsFor('alice'),same);assert.equal(changes,1,'an unchanged answer renders nothing');
rememberReservedCompanion('alice','UNIT_007');assert.ok(scoutingReservationsFor('alice').includes('UNIT_007'));
rememberScoutingAssignments('alice',[]);assert.deepEqual(scoutingReservationsFor('alice'),[]);
rememberReservedCompanion('alice','UNIT_007');rememberReservedCompanion('bob','UNIT_001');
assert.deepEqual(scoutingReservationsFor('bob'),['UNIT_001'],'signing in elsewhere starts empty');stop();
const state={gold:1} as {gold:number;scoutingCustody?:{reservedCompanionIds:readonly string[]}};
assert.equal(withScoutingReservations(state,[]),state,'the same object when nobody is away');
assert.equal(withScoutingReservations(null,['UNIT_001']),null);
const away=withScoutingReservations(state,['UNIT_001'])!;assert.deepEqual(away.scoutingCustody,{reservedCompanionIds:['UNIT_001']});
assert.equal(withScoutingReservations(away,[])!.scoutingCustody,undefined,'a collected report frees the companion');

// Texts ------------------------------------------------------------------------
const codes=['scouting_companion_reserved','scouting_companion_ownership_reserved','scouting_character_reserved','legacy_exploration_dispatch_closed','stale_state','invalid_session','Network request failed','duplicate key value violates unique constraint "x"','PROFILE_NOT_FOUND'];
for(const language of SUPPORTED_LANGUAGES){
 for(const code of codes){
  const text=serverRefusalText(language,code);
  assert.ok(text&&text.length>10&&!/[a-z]_[a-z]|constraint/i.test(text),`${language}: ${code}`);
  if(language!=='en')assert.notEqual(text,serverRefusalText('en',code),`${language}: ${code} is translated`);
 }
 const skipped=skippedCompanionText(language,'Ember $& Fox');
 assert.ok(skipped.includes('Ember $& Fox')&&!skipped.includes('{name}'));
 assert.equal(companionContent(language,'On scouting trip')==='On scouting trip',language==='en',`${language}: status label`);
}
assert.equal(serverRefusalText('en','SCOUTING_COMPANION_RESERVED'),serverRefusalText('en','scouting_companion_reserved'),'an older server still sends the database text');
for(const human of ['Companion is busy. Finish or abandon its activity first.','Not enough Gold.','constructor'])assert.equal(serverRefusalText('de',human),undefined);
assert.equal(readableError(new Error('guild_bank_limit'),'Fallback'),'Fallback');
assert.equal(readableError(new Error('GUILD_FULL: 50'),'Fallback'),'Fallback');
assert.equal(readableError({message:'x'},'Fallback'),'Fallback');
assert.equal(readableError(new Error('Guild bank is full.'),'Fallback'),'Guild bank is full.');
assert.equal(coopErrorMessage(new Error('some_internal_code'),'Fallback'),'Fallback');
assert.equal(coopErrorMessage(new Error('node_resolving'),'Fallback'),'The battle is still resolving. Please try again in a few seconds.');
assert.equal(coopErrorMessage(new Error('Choose a companion.'),'Fallback'),'Choose a companion.');
console.log('Scouting reservations and refusal texts passed');
