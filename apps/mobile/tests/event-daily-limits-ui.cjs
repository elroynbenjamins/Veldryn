const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const dir=path.resolve(__dirname,'../.core-build/apps/mobile/src');
const model=require(path.join(dir,'core/event-daily-limits.js')),language=require(path.join(dir,'i18n/event-daily-limits.js')),core=require(path.join(dir,'core/live-events.js')),game=require(path.join(dir,'core/game.js')),overview=require(path.join(dir,'core/event-overview.js'));
const mock=name=>props=>React.createElement(name,props,props.children);
const copy=(key,params={})=>key.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??''));
function load(file,deps){const output={exports:{}};new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(output,output.exports,id=>deps[id]??require(id));return output.exports;}
const now=Date.UTC(2026,11,25,18),id='EVT_ANNUAL_012_2026',end=Date.UTC(2026,11,27);
const fresh=game.createCharacter(game.newGame(now),'IRONWARDEN','Limit test');
const initial={...fresh,account:{...fresh.account,longTermAccountScopeId:'a',liveEvent:{eventId:id,enabled:true,startsAtMs:Date.UTC(2026,11,3),endsAtMs:end,modules:['expedition']}}};
const capped=core.grantEventActivity(initial,'crafting',now,100);
let clock=now,opened=0,refreshes=0,crafts=0,expeditions=0,lang='en';
const C={line:'#444',text:'#fff',muted:'#aaa',warning:'#fc0',accent:'#ace',good:'#9d9',panel2:'#555',accentSurface:'#333',special:'#78c',bg:'#000'};
const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x,hairlineWidth:1},useWindowDimensions:()=>({width:320,height:640,fontScale:1.75})},
 '../core/event-daily-limits':model,'../i18n/event-daily-limits':language,'../i18n/content-text':{contentText:(_,value,params)=>copy(value??'',params)},'../i18n/GameLanguageProvider':{useGameLanguage:()=>lang},'../theme/ThemeContext':{useGameTheme:()=>C},'../ui/live-event-visuals-active':{liveEventVisuals:()=>({badgeIcon:1,commonCurrencyIcon:2})},
 './GameModalHeader':{GameModalHeader:mock('GameModalHeader')},'./GameModalSurface':{GameModalHeader:mock('GameModalHeader'),GameModalSurface:mock('GameModalSurface')},
 './ActivityArtwork':{ActivityArtwork:mock('ActivityArtwork')},'./useEventLimitClock':{useEventLimitClock:()=>clock}};
