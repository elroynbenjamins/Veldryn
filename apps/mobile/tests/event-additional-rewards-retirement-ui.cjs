const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const renderer=require('react-test-renderer');
const compiled=path.resolve(__dirname,'../.core-build/apps/mobile/src');
const core=require(path.join(compiled,'core/live-events.js'));
const policy=require(path.join(compiled,'content/live-events.js'));
const {createCharacter,newGame}=require(path.join(compiled,'core/game.js'));
const mocks={
 '../i18n/content-text':{contentText:(_,value)=>value},'react-native':{StyleSheet:{create:x=>x},Text:'Text',View:'View'},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/event-rewards':{eventRewardText:(_,key,params={})=>key.replace(/\{([^}]+)\}/g,(_,name)=>String(params[name]))},'../i18n/gameplay':{localizeGameplay:(_,text)=>text},'../i18n/recent-screens':{recentScreenText:(_,key)=>key},'../core/live-events':{...core},'../content/live-events':policy,'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{},spacing:{},typography:{title:{}}},'./GameButton':{GameButton:'GameButton'},'./EventRewardArt':{RewardArt:'RewardArt'},'./Panel':{Panel:'Panel'},
};
const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src/components/EventAdditionalRewards.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,id=>mocks[id]??require(id));
const {EventAdditionalRewards}=mod.exports;global.IS_REACT_ACT_ENVIRONMENT=true;
const now=Date.UTC(2026,11,20),legacy='EVT_ANNUAL_012_2026',future='EVT_ANNUAL_012_2027';
function state(id){const s=createCharacter(newGame(now),'IRONWARDEN','Render test');s.account={...s.account,liveEvent:{eventId:id,enabled:true,startsAtMs:now-86400000,endsAtMs:now+86400000},eventProgressById:{[id]:policy.liveEventDef(id).maxProgress+2000}};return s;}
function render(id){let root;renderer.act(()=>{root=renderer.create(React.createElement(EventAdditionalRewards,{state:state(id),now,onClaimDiscovery:()=>{},onClaimCache:()=>{},onClaimCommunity:()=>{}}));});const tree=root.toJSON();renderer.act(()=>root.unmount());return tree;}
const old=JSON.stringify(render(legacy));assert.match(old,/Additional event rewards/);assert.match(old,/Folklore discoveries/);assert.match(old,/Post-cap event cache/);assert.match(old,/Claim all \(2\)/);
assert.equal(render(future),null,'No future folklore/cache UI even above cap');
// Community is independently feature-gated. Exercise the component with a future enabled community projection without changing the shipped feature flag.
mocks['../core/live-events'].eventCommunityMilestones=()=>[{milestone:{percent:25,rewardCurrency:10},ready:true,eligible:true,claimed:false}];
const community=JSON.stringify(render(future));assert.match(community,/Community rewards/);assert.doesNotMatch(community,/Additional event rewards|Folklore discoveries|Post-cap event cache|Bonus cache/);
console.log('PASS actual EventAdditionalRewards component: legacy features, future hidden above cap, independent community-only section');
