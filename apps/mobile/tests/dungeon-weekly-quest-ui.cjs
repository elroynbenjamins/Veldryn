const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const source=p=>fs.readFileSync(path.join(root,p),'utf8');
const game=source('src/screens/CoopExpeditionScreen.tsx');
const browser=source('src/components/coop/CoopDungeonBrowser.tsx');
const card=source('src/components/coop/DungeonWeeklyQuestPanel.tsx');
const client=source('src/online/coop-client.ts');
const quest=source('src/core/dungeon-weekly-quests.ts');
const seasonal=source('src/core/seasonal-quests.ts');
const journal=source('src/screens/QuestRefinedScreen.tsx');
const controller=fs.readFileSync(path.join(root,'../../backend/online/dungeon-weekly-quests.ts'),'utf8');
const sql=fs.readFileSync(path.join(root,'../../backend/supabase/migrations/20261119140000_coop_weekly_dungeon_quest_metrics_v1.sql'),'utf8');
assert(browser.includes('{weeklyQuestPanel??null}')&&browser.indexOf('{weeklyQuestPanel??null}')<browser.indexOf('{showCatalog?<>'),'Weekly objective must appear on the Dungeon home above the Finder');
assert(game.includes('<DungeonWeeklyQuestPanel language={language} quest={weeklyQuest}')&&game.includes('weeklyQuestPanel={weeklyQuestPanel}'),'Dungeon screen must supply the authenticated quest snapshot');
assert(game.includes('coopClient.dungeonWeeklyQuest()')&&game.includes('coopClient.claimDungeonWeeklyQuest(weeklyQuest.weekKey,coopRequestId())'),'Dungeon weekly quest uses a standalone read/claim flow');
assert(client.includes("'/coop/weekly-quest'"),'Client must use a dedicated dungeon endpoint');
assert(card.includes("dungeonUxText(language,'weeklyClaim')")&&card.includes('ExpeditionMarkIcon')&&card.includes('resetAtMs')&&card.includes("dungeonUxText(language,'weeklyScope')"),'Quest must display direct Marks payout, UTC reset and account scope');
assert(quest.includes('DUNGEON_WEEKLY_REWARD_MARKS=25')&&quest.includes('DUNGEON_WEEKLY_QUESTS=['),'Dedicated rotation/reward definition missing');
assert(!seasonal.includes('dungeonWeeklyObjective')&&!seasonal.includes("tag:'dungeon'"),'Regular seasonal weekly quests must not be modified');
assert(!journal.includes("quest.tag==='dungeon'"),'Dungeon objectives must not be listed in the Quest Journal');
assert(!controller.includes('seasonalQuest')&&controller.includes('coop_dungeon_weekly_quest_claim_server_v1'),'Dungeon rewards must use independent server-side claims');
assert(sql.includes('primary key(account_id,week_start)')&&sql.includes('pg_advisory_xact_lock')&&sql.includes('coop_dungeon_weekly_quest'),'Duplicate claims must be serialized and account-week scoped');
assert(sql.includes("member.member_kind='human'")&&sql.includes('n.success'),'Only successful human dungeon activity may qualify');
assert(sql.split('commit;').length===2,'Migration must contain exactly one committed SQL transaction');
assert(!sql.includes('seasonalContract')&&!sql.includes('monthlyQuest'),'New dungeon rewards must not affect general quest milestones');
console.log('PASS: standalone weekly dungeon UI, direct claim and isolation from Class Challenges');

const settings=source('src/screens/SettingsScreen.tsx');
assert(settings.includes("status:'loading',enabled:false")&&settings.includes('disabled={!reminderReady}'),'Unconfirmed reminder preferences cannot be edited');
assert(settings.includes('},[reminderScope,reminderRetry]);')&&settings.includes('reminderRequest.current===request'),'Account switches and retries invalidate stale responses');
assert(settings.includes('if(confirmed!==enabled)throw')&&settings.includes("status:'error',enabled:false"),'A write must be confirmed by server readback');
assert(settings.includes("title={a('Retry')}"),'Unavailable preference can be retried');
const ts=require('typescript');
const vm=require('node:vm');
const compiled=ts.transpileModule(source('src/online/dungeon-weekly-reminder.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function reminderClient(supabase){
  const module={exports:{}};
  vm.runInNewContext(compiled,{exports:module.exports,module,require:id=>id==='./supabase'?{supabase}:{}});
  return module.exports;
}
async function checkReminderPreference(){
  for(const value of [true,false]){
    const client=reminderClient({rpc:async name=>{assert.equal(name,'dungeon_reminder_preference_v1');return {data:value,error:null};}});
    assert.equal(await client.dungeonReminderEnabled(),value);
  }
  for(const value of [null,undefined,'true',0,{},[]]){
    const client=reminderClient({rpc:async()=>({data:value,error:null})});
    await assert.rejects(client.dungeonReminderEnabled(),/Invalid dungeon reminder preference response/);
  }
  await assert.rejects(reminderClient(null).dungeonReminderEnabled(),/Online account required/);
  const error=new Error('network unavailable');
  const client=reminderClient({rpc:async()=>({data:null,error})});
  await assert.rejects(client.dungeonReminderEnabled(),/network unavailable/);
  await assert.rejects(client.setDungeonReminderEnabled(false),/network unavailable/);
  let saved;
  const writable=reminderClient({rpc:async(name,args)=>{if(name==='dungeon_reminder_set_enabled_v1')saved=args.p_enabled;return {data:saved,error:null};}});
  await writable.setDungeonReminderEnabled(false);
  assert.equal(await writable.dungeonReminderEnabled(),false);
  console.log('PASS: strict reminder preference readback, failure handling and Settings retry contract');
}
checkReminderPreference().catch(error=>{console.error(error);process.exitCode=1;});
