const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const src=fs.readFileSync(path.join(__dirname,'../src/online/notification-preferences.ts'),'utf8');
const panel=fs.readFileSync(path.join(__dirname,'../src/components/NotificationSettingsPanel.tsx'),'utf8');
const moduleRef={exports:{}};
let rpcResult={data:null,error:null};
const calls=[];
vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
 module:moduleRef,exports:moduleRef.exports,
 require:id=>{assert.equal(id,'./supabase');return {supabase:{rpc:async(name,args)=>{calls.push({name,args});return rpcResult;}}};}
});
const api=moduleRef.exports;
const good={dungeonEnabled:false,dungeonWeekday:7,dungeonHour:23,dungeonMinute:45,afkEnabled:false,afkLeadMinutes:60,notificationsEnabled:false,quietEnabled:false,timeZone:'Europe/Amsterdam'};
assert.equal(JSON.stringify(api.parseNotificationPreferences(good)),JSON.stringify(good));
for(const bad of [null,{},[],true,{...good,dungeonEnabled:'false'},{...good,dungeonWeekday:8},{...good,dungeonHour:-1},{...good,dungeonMinute:'45'},{...good,afkLeadMinutes:null},{...good,quietEnabled:0},{...good,timeZone:''}]){
 assert.throws(()=>api.parseNotificationPreferences(bad),/Invalid notification preferences/);
}
for(const key of Object.keys(good).filter(k=>k!=='timeZone')){
 const change=typeof good[key]==='boolean'?!good[key]:good[key]===0?1:0;
 assert.equal(api.notificationPreferencesMatch(good,{...good,[key]:change}),false,key+' mismatch');
}
assert.equal(api.notificationPreferencesMatch(good,{...good,timeZone:'UTC'}),true);
assert(panel.includes('requestRef.current===request&&liveScope.current===scope'),'Stale completion is fenced');
assert(panel.includes('request.busy=true'),'Same-render repeated saves are prevented');
assert(panel.includes('if(!notificationPreferencesMatch(draft,latest))throw'),'Save requires authoritative matching readback');
assert(panel.includes('if(current()){setLoaded(null);setError('),'Ambiguous save requires reload');
assert(panel.includes('await registerDungeonReminderTimeZone().catch(()=>{})'),'Timezone failure does not mask preferences');
(async()=>{
 rpcResult={data:good,error:null};
 assert.equal(JSON.stringify(await api.loadNotificationPreferences()),JSON.stringify(good));
 rpcResult={data:null,error:null};
 await assert.rejects(api.loadNotificationPreferences(),/Invalid notification preferences/);
 rpcResult={data:null,error:null};
 await api.saveNotificationPreferences(good);
 const write=calls.at(-1);
 assert.equal(write.name,'notification_preferences_set_v1');
 const expected={p_dungeon_enabled:false,p_weekday:7,p_hour:23,p_minute:45,p_afk_enabled:false,p_afk_lead_minutes:60,p_notifications_enabled:false,p_quiet_enabled:false};
 assert.deepEqual({...write.args},expected);
 // Check the actual migration declaration too, so a client/test-only rename cannot hide RPC incompatibility.
 const sql=fs.readFileSync(path.join(__dirname,'../../../backend/supabase/migrations/20261122235500_custom_dungeon_afk_reminders_v1.sql'),'utf8');
 const declaration=sql.match(/create or replace function public\.notification_preferences_set_v1\s*\(([\s\S]*?)\)/i);
 assert.ok(declaration,'SQL setter exists');
 const parameterNames=declaration[1].split(',').map(p=>p.trim().split(/\s+/)[0]);
 assert.deepEqual(parameterNames,Object.keys(expected));
 console.log('PASS strict preference parsing, all eight field confirmations, RPC transport and account generation guards');
})().catch(err=>{console.error(err);process.exitCode=1;});
