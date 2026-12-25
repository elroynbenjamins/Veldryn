/**
 * Developer-only: the live World Boss screen on recorded answers, for layout review in a browser
 * (EXPO_PUBLIC_VISUAL_QA=1, EXPO_PUBLIC_VISUAL_QA_SCREEN=world-boss). Nothing here reaches a server
 * or a save; the numbers are samples, not balance.
 * Add ?state=solo|spent|ended|defeated|busy|away|earlier|rest|left|error to the address to see that edge state:
 * away = a companion on an old Sanctuary Expedition and loadouts that cannot be used, earlier = an old event still holds chests while one
 * runs, rest = nothing runs, left = nothing runs but chests and an attack are left, waiting = rewards on their way,
 * tester = no attempt limit.
 */
import {WORLD_BOSS_GATHERING_PIECES_V64} from '../content/world-boss-gathering-catalog-review';
import {SUPPORTED_LANGUAGES,type Language} from '../i18n/languages';
import {useMemo} from 'react';
import {View} from 'react-native';
import {GameThemeProvider} from '../theme/ThemeContext';
import {GuildBossGearStrip} from '../components/GuildBossGearStrip';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {WorldBossScreen,type WorldBossScreenApi} from '../screens/WorldBossScreen';
import {WorldBossRequestError} from '../online/world-boss';
import {createWorldBossSeasonPreviewV108,previewWorldSigilShopV108,type WorldBossSeasonFixtureV108} from '../core/world-boss-season-preview-v108';
import type {WorldBossLiveBoard,WorldBossLiveEarlier,WorldBossLiveOverview,WorldBossLiveReceipt,WorldBossLiveReplay,WorldBossLiveView} from '../core/world-boss-live';
import {WORLD_BOSS_SEASON_FIXTURE_V108} from './world-boss-season-fixture-v108';

