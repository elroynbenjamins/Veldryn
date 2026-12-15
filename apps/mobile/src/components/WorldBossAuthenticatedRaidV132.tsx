/** Authenticated raid and collection review panels. Never mount with sample
 * data. A failed replay fetch is not a failed attack; reuse committed receipt. */
import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {worldBossCacheSourceV174,worldBossPortraitSourceV174} from '../theme/world-boss-art-v174';
import {worldBossGatheringArtworkSourceV146} from '../theme/world-boss-gathering-assets-v146';
import {resourceIconSource} from '../theme/resource-assets';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {WorldBossHeroPickerV128} from './WorldBossHeroPickerV128';
import {WorldBossBattleStage,type WorldBossBattleInput} from './WorldBossBattleStage';
import {WorldBossGatheringCollectionPanelV130,type GatheringCollectionViewV130,type GatheringMoveV130} from './WorldBossGatheringCollectionPanelV130';
import type {WorldBossReviewClientV131} from '../online/world-boss-review-client-v131';
import type {RaidViewV132,ChestViewV132} from '../online/world-boss-review-decode-v132';
import type {WorldBossAttemptReceiptV108} from '../../../../backend/src/server/combat/v2/world-boss-season-v108';
type Attack={requestId:string;characterIds:readonly string[]};
export function WorldBossAuthenticatedRaidV132({client,eventId,reduceMotion=false}:{client:WorldBossReviewClientV131;eventId:string;reduceMotion?:boolean}){
 const C=useGameTheme(),language=useGameLanguage();
 const [view,setView]=useState<RaidViewV132|null>(null),[ids,setIds]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[stale,setStale]=useState(true);
 const [replay,setReplay]=useState<{input:WorldBossBattleInput;receipt:WorldBossAttemptReceiptV108}|null>(null),[chest,setChest]=useState<ChestViewV132|null>(null);
 const pending=useRef<Attack|null>(null),committed=useRef<WorldBossAttemptReceiptV108|null>(null),lock=useRef(false),generation=useRef(0);
 const refresh=async(g:number)=>{
  const v=await client.raid(eventId);
  if(g!==generation.current)return null;
  setView(v);setStale(false);
  if(!pending.current&&v.pendingAttack)pending.current=v.pendingAttack;
  setIds(old=>old.filter(id=>v.heroes.some(h=>h.characterId===id&&!h.unavailableReason)));
  return v;
 };
 useEffect(()=>{const g=++generation.current;setView(null);setStale(true);setError('');pending.current=null;committed.current=null;
  void refresh(g).catch(()=>{if(g===generation.current)setError('Raid status unavailable.');});
  return()=>{++generation.current;};},[client,eventId]);
 const run=async(fn:(g:number)=>Promise<void>)=>{
  if(lock.current)return;lock.current=true;const g=generation.current;setBusy(true);setError('');
  try{await fn(g);}catch{if(g===generation.current){setError('Request not confirmed or data unavailable. Refresh or retry the same action.');setStale(true);}}
  finally{lock.current=false;if(g===generation.current)setBusy(false);}
 };
 const play=async(v:RaidViewV132,r:WorldBossAttemptReceiptV108,g:number)=>{
  const input=await client.replay(v,r);if(g!==generation.current)return;
  setReplay({input,receipt:r});committed.current=null;
 };
 const attack=()=>void run(async g=>{
  if(!view)return;
  if(committed.current){await play(view,committed.current,g);return;}
  if(!pending.current&&(!view.canAttack||stale||ids.length<1||ids.length>3))return;
  const cmd=pending.current??{requestId:'raid:'+Date.now()+':'+Math.random().toString(36).slice(2,14),characterIds:[...ids]};
  pending.current=cmd;
  const receipt=await client.attack(view,cmd);if(g!==generation.current)return;
  committed.current=receipt;pending.current=null;setStale(true);
  await play(view,receipt,g);
 });
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} onPress={fn} style={{minHeight:46,justifyContent:'center',alignItems:'center',backgroundColor:C.panel2,borderRadius:8,borderWidth:1,borderColor:C.line,opacity:disabled?.5:1}}><Text style={{color:C.text,fontWeight:'700'}}>{label}</Text></Pressable>;
 return <View style={{gap:10}}>
  {button(busy?'Working…':'Refresh raid',()=>void run(async g=>{await refresh(g);}),busy)}
  {error?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{error}</Text>:null}
  {view?<><Text style={{color:C.text,fontSize:18,fontWeight:'800'}}>Shared boss HP</Text><Text style={{color:C.accent,fontWeight:'700'}}>{view.worldRemainingHp.toLocaleString()} / {view.worldMaxHp.toLocaleString()} · {view.phase}</Text>
   <View style={{height:8,backgroundColor:C.panel2,borderRadius:4,overflow:'hidden'}}><View style={{height:8,backgroundColor:C.warning,width:`${100*view.worldRemainingHp/view.worldMaxHp}%`}}/></View>
   <Text style={{color:C.muted}}>Attempts remaining: {view.attemptsLeft} / 3</Text>
   <WorldBossHeroPickerV128 heroes={view.heroes} selected={pending.current?.characterIds??ids} onChange={setIds} disabled={busy||!!pending.current||!!committed.current||stale}/>
   {button(committed.current?'Play committed replay':pending.current?'Resume pending attempt':'Attack · use one attempt',attack,busy||(!pending.current&&!committed.current&&(stale||!view.canAttack||!ids.length)))}
   <Text style={{color:C.text,fontSize:16,fontWeight:'800'}}>Previous attempts</Text>
   {view.attempts.map(r=><View key={r.ordinal} style={{backgroundColor:C.panel2,padding:10,borderRadius:8,gap:6}}><Text style={{color:C.text}}>Attempt {r.ordinal} · {r.creditedDamage.toLocaleString()} damage · {r.impact.toFixed(2)} Impact</Text>{button('Watch replay',()=>void run(g=>play(view,r,g)),busy||!!pending.current||!!committed.current)}</View>)}
   <Text style={{color:C.text,fontSize:16,fontWeight:'800'}}>World Boss chests</Text>
   {view.chests.map(c=><View key={c.sourceKey} style={{backgroundColor:C.panel2,padding:10,borderRadius:8,gap:6}}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><Image source={worldBossCacheSourceV174(view.bossId)} resizeMode="contain" style={{width:48,height:48}} accessible={false}/><Text style={{color:C.text,flex:1}}>{c.kind==='shop_equipment'?'Purchased equipment chest':c.kind.replace(/_/g,' ')} · {c.opened?'Opened':'Ready'}</Text></View>{button(c.opened?'View receipt':'Open chest',()=>void run(async g=>{const result=await client.chest(view.eventId,c.sourceKey);if(g===generation.current){setChest(result);await refresh(g);}}),busy||stale||!!pending.current||!!committed.current)}</View>)}
   {chest?<View style={{backgroundColor:C.panel2,borderRadius:8,padding:10,gap:5}}><Text style={{color:C.text,fontWeight:'800'}}>Chest receipt</Text>{chest.resources.map((r,i)=>{const icon=resourceIconSource(r.itemId);return <View key={i} style={{flexDirection:'row',alignItems:'center',gap:8}}>{icon?<Image source={icon} resizeMode="contain" style={{width:28,height:28}} accessible={false}/>:null}<Text style={{color:C.text,flex:1}}>{r.name}</Text><Text style={{color:C.text,fontWeight:'700'}}>× {r.quantity.toLocaleString()}</Text></View>;})}{chest.gearName?<View style={{flexDirection:'row',alignItems:'center',gap:8}}>{chest.gearItemId&&worldBossGatheringArtworkSourceV146(chest.gearItemId)?<Image source={worldBossGatheringArtworkSourceV146(chest.gearItemId)} resizeMode="contain" style={{width:48,height:48}} accessible={false}/>:null}<Text style={{color:C.good,flex:1}}>{chest.gearName} · {chest.gearRarity} · Quality {chest.gearQuality}</Text></View>:null}<Text style={{color:C.muted,fontSize:12}}>{chest.resources.length?'Resources are queued for authoritative delivery. This receipt does not confirm delivery to inventory.':'Equipment is added directly to your gathering collection.'}</Text></View>:null}
  </>:null}
  {replay?<WorldBossBattleStage input={replay.input} bossArt={worldBossPortraitSourceV174(replay.input.bossId)} receipt={replay.receipt} language={language} reduceMotion={reduceMotion} onClose={()=>{setReplay(null);void run(async g=>{await refresh(g);});}}/>:null}
 </View>;
}
type Scope=Pick<GatheringMoveV130,'characterId'|'skill'|'slot'>;
export function WorldBossAuthenticatedGatheringV132({client,characters}:{client:WorldBossReviewClientV131;characters:readonly {id:string;name:string}[]}){
 const C=useGameTheme(),[view,setView]=useState<GatheringCollectionViewV130|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0),lock=useRef(false),scopeRef=useRef<Scope|null>(null),viewRef=useRef<GatheringCollectionViewV130|null>(null);
 const load=async(scope:Scope,append=false)=>{
  if(lock.current)return;lock.current=true;const g=++generation.current;scopeRef.current=scope;setBusy(true);setError('');
  const previous=viewRef.current;
  if(!append){viewRef.current=null;setView(null);}
  try{
   const next=await client.collection(scope,append?previous?.nextCursor??null:null);
   if(g!==generation.current)return;
   const result=append&&previous?{...next,copies:[...new Map([...previous.copies,...next.copies].map(c=>[c.instanceId,c])).values()]}:next;
   viewRef.current=result;setView(result);
  }catch{if(g===generation.current){setError('Collection unavailable. Refresh to try again.');if(previous){const stale={...previous,canEquip:false};viewRef.current=stale;setView(stale);}}}
  finally{lock.current=false;if(g===generation.current)setBusy(false);}
 };
 useEffect(()=>{if(characters[0])void load({characterId:characters[0].id,skill:'woodcutting',slot:'helmet'});return()=>{++generation.current;};},[client,characters[0]?.id]);
 const move=async(cmd:GatheringMoveV130)=>{
  if(lock.current)throw Error('world_boss_request_in_progress');
  lock.current=true;const g=generation.current;setBusy(true);setError('');
  try{await client.equip(cmd);
   // A committed move may be replayed safely if refresh fails.
   const next=await client.collection(cmd);
   if(g===generation.current){viewRef.current=next;setView(next);}
  }finally{lock.current=false;if(g===generation.current)setBusy(false);}
 };
 return <View style={{gap:8}}>
  {error?<Text style={{color:C.warning}}>{error}</Text>:null}
  <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{if(scopeRef.current)void load(scopeRef.current);}} style={{padding:12,borderRadius:8,backgroundColor:C.panel2}}><Text style={{color:C.text}}>{busy?'Working…':'Refresh collection'}</Text></Pressable>
  {view?<WorldBossGatheringCollectionPanelV130 view={{...view,canEquip:view.canEquip&&!busy}} characters={characters} onSelect={(characterId,skill,slot)=>void load({characterId,skill,slot})} onMore={()=>{if(view.nextCursor&&scopeRef.current)void load(scopeRef.current,true);}} onMove={move}/>:null}
 </View>;
}
