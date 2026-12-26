/** Real WorldBossScreen React render with a controlled live API; no device/backend writes. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=path.join(__dirname,'../src');
const native=Object.fromEntries(['ActivityIndicator','Image','Pressable','ScrollView','Text','View'].map(x=>[x,x]));
let dimensions={width:390,height:844,fontScale:1};native.useWindowDimensions=()=>dimensions;
native.StyleSheet={create:x=>x,absoluteFill:{}};
const load=(file,deps)=>{const mod={exports:{}};new Function('require','exports','module',ts.transpileModule(fs.readFileSync(path.join(src,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(name=>name==='react'||name==='react/jsx-runtime'?require(name):Object.hasOwn(deps,name)?deps[name]:(()=>{throw Error('Unexpected '+name+' from '+file);})(),mod.exports,mod);return mod.exports;};
const companionNames=[{id:'UNIT_001',name:'Runebound Sentry'},{id:'UNIT_002',name:'Silverbrook Sprite'}];
const core=load('core/world-boss-live.ts',{'../../../../backend/src/server/combat/v2/world-boss-season-v108':{WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108:[7000,3000]},'../content/combat-companions':{ALL_COMBAT_COMPANIONS:companionNames}});
const text=(_lang,key,params={})=>String(key).replace(/\{(\w+)\}/g,(_,k)=>String(params[k]??''));
class RequestError extends Error{constructor(code,status){super(code);this.code=code;this.status=status;}}
const names={WARD_TONIC:'Ward Tonic',VIGOR_TONIC:'Vigor Tonic'};
const deps={
 'react-native':native,'@react-native-async-storage/async-storage':{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}},
 '../components/GuildTaggedPlayerName':{GuildTaggedPlayerName:p=>React.createElement('PublicRankName',p)},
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
 '../theme/class-emblem-assets':{classEmblemIconArtwork:{IRONWARDEN:1,DAWNKEEPER:2}},'../theme/chat-emote-assets':{chatEmoteArtwork:()=>1},'../content/world-sigil-shop-collectibles-v1':{worldSigilShopEmoteId:()=> 'rooted'},
 '../theme/profile-border-assets':{profileBorderSourceById:new Map()},'../theme/profile-background-assets':{profileBackgroundPreviewById:new Map()},'../theme/dungeon-shop-pet-art':{dungeonShopPetMediumArtSource:()=>1,dungeonShopPetArtSource:()=>1},
 '../components/ItemArtwork':{ItemArtwork:p=>React.createElement('Image',p)},'../content/items':{itemDef:id=>({id,name:names[id]??id})},
 '../content/skills-v2-preview':{SKILLS_V2_CLASS_NAMES:{IRONWARDEN:'Ironwarden',DAWNKEEPER:'Dawnkeeper'}},'../i18n/starter-item-names':{localizedItemName:(_l,id)=>names[id]??id},
 '../components/WorldSigilIcon':{WorldSigilIcon:()=>null},'../core/item-rarity':{GEAR_RARITIES:[]},'../components/WorldBossBattleStage':{WorldBossBattleStage:()=>null},'../theme/world-boss-art':load('theme/world-boss-art.ts',Object.fromEntries(['hollowroot','sunscar','frostmarch','preparation'].flatMap(dir=>fs.readdirSync(path.join(src,'../assets/world-bosses',dir)).filter(file=>file.endsWith('.webp')).map(file=>{const rel='../../assets/world-bosses/'+dir+'/'+file;return [rel,rel];})))),
};
const {WorldBossScreen}=load('screens/WorldBossScreen.tsx',deps);
const party=[{characterId:'tank',name:'Aldric',classId:'IRONWARDEN',role:'tank',level:25,combatPower:100,companionId:'UNIT_001'},{characterId:'support',name:'Mirelle',classId:'DAWNKEEPER',role:'support',level:25,combatPower:100,companionId:'UNIT_002'}];
const prep={party,personalRoster:party,personalSetupVersion:'wb_personal_v113',tonics:[],personalTonics:[{itemId:'WARD_TONIC',name:'Ward Tonic',quantity:2,bagQuantity:1,bankQuantity:1},{itemId:'VIGOR_TONIC',name:'Vigor Tonic',quantity:1,bagQuantity:0,bankQuantity:1}],personalCompanions:[{id:'UNIT_001',expedition:true,scouting:false},{id:'UNIT_002',expedition:false,scouting:true}],personalLoadouts:[{characterId:'tank',defaultId:'boss-loadout',loadouts:[{id:'boss-loadout',name:'Boss Build'}],companionId:'UNIT_001'},{characterId:'support',defaultId:null,loadouts:[],companionId:'UNIT_002'}],saveRevision:7,supplies:[{track:'fortifications',materials:[{itemId:'WOOD',name:'Wood',quantity:1,held:1}],affordable:true},{track:'fieldProvisions',materials:[{itemId:'FOOD',name:'Food',quantity:2,held:1}],affordable:false},{track:'siegecraft',materials:[{itemId:'ORE',name:'Ore',quantity:1,held:1}],affordable:true}],campBundles:{fortifications:0,fieldProvisions:1,siegecraft:2},campGoals:{tier1At:5,tier2At:10}};
const listed=(itemId,name,slot,price,state)=>({item:{shelf:'featured',itemId,name,slot,price,rarity:'epic',activeBonus:null},state,bought:state==='owned'?1:0,limit:1});
const featured=[listed('WBS_HOLLOWROOT_EMOTE','Rooted','emote',120,'owned'),listed('WBS_HOLLOWROOT_BORDER','Living Roots Border','border',180,'available'),listed('WBS_HOLLOWROOT_BACKGROUND','Heartwood Sanctuary','background',240,'closed'),listed('WBS_HOLLOWROOT_PET','Heartwood Sprout','pet',360,'insufficient_sigils')];
const view={eventId:'event',bossId:'hollowroot',startsAtMs:Date.now()-1,endsAtMs:Date.now()+3600000,open:true,phase:'exposed',remainingBps:6600,defeated:false,worldMaxHp:100,remainingHp:66,campLevels:{fortifications:0,fieldProvisions:0,siegecraft:0},attemptsLeft:3,donationsLeft:2,sigilsThisEvent:0,sigilCap:100,impactTotal:0,creditedTotal:0,pendingRequestId:null,attempts:[],chests:[],walletBalance:260,shop:{featured,utility:[{item:{name:'Legacy utility',shelf:'utility'}}],archive:[{item:{name:'Legacy archive',shelf:'featured'}}],rotatesInMs:1000},preparation:prep,earlier:[],waitingRewards:0,deliveredRewards:0};
const calls=[],buys=[];let refresh=0;
const rankRows=Array.from({length:50},(_,i)=>({rank:i+1,creditedDamage:1000-i,isViewer:false,displayName:'Social '+i,guildTag:i===0?'ABC':undefined,nameStyle:i===0?{mode:'gradient',gradientColors:['#55E6D1','#58A6FF','#A978FF'],animation:'flow'}:undefined}));
const mine={rank:70,creditedDamage:100,isViewer:true,displayName:'My Social',guildTag:'OAK',nameStyle:{mode:'solid',solidColor:'#61C7FF',animation:'none'}};
const rankBoard={schema:'wb_public_ranks_v114',board:'damage',totalRanked:100,viewerTopPercent:70,top:rankRows,viewer:mine,aroundViewer:[{rank:69,creditedDamage:102,isViewer:false,displayName:'Above'},mine]};
const visible=[];
const api={overview:async()=>view,buy:async(...args)=>{buys.push(args);return {receipt:{grant:{kind:'collectible',name:'Living Roots Border',quantity:1}},balance:80,view};},rankings:async(_event,board)=>({...rankBoard,board}),attack:async(...args)=>{calls.push(args);return {receipt:{ordinal:1},replay:null,view};}};
const strings=node=>typeof node==='string'?node:Array.isArray(node)?node.map(strings).join(''):node?.props?strings(node.props.children):'';
(async()=>{
 let r;await act(async()=>{r=create(React.createElement(WorldBossScreen,{api,onClose(){},onSaveChanged(){refresh++;},rankingsChatDock:React.createElement('RankChatDock'),onRankingsVisibilityChange:v=>visible.push(v)}));});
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
 const checkPreparationArt=()=>{
  for(const [name,file,itemId] of [['Fortifications','fortifications','WOOD'],['Field Provisions','field-provisions','FOOD'],['Siegecraft','siegecraft','ORE']]){
   const art=r.root.findAllByType('Image').filter(n=>n.props.source==='../../assets/world-bosses/preparation/'+file+'.webp');
   assert.equal(art.length,1,'one track icon for '+name);assert.equal(art[0].props.accessible,false);assert.equal(art[0].props.resizeMode,'contain');
   const sprite=fs.readFileSync(path.join(src,'../assets/world-bosses/preparation',file+'.webp'));
   assert.equal(sprite.toString('ascii',0,4),'RIFF');assert.equal(sprite.toString('ascii',8,16),'WEBPVP8L');
   assert.equal(sprite[20],0x2f,'lossless WebP header');const bits=sprite.readUInt32LE(21);
   assert.equal((bits&0x3fff)+1,96);assert.equal(((bits>>>14)&0x3fff)+1,96);assert.equal((bits>>>28)&1,1,'alpha channel retained');
   assert.equal(art[0].props.style.width,32);assert.equal(art[0].props.style.flexShrink,0);
   assert.ok(r.root.findAllByType('Image').some(n=>n.props.itemId===itemId),'actual material icon is unchanged');
   assert.equal(!!label('Donate · '+name).props.disabled,name==='Field Provisions');
  }
 };
 checkPreparationArt();
 dimensions={width:320,height:650,fontScale:1.6};
 await act(async()=>r.update(React.createElement(WorldBossScreen,{api,onClose(){},onSaveChanged(){refresh++;},rankingsChatDock:React.createElement('RankChatDock'),onRankingsVisibilityChange:v=>visible.push(v)})));
 checkPreparationArt();dimensions={width:390,height:844,fontScale:1};
 await act(async()=>r.update(React.createElement(WorldBossScreen,{api,onClose(){},onSaveChanged(){refresh++;},rankingsChatDock:React.createElement('RankChatDock'),onRankingsVisibilityChange:v=>visible.push(v)})));

 await tap(button('Rewards'));assert.ok(r.root.findAllByType('Text').some(n=>strings(n.props.children)==='Locked reward'));
 assert.equal(r.root.findAllByType('RankChatDock').length,0);
 await tap(button('Rankings'));assert.equal(r.root.findAllByType('RankChatDock').length,1);assert.equal(visible.at(-1),true);
 const identities=()=>r.root.findAllByType('PublicRankName');
 assert.ok(identities().some(n=>n.props.name==='Social 0'&&n.props.guildTag==='ABC'&&n.props.nameStyle.mode==='gradient'&&n.props.hideBadges));
 assert.ok(identities().some(n=>n.props.name==='My Social'&&n.props.guildTag==='OAK'));
 assert.ok(identities().every(n=>!n.props.accountId));
 assert.equal(identities().filter(n=>n.props.name.startsWith('Social ')).length,3);
 await tap(button('22 more ▾'));assert.equal(identities().filter(n=>n.props.name.startsWith('Social ')).length,25);
 await tap(button('Season damage'));assert.equal(identities().filter(n=>n.props.name.startsWith('Social ')).length,3);
 await tap(button('Shop'));assert.equal(r.root.findAllByType('RankChatDock').length,0);
 assert.ok(r.root.findAllByType('Text').some(n=>strings(n.props.children)==='Rooted'));
 assert.ok(!r.root.findAllByType('Text').some(n=>strings(n.props.children).includes('Legacy utility')||strings(n.props.children).includes('Legacy archive')));
 assert.equal(label('Buy · 240 Sigils').props.disabled,true);assert.equal(label('Buy · 360 Sigils').props.disabled,true);
 const shopRows=()=>r.root.findAllByType('View').filter(n=>n.props.style?.flexDirection==='row'&&n.props.style?.alignItems==='stretch');
 assert.equal(shopRows().length,2,'two equal rows at regular text scale');
 dimensions={width:320,height:650,fontScale:1.6};
 await act(async()=>r.update(React.createElement(WorldBossScreen,{api,onClose(){},onSaveChanged(){refresh++;},rankingsChatDock:React.createElement('RankChatDock'),onRankingsVisibilityChange:v=>visible.push(v)})));
 assert.equal(shopRows().length,4,'one-column reflow on small phones and large text');
 await tap(label('Buy · 180 Sigils'));assert.equal(buys.length,1);assert.equal(buys[0][2],'WBS_HOLLOWROOT_BORDER');assert.equal(buys[0][3],null);
 await tap(button('Battle'));assert.equal(r.root.findAllByType('RankChatDock').length,0);assert.equal(visible.at(-1),false);
 await act(async()=>r.unmount());assert.equal(visible.at(-1),false);
 // Empty and resting states never expose a purchasable collection or hidden legacy shelf.
 let empty;
 await act(async()=>{empty=create(React.createElement(WorldBossScreen,{api:{...api,overview:async()=>({...view,shop:{...view.shop,featured:[]}})},onClose(){},onSaveChanged(){}}));});
 const emptyShop=empty.root.findAllByType('Pressable').find(n=>strings(n.props.children)==='Shop');
 await act(async()=>{emptyShop.props.onPress();});
 assert.ok(empty.root.findAllByType('Text').some(n=>strings(n.props.children)==='Closed'));
 assert.ok(!empty.root.findAllByType('Pressable').some(n=>String(n.props.accessibilityLabel).startsWith('Buy ·')));
 await act(async()=>empty.unmount());
 let resting;
 await act(async()=>{resting=create(React.createElement(WorldBossScreen,{api:{...api,overview:async()=>({eventId:null,walletBalance:260,earlier:[],waitingRewards:0})},onClose(){},onSaveChanged(){},rankingsChatDock:React.createElement('RankChatDock')}));});
 assert.ok(resting.root.findAllByType('Text').some(n=>strings(n.props.children)==='No World Boss is awake right now.'));
 assert.equal(resting.root.findAllByType('RankChatDock').length,0);
 assert.ok(!resting.root.findAllByType('Pressable').some(n=>strings(n.props.children)==='Shop'||String(n.props.accessibilityLabel).startsWith('Buy ·')));
 await act(async()=>resting.unmount());


 const app=fs.readFileSync(path.join(src,'../App.tsx'),'utf8'),policy=fs.readFileSync(path.join(src,'core/feature-hub-routes.ts'),'utf8');
 assert.match(policy,/route==='WorldBoss'/);assert.match(app,/worldBossChatDock=tab==='WorldBoss'&&onlineConfigured&&v2ChatEnabled/);assert.match(app,/chat=\{tab==='WorldBoss'\?undefined:/);assert.match(app,/featureHubChatOverlayAllowed\(tab,worldBossRankingsVisible\)/);assert.equal(require('../../../tools/lib/app-source.cjs').src('core/feature-hub-routes.ts').featureHubChatOverlayAllowed('WorldBoss',false),false);assert.equal(require('../../../tools/lib/app-source.cjs').src('core/feature-hub-routes.ts').featureHubChatOverlayAllowed('WorldBoss',true),true);
 console.log('PASS: real WorldBossScreen two-fighter setup, mission-active unique companions, selected bag/bank stock, review, Camp/Rewards, public ranking names + guild tags, no last party or per-player identity fetch, 25 loaded ranks, collection-only purchases/reflow, ranking-only chat and cleanup');
})().catch(error=>{console.error(error);process.exitCode=1;});