const {EventDailyLimitFooter:Footer,FrostfallCraftLimitBadge:Badge}=load('components/EventDailyLimits.tsx',deps);
const view=model.frostfallDailyLimitView(capped,now);
const props={view,expedition:{kind:'known',remaining:0},canRefresh:true,onRefresh:()=>refreshes++,onCraft:()=>crafts++,onExpedition:()=>expeditions++,reduceMotion:true};
const visible=(r,type)=>r.root.findAllByType(type).filter(n=>{for(let p=n.parent;p;p=p.parent)if(p.type==='GameModalSurface'&&!p.props.visible)return false;return true;});
const text=r=>visible(r,'Text').map(n=>n.children.filter(c=>typeof c==='string'||typeof c==='number').join('')).join(' ');
const press=async n=>act(async()=>n.props.onPress());
const render=async(Comp,args)=>{let r;await act(async()=>{r=create(React.createElement(Comp,args));});return r};
(async()=>{
 let r=await render(Footer,props);
 assert.match(text(r),/Crafting 100\/100.*Expedition 2\/2/);assert.match(text(r),/Limit reached/);
 await press(visible(r,'Pressable')[0]);
 assert.equal(r.root.findByType('GameModalSurface').props.presentation,'dialog');
 assert.match(text(r),/Resets 00:00 UTC/);assert.match(text(r),/No direct crafting currency today/);assert.match(text(r),/Practice only.*no currency payout/);
 assert.match(text(r),new RegExp(Number(view.craftRate.toFixed(1))+' avg. per eligible recipe'));
 assert.match(text(r),/0\/1 claimed/);assert.match(text(r),/Failed expeditions do not use a rewarded clear/);
 await press(visible(r,'Pressable')[1]);assert.equal(crafts,1);assert.equal(r.root.findByType('GameModalSurface').props.visible,false);
 await act(async()=>r.update(React.createElement(Footer,{...props,expedition:{kind:'unavailable'}})));
 assert.match(text(r),/Expedition —\/2/);assert.match(text(r),/Status unavailable/);
 await press(visible(r,'Pressable')[0]);await press(visible(r,'Pressable')[2]);assert.equal(refreshes,1);assert.equal(expeditions,0);
 assert.equal(r.root.findByType('GameModalSurface').props.visible,true,'refresh stays within dialog');
 await act(async()=>r.update(React.createElement(Footer,{...props,view:{...view,resetsAtMs:null},expedition:{kind:'known',remaining:1}})));
 assert.match(text(r),/No further daily reset/);assert.doesNotMatch(text(r),/Resets 00:00 UTC/);assert.match(text(r),/1 rewarded clears left/);
 await act(async()=>r.unmount());
 r=await render(Badge,{state:initial});assert.equal(r.toJSON(),null,'do not consume permanent recipe space far from cap');
 await act(async()=>r.update(React.createElement(Badge,{state:capped})));assert.match(text(r),/100\/100/);assert.match(text(r),/No direct crafting currency today/);
 await press(visible(r,'Pressable')[0]);assert.match(text(r),/Normal XP, loot and weekly objectives continue/);assert.doesNotMatch(text(r),/Aurora Hollow/,'crafting details do not fetch or show unrelated budget');
 clock=end;await act(async()=>r.update(React.createElement(Badge,{state:capped})));assert.equal(r.toJSON(),null,'claim phase hides badge');
 await act(async()=>r.unmount());
 // Actual EventOverview component: use real core view, verify capped crafting rate remains and normal expedition reward remains.
 const m={...deps,'../core/event-overview':overview,'../core/live-events':core,'../i18n/gameplay':{localizeGameplay:(_,v)=>v},'../i18n/event-rewards':{eventRewardText:(_,k,p)=>copy(k,p)},
 '../i18n/recent-screens':{recentScreenText:(_,k)=>k},'../components/Panel':{Panel:mock('Panel')},'./Panel':{Panel:mock('Panel')},'./GameButton':{GameButton:mock('GameButton')},'./EventCandyPanel':{EventCandyPanel:mock('EventCandyPanel')},
 '../theme/theme':{spacing:{sm:8},radii:{sm:8},typography:{title:{},body:{},caption:{},bodyStrong:{}}},'../core/guild-pve-encounters':{guildPveView:()=>undefined,guildPvePresentation:()=>({visualKey:'frostfall'})},
 '../theme/guild-raid-art':{guildRaidBossArtwork:{}},'../theme/guild-pve-art':{guildRaidBossArtwork:{}},'../ui/ThemedIcon':{ThemedIcon:mock('ThemedIcon')},'./ThemedIcon':{ThemedIcon:mock('ThemedIcon')},'../theme/ThemeIcons':{ThemedIcon:mock('ThemedIcon')}};
 // Exact source imports that are presentation-only get stub hosts, not model logic.
 const overviewSrc=fs.readFileSync(path.resolve(__dirname,'../src/components/EventOverview.tsx'),'utf8');
 for(const m0 of overviewSrc.matchAll(/import\s+\{([^}]+)\}\s+from\s+'([^']+)'/g)){
  if(m[m0[2]]||m0[2]==='react')continue;const names=m0[1].split(',').map(x=>x.trim()).filter(x=>!x.startsWith('type '));
  m[m0[2]]=Object.fromEntries(names.map(name=>[name,name==='guildRaidBossArtwork'?{}:name==='guildPvePresentation'?()=>({visualKey:'frostfall'}):name==='guildPveView'?()=>undefined:mock(name)]));
 }
 const {EventOverview}=load('components/EventOverview.tsx',m);
 r=await render(EventOverview,{state:capped,now,dailyLimits:view,expeditionLimit:{kind:'known',remaining:0},onUseCandy:()=>{}});
 assert.match(text(r),/Completed crafting/);assert.match(text(r),/100\/100 used.*No direct crafting currency today/);
 assert.match(text(r),new RegExp(Number(view.craftRate.toFixed(1))+' avg\\.'));
 assert.match(text(r),/Normal reward: .*Frostbell Tokens/);assert.match(text(r),/Practice only.*no currency payout/);
 await act(async()=>r.unmount());
 console.log('PASS actual mounted event footer, compact modal, craft badge and capped earning-rate/normal expedition rewards display');
})().catch(err=>{console.error(err);process.exitCode=1;});
