const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const src=read('../src/online/notification-preferences.ts');
const panel=read('../src/components/NotificationSettingsPanel.tsx');
const consumer=read('../src/online/useAfkReminder.ts');
const v2=read('../../../backend/supabase/review/notification-account-fence-v2-review.sql');
const v3=read('../../../backend/supabase/review/afk-reminder-atomic-claim-v3-review.sql');
const dungeonSql=read('../../../backend/supabase/review/dungeon-reminder-atomic-claim-v2-review.sql');
const dungeonHook=read('../src/online/dungeon-weekly-reminder.ts');
const moduleRef={exports:{}},calls=[];
let rpcResult={data:null,error:null};
vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 module:moduleRef,exports:moduleRef.exports,
 require:id=>{assert.equal(id,'./supabase');return {supabase:{rpc:async(name,args)=>{calls.push({name,args});return rpcResult;}}};}
});
const api=moduleRef.exports;
const account='00000000-0000-4000-8000-000000000001',character='00000000-0000-4000-8000-000000000002';
const good={dungeonEnabled:false,dungeonWeekday:7,dungeonHour:23,dungeonMinute:45,afkEnabled:false,afkLeadMinutes:60,notificationsEnabled:false,quietEnabled:false,timeZone:'Europe/Amsterdam'};
const pending={characterId:character,characterName:'Fixture',lastClaimAtMs:1796210000000,capHours:8,minutesLeft:30,isFull:false};
const plain=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(plain(api.parseNotificationPreferences(good)),good);
for(const bad of [null,{},[],true,{...good,dungeonEnabled:'false'},{...good,dungeonWeekday:8},{...good,dungeonHour:-1},{...good,dungeonMinute:'45'},{...good,dungeonMinute:5},{...good,afkLeadMinutes:null},{...good,quietEnabled:0},{...good,timeZone:''}]){
 assert.throws(()=>api.parseNotificationPreferences(bad),/Invalid notification preferences/);
}
for(const key of Object.keys(good).filter(k=>k!=='timeZone')){
 const change=typeof good[key]==='boolean'?!good[key]:good[key]===0?1:0;
 assert.equal(api.notificationPreferencesMatch(good,{...good,[key]:change}),false,key+' mismatch');
}
assert.equal(api.notificationPreferencesMatch(good,{...good,timeZone:'UTC'}),true);
assert.deepEqual(plain(api.parsePendingAfkReminder(pending)),pending);
for(const bad of [null,{},[],{...pending,characterId:'------------------------------------'},{...pending,characterId:'invalid'},{...pending,lastClaimAtMs:0},{...pending,lastClaimAtMs:-1},{...pending,lastClaimAtMs:1.5},{...pending,capHours:31},{...pending,minutesLeft:61},{...pending,isFull:'false'}])assert.equal(api.parsePendingAfkReminder(bad),null);
for(const anchor of ['key={JSON.stringify([accountId,online])}','||saving.current)return;','if(!notificationPreferencesMatch(draft,latest))throw','return()=>{lifetime.current++;};','await registerNotificationTimeZone(accountId,deviceTimeZone());'])assert(panel.includes(anchor),'Missing UI guard: '+anchor);
for(const anchor of ['if(!claimed)return;','reminder.characterId!==characterId','if(!current()||AppState.currentState!==\'active\')return;','onPress:()=>{if(current())openRef.current();}'])assert(consumer.includes(anchor),'Missing AFK guard: '+anchor);

