/** A refused scouting action leaves a reason in the log, without anything about the player. */
import assert from 'node:assert/strict';
import {logScoutingFailure} from '../scouting-production-runtime';
const lines:string[]=[],original=console.error;
async function failure(error:unknown){
 lines.length=0;console.error=(line:string)=>{lines.push(line);};
 try{await assert.rejects(logScoutingFailure('claim',async()=>{throw error;}),thrown=>thrown===error,'the caller still sees the original error');}
 finally{console.error=original;}
 assert.equal(lines.length,1);return JSON.parse(lines[0]) as {category:string;sqlstate?:string};
}
async function main(){
 assert.equal(await logScoutingFailure('claim',async()=>7),7);assert.equal(lines.length,0,'a normal action logs nothing');
 assert.deepEqual(await failure(Error('scouting_commit_unconfirmed')),{event:'scouting_action_failure',operation:'claim',category:'scouting_commit_unconfirmed'});
 assert.deepEqual(await failure(Object.assign(Error('could not serialize access for player 4f0c'),{code:'40001'})),{event:'scouting_action_failure',operation:'claim',category:'unexpected',sqlstate:'40001'});
 for(const text of ['assignment 0f8fad5b-d9cb-469f-a165-70867728950e is gone','someone@example.com','duplicate key value'])assert.equal((await failure(Error(text))).category,'unexpected');
 assert.equal((await failure(undefined)).category,'unexpected');
 console.log('Scouting action failure log passed');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
