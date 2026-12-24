/** The quest board follows the server clock: a wrong device clock may not offer a
 * claim that the server refuses as expired, or hide the board that is open. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createCharacter,newGame} from '../src/core/game';
import {questClaimAttention} from '../src/core/quest-claim-attention';
import {seasonalQuestBoard} from '../src/core/seasonal-quests';
import {msToNextBoardReset,serverClockAnchor,serverClockNow} from '../src/core/server-clock';
const HOUR=3_600_000,server=Date.UTC(2026,11,24,0,5),state=createCharacter(newGame(0),'WAYFINDER','Clock Tester');
const ids=(at:number)=>seasonalQuestBoard(state,'daily',new Date(at)).map(row=>row.id);
assert.notDeepEqual(ids(server),ids(server-HOUR),'the fixture sits just after a reset');
for(const skew of [-26*HOUR,-HOUR,-10*60_000,0,10*60_000,3*24*HOUR]){
 const device=server+skew,anchor=serverClockAnchor(null,server,device);
 assert.equal(serverClockNow(anchor,device),server);
 assert.equal(serverClockNow(anchor,device+90_000),server+90_000,'time keeps running between responses');
 assert.equal(serverClockNow(anchor,device-60_000),server,'an older frame never moves the clock back');
 assert.deepEqual(ids(serverClockNow(anchor,device+90_000)),ids(server),'device skew '+skew);
 assert.equal(serverClockAnchor(anchor,server,device+HOUR),anchor,'the same response is anchored once');
 assert.equal(serverClockAnchor(anchor,undefined,device+HOUR),anchor);
 assert.equal(serverClockNow(serverClockAnchor(anchor,server+HOUR,device+HOUR),device+HOUR),server+HOUR);
}
assert.equal(serverClockNow(null,42),42,'offline play keeps the device clock');
// The open screen redraws at the reset, not up to a minute later.
const before=Date.UTC(2026,11,23,23,59,30);
assert.equal(msToNextBoardReset(before),30_000);assert.equal(msToNextBoardReset(Date.UTC(2026,11,24)),24*HOUR);
assert.notDeepEqual(ids(before),ids(before+msToNextBoardReset(before)));
// A finished challenge of yesterday is not claimable any more and not announced.
const yesterday=server-HOUR,done=seasonalQuestBoard(state,'daily',new Date(yesterday))[0]!;
assert.ok(done&&!ids(server).includes(done.id));assert.equal(questClaimAttention(state,server).challenges,0);
const read=(path:string)=>readFileSync(join(process.cwd(),path),'utf8');
const screen=read('src/screens/QuestRefinedScreen.tsx'),app=read('App.tsx'),hook=read('src/online/useOnlineGame.ts');
assert.doesNotMatch(screen,/Date\.now\(\)|new Date\(\)|seasonalQuestBoard\(state,'\w+'\)|weeklyOrderBoardForState\(state\)/,'the quest screen reads no device clock of its own');
assert.match(app,/questNow=online\.serverTime\(now\)/);assert.match(app,/<QuestScreen [^\n]*?nowMs=\{questNow\}/);assert.match(app,/questClaimAttention\(state,questNow\)/);
assert.match(hook,/serverClockAnchor\(serverClock\.current,snapshot\?\.serverNow,Date\.now\(\)\)/);
console.log('PASS quest boards follow the server clock and change at the reset');
