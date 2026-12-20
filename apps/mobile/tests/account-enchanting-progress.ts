import {
  accountEnchantingOwner,
  accountEnchantingProgress,
  activeEnchantingOwners,
  canStartAccountEnchanting,
  creditAccountEnchantingXp,
  creditEnchantingXpToState,
  enchantingJobLevel,
  enchantingSkillView,
  nextEnchantingJobLevel,
  normalizeAccountEnchantingProgress,
  planAccountEnchantingMigration,
  projectEnchantingSkillRows,
} from '../src/core/account-enchanting-progress';
import {levelFromXp,totalXpAtLevel} from '../src/core/progression';
import {equal,ok,test,throws} from './account-test-helpers';

const ACCOUNT='account-1';
const MASTERY=totalXpAtLevel(100);

const legacyState=(xp:number,extra:Record<string,unknown>={})=>({
  account:{longTermAccountScopeId:ACCOUNT,equipmentCraftingQueue:[],...extra},
  skills:[{skillId:'enchanting',xp,level:levelFromXp(xp)},{skillId:'smithing',xp:50,level:1}],
}) as any;
const sharedState=(ledgerXp:number,legacyXp=1000,extra:Record<string,unknown>={})=>
  legacyState(legacyXp,{enchantingProgress:{version:1,accountId:ACCOUNT,xp:ledgerXp},...extra});

test('Account Enchanting imports each distinct character once, taking its larger legacy mirror',()=>{
  const roster=[{id:'tank',enchantingXp:1000,mirrorXp:2500},{id:'damage',enchantingXp:500},{id:'support',mirrorXp:0}];
  const migrated=planAccountEnchantingMigration(ACCOUNT,roster);
  equal(migrated,{status:'ready',progress:{version:1,accountId:ACCOUNT,xp:3000},migrated:true},'sum larger mirror per character');
  if(migrated.status!=='ready')throw Error('migration blocked');
  equal(levelFromXp(3000),enchantingSkillView(sharedState(3000)).level,'level recomputed from the merged sum');
  equal(planAccountEnchantingMigration(ACCOUNT,roster.map(row=>({...row,enchantingXp:9999})),migrated.progress),
    {status:'ready',progress:{version:1,accountId:ACCOUNT,xp:3000},migrated:false},'retry does not reimport mirrors');
});

test('Account Enchanting migration rejects duplicates, bad XP and a foreign account record',()=>{
  equal(planAccountEnchantingMigration(ACCOUNT,[{id:'a',enchantingXp:1},{id:'a',enchantingXp:1}]),
    {status:'blocked',reason:'duplicate_character',characterIds:['a']},'duplicate character');
  for(const enchantingXp of [-1,0.5,NaN,Infinity,MASTERY+1]){
    equal(planAccountEnchantingMigration(ACCOUNT,[{id:'a',enchantingXp}]),
      {status:'blocked',reason:'invalid_xp',characterIds:['a']},'invalid legacy XP');
  }
  equal(planAccountEnchantingMigration(ACCOUNT,[],{version:1,accountId:'someone-else',xp:10}),
    {status:'blocked',reason:'invalid_xp',characterIds:[]},'record from another account');
});

test('Account Enchanting cutover blocks unsettled work on any character, parked included',()=>{
  const roster=[{id:'tank',hasActiveEnchantingJob:true},{id:'damage',hasEnchantingReservation:true},{id:'support'}];
  equal(activeEnchantingOwners(roster),['tank','damage'],'all owners of unsettled work');
  equal(planAccountEnchantingMigration(ACCOUNT,roster),
    {status:'blocked',reason:'unsettled_enchanting',characterIds:['tank','damage']},'never settle a reservation under a merged level');
});

test('The mirror carries only the authoritative fields and must match the account scope',()=>{
  equal(normalizeAccountEnchantingProgress({version:1,accountId:ACCOUNT,xp:10,ownerCharacterId:'tank'} as any),
    {version:1,accountId:ACCOUNT,xp:10},'extra keys are dropped before any write');
  for(const bad of [undefined,null,{},{version:2,accountId:ACCOUNT,xp:1},{version:1,accountId:'',xp:1},{version:1,accountId:ACCOUNT,xp:-1},{version:1,accountId:ACCOUNT,xp:1.5}]){
    equal(normalizeAccountEnchantingProgress(bad),undefined,'rejected mirror');
  }
  const foreign={account:{longTermAccountScopeId:'other',enchantingProgress:{version:1,accountId:ACCOUNT,xp:50}},skills:[]} as any;
  equal(accountEnchantingProgress(foreign),undefined,'a mirror from another account scope is ignored');
});