const FIXTURE=WORLD_BOSS_SEASON_FIXTURE_V108 as unknown as WorldBossSeasonFixtureV108;
const MAX=47_600_000;
/** The recorded fight of the largest party in the fixture, with its event rows turned back into the reply shape. */
function recordedFight():WorldBossLiveReplay{
 const fight=FIXTURE.attempts[FIXTURE.attempts.length-1][0].replay;
 return {bossId:fight.bossId,phase:fight.phase as WorldBossLiveReplay['phase'],tonicItemId:fight.tonicItemId,party:[...fight.party],ledger:[...fight.ledger],
  events:fight.events.map(row=>{
   const [round,type,abilityId,actorId,targetId,amount,absorbed,detail]=row as [number,string,string,string,string,number,number,string];
   return {round,type,abilityId,...(actorId?{actorId}:{}),...(targetId?{targetId}:{}),...(amount?{amount}:{}),...(absorbed?{absorbed}:{}),...(detail?{detail}:{})};
  })};
}
type ReviewState='live'|'solo'|'spent'|'ended'|'defeated'|'rest'|'left'|'earlier'|'away'|'waiting'|'error'|'busy'|'pending'|'tester';
/** ?lang=de|es|nl|it|fr|ru|tr|id|pt shows the screen in that language. */
const reviewLanguage=():Language=>{
 const raw=typeof window==='undefined'?null:new URLSearchParams(window.location?.search??'').get('lang');
 return (SUPPORTED_LANGUAGES as readonly string[]).includes(raw??'')?raw as Language:'en';
};
const reviewParam=(name:string)=>typeof location==='undefined'?null:new URLSearchParams(location?.search??'').get(name);
/** ?gear=rare|epic|… makes the sample chest drop one piece of that rarity. */
function reviewGear(){
 const rarity=reviewParam('gear'),piece=WORLD_BOSS_GATHERING_PIECES_V64[0];if(!rarity)return null;
 return {instanceId:'review-gear',itemId:piece.itemId,name:piece.name,rarity,quality:82,skill:piece.skill,slot:piece.slot,gatheringSpeedBasisPoints:310,
  bonusStats:[{stat:'skill_xp',skill:piece.skill,bonusBasisPoints:140}]};
}
/** ?theme=ivory shows the light theme. */
const reviewTheme=()=>reviewParam('theme')==='ivory'?'ivory' as const:undefined;
function reviewState():ReviewState{
 const raw=typeof location==='undefined'?null:new URLSearchParams(location?.search??'').get('state');
 return (['solo','spent','ended','defeated','rest','left','earlier','away','waiting','error','busy','pending','tester'] as const).find(id=>id===raw)??'live';
}
export function sampleApi():WorldBossScreenApi{
 const state=reviewState(),over=state==='ended'||state==='defeated';
 const fight=recordedFight(),roles=new Map(fight.ledger.map(row=>[row.characterId,row.role]));
 const credited=Math.round(fight.ledger.reduce((sum,row)=>sum+row.bossHpDamage,0));
 let remaining=state==='defeated'?0:31_416_000,balance=155,sigils=5,donations=1;
 const attempts:WorldBossLiveReceipt[]=[];
 const chests:WorldBossLiveOverview['chests'][number][]=[{sourceKey:'donations_goal',kind:'donations_goal',opened:false}];
 const shop=previewWorldSigilShopV108(createWorldBossSeasonPreviewV108(FIXTURE));
 const between=state==='rest'||state==='left';
 const left:WorldBossLiveEarlier[]=state==='left'||state==='earlier'?[{eventId:'OLD',bossId:'frostmarch',endsAtMs:Date.now()-20*86_400_000,pendingRequestId:state==='left'?'wb-attack-review':null,
  chests:[{sourceKey:'old-1',kind:'three_attempts',opened:false},{sourceKey:'old-2',kind:'community_damage_goal',opened:false}]}]:[];
 const leftNow=()=>({earlier:left.filter(row=>row.chests.length||row.pendingRequestId).map(row=>({...row,chests:[...row.chests]})),waitingRewards:state==='waiting'?1:0,deliveredRewards:0});
 const owned=new Set<string>();
 const priced=<T extends {item:{itemId:string;price:number};state:string}>(o:T):T=>o.state!=='available'&&o.state!=='insufficient_sigils'?o:{...o,state:owned.has(o.item.itemId)?'owned':balance<o.item.price?'insufficient_sigils':'available'};
 const view=():WorldBossLiveView=>between?{eventId:null,walletBalance:balance,...leftNow()}:overview();
 const overview=():WorldBossLiveOverview=>({...leftNow(),
  eventId:'REVIEW',bossId:'hollowroot',startsAtMs:Date.now()-86_400_000,endsAtMs:Date.now()+(over?-3_600_000:41*3_600_000),open:!over,
  phase:remaining>MAX*.7?'armored':remaining>MAX*.3?'exposed':'enraged',remainingBps:Math.round(remaining*10_000/MAX),defeated:state==='defeated',worldMaxHp:MAX,remainingHp:remaining,
  campLevels:{fortifications:1,fieldProvisions:0,siegecraft:0},attemptsLeft:state==='tester'?1:state==='spent'||over?0:3-attempts.length,attemptsUsed:attempts.length,unlimitedAttempts:state==='tester',donationsLeft:2-donations,
  sigilsThisEvent:sigils,sigilCap:100,impactTotal:attempts.reduce((sum,a)=>sum+a.impact,0),creditedTotal:attempts.reduce((sum,a)=>sum+a.creditedDamage,0),pendingRequestId:state==='pending'&&!attempts.length?'wb-attack-review':null,
  attempts:[...attempts],chests:chests.map(c=>({...c})),walletBalance:balance,shop:{...shop,balance,featured:shop.featured.map(priced),utility:shop.utility.map(priced)},
  preparation:{saveRevision:1,
   party:fight.party.slice(0,state==='solo'?1:3).map((p,i)=>({characterId:p.characterId,name:p.name,classId:p.classId,role:(roles.get(p.characterId)??'damage') as 'tank'|'damage'|'support',
    level:p.level,combatPower:3_600+i*240,companionId:state==='away'&&i===0?null:p.companionId,build:i===0&&state!=='away'?'Boss build':null,companionAway:state==='away'&&i===0?'UNIT_001':null,
    buildProblem:state==='away'?(['incomplete','unusable','missing'] as const)[i]:null,busy:state==='busy'&&i===1})),
   tonics:[{itemId:'GREATER_VIGOR_TONIC',name:'Greater Vigor Tonic',quantity:3},{itemId:'VIGOR_TONIC',name:'Vigor Tonic',quantity:7}],
   supplies:[
    {track:'fortifications',materials:[{itemId:'IRONWOOD_LOG',name:'Ironwood Log',quantity:20,held:64},{itemId:'WOLF_PELT',name:'Wolf Pelt',quantity:10,held:6}],affordable:false},
    {track:'fieldProvisions',materials:[{itemId:'MOSS_FIBER',name:'Moss Fiber',quantity:30,held:212},{itemId:'GREENWOOD_LOG',name:'Greenwood Log',quantity:30,held:140}],affordable:true},
    {track:'siegecraft',materials:[{itemId:'DUNEWOOD',name:'Dunewood',quantity:15,held:15},{itemId:'SUNSCALE',name:'Sunscale',quantity:8,held:31}],affordable:true}],
   campBundles:{fortifications:27,fieldProvisions:14,siegecraft:9},campGoals:{tier1At:25,tier2At:60}},
 });
 const board=(id:'damage'|'season'):WorldBossLiveBoard=>{
  const scale=id==='season'?2.6:1,mine=attempts.reduce((sum,a)=>sum+a.creditedDamage,0)*scale;
  const names=['Thorne','Mirelle','Ostrava','Quillon','Brannoch','Isolde','Halden','Wren'];
  const rows=names.map((displayName,i)=>({displayName,creditedDamage:Math.round((1_910_000-i*61_337)*scale),isViewer:false,
    guildTag:i===0?'ARC':i===1?'SUN':undefined,
    nameStyle:i===0?{mode:'gradient' as const,gradientColors:['#55E6D1','#58A6FF','#A978FF'],animation:'flow' as const}:i===1?{mode:'solid' as const,solidColor:'#FF7FA8',animation:'none' as const}:undefined}));
  if(mine>0)rows.push({displayName:'Aldric',creditedDamage:Math.round(mine),isViewer:true,guildTag:'OAK',nameStyle:{mode:'solid',solidColor:'#61C7FF',animation:'none'}});
  const ranked=rows.sort((a,b)=>b.creditedDamage-a.creditedDamage).map((row,i)=>({...row,rank:i+1}));
  const viewer=ranked.find(row=>row.isViewer)??null;
  return {schema:'wb_public_ranks_v114',board:id,totalRanked:ranked.length,top:ranked,viewer,aroundViewer:[],viewerTopPercent:viewer?Math.ceil(viewer.rank*100/ranked.length):null};
 };
 return {
  overview:async()=>{
   if(state==='error')throw new WorldBossRequestError('network',0);
   return view();
  },
  rankings:async(_event,id)=>board(id),
  replay:async()=>fight,
  attack:async event=>{
   if(event==='OLD'){
    left[0].pendingRequestId=null;
    return {receipt:{ordinal:2,creditedDamage:credited} as unknown as WorldBossLiveReceipt,repeated:false,replay:null,view:view()};
   }
   const ordinal=attempts.length+1,before=remaining;
   remaining-=credited;sigils+=30;balance+=30;
   const earned:WorldBossLiveOverview['chests'][number][]=[{sourceKey:'damage:'+ordinal,kind:'personal_damage',opened:false},
    ...(ordinal===3?[{sourceKey:'three_attempts',kind:'three_attempts' as const,opened:false}]:[])];
   chests.push(...earned);
   const receipt={ordinal,phaseBefore:'armored',phaseAfter:'armored',creditedDamage:credited,worldHpDamage:credited,worldHpBefore:before,worldHpAfter:remaining,
    residualEcho:false,killingBlow:false,impact:1.04,impactTotal:1.04*ordinal,survived:true,victory:true,sigilsEarned:[{key:'attempt:'+ordinal,sigils:30,atMs:Date.now()}],
    sigilsTotal:sigils,chestsEarned:earned.map(c=>({...c,earnedAtMs:Date.now()})),damageRolls:[],attemptsLeft:3-ordinal} as unknown as WorldBossLiveReceipt;
   attempts.push(receipt);
   return {receipt,repeated:false,replay:fight,view:view()};
  },
  donate:async()=>{donations++;sigils+=5;balance+=5;return {campLevels:overview().campLevels,donations,view:view()};},
  openChests:async(event,sourceKeys)=>{
   const receipts=sourceKeys.map(sourceKey=>{
    const chest=(event==='OLD'?left[0].chests:chests).find(c=>c.sourceKey===sourceKey)!;chest.opened=true;
    return {sourceKey,kind:chest.kind,gear:reviewGear(),
     resources:[{itemId:'gold',name:'Gold',quantity:1500},{itemId:'companion_essence',name:'Companion Essence',quantity:60},{itemId:'gem_dust',name:'Gem Dust',quantity:12},{itemId:'IRONWOOD_LOG',name:'Ironwood Log',quantity:24}]};
   });
   if(event==='OLD')left[0].chests=left[0].chests.filter(chest=>!chest.opened);
   return {receipts,delivered:true,view:view()};
  },
  buy:async(_event,_requestId,itemId)=>{
   const item=[...shop.featured,...shop.utility].find(o=>o.item.itemId===itemId)!.item;balance-=item.price;
   if(item.shelf==='featured')owned.add(itemId);
   return {balance,repeated:false,delivered:true,view:view(),receipt:{grant:{kind:'collectible',name:item.name,quantity:1}}} as unknown as Awaited<ReturnType<WorldBossScreenApi['buy']>>;
  },
 };
}

