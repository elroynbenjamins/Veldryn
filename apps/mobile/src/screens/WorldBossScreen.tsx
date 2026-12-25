import {contentText} from '../i18n/content-text';
/**
 * World Boss — the live event screen.
 *
 * Every number shown comes from the server. The whole account fights: every
 * character, each with the companion it has equipped, under at most one tonic
 * chosen here. After any command that changes the save (tonic spent, supplies
 * given, rewards delivered) `onSaveChanged` asks the app to reload it.
 *
 * One action is one request: every command answers with the refreshed screen.
 * The mode is also open between events: the screen then shows the Sigils and
 * whatever is left from earlier events (chests, an unfinished attack).
 *
 * Layout: the boss and its health stay on top, four tabs below it, and the
 * Attack button is pinned to the bottom of the Battle and Rankings tabs.
 * Resources are shown as their icons with a count; names are read out to
 * screen readers instead of being printed.
 */
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ResourceIcon} from '../components/ResourceIcon';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {formatLocalizedNumber,type TranslationParams} from '../i18n/translator';
import {worldBossBattleText} from '../i18n/world-boss-battle';
import {worldBossEventText,type WorldBossEventKey} from '../i18n/world-boss-event';
import {worldBossLiveText,worldBossRegionName,type WorldBossLiveKey} from '../i18n/world-boss-live';
import {worldBossBonusText,worldBossGearName,worldBossShopName} from '../i18n/world-boss-names';
import {WORLD_BOSS_PRESENTATION} from '../core/world-boss-presentation';
import {worldBossPreviewCampBonusesV108} from '../core/world-boss-season-preview-v108';
import {newWorldBossRequestId,WORLD_BOSS_PARTY_DEBOUNCE_MS,WORLD_BOSS_PHASE_MARKS,worldBossAfterFailure,worldBossCompanionName,worldBossLiveBattleInput,worldBossLiveErrorKind,worldBossOrder,
 worldBossPartyChoice,worldBossPartyToggle,worldBossPersonalDraft,worldBossPersonalStock,worldBossPersonalReady,type WorldBossPersonalDraft,type WorldBossPersonalSelection,type WorldBossPersonalSetup,type WorldBossLiveBoard,type WorldBossLiveChestReceipt,type WorldBossLiveEarlier,type WorldBossLiveErrorKind,type WorldBossLiveOverview,
 type WorldBossLiveReceipt,type WorldBossLiveReplay,type WorldBossLiveTrack,type WorldBossLiveView} from '../core/world-boss-live';
import {WorldBossRequestError,worldBossAttack,worldBossBuy,worldBossDonate,worldBossOpenChests,worldBossOverview,worldBossRankings,
 worldBossReplay} from '../online/world-boss';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {companionArtSource} from '../theme/companion-art';
import {POTIONS} from '../content/alchemy';
import {GameModalSurface,GameModalHeader} from '../components/GameModalSurface';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {chatEmoteArtwork} from '../theme/chat-emote-assets';
import {worldSigilShopEmoteId} from '../content/world-sigil-shop-collectibles-v1';
import {profileBorderSourceById} from '../theme/profile-border-assets';
import {profileBackgroundPreviewById} from '../theme/profile-background-assets';
import {dungeonShopPetArtSource,dungeonShopPetMediumArtSource} from '../theme/dungeon-shop-pet-art';
import type {ClassId} from '../core/types';
import {ItemArtwork} from '../components/ItemArtwork';
import {itemDef} from '../content/items';
import {SKILLS_V2_CLASS_NAMES} from '../content/skills-v2-preview';
import {localizedItemName} from '../i18n/starter-item-names';
import {WorldSigilIcon} from '../components/WorldSigilIcon';
import {GEAR_RARITIES,rarityNameColor,type ItemRarity} from '../core/item-rarity';
import {WorldBossBattleStage,type WorldBossBattleInput} from '../components/WorldBossBattleStage';
import {worldBossArt} from '../theme/world-boss-art';

type Section='battle'|'camp'|'chests'|'shop'|'rankings';
type BoardId='damage'|'season';
type ChestKind=WorldBossLiveOverview['chests'][number]['kind'];
type Offer=WorldBossLiveOverview['shop']['featured'][number];
const SECTIONS:readonly {id:Section;label:WorldBossEventKey}[]=[{id:'battle',label:'Battle'},{id:'camp',label:'WAR CAMP'},{id:'chests',label:'Rewards'},{id:'rankings',label:'Rankings'},{id:'shop',label:'Shop'}];
const PHASE={armored:'Armored',exposed:'Exposed',enraged:'Enraged'} as const;
const CHEST={donations_goal:'War Camp Chest',three_attempts:'Warrior Chest',community_damage_goal:'Realm Victory Chest',personal_damage:'Damage Chest'} as const satisfies Record<ChestKind,WorldBossEventKey>;
const CHEST_SOURCE={donations_goal:'Donated while two War Camp tracks reached Tier I',three_attempts:'Used all three attempts',
 community_damage_goal:'The realm brought the boss below 30%',personal_damage:'10% roll for every 0.35 World Impact'} as const satisfies Record<ChestKind,WorldBossEventKey>;
/** The six chest slots of one event, in the order they are shown. */
const CHEST_SLOTS:readonly ChestKind[]=['three_attempts','donations_goal','community_damage_goal','personal_damage','personal_damage','personal_damage'];
const ROLE:Record<string,WorldBossEventKey>={tank:'Tank',damage:'Damage',support:'Support'};
const OFFER:Record<string,WorldBossEventKey>={owned:'Owned',sold_out:'Limit reached',insufficient_sigils:'Not enough Sigils',preview_only:'Returns with its boss',closed:'Closed'};
const CAMP_TRACK={fortifications:'Fortifications',fieldProvisions:'Field Provisions',siegecraft:'Siegecraft'} as const satisfies Record<WorldBossLiveTrack,WorldBossEventKey>;
const CAMP_EFFECT={boss_damage:'the boss deals {percent}% less damage',starting_hp:'your party starts with 5% more HP',
 starting_hp_healing:'your party starts with 5% more HP and heals 5% more',guard:'the Guard breaks 5% faster',
 guard_weak_points:'the Guard breaks 5% faster and weak points take 5% more damage'} as const satisfies Record<string,WorldBossEventKey>;
const ERROR:Record<string,WorldBossEventKey>={no_attempts:'All three attempts are used.',closed:'The event has ended. Chests and the Sigil Shop stay open.',
 released:'That attack could not be completed. Your attempt and tonic were returned.',
 tonic:'That tonic is no longer in your bags or bank.',supplies:'You do not have the War Supplies for this track.',sigils:'Not enough Sigils',
 busy:'The battlefield moved. Try again.',two_characters:'World Bosses are fought by a party. Create a second character to take part.',in_dungeon:'A character is in a dungeon. Finish it first.',offline:'Could not reach the World Boss. Try again.',other:'Unavailable'};
const LIVE_ERROR:Partial<Record<WorldBossLiveErrorKind,WorldBossLiveKey>>={crowded:'Many players are attacking right now. Try again in a moment.',pending:'Your last attack is still open. Finish it first.',
 character:'Create a character first.',save:'Your items could not be changed. Collect finished companion trips and try again.',changed:'Something changed in the meantime. Check the screen and try again.'};
const BUILD_PROBLEM={missing:'{name}: the assigned loadout is gone. Worn gear is used.',unusable:'{name}: the assigned loadout cannot be worn. Worn gear is used.',
 incomplete:'{name}: some items of the loadout are missing. Worn pieces are used there.'} as const satisfies Record<string,WorldBossLiveKey>;
/** Rewards still on their way are looked for again after these waits, then on the next visit. */
const WAITING_RETRY_MS=[6_000,20_000,60_000];
/** How long a ranking that has been read is shown again without asking. */
const BOARD_FRESH_MS=60_000;
const CACHE_PREFIX={hollowroot:'ROOTBOUND',sunscar:'SUNFORGED',frostmarch:'RIMEBOUND'} as const;
/** Characters that fight in one attempt (the server's party limit). */
const PARTY_SLOTS=3;
const title=(text:string)=>text?text[0].toUpperCase()+text.slice(1):text;
/** The game's one rarity palette. An unknown rarity gets no colour rather than a wrong one. */
const RARITY_LABEL={common:'Common',uncommon:'Uncommon',rare:'Rare',epic:'Epic',legendary:'Legendary',mythic:'Mythic'} as const satisfies Record<ItemRarity,WorldBossEventKey>;
const GATHER_SKILL:Readonly<Record<string,WorldBossEventKey>>={woodcutting:'Woodcutting',mining:'Mining',fishing:'Fishing'};
const GATHER_STAT:Readonly<Record<string,WorldBossEventKey>>={gathering_speed:'Gathering speed',gathering_rarity_chance:'Rare find chance',skill_xp:'Skill XP'};
const knownRarity=(value:string|undefined):ItemRarity|null=>GEAR_RARITIES.find(r=>r.id===value)?.id??null;
/** The picture of a Sigil Shop collectible, from the registry of the slot it belongs to. */
function collectibleArt(item:Offer['item']):ImageSourcePropType|undefined{
 if(item.shelf!=='featured')return undefined;
 if(item.slot==='emote')return chatEmoteArtwork(worldSigilShopEmoteId(item.itemId)??'');
 if(item.slot==='border')return profileBorderSourceById.get(item.itemId);
 if(item.slot==='background')return profileBackgroundPreviewById.get(item.itemId)?.source;
 return dungeonShopPetMediumArtSource(item.itemId)??dungeonShopPetArtSource(item.itemId);
}

/** The server commands the screen uses. The app passes none and gets the live ones; a review screen passes recorded answers. */
export interface WorldBossScreenApi{overview:typeof worldBossOverview;attack:typeof worldBossAttack;replay:typeof worldBossReplay;donate:typeof worldBossDonate;
 openChests:typeof worldBossOpenChests;buy:typeof worldBossBuy;rankings:typeof worldBossRankings}
/** Shop grants that are account resources, not items: the icon the rest of the game uses for them. */
const SHOP_RESOURCE_ICON:Record<string,string>={companion_essence:'essence',bondstones:'bondstones',gold:'gold'};
/** Chest contents the server names in its own way: the item the game knows them as. */
const CHEST_ITEM:Record<string,string>={gem_dust:'GEM_DUST',tempering_dust:'TEMPERING_DUST'};
const PARTY_KEY='veldryn.world-boss.party.v1';
const LIVE:WorldBossScreenApi={overview:worldBossOverview,attack:worldBossAttack,replay:worldBossReplay,donate:worldBossDonate,openChests:worldBossOpenChests,buy:worldBossBuy,rankings:worldBossRankings};

