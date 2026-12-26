const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
const root=path.resolve(__dirname,'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const skillsFile='src/components/GuildSpecializationPaths.tsx';
const skillsSource=read(skillsFile), onlineSource=read('src/components/OnlineGuildSkillsPanel.tsx');
function moduleFrom(file,load){
 const output=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod={exports:{}};
 new Function('module','exports','require',output)(mod,mod.exports,load);
 return mod.exports;
}
const catalog=moduleFrom('src/content/guild-skill-paths.ts',()=>{throw new Error('Unexpected import');});
const tag=name=>name;
const jsx=(type,props,key)=>({type,props:props??{},key});
let state=[],index=0,compact=false;
const useState=initial=>{const i=index++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;}];};
const theme=new Proxy({},{get:(_,key)=>String(key)});
const imports={
 'react':{useState,useEffect:()=>{},useMemo:make=>make()},
 'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'Fragment'},
 'react-native':{Image:tag('Image'),Pressable:tag('Pressable'),ScrollView:tag('ScrollView'),StyleSheet:{create:x=>x,hairlineWidth:1},Text:tag('Text'),View:tag('View'),useWindowDimensions:()=>({width:compact?320:440,fontScale:compact?1.5:1})},
 '../i18n/gap-patterns':{localizedPercent:(_,v)=>v+'%'},
 '../i18n/content-text':{contentText:(_,value)=>value},
 '../i18n/screen-copy-d':{textD:(_,source,params)=>source.replace(/\{(\w+)\}/g,(_,key)=>String(params?.[key]??key))},
 '../i18n/starter-item-names':{localizedItemName:(_,id)=>id},
 '../i18n/gameplay':{useGameplayText:()=>({language:'en'})},
 '../i18n/guild-bank-ui':{guildBankUiText:(_,key)=>key},
 '../content/guild-skill-paths':catalog,
 '../theme/ThemeContext':{useGameTheme:()=>theme},
 '../theme/guild-remaster-art':{guildSkillArtwork:id=>id},
 '../theme/gameplay-identity-v2':{gameplayAccentV2:(_,key)=>key},
 './ResourceIcon':{ResourceIcon:tag('ResourceIcon')},
 './GameButton':{GameButton:tag('GameButton')},
 './ItemIdentityV2':{ItemIdentityV2:tag('ItemIdentityV2')},
 './GameModalSurface':{GameModalSurface:tag('GameModalSurface')},
 './GameUiV2':Object.fromEntries(['ScreenTitleV2','SectionHeadingV2','StatStripV2'].map(n=>[n,tag(n)])),
};
const {GuildSpecializationPaths}=moduleFrom(skillsFile,name=>{assert.ok(name in imports,'Unmocked import: '+name);return imports[name];});
function flatten(tree){
 if(Array.isArray(tree))return tree.flatMap(flatten);
 if(!tree||typeof tree!=='object')return [];
 if(!tree.props)return [];
 if(tree.type==='GameModalSurface'&&!tree.props.visible)return [tree];
 return [tree,...flatten(tree.props.children)];
}
function render(props){index=0;return flatten(GuildSpecializationPaths(props));}
const nodeCosts=Object.fromEntries(catalog.GUILD_SKILL_NODES.map(n=>[n.id,[
 {rank:1,resourceId:'MOSS_FIBER',amount:20},{rank:1,resourceId:'gold',amount:5},
]]));
const metrics={guild_bank_MOSS_FIBER:12,guild_bank_gold:5};
const donations=[],spends=[];
const props={metrics,skillPoints:0,nodeCosts,isReleased:()=>true,canUpgrade:false,onSpend:id=>spends.push(id),personalAvailable:id=>id==='MOSS_FIBER'?11:0,onDonate:(...args)=>donations.push(args)};
let tree=render(props);
assert.equal(tree.filter(n=>n.type==='Pressable').length,9,'Show all nine skills, not only one branch');
const selected=tree.find(n=>n.type==='Pressable'&&n.props.accessibilityLabel.startsWith('Gathering,'));
assert.ok(selected,'Gathering must be selectable');
selected.props.onPress();
tree=render(props);
const donate=tree.find(n=>n.type==='GameButton'&&n.props.title==='Donate');
assert.ok(donate,'Ordinary member with stock can pre-fund missing current-rank materials even at zero points');
donate.props.onPress();
assert.deepEqual(donations,[['professions_gathering',1,'MOSS_FIBER']]);
assert.equal(tree.filter(n=>n.type==='GameButton'&&n.props.title==='Donate').length,1,'Covered Gold does not have a donate action');
assert.equal(tree.find(n=>n.type==='GameButton'&&n.props.title==='Upgrade · Review cost').props.disabled,true);
const identity=tree.find(n=>n.type==='ItemIdentityV2'&&n.props.name==='MOSS_FIBER');
assert.ok(identity.props.details.includes('Bank 12 / 20'));
assert.ok(identity.props.details.includes('Inventory: 11'));
tree=render({...props,isReleased:()=>false});
assert.ok(!tree.some(n=>n.type==='GameButton'&&n.props.title==='Donate'),'Unreleased rank cannot be funded through detail');
tree=render({...props,personalAvailable:()=>0});
assert.ok(!tree.some(n=>n.type==='GameButton'&&n.props.title==='Donate'),'No donation from unavailable/locked personal stock');
tree=render({...props,nodeCosts:{},canUpgrade:true,skillPoints:1});
assert.ok(!tree.some(n=>n.type==='GameButton'&&n.props.title==='Donate'),'Missing authoritative costs never fall back to local preview');
assert.equal(tree.find(n=>n.type==='GameButton'&&n.props.title==='Upgrade · Review cost').props.disabled,true);
tree=render({...props,canUpgrade:true,skillPoints:1,metrics:{guild_bank_MOSS_FIBER:20,guild_bank_gold:5}});
const review=tree.find(n=>n.type==='GameButton'&&n.props.title==='Upgrade · Review cost');
assert.equal(review.props.disabled,false);
review.props.onPress();
tree=render({...props,canUpgrade:true,skillPoints:1,metrics:{guild_bank_MOSS_FIBER:20,guild_bank_gold:5}});
assert.equal(tree.find(n=>n.type==='GameButton'&&n.props.title==='Confirm upgrade').props.disabled,false);
tree.find(n=>n.type==='GameButton'&&n.props.title==='Confirm upgrade').props.onPress();
assert.deepEqual(spends,['professions_gathering']);
tree=render(props);
tree.find(n=>n.type==='GameButton'&&n.props.title==='Back').props.onPress();
compact=true;
tree=render(props);
assert.equal(tree.filter(n=>n.type==='Pressable').length,9,'Narrow screen retains all skill rows');
assert.match(skillsSource,/skillRowCompact:\{flexDirection:'column',alignItems:'stretch'/);
assert.match(onlineSource,/GuildContributionSheet targetName=\{de\(target\?\.name\?\?'Guild Skills'\)\}/);
assert.match(onlineSource,/n\.rank\+1===donation\.rank/);
assert.match(onlineSource,/onRefreshInventory=\{onRefreshInventory\}/);
assert.match(onlineSource,/upgradeOnlineGuildSkill\(skillId,requestKey\)/);
console.log('PASS grouped Guild Skill selection, member prefunding, release/cost/role guards, confirmation and compact catalogue');