/** ?strip=guild shows the Guild boss gear line in its three states, for review without a guild. */
function GuildGearStripReview(){
 return <GameThemeProvider themeId={reviewTheme()}><GameLanguageProvider language={reviewLanguage()}><View style={{flex:1,alignItems:'center',backgroundColor:'#000'}}>
  <View style={{width:'100%',maxWidth:430,padding:16,gap:12}}>
   <GuildBossGearStrip gear={{percent:113,buildName:'Raid build'}}/>
   <GuildBossGearStrip gear={{percent:100,buildName:null}}/>
   <GuildBossGearStrip gear={{percent:84,buildName:null}}/>
  </View></View></GameLanguageProvider></GameThemeProvider>;
}
export default function WorldBossScreenReview(){
 const api=useMemo(sampleApi,[]);
 if(typeof window!=='undefined'&&new URLSearchParams(window.location?.search??'').get('strip')==='guild')return <GuildGearStripReview/>;
 return <GameThemeProvider themeId={reviewTheme()}><GameLanguageProvider language={reviewLanguage()}><View style={{flex:1,alignItems:'center',backgroundColor:'#000'}}><View style={{flex:1,width:'100%',maxWidth:430}}>
  <WorldBossScreen api={api} onClose={()=>{}} onSaveChanged={()=>{}}/>
 </View></View></GameLanguageProvider></GameThemeProvider>;
}