export function WorldBossScreen({onClose,onHidden=onClose,onSaveChanged,reduceMotion=false,api=LIVE}:{onClose:()=>void;onHidden?:()=>void;onSaveChanged:()=>void|Promise<unknown>;reduceMotion?:boolean;api?:WorldBossScreenApi}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage();
 const t=useCallback((key:WorldBossEventKey,params?:TranslationParams)=>worldBossEventText(language,key,params),[language]);
 const live=useCallback((key:WorldBossLiveKey,params?:TranslationParams)=>worldBossLiveText(language,key,params),[language]);
 const shopName=(name:string)=>worldBossShopName(language,name);
 const rarityColor=(value:string|undefined,fallback:string)=>{const r=knownRarity(value);return r?rarityNameColor(r,C.dark,fallback):fallback;};
 const rarityName=(value:string|undefined)=>{const r=knownRarity(value);return r?t(RARITY_LABEL[r]):title(value??'');};
 const n=(value:number)=>formatLocalizedNumber(language,Math.round(value));
 const fixed=(value:number,digits=2)=>formatLocalizedNumber(language,value,{minimumFractionDigits:digits,maximumFractionDigits:digits});
 const [view,setView]=useState<WorldBossLiveView|null>(null);
 const overview:WorldBossLiveOverview|null=view&&view.eventId!==null?view:null;
 const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
 const [section,setSection]=useState<Section>('battle');
 const [tonic,setTonic]=useState<string|null>(null);
 const [personalDraft,setPersonalDraft]=useState<WorldBossPersonalDraft>({});
 const [picker,setPicker]=useState<{characterId:string;field:'loadoutId'|'companionId'|'tonicItemId'}|null>(null);
 const [review,setReview]=useState(false);
 // Who fights, for an account with more characters than a party holds; null = the server's default party.
 const pick=useRef<string[]|null>(null);
 // The party as tapped, shown at once; it is sent after the last tap.
 const [draft,setDraft]=useState<readonly string[]|null>(null);
 const draftTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const order=useRef(worldBossOrder());
 const [busy,setBusy]=useState<string|null>(null);
 const [notice,setNotice]=useState<string|null>(null);
 const [replay,setReplay]=useState<WorldBossBattleInput|null>(null);
 const [resultOrdinal,setResultOrdinal]=useState<number|null>(null);
 // The recorded fight of each attempt watched in this visit; the result view reads who did what from it.
 const [recorded,setRecorded]=useState<Record<number,WorldBossLiveReplay>>({});
 const [opened,setOpened]=useState<Record<string,WorldBossLiveChestReceipt>>({});
 const [options,setOptions]=useState<Record<string,string>>({});
 const [board,setBoard]=useState<BoardId>('damage');
 const [boards,setBoards]=useState<Partial<Record<BoardId,WorldBossLiveBoard>>>({});
 // The ranking row whose party is shown.
 const [openRow,setOpenRow]=useState<string|null>(null);
 const boardRead=useRef<Partial<Record<BoardId,{of:string;atMs:number}>>>({});
 const [boardFailed,setBoardFailed]=useState(false);
 const [boardTry,setBoardTry]=useState(0);
 // A command keeps its request ID until the server has answered it, so a lost reply is repeated: nobody attacks, buys or gives twice.
 const pendingIds=useRef<Record<string,string>>({});
 const personalRetry=useRef<{requestId:string;setup:WorldBossPersonalSetup}|null>(null);
 // Set at once on press: two quick taps never start two commands.
 const working=useRef(false);
 // The attempt whose replay is on screen; closing it returns to that attempt's result.
 const watching=useRef<number|null>(null);
 const alive=useRef(true);
 // The app passes new functions on every render; reading them here keeps a render of the app from reloading the screen.
 const app=useRef({onHidden,onSaveChanged});
 app.current={onHidden,onSaveChanged};
 useEffect(()=>()=>{alive.current=false;if(draftTimer.current)clearTimeout(draftTimer.current);},[]);

 /** Shows an answer of the server unless a newer one is on screen already. */
 const show=useCallback((next:WorldBossLiveView,ticket:number,saveChanged=false)=>{
  if(!alive.current)return;
  if(saveChanged||next.deliveredRewards>0)void app.current.onSaveChanged();
  if(!order.current.accept(ticket))return;
  if(next.eventId!==null){
   // A remembered choice that no longer fits the account (a deleted character, a smaller roster) is dropped.
   if(pick.current&&!worldBossPartyChoice(pick.current,next.preparation?.personalRoster??next.preparation?.roster)){pick.current=null;void AsyncStorage.removeItem(PARTY_KEY).catch(()=>{});}
   setTonic(current=>current&&next.preparation?.tonics.some(row=>row.itemId===current)?current:null);
  }
  if(!draftTimer.current)setDraft(null);
  setView(next);setStatus('ready');
 },[]);
 const load=useCallback(async()=>{
  const ticket=order.current.next();
  try{show(await api.overview(pick.current),ticket);}
  catch(error){
   if(!alive.current)return;
   if(worldBossLiveErrorKind(error instanceof WorldBossRequestError?error.code:'network')==='hidden'){app.current.onHidden();return;}
   // A refresh that fails keeps what is already on screen.
   if(!draftTimer.current)setDraft(null);
   setStatus(current=>current==='ready'?'ready':'error');
  }
 },[api,show]);
 // The party chosen last time is read first, so opening the screen is one request.
 useEffect(()=>{void AsyncStorage.getItem(PARTY_KEY).then(raw=>{
  const saved:unknown=raw?JSON.parse(raw):null;
  if(!pick.current&&Array.isArray(saved)&&saved.every(id=>typeof id==='string'))pick.current=saved as string[];
 }).catch(()=>{}).then(()=>{if(alive.current)void load();});},[load]);
 // Rewards on their way are asked for a few times, less often each time.
 const waiting=(view?.waitingRewards??0)>0,waits=useRef(0);
 useEffect(()=>{
  if(!waiting)waits.current=0;
  const delay=waiting?WAITING_RETRY_MS[waits.current]:undefined;
  if(delay===undefined)return;
  const timer=setTimeout(()=>{waits.current++;void load();},delay);
  return()=>clearTimeout(timer);
 },[waiting,view,load]);
 const toggleMember=(characterId:string)=>{
  // The party of a command that is on its way is settled.
  if(working.current)return;
  const current=draft??overview?.preparation?.party.map(member=>member.characterId)??[],next=worldBossPartyToggle(current,characterId);
  if(next===current){setNotice(t('A party needs 2 or 3 characters.'));return;}
  setNotice(null);setDraft(next);
  pick.current=[...next];void AsyncStorage.setItem(PARTY_KEY,JSON.stringify(next)).catch(()=>{});
  if(draftTimer.current)clearTimeout(draftTimer.current);
  draftTimer.current=setTimeout(()=>{draftTimer.current=null;void load();},WORLD_BOSS_PARTY_DEBOUNCE_MS);
 };
 // The result view shows the viewer's rank on the boss board, so that board is also loaded after a fight.
 const wanted:BoardId|null=status!=='ready'?null:section==='rankings'?board:resultOrdinal!==null?'damage':null;
 const eventId=overview?.eventId??null,used=overview?overview.attemptsUsed??overview.attempts.length:0;
 useEffect(()=>{
  if(!wanted||!eventId)return;
  const read=boardRead.current[wanted],of=eventId+':'+used;
  if(read&&read.of===of&&Date.now()-read.atMs<BOARD_FRESH_MS)return;
  let cancelled=false;
  setBoardFailed(false);
  api.rankings(eventId,wanted).then(rows=>{if(cancelled||!alive.current)return;boardRead.current[wanted]={of,atMs:Date.now()};setBoards(current=>({...current,[wanted]:rows}));})
   .catch(()=>{if(!cancelled&&alive.current)setBoardFailed(true);});
  return()=>{cancelled=true;};
 },[wanted,eventId,used,api,boardTry]);

 const run=async(label:string,work:()=>Promise<void>)=>{
  if(working.current)return;
  working.current=true;
  // A command carries the party itself, so a tap that is still waiting needs no request of its own.
  if(draftTimer.current){clearTimeout(draftTimer.current);draftTimer.current=null;}
  setBusy(label);setNotice(null);
  try{await work();}
  catch(error){
   if(!alive.current)return;
   const code=error instanceof WorldBossRequestError?error.code:'network',kind=worldBossLiveErrorKind(code);
   if(kind==='hidden'){app.current.onHidden();return;}
   if(kind!=='no_event')setNotice(LIVE_ERROR[kind]?live(LIVE_ERROR[kind]):t(ERROR[kind]??'Unavailable'));
   // A refusal means the screen is out of date: show it as it now stands.
   if(worldBossAfterFailure(error instanceof WorldBossRequestError?error.status:0,code).reload)await load();
  }finally{working.current=false;if(alive.current)setBusy(null);}
 };
 /** Sends a command under one request ID until the server has answered it; only an unreachable or failing server keeps the ID for the retry. */
 const once=async <T,>(slot:string,kind:'attack'|'donate'|'buy',send:(requestId:string)=>Promise<T>,held?:string|null):Promise<T>=>{
  const requestId=held??(pendingIds.current[slot]??=newWorldBossRequestId(kind));
  try{const result=await send(requestId);delete pendingIds.current[slot];return result;}
  catch(error){
   if(error instanceof WorldBossRequestError&&!worldBossAfterFailure(error.status,error.code).keepId)delete pendingIds.current[slot];
   throw error;
  }
 };
 /** The refreshed screen a command came back with; without one it is read again. */
 const settle=async(next:WorldBossLiveView|null,saveChanged:boolean)=>{
  if(next){show(next,order.current.next(),saveChanged);return;}
  if(saveChanged)void app.current.onSaveChanged();
  await load();
 };
 const play=(ordinal:number,fight:WorldBossLiveReplay|null,receipt:WorldBossLiveReceipt|undefined,worldMaxHp:number)=>{
  if(!alive.current||!fight||!receipt)return;
  setRecorded(current=>({...current,[ordinal]:fight}));
  setResultOrdinal(null);watching.current=ordinal;
  setReplay(worldBossLiveBattleInput(fight,receipt,worldMaxHp,reduceMotion) as WorldBossBattleInput);
 };
 const watch=async(ordinal:number,source:WorldBossLiveOverview)=>
  play(ordinal,recorded[ordinal]??await api.replay(source.eventId,ordinal),source.attempts.find(a=>a.ordinal===ordinal),source.worldMaxHp);
 const attack=(source:WorldBossLiveOverview)=>run('attack',async()=>{
  // A reserved attempt keeps the party and tonic it was reserved with: the server finishes it from its own record.
  const held=source.pendingRequestId,personal=!held&&source.preparation?.personalSetupVersion==='wb_personal_v113'?worldBossPersonalDraft(source.preparation,personalDraft):undefined;
  const spent=held||personal?null:tonic;
  if(personal&&!pendingIds.current.attack&&!worldBossPersonalReady(personal,source.preparation?.personalTonics??[],source.preparation))return;
  const settled=await once('attack','attack',requestId=>{
   if(personal&&personalRetry.current?.requestId!==requestId)personalRetry.current={requestId,setup:personal};
   const frozen=personalRetry.current?.requestId===requestId?personalRetry.current.setup:undefined;
   return api.attack(source.eventId,requestId,spent,pick.current,held?undefined:frozen??personal);
  },held);
  personalRetry.current=null;
  setReview(false);
  await settle(settled.view,true);
  play(settled.receipt.ordinal,settled.replay,settled.receipt,source.worldMaxHp);
 });
 /** An attack left open in an event that is over: the server finishes it and it counts there. */
 const finishEarlier=(event:WorldBossLiveEarlier)=>run('earlier:'+event.eventId,async()=>{
  const settled=await once('earlier:'+event.eventId,'attack',requestId=>api.attack(event.eventId,requestId,null,pick.current),event.pendingRequestId);
  await settle(settled.view,true);
  if(alive.current)setNotice(n(settled.receipt.creditedDamage)+' '+t('damage dealt to {boss}',{boss:contentText(language,WORLD_BOSS_PRESENTATION[event.bossId].name)}));
 });
 const donate=(source:WorldBossLiveOverview,track:WorldBossLiveTrack)=>run('donate:'+track,async()=>{
  const given=await once('donate:'+track,'donate',requestId=>api.donate(source.eventId,requestId,track,pick.current));
  await settle(given.view,true);
 });
 /** Opens chests of one event together; each result is kept so its loot stays on screen. */
 const openChests=(event:string,sourceKeys:readonly string[])=>run(sourceKeys.length>1?'chests:'+event:'chest:'+sourceKeys[0],async()=>{
  const result=await api.openChests(event,sourceKeys,pick.current);
  if(!alive.current)return;
  setOpened(current=>({...current,...Object.fromEntries(result.receipts.map(row=>[row.sourceKey,row]))}));
  if(result.receipts.length<sourceKeys.length)setNotice(live('Something changed in the meantime. Check the screen and try again.'));
  await settle(result.view,!result.view);
 });
 const buy=(source:WorldBossLiveOverview,itemId:string,optionId:string|null)=>run('buy:'+itemId,async()=>{
  const bought=await once('buy:'+itemId+':'+(optionId??''),'buy',requestId=>api.buy(source.eventId,requestId,itemId,optionId,pick.current)),grant=bought.receipt.grant;
  if(!alive.current)return;
  setNotice(t('Bought {quantity} × {name} · {left} Sigils left',{quantity:grant.quantity,name:grant.kind==='item'?itemName(grant.itemId,grant.name):shopName(grant.name),left:bought.balance}));
  await settle(bought.view,!bought.view);
 });

 const button=(label:string,onPress:(()=>void)|undefined,kind:'primary'|'secondary'|'cta'='primary',working=false)=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:!onPress,busy:working}} disabled={!onPress||!!busy} onPress={onPress}
   style={[s.button,kind==='secondary'&&s.buttonSecondary,kind==='cta'&&s.buttonCta,(!onPress||!!busy)&&s.buttonDisabled]}>
   {working?<ActivityIndicator color={kind==='cta'?C.bg:C.text}/>:<Text style={[s.buttonText,kind==='cta'&&s.buttonCtaText]} numberOfLines={1}>{label}</Text>}
  </Pressable>;
 /** A price tag that buys on press: the Sigil icon and the amount. */
 const priceButton=(price:number,label:string,onPress:(()=>void)|undefined,working:boolean)=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!onPress,busy:working}} disabled={!onPress||!!busy} onPress={onPress}
   style={[s.price,onPress?s.priceOn:s.priceOff,!!busy&&s.buttonDisabled]}>
   {working?<ActivityIndicator color={C.bg}/>:<><WorldSigilIcon size={16}/><Text style={[s.priceText,onPress&&s.buttonCtaText]}>{n(price)}</Text></>}
  </Pressable>;
 /** The server names items in English; an item this client knows is shown in the player's language. */
 const itemName=(itemId:string|null|undefined,serverName:string)=>{
  const known=itemId?CHEST_ITEM[itemId]??itemId:null;
  if(!known)return shopName(serverName);
  try{itemDef(known);}catch{return shopName(serverName);}
  return localizedItemName(language,known);
 };
 /** One resource as its icon and a count; the name is spoken, not printed. */
 const resource=(itemId:string|undefined,serverName:string,count:string,short=false,name=itemName(itemId,serverName))=>
  <View key={(itemId??name)+count} style={s.resource} accessible accessibilityLabel={count+' '+name}>
   {itemId?SHOP_RESOURCE_ICON[itemId]?<ResourceIcon resourceId={SHOP_RESOURCE_ICON[itemId]} size={30}/>:<ItemArtwork itemId={CHEST_ITEM[itemId]??itemId} size={30}/>:<Text style={s.small} numberOfLines={1}>{name}</Text>}
   <Text style={[s.resourceCount,short&&s.short]}>{count}</Text>
  </View>;
 const wallet=view?<View style={s.walletPill} accessible accessibilityLabel={t('{count} Sigils',{count:view.walletBalance})}>
  <WorldSigilIcon size={16}/><Text style={s.value}>{n(view.walletBalance)}</Text></View>:null;
 const header=<View style={s.header}>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={onClose} style={s.back}><Text style={s.backText}>‹</Text></Pressable>
  <Text accessibilityRole="header" style={[s.headerTitle,s.flex]} numberOfLines={1}>{t('World Bosses')}</Text>
  {wallet}
 </View>;

 const noticeLine=notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null;
 const waitingLine=waiting?<Text accessibilityLiveRegion="polite" style={s.small}>{live('Your rewards are on their way.')}</Text>:null;
 /** What one opened chest held. */
 const lootPanel=(loot:WorldBossLiveChestReceipt)=><View key={loot.sourceKey} style={s.panel}>
  <Text style={s.value}>{t(CHEST[loot.kind])}</Text>
  <View style={s.resources}>{loot.resources.map(row=>resource(row.itemId,row.name,'× '+n(row.quantity)))}</View>
  {loot.gear?<View style={[s.gear,s.row,{borderLeftColor:rarityColor(loot.gear.rarity,C.line)}]}><ItemArtwork itemId={loot.gear.itemId} size={48}/><View style={s.flex}><Text style={[s.value,{color:rarityColor(loot.gear.rarity,C.text)}]}>{worldBossGearName(language,loot.gear.itemId,loot.gear.name)}</Text>
   <Text style={s.small}><Text style={[s.rarityWord,{color:rarityColor(loot.gear.rarity,C.muted)}]}>{rarityName(loot.gear.rarity)}</Text> · {t('Quality {quality} · +{percent}% gathering speed',{quality:loot.gear.quality,percent:fixed(loot.gear.gatheringSpeedBasisPoints/100,1)})} · {GATHER_SKILL[loot.gear.skill]?t(GATHER_SKILL[loot.gear.skill]):title(loot.gear.skill)}</Text>
   {loot.gear.bonusStats.map(stat=><Text key={stat.stat} style={s.small}>+{fixed(stat.bonusBasisPoints/100,1)}% {GATHER_STAT[stat.stat]?t(GATHER_STAT[stat.stat]):stat.stat.replace(/_/g,' ')}</Text>)}
  </View></View>:<Text style={s.small}>{t('No equipment this time (10% chance per chest).')}</Text>}
 </View>;
 /** Chests and an open attack from events that are over, and the loot taken from them in this visit. */
 const earlier=view?.earlier??[],earlierLoot=Object.values(opened).filter(loot=>!overview?.chests.some(chest=>chest.sourceKey===loot.sourceKey));
 const leftovers=(mainAction:boolean)=>earlier.length||earlierLoot.length?<>
  {earlier.length?<View><Text accessibilityRole="header" style={s.sectionTitle}>{live('From earlier events')}</Text><Text style={s.small}>{live('Chests you earned never expire.')}</Text></View>:null}
  {earlier.map((event,at)=>{
   // One main action on screen: the first thing to collect.
   const main=mainAction&&at===0?'cta' as const:'secondary' as const;
   const cache='WB64_'+CACHE_PREFIX[event.bossId]+'_CACHE',keys=event.chests.map(chest=>chest.sourceKey);
   return <View key={event.eventId} style={s.panel}>
    <View style={s.row}><ItemArtwork itemId={cache} size={40}/><View style={s.flex}><Text style={s.value}>{contentText(language,WORLD_BOSS_PRESENTATION[event.bossId].name)}</Text>
     <Text style={s.small}>{keys.length?event.chests.map(chest=>t(CHEST[chest.kind])).join(', '):live('One attack is not finished yet.')}</Text></View></View>
    {event.pendingRequestId?<>{keys.length?<Text style={s.small}>{live('One attack is not finished yet.')}</Text>:null}{button(t('Finish your attack'),()=>void finishEarlier(event),keys.length?'secondary':main,busy==='earlier:'+event.eventId)}</>:null}
    {keys.length?button(keys.length>1?t('Open {count} chests',{count:keys.length}):t('Open chest'),()=>void openChests(event.eventId,keys),main,busy==='chests:'+event.eventId||busy==='chest:'+keys[0]):null}
   </View>;
  })}
  {earlierLoot.map(lootPanel)}
 </>:null;

 if(status!=='ready'||!overview)return <View style={s.root}>{header}
  {status==='loading'?<ActivityIndicator color={C.accent} style={s.center}/>:null}
  {status==='error'?<View style={s.pad}><Text style={s.body}>{t('Could not reach the World Boss. Try again.')}</Text>{button(t('Try again'),()=>{setStatus('loading');void load();})}</View>:null}
  {status==='ready'?<ScrollView contentContainerStyle={[s.pad,s.scroll]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={[s.emptyState,!earlier.length&&!earlierLoot.length&&s.emptyAlone]}>
    <WorldSigilIcon size={40}/>
    <Text accessibilityRole="header" style={[s.sectionTitle,s.emptyText]}>{t('No World Boss is awake right now.')}</Text>
    <Text style={[s.small,s.emptyText]}>{t('The next boss is announced when its event begins. Your Sigils and collectibles are kept.')}</Text>
   </View>
   {noticeLine}{waitingLine}{leftovers(true)}
  </ScrollView>:null}
 </View>;

 const boss=WORLD_BOSS_PRESENTATION[overview.bossId],prep=overview.preparation,art=worldBossArt(overview.bossId);
 const phaseName=worldBossBattleText(language,PHASE[overview.phase]);
 const camp=worldBossPreviewCampBonusesV108(overview.campLevels);
 const unopened=overview.chests.filter(c=>!c.opened);
 const toCollect=unopened.length+earlier.reduce((sum,event)=>sum+event.chests.length+(event.pendingRequestId?1:0),0);
 const receipt=resultOrdinal===null?null:overview.attempts.find(a=>a.ordinal===resultOrdinal)??null;
 // A World Boss is fought by a party: at least two of the account's own characters.
 const party=prep?.party??[];
 // The chips follow the taps at once; the party cards follow when the server has answered.
 const chosenIds=draft??party.map(member=>member.characterId);
 const partyRoster=prep?.personalRoster??prep?.roster;
 const personal=prep?.personalSetupVersion==='wb_personal_v113',setup=worldBossPersonalDraft(prep,personalDraft);
 const stock=worldBossPersonalStock(setup,prep?.personalTonics??[]);
 const missingBuild=setup.fighters.some(f=>f.loadoutId!==null&&!prep?.personalLoadouts?.find(p=>p.characterId===f.characterId)?.loadouts.some(l=>l.id===f.loadoutId));
 const selectedTonicCount=setup.fighters.filter(f=>f.tonicItemId!==null).length;
 const setupReady=worldBossPersonalReady(setup,prep?.personalTonics??[],prep);
 const needsSecondCharacter=!!prep&&party.length<2;
 // An attempt the server is still holding can always be finished, also after the event ended.
 const pending=!!overview.pendingRequestId||!!pendingIds.current.attack;
 // A party member inside a live dungeon run keeps the party from attacking; the server refuses it too.
 const inDungeon=(overview.preparation?.party??[]).filter(member=>member.busy);
 const canAttack=pending||(overview.open&&overview.attemptsLeft>0&&party.length>=2&&inDungeon.length===0);
 const hoursLeft=Math.max(0,Math.ceil((overview.endsAtMs-Date.now())/3_600_000));
 const cacheId='WB64_'+CACHE_PREFIX[overview.bossId]+'_CACHE';
 const attackLabel=pending?t('Finish your attack'):t('Attack {boss}',{boss:contentText(language,boss.name)});
 const unlimited=overview.unlimitedAttempts===true;
 const pips=unlimited?null:<View style={s.pips} accessible accessibilityLabel={t('Attempt {ordinal} of 3',{ordinal:Math.min(3,used+1)})}>
  {[0,1,2].map(i=><View key={i} style={[s.pip,i<used?s.pipUsed:s.pipLeft]}/>)}</View>;

 // ── After the fight ─────────────────────────────────────────────────────────
 if(receipt&&!replay){
  const fight=recorded[receipt.ordinal],ledger=fight?[...fight.ledger].sort((a,b)=>b.bossHpDamage-a.bossHpDamage):[];
  const top=Math.max(1,...ledger.map(row=>row.bossHpDamage)),sigils=receipt.sigilsEarned.reduce((sum,entry)=>sum+entry.sigils,0);
  const rank=boards.damage?.viewer?boards.damage:null,max=Math.max(1,overview.worldMaxHp);
  return <View style={s.root}>
   <ScrollView contentContainerStyle={s.resultBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={[s.kicker,s.centerText,{color:receipt.victory?C.good:C.bad}]}>{t(receipt.victory?'ATTEMPT {ordinal} · VICTORY':'ATTEMPT {ordinal} · DEFEAT',{ordinal:receipt.ordinal})}{receipt.survived?'':' · '+t('PARTY FELL')}</Text>
    <Text style={s.hugeNumber} accessibilityRole="header">{n(receipt.creditedDamage)}</Text>
    <Text style={[s.small,s.centerText]}>{t('damage dealt to {boss}',{boss:contentText(language,boss.name)})}</Text>
    <View style={s.tiles}>
     <View style={s.tile}><View style={s.inline}><WorldSigilIcon size={18}/><Text style={s.tileValue}>+{n(sigils)}</Text></View>
      <Text style={s.tileLabel}>{overview.sigilsThisEvent} / {overview.sigilCap}</Text></View>
     <View style={s.tile}><Text style={s.tileValue}>{rank?t('Top {percent}%',{percent:rank.viewerTopPercent??100}):'–'}</Text>
      <Text style={s.tileLabel}>{rank?t('Rank {rank} of {total}',{rank:n(rank.viewer!.rank),total:n(rank.totalRanked)}):t('Rankings')}</Text></View>
     <View style={s.tile}><Text style={s.tileValue}>{fixed(receipt.impact)}</Text><Text style={s.tileLabel}>{t('World Impact')}</Text></View>
    </View>
    <View style={s.panel}>
     <View style={s.row}><Text style={[s.value,s.flex]}>{t('World HP')}</Text>
      <Text style={s.small}>{fixed(receipt.worldHpBefore*100/max,1)}% → {fixed(receipt.worldHpAfter*100/max,1)}%</Text></View>
     <View style={s.deltaTrack}><View style={[s.deltaLeft,{flex:receipt.worldHpAfter}]}/><View style={[s.deltaTaken,{flex:Math.max(receipt.worldHpDamage,max/100)}]}/>
      <View style={{flex:Math.max(0,max-receipt.worldHpBefore)}}/></View>
    </View>
    {ledger.length?<View style={s.panel}>
     <Text style={s.sectionTitle}>{t('Who did what')}</Text>
     {ledger.map(row=>{
      const member=fight!.party.find(p=>p.characterId===row.characterId),emblem=member?classEmblemIconArtwork[member.classId as ClassId]:undefined;
      const role=row.role==='tank'?C.info:row.role==='support'?C.good:C.bad;
      const extra=[row.companionAssists?t('{count} assists',{count:row.companionAssists}):null,
       row.effectiveHealing?t('healed {amount}',{amount:n(row.effectiveHealing)}):null,
       row.tankProtection?t('blocked {amount}',{amount:n(row.tankProtection)}):null].filter(Boolean).join(' · ');
      return <View key={row.characterId} style={s.ledgerRow}>
       {emblem?<Image source={emblem} style={s.ledgerEmblem} accessibilityIgnoresInvertColors/>:null}
       <View style={s.flex}>
        <View style={s.row}><Text style={[s.value,s.flex]} numberOfLines={1}>{member?.name??row.characterId}{row.survived?'':' †'}</Text><Text style={s.value}>{n(row.bossHpDamage)}</Text></View>
        <View style={s.thinTrack}><View style={[s.thinFill,{width:`${Math.max(2,row.bossHpDamage*100/top)}%`,backgroundColor:role}]}/></View>
        {extra?<Text style={s.small}>{extra}</Text>:null}
       </View>
      </View>;
     })}
    </View>:null}
    {receipt.chestsEarned.map(chest=><View key={chest.sourceKey} style={s.earned}>
     <ItemArtwork itemId={cacheId} size={44}/>
     <View style={s.flex}><Text style={s.value}>{t(CHEST[chest.kind])}</Text><Text style={s.small}>{t('Chest earned')}</Text></View>
    </View>)}
   </ScrollView>
   <View style={s.footer}>
    {unopened.length?button(unopened.length>1?t('Open {count} chests',{count:unopened.length}):t('Open chest'),()=>{setResultOrdinal(null);setSection('chests');},'cta'):null}
    <View style={s.rowGap}>
     <View style={s.flex}>{button(t('Watch again'),()=>void run('watch',()=>watch(receipt.ordinal,overview)),'secondary',busy==='watch')}</View>
     <View style={s.flex}>{button(canAttack?unlimited?live('Attack again'):t('Attack again · {left} left',{left:overview.attemptsLeft}):t('Back'),()=>{setResultOrdinal(null);setSection('battle');},unopened.length?'secondary':'cta')}</View>
    </View>
   </View>
  </View>;
 }

 const personalTonicEffect=(id:string|null)=>{
  const effect=POTIONS.find(p=>p.id===id)?.effect;
  if(!effect||effect.kind!=='preparation')return '';
  return [effect.damageDealtFraction?'+ '+Math.round(effect.damageDealtFraction*100)+'% '+t('Damage'):'',effect.damageReductionFraction?'− '+Math.round(effect.damageReductionFraction*100)+'% '+live('Damage taken'):'',effect.abilityPowerFraction?'+ '+Math.round(effect.abilityPowerFraction*100)+'% '+live('Ability Power'):''].filter(Boolean).join(' · ');
 };
 const setPersonal=(characterId:string,field:'loadoutId'|'companionId'|'tonicItemId',value:string|null)=>{
  setPersonalDraft(previous=>({...previous,[characterId]:{...previous[characterId],[field]:value}}));setPicker(null);
 };
 const personalCard=(fighter:WorldBossPersonalSelection,readOnly=false)=>{
  const member=party.find(p=>p.characterId===fighter.characterId)!;
  const accent=CLASS_ICON_ACCENT[member.classId as ClassId]??C.accent,emblem=classEmblemIconArtwork[member.classId as ClassId];
  const options=prep?.personalLoadouts?.find(p=>p.characterId===fighter.characterId),loadout=fighter.loadoutId===null?live('Worn gear'):options?.loadouts.find(l=>l.id===fighter.loadoutId)?.name??live('Choose loadout');
  const companion=prep?.personalCompanions?.find(p=>p.id===fighter.companionId),compArt=companionArtSource(fighter.companionId);
  const tonicName=fighter.tonicItemId?itemName(fighter.tonicItemId,fighter.tonicItemId):t('No tonic');
  const cell=(field:'loadoutId'|'companionId'|'tonicItemId',label:string,value:string,artwork?:ImageSourcePropType,detail?:string,tonicId?:string|null)=>
   <Pressable disabled={readOnly||!!busy||pending} accessibilityRole="button" accessibilityLabel={label+': '+value+(detail?', '+detail:'')} onPress={()=>setPicker({characterId:fighter.characterId,field})} style={[s.personalCell,field==='tonicItemId'&&{width:'100%'}]}>
    {artwork?<Image source={artwork} style={s.personalArt} resizeMode="contain"/>:tonicId?<ItemArtwork itemId={tonicId} size={36}/>:null}
    <View style={s.flex}><Text style={s.small}>{label}</Text><Text style={s.value}>{value}</Text>{detail?<Text style={[s.small,{color:accent}]}>{detail}</Text>:null}</View>
    {!readOnly?<Text style={s.value}>›</Text>:null}
   </Pressable>;
  return <View key={fighter.characterId} style={[s.panel,{borderLeftColor:accent,borderLeftWidth:3}]}>
   <View style={s.row}>{emblem?<Image source={emblem} style={s.emblem}/>:null}<View style={s.flex}><Text style={[s.value,{color:accent}]}>{member.name} · {member.classId in SKILLS_V2_CLASS_NAMES?contentText(language,SKILLS_V2_CLASS_NAMES[member.classId as ClassId]):member.classId}</Text>
    <Text style={s.small}>{t(ROLE[member.role])} · {t('Level {level}',{level:member.level})}</Text></View>{member.busy?<Text style={s.warn}>{t('In dungeon')}</Text>:null}</View>
   <View style={s.personalRow}>{cell('loadoutId',live('Choose loadout'),loadout)}{cell('companionId',live('Choose companion'),contentText(language,worldBossCompanionName(fighter.companionId)??undefined)??t('No companion'),compArt,companion?.expedition||companion?.scouting?live('Mission continues'):undefined)}</View>
   {cell('tonicItemId',live('Choose tonic'),tonicName,undefined,personalTonicEffect(fighter.tonicItemId),fighter.tonicItemId)}
  </View>;
 };
 const personalStockPanel=()=> <View style={s.panel}><Text style={s.value}>{live('Tonics selected / owned')}</Text><Text style={s.small}>{live('From selected fighter bags and bank')}</Text>
  <Text style={s.small}>{live('Selected bags first, then bank.')}</Text>
  <View style={s.resources}>{stock.filter(t=>t.selected>0).map(row=><View key={row.itemId} style={s.resource}><ItemArtwork itemId={row.itemId} size={30}/><Text style={[s.value,row.selected>row.quantity&&{color:C.warning}]}>{row.selected}/{row.quantity}</Text></View>)}</View>
  <Text style={s.small}>{live('Each tonic affects only its fighter.')}</Text>
 </View>;
 const pickModal=()=>{
  if(!picker)return null;
  const selected=setup.fighters.find(f=>f.characterId===picker.characterId),member=party.find(p=>p.characterId===picker.characterId);
  if(!selected||!member)return null;
  const field=picker.field,heading=field==='companionId'?live('Choose companion'):field==='loadoutId'?live('Choose loadout'):live('Choose tonic');
  const choice=(value:string|null,label:string,detail?:string,disabled=false,artwork?:ImageSourcePropType,tonicId?:string)=>
   <Pressable key={value??'none'} accessibilityRole="radio" accessibilityLabel={label+(detail?', '+detail:'')} accessibilityState={{checked:selected[field]===value,disabled}} disabled={disabled} onPress={()=>setPersonal(member.characterId,field,value)} style={[s.personalChoice,selected[field]===value&&s.choiceActive,disabled&&s.dim]}>
    {artwork?<Image source={artwork} style={s.personalArt} resizeMode="contain"/>:tonicId?<ItemArtwork itemId={tonicId} size={36}/>:null}
    <View style={s.flex}><Text style={s.value}>{label}</Text>{detail?<Text style={s.small}>{detail}</Text>:null}</View>
   </Pressable>;
  return <GameModalSurface visible onClose={()=>setPicker(null)} presentation="fullscreen" reduceMotion={reduceMotion}>
   <GameModalHeader title={heading} eyebrow={member.name} titleColor={CLASS_ICON_ACCENT[member.classId as ClassId]} onClose={()=>setPicker(null)}/>
   <ScrollView contentContainerStyle={s.pad} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    {field==='loadoutId'?<>{choice(null,live('Worn gear'))}{prep?.personalLoadouts?.find(p=>p.characterId===member.characterId)?.loadouts.map(row=>choice(row.id,row.name))}</>:field==='companionId'?(prep?.personalCompanions??[]).map(row=>{
     const assigned=setup.fighters.some(f=>f.characterId!==member.characterId&&f.companionId===row.id);
     return choice(row.id,contentText(language,worldBossCompanionName(row.id)??row.id)??row.id,assigned?live('Already assigned'):row.expedition||row.scouting?live('Mission continues'):undefined,assigned,companionArtSource(row.id));
    }):<>{choice(null,t('No tonic'))}<Text style={s.small}>{live('From selected fighter bags and bank')}</Text>{worldBossPersonalStock(setup,prep?.personalTonics??[],member.characterId).map(row=>choice(row.itemId,itemName(row.itemId,row.name),personalTonicEffect(row.itemId)+' · '+row.selected+'/'+row.quantity+' '+live('Tonics selected / owned')+' · '+live('Bags {bags} · Bank {bank}',{bags:row.bagQuantity??0,bank:row.bankQuantity??0}),row.quantity<=row.selected,undefined,row.itemId))}</>}
   </ScrollView>
  </GameModalSurface>;
 };
 // ── Battle ──────────────────────────────────────────────────────────────────
 const battle=()=>{
  const power=party.reduce((sum,member)=>sum+member.combatPower,0),alone=party.filter(member=>!member.companionId&&!member.companionAway);
  const chosen=prep?.tonics.find(row=>row.itemId===tonic)??null;
  const has=(kind:ChestKind)=>overview.chests.filter(c=>c.kind===kind).length;
  const goals:{kind:ChestKind;now:number;of:number}[]=[
   {kind:'three_attempts',now:Math.min(3,used),of:3},{kind:'donations_goal',now:2-overview.donationsLeft,of:2},
   {kind:'community_damage_goal',now:has('community_damage_goal'),of:1},{kind:'personal_damage',now:has('personal_damage'),of:3}];
  return <>
   <View style={s.row}><Text style={[s.sectionTitle,s.flex]}>{t('Your party')}</Text><Text style={s.small}>{personal?t('{count} heroes',{count:party.length}):t('Power {power}',{power:n(power)})}</Text></View>
   {personal&&!pending?<>{setup.fighters.map(f=>personalCard(f))}<Text style={s.small}>{live('Activities and companion missions continue.')}</Text>{personalStockPanel()}{!setupReady?<Text style={s.warn}>{missingBuild?live('Something changed in the meantime. Check the screen and try again.'):setup.fighters.some(f=>!f.companionId)?live('Choose a different owned companion for every fighter.'):live('Not enough tonic stock.')}</Text>:null}</>:<View style={[s.lineup,draft?s.updating:null]}>
    {Array.from({length:PARTY_SLOTS},(_,i)=>{
     const member=party[i];
     if(!member)return null;
     const companion=contentText(language,worldBossCompanionName(member.companionId)??undefined),emblem=classEmblemIconArtwork[member.classId as ClassId];
     const role=member.role==='tank'?C.info:member.role==='support'?C.good:C.bad;
     return <View key={member.characterId} style={[s.slot,{borderTopColor:member.busy?C.line:role}]} accessible
      accessibilityLabel={[member.name,t('Level {level}',{level:member.level}),ROLE[member.role]?t(ROLE[member.role]):member.role,companion?t('Companion: {name}',{name:companion}):t('No companion'),member.build?t('Loadout: {name}',{name:member.build}):null,member.busy?t('In dungeon'):null].filter(Boolean).join(', ')}>
      <View style={member.busy?s.dim:null}>{emblem?<Image source={emblem} style={s.emblem} accessibilityIgnoresInvertColors/>:<View style={s.emblem}/>}
       <View style={[s.companionDot,companion?s.companionOn:s.companionOff]}/></View>
      <Text style={[s.slotName,member.busy&&s.slotNameOff]} numberOfLines={1}>{member.name}</Text>
      <Text style={s.slotMeta}>{member.level}</Text>
      {member.busy?<View style={s.slotBusyPill}><Text style={s.slotBusy} numberOfLines={2}>{t('In dungeon')}</Text></View>:member.build?<Text style={s.slotBuild} numberOfLines={1}>{member.build}</Text>:null}
     </View>;
    })}
   </View>}
   {partyRoster&&partyRoster.length>=3&&!pending?<View style={s.pickRow} accessibilityRole="radiogroup" accessibilityLabel={t('Choose who fights')}>
    <Text style={s.small}>{t('Choose who fights')}</Text>
    <View style={s.pickChips}>{partyRoster.map(row=>{
     const on=chosenIds.includes(row.characterId),emblem=classEmblemIconArtwork[row.classId as ClassId];
     return <Pressable key={row.characterId} accessibilityRole="checkbox" accessibilityState={{checked:on,disabled:!!busy}} disabled={!!busy}
      accessibilityLabel={row.name+', '+t('Level {level}',{level:row.level})} onPress={()=>toggleMember(row.characterId)} style={[s.pickChip,on&&s.choiceActive]}>
      {emblem?<Image source={emblem} style={s.pickEmblem} accessibilityIgnoresInvertColors/>:null}
      <Text style={[s.pickName,!on&&s.pickOff]} numberOfLines={1}>{row.name}</Text><Text style={s.slotMeta}>{row.level}</Text>
     </Pressable>;})}</View>
   </View>:null}
   {!personal&&party.map(member=>member.companionAway?<Text key={'away:'+member.characterId} style={s.warn}>{live('{name} is on a trip and will not fight.',{name:contentText(language,worldBossCompanionName(member.companionAway)??undefined)||t('No companion')})}</Text>:null)}
   {!personal&&party.map(member=>member.buildProblem?<Text key={'build:'+member.characterId} style={s.warn}>{live(BUILD_PROBLEM[member.buildProblem],{name:member.name})}</Text>:null)}
   {!personal&&alone.length?<Text style={s.warn}>{t('{name} has no companion.',{name:alone.map(member=>member.name).join(', ')})}</Text>:null}

   {!personal&&canAttack&&!pending?<View style={s.panel}>
    <View style={s.row}><Text style={[s.value,s.flex]} numberOfLines={1}>{chosen?itemName(chosen.itemId,chosen.name):t('No tonic')}</Text>
     <Text style={s.small}>{chosen?'× '+n(chosen.quantity):''}</Text></View>
    <View style={s.tonics} accessibilityRole="radiogroup">
     <Pressable accessibilityRole="radio" accessibilityLabel={t('No tonic')} accessibilityState={{selected:tonic===null}} onPress={()=>setTonic(null)} style={[s.tonic,tonic===null&&s.choiceActive]}><Text style={s.muted}>–</Text></Pressable>
     {(prep?.tonics??[]).map(row=><Pressable key={row.itemId} accessibilityRole="radio" accessibilityLabel={itemName(row.itemId,row.name)+' × '+row.quantity} accessibilityState={{selected:tonic===row.itemId}}
      onPress={()=>setTonic(row.itemId)} style={[s.tonic,tonic===row.itemId&&s.choiceActive]}><ItemArtwork itemId={row.itemId} size={32}/></Pressable>)}
    </View>
    <Text style={s.small}>{prep&&prep.tonics.length?t('One tonic is used per attempt and strengthens every character.'):t('No tonics in your bags or bank.')}</Text>
   </View>:null}

   <View style={s.row}><Text style={[s.sectionTitle,s.flex]}>{t('This event')}</Text>
    <View style={s.inline} accessible accessibilityLabel={t('SIGILS THIS EVENT')+' '+overview.sigilsThisEvent+' / '+overview.sigilCap}>
     <WorldSigilIcon size={14}/><Text style={s.small}>{overview.sigilsThisEvent} / {overview.sigilCap}</Text></View></View>
   <View style={s.thinTrack}><View style={[s.thinFill,{width:`${Math.min(100,overview.sigilsThisEvent*100/Math.max(1,overview.sigilCap))}%`}]}/></View>
   <View style={s.goals}>
    {goals.map(goal=>{
     const done=goal.now>=goal.of;
     return <View key={goal.kind} style={[s.goal,done&&s.goalDone]} accessible accessibilityLabel={t(CHEST[goal.kind])+' '+goal.now+' / '+goal.of+'. '+t(CHEST_SOURCE[goal.kind])}>
      <View style={done||goal.now>0?null:s.dim}><ItemArtwork itemId={cacheId} size={34}/></View>
      <Text style={[s.goalCount,done&&{color:C.accent}]}>{goal.now} / {goal.of}</Text>
      <Text style={[s.goalLabel,t(CHEST[goal.kind]).split(/[ -]/).some(word=>word.length>11)&&s.goalLabelLong]} numberOfLines={3}>{t(CHEST[goal.kind])}</Text>
     </View>;
    })}
   </View>

   <Pressable onPress={()=>setSection('camp')} accessibilityRole="button" style={s.panel}><View style={s.row}><Text style={[s.value,s.flex]}>{title(t('WAR CAMP').toLocaleLowerCase())}</Text><Text style={s.small}>{t('{left} left',{left:overview.donationsLeft})} ›</Text></View></Pressable>
   {used?<View style={s.rowGap}>{overview.attempts.slice(-3).map(a=><View key={a.ordinal} style={s.flex}>
    {button(t('Watch attempt {ordinal}',{ordinal:a.ordinal}),()=>void run('watch',()=>watch(a.ordinal,overview)),'secondary')}</View>)}</View>:null}
  </>;
 };

 const warCamp=()=> <>
   <View style={s.panel}>
    <View style={s.row}><Text style={[s.sectionTitle,s.flex]}>{title(t('WAR CAMP').toLocaleLowerCase())}</Text>
     <View style={s.inline}><Text style={s.small}>{t('{left} left',{left:overview.donationsLeft})} · +5</Text><WorldSigilIcon size={14}/></View></View>
    {camp.length?camp.map(bonus=><Text key={bonus.track} style={s.small}>{t('{track} {tier}: {effect}',{track:t(CAMP_TRACK[bonus.track]),tier:bonus.tier===2?'II':'I',
      effect:t(CAMP_EFFECT[bonus.effect],{percent:bonus.percent})})}</Text>):
     <Text style={s.small}>{t('The War Camp has no bonus yet. Donated War Supplies raise it for everyone.')}</Text>}
    {(prep?.supplies??[]).map(bundle=>{
     const given=prep?.campBundles?.[bundle.track]??0,goalsAt=prep?.campGoals,target=goalsAt?(given>=goalsAt.tier1At?goalsAt.tier2At:goalsAt.tier1At):0;
     const can=overview.open&&overview.donationsLeft>0&&bundle.affordable;
     return <View key={bundle.track} style={s.supply}>
      <View style={s.row}><Text style={[s.value,s.flex]}>{t(CAMP_TRACK[bundle.track])}</Text>{target?<Text style={s.small}>{n(given)} / {n(target)}</Text>:null}</View>
      {target?<View style={s.thinTrack}><View style={[s.thinFill,{width:`${Math.min(100,given*100/target)}%`,backgroundColor:C.info}]}/></View>:null}
      <View style={s.row}>
       <View style={[s.resources,s.flex]}>{bundle.materials.map(m=>resource(m.itemId,m.name,n(Math.min(m.held,m.quantity))+' / '+n(m.quantity),m.held<m.quantity))}</View>
       <Pressable accessibilityRole="button" accessibilityLabel={t('Donate')+' · '+t(CAMP_TRACK[bundle.track])} accessibilityState={{disabled:!can,busy:busy==='donate:'+bundle.track}}
        disabled={!can||!!busy} onPress={()=>void donate(overview,bundle.track)} style={[s.donate,can?s.donateOn:s.buttonDisabled]}>
        {busy==='donate:'+bundle.track?<ActivityIndicator color={C.text}/>:<Text style={can?s.value:s.muted}>{t('Donate')}</Text>}
       </Pressable>
      </View>
     </View>;
    })}
   </View>
 </>;

 // ── Rewards: the six chests of this event ───────────────────────────────────
 const chests=()=>{
  const left=[...overview.chests];
  const slots=CHEST_SLOTS.map(kind=>{const at=left.findIndex(c=>c.kind===kind);return {kind,chest:at<0?null:left.splice(at,1)[0]};});
  const looted=overview.chests.filter(c=>opened[c.sourceKey]);
  return <>
   <View style={s.row}><Text style={[s.sectionTitle,s.flex]}>{t('Chests')}</Text><Text style={s.small}>{overview.chests.length} / {CHEST_SLOTS.length}</Text></View>
   <View style={s.chestGrid}>
    {slots.map((slot,i)=>{
     const chest=slot.chest,working=!!chest&&busy==='chest:'+chest.sourceKey;
     return <Pressable key={i} accessibilityRole="button" disabled={!chest||chest.opened||!!busy} onPress={chest?()=>void openChests(overview.eventId,[chest.sourceKey]):undefined}
      accessibilityState={{disabled:!chest||chest.opened}} accessibilityLabel={t(CHEST[slot.kind])+'. '+(chest?t(chest.opened?'Opened':'Open chest'):t(CHEST_SOURCE[slot.kind]))}
      style={[s.chest,chest?(chest.opened?s.chestOpened:s.chestReady):s.chestLocked]}>
      {working?<ActivityIndicator color={C.accent}/>:<View style={chest&&!chest.opened?null:s.dim}><ItemArtwork itemId={cacheId} size={38}/></View>}
      <View style={s.flex}><Text style={s.value}>{t(CHEST[slot.kind])}</Text><Text style={s.small}>{t(CHEST_SOURCE[slot.kind])}</Text><Text style={[s.small,chest&&!chest.opened&&{color:C.accent}]}>{chest?t(chest.opened?'Opened':'Open chest'):live('Locked reward')}</Text></View>
      {chest?.opened?<Text style={s.value}>✓</Text>:null}
     </Pressable>;
    })}
   </View>
   {unopened.length?button(unopened.length>1?t('Open {count} chests',{count:unopened.length}):t('Open chest'),()=>void openChests(overview.eventId,unopened.map(c=>c.sourceKey)),'cta',busy==='chests:'+overview.eventId):null}
   {overview.chests.length===0?<Text style={s.body}>{t('No chest yet. Use your attempts, donate War Supplies and help the realm bring the boss below 30%.')}</Text>:null}
   {looted.map(chest=>lootPanel(opened[chest.sourceKey]))}
   {leftovers(!unopened.length)}
   <Text style={s.small}>{t('Up to six chests per event: three milestone chests and up to three damage chests. Equipment is gathering-only and prefers a slot you do not own yet.')}</Text>
  </>;
 };

 // ── Sigil Shop ──────────────────────────────────────────────────────────────
 const shop=()=>{
  const view=overview.shop,balance=overview.walletBalance;
  const state=(o:Offer)=>OFFER[o.state]?t(OFFER[o.state]):o.state;
  const card=(o:Offer)=>{
   if(o.item.shelf!=='featured')return null;
   const picture=collectibleArt(o.item),owned=o.state==='owned';
   return <View key={o.item.itemId} style={[s.card,owned&&s.cardOwned]}>
    <View style={[s.cardArt,{borderColor:rarityColor(o.item.rarity,C.line)}]}>{picture?<Image source={picture} resizeMode="contain" style={s.cardImage} accessibilityIgnoresInvertColors/>:null}</View>
    <Text style={[s.rarityTag,{color:rarityColor(o.item.rarity,C.muted)}]} numberOfLines={1}>{rarityName(o.item.rarity).toLocaleUpperCase(language)}</Text>
    <Text style={s.cardName} numberOfLines={2}>{shopName(o.item.name)}</Text>
    <Text style={[s.small,o.item.activeBonus?{color:C.good}:null]} numberOfLines={2}>{o.item.activeBonus?worldBossBonusText(language,o.item.activeBonus):t('Cosmetic only')}</Text>
    <View style={s.cardFoot}>{owned?<Text style={[s.value,s.cardOwnedText,{color:C.good}]}>✓ {t('Owned')}</Text>:<>
     {balance<o.item.price?<View style={s.saving} accessible accessibilityLabel={t('{count} more Sigils',{count:o.item.price-balance})}>
      <View style={s.thinTrack}><View style={[s.thinFill,{width:`${Math.min(100,balance*100/o.item.price)}%`}]}/></View>
      <Text style={s.small}>{t('{count} more Sigils',{count:n(o.item.price-balance)})}</Text></View>:null}
     {priceButton(o.item.price,t('Buy · {price} Sigils',{price:o.item.price})+' · '+shopName(o.item.name),o.state==='available'?()=>void buy(overview,o.item.itemId,null):undefined,busy==='buy:'+o.item.itemId)}
     {o.state!=='available'&&o.state!=='insufficient_sigils'?<Text style={s.small}>{state(o)}</Text>:null}
    </>}</View>
   </View>;
  };
  const supply=(o:Offer)=>{
   if(o.item.shelf!=='utility')return null;
   const item=o.item,chosen=options[item.itemId]??item.options[0].optionId;
   const only=item.options.length===1?item.options[0]:null;
   const optionArt=(option:typeof item.options[number],size:number)=>option.itemId?<ItemArtwork itemId={option.itemId} size={size}/>:SHOP_RESOURCE_ICON[option.kind]?<ResourceIcon resourceId={SHOP_RESOURCE_ICON[option.kind]} size={size}/>:null;
   return <View key={item.itemId} style={s.panel}>
    <View style={s.row}>{only?<View style={s.supplyArt}>{optionArt(only,34)}</View>:null}<View style={s.flex}><Text style={s.value}>{shopName(item.name)}</Text>
     <Text style={s.small}>{only?'× '+n(only.quantity)+' · ':''}{o.bought} / {o.limit??0}{o.state==='available'||o.state==='insufficient_sigils'?'':' · '+state(o)}</Text></View>
     {priceButton(item.price,t('Buy · {price} Sigils',{price:item.price})+' · '+shopName(item.name),o.state==='available'?()=>void buy(overview,item.itemId,chosen):undefined,busy==='buy:'+item.itemId)}</View>
    {only?null:<View style={s.supplyChoices} accessibilityRole="radiogroup">
     {item.options.map(option=><Pressable key={option.optionId} accessibilityRole={item.options.length>1?'radio':undefined} accessibilityLabel={option.quantity+' '+itemName(option.itemId,option.name)}
      accessibilityState={{selected:chosen===option.optionId}} disabled={item.options.length<2} onPress={()=>setOptions({...options,[item.itemId]:option.optionId})}
      style={[s.option,s.supplyOption,chosen===option.optionId&&s.choiceActive]}>
      {optionArt(option,30)??<Text style={s.small}>{itemName(option.itemId,option.name)}</Text>}
      <Text style={s.resourceCount}>× {n(option.quantity)}</Text></Pressable>)}
    </View>}
   </View>;
  };
  return <>
   <View style={s.row}><Text style={[s.sectionTitle,s.flex]}>{t('{boss} collection',{boss:contentText(language,boss.name)})}</Text>
    <Text style={s.warn}>{t('Leaves in {days} d',{days:Math.ceil(view.rotatesInMs/86_400_000)})}</Text></View>
   <View style={s.cards}>{view.featured.map(card)}</View>
   <Text style={s.sectionTitle}>{title(t('ALWAYS AVAILABLE').toLocaleLowerCase())}</Text>
   {view.utility.map(supply)}
   <Text style={s.sectionTitle}>{title(t('OTHER COLLECTIONS').toLocaleLowerCase())}</Text>
   <View style={s.archive}>
    {view.archive.map(o=>{
     const picture=collectibleArt(o.item);
     return <View key={o.item.itemId} style={s.archiveItem} accessible accessibilityLabel={shopName(o.item.name)+'. '+(o.state==='owned'?t('Owned'):t('{count} Sigils',{count:o.item.price})+'. '+t('Returns with its boss'))}>
      <View style={[s.archiveArt,{borderColor:rarityColor('rarity' in o.item?o.item.rarity:undefined,C.line)},o.state==='owned'?null:s.dim]}>{picture?<Image source={picture} resizeMode="contain" style={s.cardImage} accessibilityIgnoresInvertColors/>:null}</View>
      <Text style={s.archiveName} numberOfLines={3}>{shopName(o.item.name)}</Text>
      {o.state==='owned'?<Text style={[s.small,{color:C.good}]}>✓</Text>:<View style={s.inline}><WorldSigilIcon size={12}/><Text style={s.small}>{n(o.item.price)}</Text></View>}
     </View>;
    })}
   </View>
   <Text style={s.small}>{t('Sigils are account-wide, never traded or sold. Collectibles are bought once and kept forever; other collections return with their boss.')}</Text>
  </>;
 };

 // ── Rankings: this boss, and the season of three bosses ─────────────────────
 const ranks=boards[board];
 const rankings=()=>{
  // Tapping a row shows the party that account last attacked with: class emblem and level of each character.
  const fighters=(row:WorldBossLiveBoard['top'][number])=><View style={s.rankParty}>{(row.party??[]).map((f,i)=>{
   const emblem=classEmblemIconArtwork[f.classId as ClassId];
   return <View key={i} style={s.rankFighter} accessible accessibilityLabel={(SKILLS_V2_CLASS_NAMES[f.classId as ClassId]??title(f.classId.toLowerCase()))+' '+t('Level {level}',{level:f.level})}>
    {emblem?<Image source={emblem} style={s.rankEmblem} accessibilityIgnoresInvertColors/>:null}
    <Text style={s.small}>{f.level}</Text></View>;})}</View>;
  const line=(r:WorldBossLiveBoard['top'][number])=>{
   const key=board+':'+r.accountId,members=r.party??[],open=openRow===key&&members.length>0;
   return <View key={key}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} disabled={!members.length} onPress={()=>setOpenRow(open?null:key)} style={[s.rankRow,r.isViewer&&s.viewerRow]}>
     <Text style={s.rank}>{r.rank}</Text><Text style={[r.isViewer?s.value:s.body,s.flex]} numberOfLines={1}>{r.displayName}</Text>
     <Text style={s.value}>{n(r.creditedDamage)}</Text>{members.length?<Text style={s.chevron}>{open?'▴':'▾'}</Text>:null}</Pressable>
    {open?fighters(r):null}
   </View>;
  };
  const podium=ranks?ranks.top.filter(r=>r.rank<=3):[],rest=ranks?ranks.top.filter(r=>r.rank>3):[];
  const medal=[C.accent,C.muted,'#C58A5C'],order=[podium[1],podium[0],podium[2]].filter(Boolean),hidden=ranks?ranks.totalRanked-ranks.top.length-ranks.aroundViewer.length:0;
  return <>
   <View style={s.tabs} accessibilityRole="tablist">
    {(['damage','season'] as const).map(id=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:board===id}} onPress={()=>{setBoard(id);setOpenRow(null);}} style={[s.tab,board===id&&s.tabActive]}>
     <Text style={[s.tabText,board===id&&s.tabTextActive]}>{id==='damage'?t('Boss damage'):t('Season damage')}</Text></Pressable>)}
   </View>
   <Text style={s.small}>{board==='damage'?t('Total damage credited across your attempts.'):t('Damage added up over one rotation of the three bosses. It starts again with each rotation.')} {t('Leaderboards are for prestige; they pay no rewards.')}</Text>
   {ranks?<>
    {podium.length?<View style={s.podium}>
     {order.map(r=>{
      const key=board+':'+r.accountId,emblem=classEmblemIconArtwork[(r.party?.[0]?.classId??'') as ClassId],colour=medal[r.rank-1],open=openRow===key;
      return <Pressable key={key} accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={r.rank+'. '+r.displayName+', '+n(r.creditedDamage)}
       disabled={!r.party?.length} onPress={()=>setOpenRow(open?null:key)} style={s.podiumCol}>
       <View style={[s.podiumFace,{borderColor:colour},r.isViewer&&s.viewerRow]}>{emblem?<Image source={emblem} style={s.emblem} accessibilityIgnoresInvertColors/>:null}</View>
       <Text style={s.slotName} numberOfLines={1}>{r.displayName}</Text>
       <Text style={s.small}>{n(r.creditedDamage)}</Text>
       <View style={[s.podiumStep,{height:r.rank===1?84:r.rank===2?60:44}]}><Text style={[s.podiumRank,{color:colour}]}>{r.rank}</Text></View>
      </Pressable>;
     })}
    </View>:null}
    {podium.filter(r=>openRow===board+':'+r.accountId).map(r=><View key={r.accountId} style={s.panel}><Text style={s.value}>{r.displayName}</Text>{fighters(r)}</View>)}
    {rest.length||ranks.aroundViewer.length?<View style={s.list}>
     {rest.map(line)}
     {ranks.aroundViewer.length?<>{hidden>0?<Text style={[s.small,s.centerText]}>{t('{count} more',{count:n(hidden)})}</Text>:null}{ranks.aroundViewer.map(line)}</>:null}
    </View>:null}
    {ranks.viewer?null:<Text style={s.body}>{t('Attack once to enter the rankings.')}</Text>}
   </>:boardFailed?<><Text style={s.body}>{t('Could not reach the World Boss. Try again.')}</Text>{button(t('Try again'),()=>setBoardTry(value=>value+1),'secondary')}</>
    :<ActivityIndicator color={C.accent} style={s.center}/>}
  </>;
 };
 const rankFooter=()=>{
  if(!ranks?.viewer)return canAttack?<View style={s.footer}>{button(attackLabel,()=>setSection('battle'),'cta')}</View>:null;
  const me=ranks.viewer,above=[...ranks.top,...ranks.aroundViewer].find(r=>r.rank===me.rank-1);
  return <View style={[s.footer,s.footerRow]}>
   <View style={s.flex}><Text style={s.value}>{t('Rank {rank} · top {percent}%',{rank:n(me.rank),percent:ranks.viewerTopPercent??100})}</Text>
    {above?<Text style={s.small} numberOfLines={1}>{t('{damage} more damage passes {name}',{damage:n(above.creditedDamage-me.creditedDamage+1),name:above.displayName})}</Text>:null}</View>
   {canAttack?<View>{button(t('Battle'),()=>setSection('battle'),'cta')}</View>:null}
  </View>;
 };

 const percent=overview.remainingBps/100;
 return <View style={s.root}>
  {header}
  <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.hero}>
    {art?<Image source={art.phase[overview.phase]??art.master} resizeMode="contain" style={s.heroArt} accessibilityIgnoresInvertColors/>:null}
    <View style={s.heroText}>
     <Text style={s.kicker} numberOfLines={1} adjustsFontSizeToFit>{t(boss.motif)} · {worldBossRegionName(language,boss.region).toLocaleUpperCase(language)}</Text>
     <Text accessibilityRole="header" style={s.heroName}>{contentText(language,boss.name)}</Text>
     <View style={s.rowGap}>
      <Text style={[s.pill,s.pillAccent]}>{overview.defeated?t('Residual Echo'):phaseName}</Text>
      {overview.open?<Text style={s.pill}>{t('Ends in {hours} h',{hours:hoursLeft})}</Text>:null}
     </View>
    </View>
   </View>
   <View style={s.pad}>
    <View style={s.row}><Text style={s.percent}>{fixed(percent,percent<10?1:0)}%</Text>
     <Text style={[s.small,s.flex]} numberOfLines={1}>{overview.defeated?t('Defeated by the realm'):t('{current} / {max} world HP',{current:n(overview.remainingHp),max:n(overview.worldMaxHp)})}</Text></View>
    <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={t('World Boss health')} accessibilityValue={{min:0,max:100,now:Math.round(percent)}}>
     <View style={[s.fill,{width:`${percent}%`}]}/>
     {([WORLD_BOSS_PHASE_MARKS.exposed,WORLD_BOSS_PHASE_MARKS.enraged] as const).map(at=><View key={at} style={[s.mark,{left:`${at}%`}]}/>)}
    </View>
    <View style={s.marks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
     <Text style={[s.markLabel,{left:`${WORLD_BOSS_PHASE_MARKS.enraged}%`}]}>{worldBossBattleText(language,'Enraged')} {WORLD_BOSS_PHASE_MARKS.enraged}%</Text>
     <Text style={[s.markLabel,{left:`${WORLD_BOSS_PHASE_MARKS.exposed}%`}]}>{worldBossBattleText(language,'Exposed')} {WORLD_BOSS_PHASE_MARKS.exposed}%</Text>
    </View>
    <View style={s.tabs} accessibilityRole="tablist">
     {SECTIONS.map(item=><Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:section===item.id}} onPress={()=>{setSection(item.id);setNotice(null);}}
      style={[s.tab,section===item.id&&s.tabActive]}><Text style={[s.tabText,t(item.label).length>10?s.tabTextLonger:t(item.label).length>9&&s.tabTextLong,section===item.id&&s.tabTextActive]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.8}>{item.id==='camp'?title(t(item.label).toLocaleLowerCase(language)):t(item.label)}</Text>
      {item.id==='chests'&&toCollect?<Text style={[s.badge,s.tabBadge]}>{toCollect}</Text>:null}</Pressable>)}
    </View>
    {noticeLine}{waitingLine}
    {section==='battle'?battle():section==='camp'?warCamp():section==='chests'?chests():section==='shop'?shop():rankings()}
   </View>
  </ScrollView>
  {section==='battle'?<View style={s.footer}>
   <View style={s.row}><Text style={[s.small,s.flex]}>{!overview.open?t('The event has ended. Chests and the Sigil Shop stay open.'):needsSecondCharacter?t('World Bosses are fought by a party. Create a second character to take part.')
    :inDungeon.length&&overview.attemptsLeft>0&&!pending?t('{name} is in a dungeon. Finish it to attack.',{name:inDungeon.map(member=>member.name).join(', ')})
    :unlimited?live('Unlimited test attempts'):overview.attemptsLeft>0?t('Attempt {ordinal} of 3',{ordinal:Math.min(3,used+1)}):t('All three attempts are used.')}</Text>{needsSecondCharacter?null:pips}</View>
   {canAttack?button(personal&&!pending?live('Review attack'):attackLabel,personal&&!pending?(!setupReady||draft?undefined:()=>setReview(true)):()=>void attack(overview),'cta',busy==='attack'):null}
  </View>:null}
  {section==='rankings'?rankFooter():null}
  {personal&&review&&!pending?<View accessibilityViewIsModal style={[StyleSheet.absoluteFill,s.reviewRoot]}>
   <View style={s.pad}><GameModalHeader title={live('Review attack')} eyebrow={contentText(language,boss.name)} onClose={()=>setReview(false)} closeDisabled={!!busy}/></View>
   <ScrollView contentContainerStyle={s.pad} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{noticeLine}{setup.fighters.map(f=>personalCard(f,true))}{personalStockPanel()}<Text style={s.small}>{live('Activities and companion missions continue.')}</Text></ScrollView>
   <View style={s.footer}><Text style={s.value}>{live('One attempt · {count} tonics',{count:selectedTonicCount})}</Text>{button(attackLabel,setupReady&&canAttack?()=>void attack(overview):undefined,'cta',busy==='attack')}{button(t('Back'),()=>setReview(false),'secondary')}</View>
  </View>:null}
  {personal?pickModal():null}
  {replay?<WorldBossBattleStage input={replay} language={language} reduceMotion={reduceMotion} bossArt={art?.master} onClose={()=>{setReplay(null);setResultOrdinal(watching.current??(overview.attempts[overview.attempts.length-1]?.ordinal??null));}}/>:null}
 </View>;
}

