/** Real WorldBossScreen React render with a controlled live API; no device/backend writes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=path.join(__dirname,'../src');
const native=Object.fromEntries(['ActivityIndicator','Image','Pressable','ScrollView','Text','View'].map(x=>[x,x]));
native.StyleSheet={create:x=>x,absoluteFill:{}};
const load=(file,deps)=>{const mod={exports:{}};new Function('require','exports','module',ts.transpileModule(fs.readFileSync(path.join(src,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name==='react'||name==='react/jsx-runtime'?require(name):Object.hasOwn(deps,name)?deps[name]:(()=>{throw Error('Unexpected '+name+' from '+file);})(),mod.exports,mod);return mod.exports;};
const companionNames=[{id:'UNIT_001',name:'Runebound Sentry'},{id:'UNIT_002',name:'Silverbrook Sprite'}];
const core=load('core/world-boss-live.ts',{'../../../../backend/src/server/combat/v2/world-boss-season-v108':{WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108:[7000,3000]},'../content/combat-companions':{ALL_COMBAT_COMPANIONS:companionNames}});
const text=(_lang,key,params={})=>String(key).replace(/\{(\w+)\}/g,(_,k)=>String(params[k]??''));
class RequestError extends Error{constructor(code,status){super(code);this.code=code;this.status=status;}}
const names={WARD_TONIC:'Ward Tonic',VIGOR_TONIC:'Vigor Tonic'};
const deps={
 'react-native':native,'@react-native-async-storage/async-storage':{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}},
 '../i18n/content-text':{contentText:(_l,x)=>x},'../components/ResourceIcon':{ResourceIcon:p=>React.createElement('Image',p)},
 '../theme/ThemeContext':{useGameTheme:()=>({bg:'#0a1018',accent:'#deb37c',text:'#fff',muted:'#aaa',line:'#333',panel:'#222',panel2:'#333',good:'#0f0',info:'#8bf',warning:'#fb8'})},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/translator':{formatLocalizedNumber:(_l,n)=>String(n)},'../i18n/world-boss-battle':{worldBossBattleText:text},
 '../i18n/world-boss-event':{worldBossEventText:text},'../i18n/world-boss-live':{worldBossLiveText:text,worldBossRegionName:(_l,n)=>n},
 '../i18n/world-boss-names':{worldBossBonusText:text,worldBossGearName:(_l,_id,n)=>n,worldBossShopName:(_l,n)=>n},
 '../core/world-boss-presentation':{WORLD_BOSS_PRESENTATION:{hollowroot:{name:'Hollowroot',region:'Asterfall',motif:'THE ROOTBOUND ANCIENT'}}},
 '../core/world-boss-season-preview-v108':{worldBossPreviewCampBonusesV108:()=>[]},'../core/world-boss-live':core,
 '../online/world-boss':{WorldBossRequestError:RequestError},
 '../content/class-icon-colors':{CLASS_ICON_ACCENT:{IRONWARDEN:'#70BDFA',DAWNKEEPER:'#F1DE75'}},
 '../theme/companion-art':{companionArtSource:id=>id},'../content/alchemy':{POTIONS:[{id:'WARD_TONIC',effect:{kind:'preparation',damageReductionFraction:.05}},{id:'VIGOR_TONIC',effect:{kind:'preparation',damageDealtFraction:.05}}]},
 '../components/GameModalSurface':{GameModalSurface:({children})=>React.createElement('Picker',null,children),GameModalHeader:({title})=>React.createElement('Text',null,title)},
 '../theme/class-emblem-assets':{classEmblemIconArtwork:{IRONWARDEN:1,DAWNKEEPER:2}},'../theme/chat-emote-assets':{},'../content/world-sigil-shop-collectibles-v1':{},
 '../theme/profile-border-assets':{},'../theme/profile-background-assets':{},'../theme/dungeon-shop-pet-art':{},
 '../components/ItemArtwork':{ItemArtwork:p=>React.createElement('Image',p)},'../content/items':{itemDef:id=>({id,name:names[id]??id})},
 '../content/skills-v2-preview':{SKILLS_V2_CLASS_NAMES:{IRONWARDEN:'Ironwarden',DAWNKEEPER:'Dawnkeeper'}},'../i18n/starter-item-names':{localizedItemName:(_l,id)=>names[id]??id},
 '../components/WorldSigilIcon':{WorldSigilIcon:()=>null},'../core/item-rarity':{GEAR_RARITIES:[]},'../components/WorldBossBattleStage':{WorldBossBattleStage:()=>null},'../theme/world-boss-art':{worldBossArt:()=>undefined},
};
const {WorldBossScreen}=load('screens/WorldBossScreen.tsx',deps);
const party=[{characterId:'tank',name:'Aldric',classId:'IRONWARDEN',role:'tank',level:25,combatPower:100,companionId:'UNIT_001'},{characterId:'support',name:'Mirelle',classId:'DAWNKEEPER',role:'support',level:25,combatPower:100,companionId:'UNIT_002'}];
const prep={party,personalRoster:party,personalSetupVersion:'wb_personal_v113',tonics:[],personalTonics:[{itemId:'WARD_TONIC',name:'Ward Tonic',quantity:2,bagQuantity:1,bankQuantity:1},{itemId:'VIGOR_TONIC',name:'Vigor Tonic',quantity:1,bagQuantity:0,bankQuantity:1}],personalCompanions:[{id:'UNIT_001',expedition:true,scouting:false},{id:'UNIT_002',expedition:false,scouting:true}],personalLoadouts:[{characterId:'tank',defaultId:'boss-loadout',loadouts:[{id:'boss-loadout',name:'Boss Build'}],companionId:'UNIT_001'},{characterId:'support',defaultId:null,loadouts:[],companionId:'UNIT_002'}],saveRevision:7,supplies:[],campBundles:null,campGoals:null};
const view={eventId:'event',bossId:'hollowroot',startsAtMs:Date.now()-1,endsAtMs:Date.now()+3600000,open:true,phase:'exposed',remainingBps:6600,defeated:false,worldMaxHp:100,remainingHp:66,campLevels:{fortifications:0,fieldProvisions:0,siegecraft:0},attemptsLeft:3,donationsLeft:2,sigilsThisEvent:0,sigilCap:100,impactTotal:0,creditedTotal:0,pendingRequestId:null,attempts:[],chests:[],walletBalance:0,shop:{featured:[],utility:[],archive:[],rotatesInMs:1000},preparation:prep,earlier:[],waitingRewards:0,deliveredRewards:0};
const calls=[];let refresh=0;
const api={overview:async()=>view,attack:async(...args)=>{calls.push(args);return {receipt:{ordinal:1},replay:null,view};}};
const strings=node=>typeof node==='string'?node:Array.isArray(node)?node.map(strings).join(''):node?.props?strings(node.props.children):'';
(async()=>{
 let r;await act(async()=>{r=create(React.createElement(WorldBossScreen,{api,onClose(){},onSaveChanged(){refresh++;}}));});
 const nodes=()=>r.root.findAllByType('Pressable');
 const label=(str)=>nodes().find(n=>n.props.accessibilityLabel?.startsWith(str));
 const button=(str)=>nodes().find(n=>strings(n.props.children)===str);
 const tap=async n=>{assert.ok(n,'expected visible control');assert.equal(!!n.props.disabled,false);await act(async()=>{n.props.onPress();});};
 assert.ok(button('Review attack'));assert.equal(calls.length,0);
 await tap(label('Choose companion: Runebound Sentry'));
 assert.equal(label('Silverbrook Sprite, Already assigned').props.disabled,true);
 assert.ok(label('Runebound Sentry, Mission continues'));
 await tap(label('Runebound Sentry, Mission continues'));
 await tap(label('Choose tonic: No tonic'));
 assert.ok(label('Ward Tonic').props.accessibilityLabel.includes('Bags 1 · Bank 1'));
 await tap(label('Ward Tonic'));
 await tap(label('Choose tonic: No tonic'));
 assert.equal(label('Ward Tonic').props.disabled,false,'second copy may be assigned');
 await tap(label('Ward Tonic'));
 assert.equal(calls.length,0,'selection never spends an attempt');
 await tap(button('Review attack'));assert.equal(calls.length,0,'review never spends');
 await tap(button('Attack Hollowroot'));
 assert.equal(calls.length,1);assert.equal(calls[0][2],null,'no legacy party-wide tonic');
 assert.deepEqual(calls[0][4],{schema:'wb_personal_v113',fighters:[{characterId:'tank',companionId:'UNIT_001',loadoutId:'boss-loadout',tonicItemId:'WARD_TONIC'},{characterId:'support',companionId:'UNIT_002',loadoutId:null,tonicItemId:'WARD_TONIC'}]});
 assert.equal(refresh,1);
 await tap(button('War camp'));assert.ok(button('War camp'));assert.ok(!button('Review attack'),'War Camp does not expose attack as a donation action');
 await tap(button('Rewards'));assert.ok(r.root.findAllByType('Text').some(n=>strings(n.props.children)==='Locked reward'));
 await act(async()=>r.unmount());
 console.log('PASS: real WorldBossScreen two-fighter setup, mission-active unique companions, selected bag/bank stock, review and exact personal request, separate Camp and earned/locked Rewards');
})().catch(error=>{console.error(error);process.exitCode=1;});