assert(panel.includes('if(disabled||saving.current)return;'),'Same-render edits cannot replace the submitted draft');
assert(panel.includes("if(alive()){setLoaded(null);setError('Unable to save notification settings. Please try again.');}"),'An ambiguous write invalidates the old editable snapshot');
assert(panel.includes('},[accountId,online,reload]);')&&panel.includes('setReload(value=>value+1)'),'Explicit Retry performs a fresh authoritative read');
assert(panel.includes('online&&accountId&&!draft?')&&panel.includes('disabled={busy||loading}'),'Retry is scoped and blocked during in-flight work');
const rpc=(name,args,sql)=>{
 const call=calls.at(-1);
 assert.equal(call.name,name);assert.deepEqual(plain(call.args),args);
 const decl=sql.match(new RegExp('create or replace function public\\.'+name+'\\s*\\(([\\s\\S]*?)\\)','i'));
 assert.ok(decl,'SQL declaration exists: '+name);
 assert.deepEqual(decl[1].split(',').map(p=>p.trim().split(/\s+/)[0]),Object.keys(args),'SQL/client parameter parity: '+name);
};
(async()=>{
 rpcResult={data:good,error:null};
 assert.deepEqual(plain(await api.loadNotificationPreferences(account)),good);
 rpc('notification_preferences_v2',{p_expected_account_id:account},v2);
 rpcResult={data:null,error:null};
 await assert.rejects(api.loadNotificationPreferences(account),/Invalid notification preferences/);
 await api.saveNotificationPreferences(account,good);
 rpc('notification_preferences_set_v2',{p_expected_account_id:account,p_dungeon_enabled:false,p_weekday:7,p_hour:23,p_minute:45,p_afk_enabled:false,p_afk_lead_minutes:60,p_notifications_enabled:false,p_quiet_enabled:false},v2);
 await api.registerNotificationTimeZone(account,'Europe/Amsterdam');
 rpc('notification_reminder_register_v2',{p_expected_account_id:account,p_time_zone:'Europe/Amsterdam'},v2);
 await api.registerAfkReminderCap(account,character,8);
 rpc('afk_reminder_register_cap_v2',{p_expected_account_id:account,p_character_id:character,p_cap_hours:8},v2);
 rpcResult={data:pending,error:null};
 assert.deepEqual(plain(await api.pendingAfkReminder(account)),pending);
 rpc('afk_reminder_pending_v2',{p_expected_account_id:account},v2);
 for(const value of [true,false]){
  rpcResult={data:value,error:null};
  assert.equal(await api.claimAfkReminder(account,pending),value);
  rpc('afk_reminder_claim_v3',{p_expected_account_id:account,p_character_id:character,p_last_claim_at_ms:pending.lastClaimAtMs},v3);
 }
 for(const value of [null,0,1,'true',{},[]]){
  rpcResult={data:value,error:null};
  await assert.rejects(api.claimAfkReminder(account,pending),/Invalid AFK claim receipt/);
 }
 const dungeon={weekKey:'2026-11-30',charges:2,weeklyRemaining:8};
 assert.deepEqual(plain(api.parseClaimedDungeonReminder(dungeon)),dungeon);
 for(const bad of [null,{},[],{...dungeon,weekKey:'2026-12-01'},{...dungeon,weekKey:'2026-02-30'},{...dungeon,weekKey:'2026-11-30T00:00:00Z'},{...dungeon,charges:'2'},{...dungeon,charges:0},{...dungeon,charges:4},{...dungeon,weeklyRemaining:0},{...dungeon,weeklyRemaining:13}])assert.equal(api.parseClaimedDungeonReminder(bad),null);
 rpcResult={data:dungeon,error:null};
 assert.deepEqual(plain(await api.claimDungeonReminder(account)),dungeon);
 rpc('dungeon_reminder_claim_v2',{p_expected_account_id:account},dungeonSql);
 rpcResult={data:null,error:null};
 assert.equal(await api.claimDungeonReminder(account),null);
 rpcResult={data:{...dungeon,charges:'2'},error:null};
 assert.equal(await api.claimDungeonReminder(account),null);
 assert(dungeonHook.includes('customEnabled?await claimDungeonReminder(accountId):await pendingDungeonReminder()'),'Custom claims never use legacy pending RPC');
 assert(dungeonHook.includes('if(!customEnabled)void acknowledgeDungeonReminder'),'No legacy ack after custom claim');
 assert(dungeonHook.includes('scopeRef.current===scope')&&dungeonHook.includes('if(current())openRef.current();'),'Retired account scopes cannot navigate');
 assert(dungeonHook.includes("if(!current()||AppState.currentState!=='active'||!reminder"),'No stale or background display');
 const err=new Error('network failure');rpcResult={data:true,error:err};
 await assert.rejects(api.claimDungeonReminder(account),/network failure/);
 await assert.rejects(api.claimAfkReminder(account,pending),/network failure/);
 await assert.rejects(api.saveNotificationPreferences(account,good),/network failure/);
 console.log('PASS notification preference decoding, expected-account RPC parity, all eight readback fields and fail-closed AFK claims');
})().catch(err=>{console.error(err);process.exitCode=1;});