const styles=(C:ThemeColors)=>StyleSheet.create({
 root:{flex:1,backgroundColor:C.bg},
 scroll:{paddingBottom:24},
 pad:{paddingHorizontal:16,paddingTop:12,gap:10},
 center:{marginVertical:24},
 centerText:{textAlign:'center'},
 flex:{flex:1},
 row:{flexDirection:'row',alignItems:'center',gap:10,minHeight:22},
 rowGap:{flexDirection:'row',gap:8},
 inline:{flexDirection:'row',alignItems:'center',gap:4},
 header:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:4},
 headerTitle:{color:C.muted,fontSize:13,fontWeight:'700'},
 back:{width:44,height:44,alignItems:'center',justifyContent:'center'},
 backText:{color:C.text,fontSize:26,fontWeight:'800'},
 walletPill:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:C.panel2,borderColor:C.line,borderWidth:1,borderRadius:999,paddingHorizontal:12,paddingVertical:8,marginRight:8},
 hero:{height:200,backgroundColor:C.stage,justifyContent:'flex-end'},
 heroArt:{position:'absolute',left:0,right:0,top:0,width:'100%',height:200},
 heroText:{paddingHorizontal:16,paddingTop:10,paddingBottom:12,gap:4,backgroundColor:'rgba(0,0,0,.5)'},
 heroName:{color:'#FFFFFF',fontSize:30,lineHeight:34,fontWeight:'800'},
 kicker:{color:C.accent,fontSize:11,fontWeight:'800',letterSpacing:1.2},
 pill:{color:'#FFFFFF',fontSize:12,fontWeight:'700',borderWidth:1,borderColor:'rgba(255,255,255,.45)',borderRadius:999,paddingHorizontal:10,paddingVertical:4,overflow:'hidden'},
 pillAccent:{color:C.accent,borderColor:C.accent},
 percent:{color:C.text,fontSize:22,fontWeight:'800',fontVariant:['tabular-nums']},
 track:{height:18,borderRadius:9,backgroundColor:C.stage,borderWidth:1,borderColor:C.line,overflow:'hidden'},
 fill:{height:18,backgroundColor:C.bad},
 mark:{position:'absolute',top:0,width:2,height:18,backgroundColor:C.text},
 marks:{height:16},
 markLabel:{position:'absolute',marginLeft:-62,width:124,textAlign:'center',color:C.muted,fontSize:11,fontWeight:'700'},
 body:{color:C.text,fontSize:14,lineHeight:20},
 small:{color:C.muted,fontSize:12,lineHeight:17},
 short:{color:C.warning},
 warn:{color:C.warning,fontSize:12,lineHeight:17},
 muted:{color:C.disabled,fontSize:14,fontWeight:'700'},
 dim:{opacity:.35},
 value:{color:C.text,fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},
 sectionTitle:{color:C.text,fontSize:15,fontWeight:'800',marginTop:4},
 tabs:{flexDirection:'row',backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:4,marginTop:4},
 tab:{flex:1,minHeight:44,flexDirection:'row',gap:5,alignItems:'center',justifyContent:'center',borderRadius:9,paddingHorizontal:2},
 tabActive:{backgroundColor:C.panelRaised},
 tabText:{color:C.muted,fontSize:12,fontWeight:'700',flexShrink:1},
 tabTextActive:{color:C.text},
 // Pinned to the tab's corner: beside the label it squeezed longer translations ("Beloningen", "Récompenses") into an ellipsis.
 tabBadge:{position:'absolute',top:3,right:3,fontSize:9,lineHeight:14,minWidth:14,height:14,paddingHorizontal:3,textAlign:'center'},
 tabTextLong:{fontSize:11.5},tabTextLonger:{fontSize:10},
 badge:{backgroundColor:C.accent,color:C.bg,fontSize:11,fontWeight:'800',borderRadius:999,paddingHorizontal:6,overflow:'hidden'},
 notice:{color:C.warning,fontSize:13},
 reviewRoot:{backgroundColor:C.bg,zIndex:2},
 personalRow:{flexDirection:'row',gap:6},
 personalCell:{flex:1,minWidth:0,minHeight:48,flexDirection:'row',alignItems:'center',gap:6,padding:7,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel2},
 personalArt:{width:36,height:36},
 personalChoice:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,padding:8,borderRadius:8,borderWidth:1,borderColor:C.lineStrong},
 panel:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:12,gap:8},
 lineup:{flexDirection:'row',gap:8},
 slot:{flex:1,minHeight:96,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderTopWidth:3,borderRadius:10,paddingVertical:8,paddingHorizontal:2,alignItems:'center',gap:4},
 slotEmpty:{borderTopWidth:1,borderStyle:'dashed',backgroundColor:'transparent',justifyContent:'center'},
 slotName:{color:C.text,fontSize:12,fontWeight:'700',maxWidth:'100%'},
 slotMeta:{color:C.muted,fontSize:11,fontVariant:['tabular-nums']},
 slotBusy:{color:C.warning,fontSize:10,fontWeight:'800',textAlign:'center'},
 slotBusyPill:{maxWidth:'100%',borderWidth:1,borderColor:C.warning,borderRadius:6,paddingHorizontal:4,paddingVertical:1},slotNameOff:{color:C.muted},
 slotBuild:{color:C.accent,fontSize:10,fontWeight:'700',maxWidth:'100%'},
 emblem:{width:40,height:40},
 pickRow:{gap:6},pickChips:{flexDirection:'row',flexWrap:'wrap',gap:8},
 pickChip:{flexDirection:'row',alignItems:'center',gap:6,minHeight:44,paddingHorizontal:10,borderRadius:10,borderWidth:1,borderColor:C.line},
 pickEmblem:{width:22,height:22},pickName:{color:C.text,fontSize:13,fontWeight:'700',maxWidth:96},pickOff:{color:C.muted},
 companionDot:{position:'absolute',right:-6,bottom:-4,width:16,height:16,borderRadius:8,borderWidth:2},
 companionOn:{backgroundColor:C.accent,borderColor:C.panel},
 companionOff:{backgroundColor:C.bg,borderColor:C.disabled,borderStyle:'dashed'},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
 tonics:{flexDirection:'row',gap:8},
 tonic:{flex:1,height:48,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1,borderColor:C.line},
 supplyChoices:{flexDirection:'row',gap:8},supplyOption:{flex:1,justifyContent:'center',paddingHorizontal:2},
 supplyArt:{width:44,height:44,borderRadius:10,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 option:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,borderRadius:10,borderWidth:1,borderColor:C.line},
 choiceActive:{backgroundColor:C.selection,borderColor:C.selectionLine},
 thinTrack:{height:6,borderRadius:3,backgroundColor:C.stage,overflow:'hidden'},
 thinFill:{height:6,borderRadius:3,backgroundColor:C.accent},
 goals:{flexDirection:'row',gap:8},
 goal:{flex:1,alignItems:'center',gap:2,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:10,paddingVertical:8},
 goalDone:{borderColor:C.accent,backgroundColor:C.accentSurface},
 goalCount:{color:C.text,fontSize:13,fontWeight:'800',fontVariant:['tabular-nums']},
 goalLabel:{color:C.muted,fontSize:10,lineHeight:13,textAlign:'center',minHeight:26},goalLabelLong:{fontSize:9,letterSpacing:-.2},
 supply:{gap:6,paddingTop:8,borderTopWidth:1,borderTopColor:C.line},
 resources:{flexDirection:'row',flexWrap:'wrap',gap:12},
 resource:{flexDirection:'row',alignItems:'center',gap:5,minHeight:32},
 resourceCount:{color:C.text,fontSize:12,fontWeight:'700',fontVariant:['tabular-nums']},
 donate:{minHeight:44,minWidth:84,paddingHorizontal:12,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1,borderColor:C.line},
 donateOn:{backgroundColor:C.selection,borderColor:C.selectionLine},
 button:{minHeight:48,borderRadius:12,alignItems:'center',justifyContent:'center',paddingHorizontal:14,backgroundColor:C.primaryButton,borderWidth:1,borderColor:C.primaryButtonBorder},
 buttonSecondary:{backgroundColor:'transparent',borderColor:C.lineStrong},
 buttonCta:{minHeight:54,backgroundColor:C.accent,borderColor:C.accent},
 buttonDisabled:{opacity:.5},
 buttonText:{color:C.text,fontSize:14,fontWeight:'800'},
 buttonCtaText:{color:C.bg,fontSize:16,fontWeight:'800'},
 price:{minHeight:44,minWidth:72,flexDirection:'row',gap:5,alignItems:'center',justifyContent:'center',borderRadius:10,paddingHorizontal:12,borderWidth:1},
 priceOn:{backgroundColor:C.accent,borderColor:C.accent},
 priceOff:{backgroundColor:'transparent',borderColor:C.line},
 priceText:{color:C.disabled,fontSize:14,fontWeight:'800',fontVariant:['tabular-nums']},
 footer:{backgroundColor:C.panel,borderTopWidth:1,borderTopColor:C.line,paddingHorizontal:16,paddingTop:10,paddingBottom:14,gap:8},
 footerRow:{flexDirection:'row',alignItems:'center',gap:12},
 pips:{flexDirection:'row',gap:5},
 pip:{width:22,height:6,borderRadius:3},
 pipUsed:{backgroundColor:C.disabled},
 pipLeft:{backgroundColor:C.accent},
 // After the fight
 resultBody:{padding:16,paddingTop:24,gap:12},
 hugeNumber:{color:C.text,fontSize:44,lineHeight:50,fontWeight:'800',textAlign:'center',fontVariant:['tabular-nums']},
 tiles:{flexDirection:'row',gap:8},
 tile:{flex:1,alignItems:'center',gap:2,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:10},
 tileValue:{color:C.text,fontSize:18,fontWeight:'800',fontVariant:['tabular-nums']},
 tileLabel:{color:C.muted,fontSize:11,textAlign:'center'},
 deltaTrack:{flexDirection:'row',height:14,borderRadius:7,backgroundColor:C.stage,overflow:'hidden'},
 deltaLeft:{backgroundColor:C.bad},
 deltaTaken:{backgroundColor:C.text},
 ledgerRow:{flexDirection:'row',alignItems:'center',gap:10},
 ledgerEmblem:{width:32,height:32},
 earned:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:C.accentSurface,borderColor:C.accent,borderWidth:1,borderRadius:12,padding:12},
 // Rewards
 chestGrid:{gap:6},
 chest:{flexDirection:'row',gap:10,minHeight:68,padding:10,alignItems:'center',justifyContent:'center',borderRadius:10},
 chestReady:{borderWidth:2,borderColor:C.accent,backgroundColor:C.accentSurface},
 chestOpened:{borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 chestLocked:{borderWidth:1,borderColor:C.lineStrong,borderStyle:'dashed'},
 chestMark:{position:'absolute',right:4,bottom:2,color:C.good,fontSize:13,fontWeight:'800'},
 gear:{borderLeftWidth:3,borderLeftColor:C.special,paddingLeft:10},
 // Shop
 cards:{flexDirection:'row',flexWrap:'wrap',gap:10},
 card:{width:'48.4%',flexGrow:1,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:8,gap:6},
 cardOwned:{borderColor:C.good},
 rarityTag:{fontSize:10,fontWeight:'800',letterSpacing:.8,marginBottom:-4},rarityWord:{fontWeight:'800'},
 cardArt:{aspectRatio:4/3,borderRadius:8,borderWidth:1,backgroundColor:C.stage,overflow:'hidden',alignItems:'center',justifyContent:'center'},
 cardImage:{width:'100%',height:'100%'},
 cardFoot:{marginTop:'auto',gap:6},cardOwnedText:{textAlign:'center',minHeight:44,textAlignVertical:'center',lineHeight:44},
 cardName:{color:C.text,fontSize:13,lineHeight:17,fontWeight:'700',minHeight:34},
 archive:{flexDirection:'row',flexWrap:'wrap',gap:8},archiveName:{color:C.muted,fontSize:11,lineHeight:14,textAlign:'center',minHeight:28},
 saving:{gap:3},emptyState:{alignItems:'center',gap:8,paddingTop:16,paddingBottom:4},emptyAlone:{paddingTop:120},updating:{opacity:.6},emptyText:{textAlign:'center'},
 archiveItem:{width:'23%',flexGrow:1,alignItems:'center',gap:3},
 archiveArt:{width:'100%',aspectRatio:1,borderRadius:8,borderWidth:1,backgroundColor:C.stage,overflow:'hidden'},
 // Rankings
 podium:{flexDirection:'row',alignItems:'flex-end',gap:8,marginTop:6},
 podiumCol:{flex:1,alignItems:'center',gap:4},
 podiumFace:{width:52,height:52,borderRadius:12,borderWidth:2,backgroundColor:C.panelRaised,alignItems:'center',justifyContent:'center'},
 podiumStep:{alignSelf:'stretch',alignItems:'center',paddingTop:6,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderBottomWidth:0,borderTopLeftRadius:10,borderTopRightRadius:10},
 podiumRank:{fontSize:20,fontWeight:'800'},
 list:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:12,padding:6},
 rank:{color:C.muted,width:34,fontSize:13,fontWeight:'700',fontVariant:['tabular-nums']},
 rankRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:8,borderRadius:10,borderWidth:1,borderColor:'transparent'},
 chevron:{color:C.muted,fontSize:16,width:18,textAlign:'center'},
 rankParty:{flexDirection:'row',flexWrap:'wrap',gap:12,paddingLeft:50,paddingBottom:8},
 rankFighter:{alignItems:'center',gap:2},
 rankEmblem:{width:30,height:30},
 viewerRow:{backgroundColor:C.selection,borderColor:C.selectionLine},
});