test('Legacy character rows stay untouched and are projected, never rewritten',()=>{
  const state=sharedState(5000,1000);
  equal(enchantingSkillView(state),{skillId:'enchanting',xp:5000,level:levelFromXp(5000)},'shared ledger is the view');
  equal(state.skills[0],{skillId:'enchanting',xp:1000,level:levelFromXp(1000)},'legacy row untouched');
  equal(projectEnchantingSkillRows(state)[0],{skillId:'enchanting',xp:5000,level:levelFromXp(5000)},'projected row');
  equal(projectEnchantingSkillRows(state)[1],state.skills[1],'other skills pass through');
  // Before migration nothing changes at all.
  const legacy=legacyState(1000);
  equal(enchantingSkillView(legacy),legacy.skills[0],'unmigrated account keeps its character row');
  equal(projectEnchantingSkillRows(legacy),legacy.skills,'unmigrated account is not projected');
});

test('Only one character may hold the shared ledger at a time',()=>{
  const idle=sharedState(5000);
  ok(canStartAccountEnchanting(idle,'tank'),'an idle ledger is free');
  equal(accountEnchantingOwner(idle),undefined,'no owner while idle');
  const held=sharedState(5000,1000,{equipmentCraftingQueue:[
    {id:'j1',recipeId:'gem_combine:effect_ember:g2',ownerCharacterId:'tank',startedAtMs:0,completesAtMs:10_000},
  ]});
  equal(accountEnchantingOwner(held),'tank','the owner of unclaimed gem work holds the ledger');
  ok(canStartAccountEnchanting(held,'tank'),'the holder may continue');
  ok(!canStartAccountEnchanting(held,'damage'),'a second character is locked out');
  // An unmigrated account keeps the old per-character behaviour.
  const legacyHeld=legacyState(1000,{equipmentCraftingQueue:held.account.equipmentCraftingQueue});
  ok(canStartAccountEnchanting(legacyHeld,'damage'),'no lock before migration');
  // A job that is finished no longer holds the ledger.
  ok(canStartAccountEnchanting(held,'damage',20_000),'a completed job releases the ledger');
});

test('An in-flight job settles at the level frozen when it was reserved',()=>{
  const before=sharedState(1000,1000);
  const frozen=nextEnchantingJobLevel(before);
  equal(frozen,levelFromXp(1000),'reservation captures the current shared level');
  const after=sharedState(500_000,1000);
  equal(enchantingJobLevel(after,{enchantingLevel:frozen}),frozen,'a merge does not raise an in-flight job');
  // Old saves with no capture fall back to the historical character rate.
  equal(enchantingJobLevel(after,{}),levelFromXp(1000),'uncaptured job uses the legacy character level, not the merged one');
  equal(enchantingJobLevel(after),levelFromXp(1000),'missing job behaves the same');
  // Unmigrated accounts simply read their own row.
  equal(nextEnchantingJobLevel(legacyState(1000)),undefined,'nothing to freeze before migration');
  equal(enchantingJobLevel(legacyState(1000)),levelFromXp(1000),'unmigrated job uses the character level');
});

test('Credits are bounded by mastery and never applied to an unmigrated account',()=>{
  const progress={version:1 as const,accountId:ACCOUNT,xp:MASTERY-10};
  equal(creditAccountEnchantingXp(progress,4,MASTERY),{progress:{...progress,xp:MASTERY-6},creditedXp:4},'ordinary credit');
  equal(creditAccountEnchantingXp(progress,999,MASTERY),{progress:{...progress,xp:MASTERY},creditedXp:10},'clamped at mastery');
  throws(()=>creditAccountEnchantingXp(progress,-1,MASTERY),'negative award rejected');
  throws(()=>creditAccountEnchantingXp({...progress,xp:-1},1,MASTERY),'corrupt ledger rejected');
  const shared=creditEnchantingXpToState(sharedState(1000),250);
  ok(shared.credited,'shared ledger credited');
  equal(accountEnchantingProgress(shared.state)!.xp,1250,'ledger advanced');
  equal(shared.state.skills[0].xp,1000,'legacy row untouched by the credit');
  const legacy=creditEnchantingXpToState(legacyState(1000),250);
  ok(!legacy.credited,'unmigrated account falls back to its character row');
  equal(legacy.state,legacyState(1000),'state unchanged');
});
