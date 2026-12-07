import {activeFaithPracticeOwners,canStartAccountFaithPractice,creditAccountFaithXp,planAccountFaithMigration} from '../src/core/account-faith-v2';
import {totalXpAtLevel} from '../src/core/progression';
import {equal,test,throws} from './account-test-helpers';

test('Account Faith imports each distinct legacy character once, not both XP mirrors',()=>{
  const roster=[{id:'tank',faithXp:1000,skillXp:1000},{id:'damage',faithXp:2000,skillXp:1800},{id:'support',skillXp:500}];
  const migrated=planAccountFaithMigration(roster);
  equal(migrated,{status:'ready',progress:{version:1,earnedXp:3500,guaranteedBlessingLevel:5},migrated:true},'sum larger mirror per character');
  if(migrated.status!=='ready')throw Error('migration blocked');
  equal(planAccountFaithMigration(roster.map(row=>({...row,faithXp:3500})),migrated.progress),
    {status:'ready',progress:{version:1,earnedXp:3500,guaranteedBlessingLevel:5},migrated:false},'retry does not reimport mirrors');
});

test('Account Faith migration rejects duplicate IDs and invalid XP',()=>{
  equal(planAccountFaithMigration([{id:'a',faithXp:100},{id:'a',faithXp:100}]),
    {status:'blocked',reason:'duplicate_character',characterIds:['a']},'duplicate');
  for(const faithXp of [-1,0.5,NaN,Infinity,totalXpAtLevel(100)+1]){
    equal(planAccountFaithMigration([{id:'a',faithXp}]),
      {status:'blocked',reason:'invalid_xp',characterIds:['a']},'invalid legacy XP');
  }
  equal(planAccountFaithMigration([], {version:1,earnedXp:-1}),
    {status:'blocked',reason:'invalid_xp',characterIds:[]},'invalid account record');
});

test('Account Faith cutover blocks active and orphaned escrow across all characters',()=>{
  const roster=[{id:'tank',hasFaithActivity:true},{id:'damage',hasFaithReservation:true},{id:'support'}];
  equal(activeFaithPracticeOwners(roster),['tank','damage'],'all owners');
  equal(planAccountFaithMigration(roster),
    {status:'blocked',reason:'unsettled_practice',characterIds:['tank','damage']},'do not lose reserved water');
  equal(canStartAccountFaithPractice(roster,'support'),false,'parked activity blocks start');
  equal(canStartAccountFaithPractice([{id:'support'}],'support'),true,'owned character can start');
  equal(canStartAccountFaithPractice([{id:'support'}],'unknown'),false,'unknown character blocked');
});

test('Account Faith preserves migrated overflow and caps new XP at the chosen mastery threshold',()=>{
  const cap=totalXpAtLevel(100);
  equal(planAccountFaithMigration([{id:'a',faithXp:cap},{id:'b',faithXp:cap}]),
    {status:'ready',progress:{version:1,earnedXp:2*cap,guaranteedBlessingLevel:100},migrated:true},'preserve total lifetime XP');
  equal(creditAccountFaithXp({version:1,earnedXp:2*cap},100,cap),
    {progress:{version:1,earnedXp:2*cap},creditedXp:0},'no loss or new credit above cap');
  equal(creditAccountFaithXp({version:1,earnedXp:cap-10},100,cap),
    {progress:{version:1,earnedXp:cap},creditedXp:10},'cap new credit');
  throws(()=>creditAccountFaithXp({version:1,earnedXp:0},-1,cap),'Invalid account Faith XP credit');
});
