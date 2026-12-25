import {contentText} from '../../i18n/content-text';
import {reviewGrantAllowsFullSet,type ReviewGrantSnapshot} from '../../core/ultra-luxe-review-integration';
import {ULTRA_LUXE_FULL_SET_DEFINITIONS,verifiedUltraLuxeFullSetPlan,validLuxeEquipReceipt,type LuxeUndoToken} from '../../core/ultra-luxe-full-set-command';
import {usePlayerBadges} from '../../online/PlayerBadgeProvider';
import {luxeFullSetBadge,confirmUltraLuxeFullSetReadback,ultraLuxeFullSetEquipped,ultraLuxeFullSetNamePreset,type FullSetPlan,type VerifiedFullSetNames} from '../../core/ultra-luxe-full-set-name';
import type {OnlineSnapshot} from '../../core/online-game-repository';
import {quickCosmeticSets,quickSetEquipped,quickSetSelection,undoQuickSet} from '../../core/profile-quick-set-equip';
import {savePlayerNameStyle,type PlayerNameStylePreference} from '../../core/player-name-style';
import type {SavePlayerNameStyle} from '../../core/player-name-style-save';
import {ownedUltraLuxeTitleColor} from '../../core/ultra-luxe-titles';
import {profileT,profileText,profileSourceText} from '../../i18n/profile';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {memo,useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../../core/types';
import type {ProfileCustomizationDestination} from '../../core/profile-customization';
import {
 applyWardrobeEquipped,wardrobeEquipped,wardrobeSelection,wardrobeChanges,wardrobeDisplaySections,
 type WardrobeAssets,type WardrobeCategory,type WardrobeEquipped,type WardrobeKind,type WardrobeRow,
} from '../../core/profile-wardrobe';
import {PROFILE_BACKGROUND_PREVIEWS,profileBackgroundPreviewById} from '../../theme/profile-background-assets';
import {profileBorderSourceById} from '../../theme/profile-border-assets';
import {BASE_PROFILE_BACKGROUNDS} from '../../core/profile-cosmetics';
import {petArtSource} from '../../theme/pet-art';
import {useAuthSession} from '../../online/AuthSessionProvider';
import {LuxeEffectThumbnail} from './VerifiedCandidateShowcase';
import {canonicalLuxeEffect,luxeSignatureEffect,wardrobeRowsOnOffer,wornProfileEffect,NEW_ULTRA_LUXE_WARDROBE,ownedNewUltraLuxeQuickSets,newUltraLuxeQuickSelection,newUltraLuxePatchAllowed} from '../../core/ultra-luxe-owned-wardrobe';
import {newLuxeBackground,newLuxeBorder} from '../../theme/ultra-luxe-candidate-art';

import {radii,typography,type ThemeColors} from '../../theme/theme';
import {useGameTheme} from '../../theme/ThemeContext';
import {GameButton} from '../GameButton';
import {GameTextInput} from '../GameTextInput';
import {PlayerBadgeSettings} from '../PlayerBadgeSettings';
import {ProfileFrameOverlay} from '../ProfileFrameOverlay';
import {isOrnatePremiumFrame} from '../../core/profile-frame-layout';
import {ProfileIcon} from '../ProfileIcon';
import {RegionArtwork} from '../RegionArtwork';
import {ProfileUnlockSheet} from './ProfileUnlockSheet';
import {PROFILE_ALL_EFFECTS,profileAnimatedBorderDefinition} from '../../core/profile-effects';
import {cosmeticArtByBorder,cosmeticArtByEffect} from '../../theme/profile-cosmetic-render-art';
import {profileCosmeticRuntimeByEffect} from '../../theme/profile-cosmetic-runtime-v1';
import {wardrobeVisualSections,wardrobeCollectionLabel} from './wardrobe-visual-tiers';
import {ProfileEffectThumbnail} from '../ProfileCosmeticMotion';

/** Image ids/names only; the wardrobe model itself stays free of asset requires. */
export const WARDROBE_ASSETS:WardrobeAssets={
 scenes:[...BASE_PROFILE_BACKGROUNDS.map(row=>({id:row.id,name:row.name})),...PROFILE_BACKGROUND_PREVIEWS.map(row=>({id:row.id,name:row.name}))],
 frames:[...new Set([...profileBorderSourceById.keys(),...PROFILE_ALL_EFFECTS.map(row=>row.borderId)])],
 effects:PROFILE_ALL_EFFECTS.map(row=>({id:row.id,name:row.name})),
};
/** Badges have their own owned-state provider, so they ride beside the wardrobe chips. */
export type ChipKind=WardrobeKind|'badge'|'set';
const COMMIT_DELAY_MS=700;
/** How long a write may take to show up in the saved look before it counts as refused. */
const UNCONFIRMED_WRITE_GRACE_MS=400;
export interface ProfileEquipNotice{name:string;undo:()=>void}
export interface ProfilePreviewChoice{name:string;unlocked:boolean;equipped:boolean;equip:()=>void;cancel:()=>void}
/** Optional port, supplied only after the combined command and fresh self-only name readback are available. */
export interface UltraLuxeFullSetPort{names:VerifiedFullSetNames;apply:(plan:FullSetPlan)=>Promise<OnlineSnapshot>;undo?:(token:LuxeUndoToken)=>Promise<OnlineSnapshot>}
const LUXE_LABELS=['Sakura Enchantment','Stormforged Sovereign'];
const LUXE_ACCENTS=['#F5A6C8','#63CFFF'];

export function ProfileLookPanel({state,chip,categories,verifiedCollections,onChange,onSaveNameStyle,onNavigateSource,onPreviewStateChange,onDirtyChange,onNotice,onPreviewChoice,fullSetPort,fullSetEnabled=false,active=true}:{
 state:GameState;chip:ChipKind;categories:WardrobeCategory[];verifiedCollections?:ReviewGrantSnapshot;onChange:(next:GameState)=>void|Promise<void>;onSaveNameStyle?:SavePlayerNameStyle;onNavigateSource?:(destination:ProfileCustomizationDestination)=>void;
 onPreviewStateChange?:(preview:GameState)=>void;onDirtyChange?:(dirty:boolean)=>void;onNotice?:(notice:ProfileEquipNotice|null)=>void;onPreviewChoice?:(choice:ProfilePreviewChoice|null)=>void;fullSetPort?:UltraLuxeFullSetPort;fullSetEnabled?:boolean;active?:boolean;
}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const character=state.character;
 const accountId=useAuthSession().session?.user.id??'';
 const badges=usePlayerBadges();
 // One account-scoped grant readback is shared with the wardrobe counts.
 const verifiedRef=useRef(verifiedCollections);verifiedRef.current=verifiedCollections;
 const grantScope=useMemo(()=>({accountId,characterId:character?.id??''}),[accountId,character?.id]);
 const [tryOn,setTryOn]=useState<WardrobeRow|null>(null),[sheet,setSheet]=useState<WardrobeRow|null>(null);
 const [fullSetBusy,setFullSetBusy]=useState(false),[fullSetStatus,setFullSetStatus]=useState('');
 /** The set the last Luxe message belongs to, so it shows beside the button that was pressed. */
 const [fullSetTarget,setFullSetTarget]=useState<string|null>(null);
 const [undoToken,setUndoToken]=useState<LuxeUndoToken|null>(null);
 const fullSetInFlight=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const [gridWidth,setGridWidth]=useState(0),[filter,setFilter]=useState<'Owned'|'All'|'Locked'>('Owned'),[query,setQuery]=useState('');
 useEffect(()=>{setTryOn(null);setSheet(null);setQuery('');setFilter('Owned')},[chip,active]);
 const saved=useMemo(()=>wardrobeEquipped(state),[state]);
 const [selection,setSelection]=useState<WardrobeEquipped>(saved);
 const [customTitle,setCustomTitle]=useState(saved.title);
 const selectionRef=useRef(saved);
 const scope=JSON.stringify([accountId,character?.id??null]),selectionScopeRef=useRef(scope);
 const accountRef=useRef(accountId),stateRef=useRef(state),pendingRef=useRef<{accountId:string;characterId:string;patch:Partial<WardrobeEquipped>}|null>(null),timerRef=useRef<ReturnType<typeof setTimeout>|null>(null);
 const onChangeRef=useRef(onChange),sentRef=useRef<string|null>(null),chainRef=useRef<Promise<void>>(Promise.resolve());
 stateRef.current=state;accountRef.current=accountId;onChangeRef.current=onChange;

 // A cosmetic tap is committed as one write per burst: tapping through a gallery must not
 // fire one server profile command per tile, while the stage still reacts immediately.
 // Writes are chained, because a second write computed against a state the first write has
 // not landed in yet looks like a no-op and is dropped — which is exactly what undo does.
 const flush=useCallback(()=>{
  if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null}
  const next=pendingRef.current;pendingRef.current=null;
  if(!next)return;
  chainRef.current=chainRef.current.then(async()=>{
   const base=stateRef.current;
   if(accountRef.current!==next.accountId||!base.character||base.character.id!==next.characterId)return;
   if(!newUltraLuxePatchAllowed(base,{accountId:next.accountId,characterId:next.characterId},verifiedRef.current,next.patch))return;
   const rebased={...wardrobeEquipped(base),...next.patch};
   const sent=JSON.stringify(rebased);
   sentRef.current=sent;
   try{await onChangeRef.current(applyWardrobeEquipped(base,rebased));}catch{/* handled as an unconfirmed write below */}

   // Let the committed state reach this component before the next write reads it.
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   // A write the server refused or changed never matches what was sent. Without this the
   // panel would wait for it forever: the selection would keep showing a look that was not
   // saved, and Luxe equip and undo would stay blocked behind "Finish saving".
   if(sentRef.current!==sent||JSON.stringify(wardrobeEquipped(stateRef.current))===sent)return;
   await new Promise<void>(resolve=>setTimeout(resolve,UNCONFIRMED_WRITE_GRACE_MS));
   if(sentRef.current!==sent)return;
   const actual=wardrobeEquipped(stateRef.current);
   if(JSON.stringify(actual)===sent)return;
   sentRef.current=null;
   if(pendingRef.current||!mounted.current||accountRef.current!==next.accountId||stateRef.current.character?.id!==next.characterId)return;
   selectionRef.current=actual;setSelection(actual);
  }).catch(()=>{});
 },[accountId]);
 const queueCommit=useCallback((next:WardrobeEquipped)=>{
  const changed=wardrobeChanges(selectionRef.current,next);
  selectionRef.current=next;
  if(!Object.keys(changed).length)return;
  const characterId=stateRef.current.character?.id;
  if(!characterId)return;
  const owner=accountRef.current,previous=pendingRef.current;
  pendingRef.current={accountId:owner,characterId,patch:{...(previous?.accountId===owner&&previous.characterId===characterId?previous.patch:{}),...changed}};
  if(timerRef.current)clearTimeout(timerRef.current);
  timerRef.current=setTimeout(flush,COMMIT_DELAY_MS);
 },[flush]);
 useEffect(()=>()=>flush(),[flush]);
 // Another surface (or the server) changing the saved look re-seeds the local selection.
 // A state that is still catching up with our own writes is not such a change.
 const savedKey=JSON.stringify(saved);
 useEffect(()=>{
  if(selectionScopeRef.current!==scope){
   selectionScopeRef.current=scope;
   if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null;}
   pendingRef.current=null;sentRef.current=null;
   const next=JSON.parse(savedKey) as WardrobeEquipped;
   selectionRef.current=next;setSelection(next);setCustomTitle(next.title);setTryOn(null);setSheet(null);setFilter('Owned');setFullSetStatus('');setUndoToken(null);
   return;
  }
  if(pendingRef.current)return;
  if(sentRef.current&&sentRef.current!==savedKey)return;
  sentRef.current=null;
  const next=JSON.parse(savedKey) as WardrobeEquipped;
  selectionRef.current=next;setSelection(next);
 },[savedKey,scope]);
 useEffect(()=>{setCustomTitle(saved.title)},[saved.title]);

 const quickSets=useMemo(()=>{
  const legacy=[...quickCosmeticSets(state),...ownedNewUltraLuxeQuickSets(state,grantScope,verifiedCollections)];
  if(!fullSetEnabled&&!fullSetPort)return legacy;
  if(!fullSetPort||!state.character)return legacy.filter(set=>!ultraLuxeFullSetNamePreset(set.id));
  const scope={accountId,characterId:state.character.id},current=wardrobeEquipped(state);
  const ordinary=legacy.filter(set=>!ultraLuxeFullSetNamePreset(set.id));
  const canonical=ULTRA_LUXE_FULL_SET_DEFINITIONS.flatMap((def,i)=>{
   if(!reviewGrantAllowsFullSet(verifiedCollections,scope,def[0]))return [];
   const plan=verifiedUltraLuxeFullSetPlan(state,scope,def[0],current,fullSetPort.names);
   if(!plan)return [];
   const {scene,frame,effect}=plan.after.wardrobe;
   return [{id:def[0],name:LUXE_LABELS[i],accent:LUXE_ACCENTS[i],choices:[{id:def[0],name:LUXE_LABELS[i],namePresetId:ultraLuxeFullSetNamePreset(def[0]),patch:{scene,frame,effect}}]}];
  });
  return [...ordinary,...canonical];
 },[state,accountId,grantScope,verifiedCollections,fullSetPort,fullSetEnabled]);
 // Confirmed collection ownership must not vanish just because the gameplay/name projection is delayed.
 // This is a read-only status row, never an equip path or a grant.
 const pendingLuxe=ULTRA_LUXE_FULL_SET_DEFINITIONS.flatMap((def,i)=>{
  if(!reviewGrantAllowsFullSet(verifiedCollections,grantScope,def[0])||quickSets.some(set=>ultraLuxeFullSetNamePreset(set.id)===ultraLuxeFullSetNamePreset(def[0])))return [];
  return [{id:def[0],name:LUXE_LABELS[i],accent:LUXE_ACCENTS[i]}];
 });
 const category=categories.find(row=>row.kind===chip);
 const picked=active&&selectionScopeRef.current===scope?category?.rows.find(row=>row.kind===tryOn?.kind&&row.id===tryOn?.id):undefined;
 const live=useMemo(()=>({...selection,title:customTitle.trim()||selection.title}),[selection,customTitle]);
 const preview=useMemo(()=>{
  const equipped=picked?canonicalLuxeEffect(wardrobeSelection(live,picked)):live;
  return applyWardrobeEquipped(state,equipped);
 },[state,live,picked]);
 useEffect(()=>{onPreviewStateChange?.(preview)},[preview,onPreviewStateChange]);
 const titleDirty=customTitle.trim()!==selection.title&&!!customTitle.trim();
 useEffect(()=>{onDirtyChange?.(titleDirty)},[titleDirty,onDirtyChange]);
 useEffect(()=>()=>onDirtyChange?.(false),[onDirtyChange]);

 const equip=(row:WardrobeRow)=>{
  if(fullSetInFlight.current)return;
  if(!row.unlocked){setSheet(row);return}
  const before=selectionRef.current,next=canonicalLuxeEffect(wardrobeSelection(before,row));
  if(!newUltraLuxePatchAllowed(stateRef.current,{accountId:accountRef.current,characterId:stateRef.current.character?.id??''},verifiedRef.current,wardrobeChanges(before,next)))return;
  setTryOn(null);
  if(row.kind==='title')setCustomTitle(next.title);
  if(!Object.keys(wardrobeChanges(before,next)).length)return;
  const owner=accountRef.current,characterId=stateRef.current.character?.id;
  setSelection(next);queueCommit(next);
  onNotice?.({name:row.name,undo:()=>{
   if(accountRef.current!==owner||stateRef.current.character?.id!==characterId)return;
   const current=selectionRef.current,restored=undoQuickSet(current,before,next);
   if(row.kind==='title'&&restored.title!==current.title)setCustomTitle(restored.title);
   setSelection(restored);queueCommit(restored);onNotice?.(null)
  }});
 };
 const undoSet=()=>{
  const token=undoToken,undo=fullSetPort?.undo;
  if(!token||!undo||fullSetInFlight.current||pendingRef.current||sentRef.current||badges.busy||accountRef.current!==token.accountId||stateRef.current.character?.id!==token.characterId)return;
  setFullSetTarget(null);fullSetInFlight.current=true;setFullSetBusy(true);setFullSetStatus('');setTryOn(null);setSheet(null);onNotice?.(null);
  void undo(token).then(next=>{
   if(!mounted.current||accountRef.current!==token.accountId||stateRef.current.character?.id!==token.characterId)return;
   const confirmed=wardrobeEquipped(next.state);
   selectionRef.current=confirmed;setSelection(confirmed);setCustomTitle(confirmed.title);setUndoToken(null);
   void badges.refresh();setFullSetStatus(next.ultraLuxeFullSetReplayed?'Undo recovered. Current look refreshed.':'Luxe equip undone.');
  }).catch(()=>{if(mounted.current&&accountRef.current===token.accountId&&stateRef.current.character?.id===token.characterId)setFullSetStatus('Undo could not be confirmed. Retry or refresh your look.');}).finally(()=>{fullSetInFlight.current=false;if(mounted.current)setFullSetBusy(false);});
 };
 const equipSet=(setId:string,choiceId:string,name:string)=>{
  if(fullSetInFlight.current)return;
  if(fullSetEnabled&&!fullSetPort&&ultraLuxeFullSetNamePreset(setId))return;
  if(fullSetPort&&ultraLuxeFullSetNamePreset(setId)){
   setFullSetTarget(setId);
   const owner=accountRef.current,characterId=stateRef.current.character?.id;
   if(!characterId||selectionScopeRef.current!==scope||pendingRef.current||sentRef.current||badges.busy){setFullSetStatus('Finish saving your current look first.');return;}
   if(!reviewGrantAllowsFullSet(verifiedRef.current,{accountId:owner,characterId},setId)){setFullSetStatus('Full set ownership could not be confirmed.');return;}
   const plan=verifiedUltraLuxeFullSetPlan(stateRef.current,{accountId:owner,characterId},setId,wardrobeEquipped(stateRef.current),fullSetPort.names);
   if(!plan){setFullSetStatus('Full set ownership could not be confirmed.');return;}
   fullSetInFlight.current=true;setFullSetBusy(true);setFullSetStatus('');setTryOn(null);setSheet(null);onNotice?.(null);
   void fullSetPort.apply(plan).then(next=>{
    if(!mounted.current||accountRef.current!==owner||stateRef.current.character?.id!==characterId)return;
    if(confirmUltraLuxeFullSetReadback(plan,{accountId:owner,characterId},{replayed:next.ultraLuxeFullSetReplayed,gameplay:next,nameSelection:next.ultraLuxeNameSelection,badgeSelection:next.ultraLuxeBadgeSelection})!=='confirmed')throw Error('unconfirmed_full_set');
    const confirmed=wardrobeEquipped(next.state);
    selectionRef.current=confirmed;setSelection(confirmed);setCustomTitle(confirmed.title);
    setUndoToken(validLuxeEquipReceipt(next.ultraLuxeUndoEquipRequestId)?{accountId:owner,characterId,equipRequestId:next.ultraLuxeUndoEquipRequestId}:null);
    void badges.refresh();
    setFullSetStatus('Luxe set equipped, including title, badge and animated name.');
   }).catch(()=>{if(mounted.current&&accountRef.current===owner&&stateRef.current.character?.id===characterId)setFullSetStatus('Full set equip could not be confirmed.');}).finally(()=>{fullSetInFlight.current=false;if(mounted.current)setFullSetBusy(false);});
   return;
  }
  const owner=accountRef.current,characterId=stateRef.current.character?.id;
  const before=selectionRef.current,next=quickSetSelection(stateRef.current,before,setId,choiceId)??newUltraLuxeQuickSelection(stateRef.current,{accountId:owner,characterId:characterId??''},verifiedRef.current,before,setId,choiceId);
  if(selectionScopeRef.current!==scope||!characterId||!next||!Object.keys(wardrobeChanges(before,next)).length)return;
  setTryOn(null);setSheet(null);setSelection(next);
  if(next.title!==before.title)setCustomTitle(next.title);
  queueCommit(next);
  const matchedChoice=quickCosmeticSets(stateRef.current).find(row=>row.id===setId)?.choices.find(c=>c.id===choiceId);
  const prevNameStyle=stateRef.current.account.playerNameStyle;
  if(matchedChoice?.nameColor){
   if(onSaveNameStyle){try{void onSaveNameStyle({mode:'solid',solidColor:matchedChoice.nameColor,animation:'none'});}catch{/* entitlement missing */}}
   else{try{void onChangeRef.current(savePlayerNameStyle(stateRef.current,{mode:'solid',solidColor:matchedChoice.nameColor,animation:'none'}));}catch{/* entitlement missing */}}
  }
  onNotice?.({name,undo:()=>{
   if(accountRef.current!==owner||stateRef.current.character?.id!==characterId)return;
   const current=selectionRef.current,restored=undoQuickSet(current,before,next);
   setSelection(restored);
   if(restored.title!==current.title)setCustomTitle(restored.title);
   queueCommit(restored);
   if(matchedChoice?.nameColor&&prevNameStyle!==stateRef.current.account.playerNameStyle){
    const restoreStyle=prevNameStyle??{mode:'default' as const,animation:'none' as const};
    if(onSaveNameStyle){try{void onSaveNameStyle(restoreStyle);}catch{/* restore failed */}}
    else{try{void onChangeRef.current(savePlayerNameStyle(stateRef.current,restoreStyle));}catch{/* restore failed */}}
   }
   onNotice?.(null);
  }});
 };
 const saveCustomTitle=()=>{
  if(fullSetInFlight.current)return;
  const value=customTitle.trim();if(!value)return;
  const next={...selectionRef.current,title:value};
  if(!newUltraLuxePatchAllowed(stateRef.current,{accountId:accountRef.current,characterId:stateRef.current.character?.id??''},verifiedRef.current,{title:value}))return;
  const before=selectionRef.current,owner=accountRef.current,characterId=stateRef.current.character?.id;
  if(!Object.keys(wardrobeChanges(before,next)).length)return;
  setTryOn(null);setSelection(next);setCustomTitle(value);queueCommit(next);
  onNotice?.({name:value,undo:()=>{
   if(accountRef.current!==owner||stateRef.current.character?.id!==characterId)return;
   const current=selectionRef.current,restored=undoQuickSet(current,before,next);
   setSelection(restored);setCustomTitle(restored.title);queueCommit(restored);onNotice?.(null)
  }});
 };

 const pickedEquipped=!!picked&&!Object.keys(wardrobeChanges(selection,canonicalLuxeEffect(wardrobeSelection(selection,picked)))).length;
 const choiceActionRef=useRef(()=>{});
 choiceActionRef.current=()=>{if(picked?.unlocked&&!pickedEquipped&&!fullSetInFlight.current)equip(picked)};
 const pickedKey=picked?picked.kind+':'+picked.id:null;
 const pickedName=picked?.name??'',pickedUnlocked=!!picked?.unlocked;
 useEffect(()=>{
  onPreviewChoice?.(pickedKey?{name:pickedName,unlocked:pickedUnlocked,equipped:pickedEquipped,equip:()=>choiceActionRef.current(),cancel:()=>setTryOn(null)}:null);
 },[pickedKey,pickedName,pickedUnlocked,pickedEquipped,onPreviewChoice]);
 useEffect(()=>()=>onPreviewChoice?.(null),[onPreviewChoice]);
 if(!character)return null;
 const visibleRows=wardrobeRowsOnOffer(category?.rows??[],live).filter(row=>filter==='All'||row.unlocked===(filter==='Owned')).filter(row=>!query.trim()||[contentText(language,row.name),profileSourceText(language,row.sourceLabel??'')].some(value=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))).sort((a,b)=>Number(b.equipped)-Number(a.equipped)||Number(b.unlocked)-Number(a.unlocked));
 const sections=wardrobeVisualSections(visibleRows);
 const selectRow=(row:WardrobeRow)=>{
  if(fullSetInFlight.current)return;
  if(!row.unlocked){setSheet(row);return}
  setTryOn(row);
 };
 const artwork=(row:WardrobeRow,size:number):ReactNode=>{
  if(row.kind==='icon')return <ProfileIcon id={row.id} classId={character.classId} size={size}/>;
  if(row.kind==='scene'){const special=row.unlocked?newLuxeBackground(row.id)?.variants.square:undefined;
   if(special)return <Image source={special} resizeMode="cover" style={s.fill}/>;
   const scene=profileBackgroundPreviewById.get(row.id),base=BASE_PROFILE_BACKGROUNDS.find(item=>item.id===row.id);
   return scene?<Image source={scene.source} resizeMode="cover" style={s.fill}/>:base?<View style={s.fill}><RegionArtwork regionId={base.region}/></View>:null}
  if(row.kind==='frame'){const animated=profileAnimatedBorderDefinition(row.id),source=(row.unlocked?newLuxeBorder(row.id):undefined)??cosmeticArtByBorder.get(row.id)?.border??profileBorderSourceById.get(row.id)??(animated?profileBorderSourceById.get(animated.fallbackBorderId):undefined);
   if(source&&isOrnatePremiumFrame(row.id))return <View style={s.premiumFrameThumb}><View style={s.premiumFrameLandscape}><RegionArtwork regionId="KINGS_ROAD" muted/><Image accessible={false} source={source} resizeMode="contain" fadeDuration={0} style={s.fill}/></View></View>;
   return source?<View style={s.fill}><RegionArtwork regionId="KINGS_ROAD" muted/><ProfileFrameOverlay source={source}/></View>:<View style={s.blank}><Text style={s.blankMark}>◇</Text></View>}
  if(row.kind==='effect'){const art=cosmeticArtByEffect.get(row.id),runtime=profileCosmeticRuntimeByEffect.get(row.id);
   const luxe=NEW_ULTRA_LUXE_WARDROBE.find(set=>set.effectId===row.id);
   if(luxe)return <LuxeEffectThumbnail setId={luxe.id}/>;
   return art?<Image source={art.staticEffect} resizeMode="stretch" style={s.fill}/>:runtime?<ProfileEffectThumbnail runtime={runtime}/>:<View style={s.blank}><Text style={s.effectMark}>✦</Text></View>}
  if(row.kind==='pet'){const source=petArtSource(row.id);
   return source?<Image source={source} resizeMode="contain" style={s.petImage}/>:<View style={s.blank}><Text style={s.blankMark}>{row.clear?profileT(language,"Solo"):"—"}</Text></View>}
  return null;
 };
 const tileWidth=gridWidth>0?Math.floor((gridWidth-2*8)/3):104;
 const selectedId=chip==='icon'?live.icon:chip==='scene'?live.scene:chip==='frame'?live.frame:chip==='effect'?wornProfileEffect(live):chip==='pet'?live.pet:'';

 return <View style={s.root}>
  {chip==='badge'?<PlayerBadgeSettings/>:chip==='set'?<View style={s.quickSets}>
    <Text style={s.rowName}>{profileT(language,"Sets")} · {quickSets.length+pendingLuxe.length}</Text>
    {quickSets.length===0&&pendingLuxe.length===0?<Text style={s.rowMeta}>{profileT(language,"No complete sets owned yet.")}</Text>:null}
    <Text style={s.rowMeta}>{fullSetPort?profileText(language,'Luxe sets equip their matching title, badge and animated name. Your pet stays unchanged.'):profileT(language,"Equip owned matching pieces on this character. Badges stay unchanged.")}</Text>
    {!fullSetTarget&&(fullSetBusy||fullSetStatus)?<Text accessibilityLiveRegion="polite" style={s.rowMeta}>{profileText(language,fullSetBusy?'Saving full set…':fullSetStatus)}</Text>:null}
    {undoToken&&fullSetPort?.undo?<Pressable accessibilityRole="button" disabled={fullSetBusy||badges.busy} onPress={undoSet} style={[s.quickChoice,s.tileOn]}><Text style={s.rowName}>{profileText(language,'Undo last Luxe equip')}</Text></Pressable>:null}
    {pendingLuxe.map(set=><View key={set.id} style={[s.quickRow,{borderColor:set.accent}]}><Text style={s.rowName}>{contentText(language,set.name)}</Text><Text style={s.rowMeta}>{profileText(language,'Ownership verified. Equip unavailable until the server appearance is synchronized.')}</Text></View>)}
    {quickSets.map(set=><View key={set.id} style={[s.quickRow,{borderColor:set.accent}]}>
     <Text style={s.rowName}>{contentText(language,set.name)}</Text>
     <View style={s.quickChoices}>
      {set.choices.map(choice=>{
       const equipped=fullSetPort&&choice.namePresetId?(ultraLuxeFullSetEquipped(selection,choice.patch,set.id,fullSetPort.names,{accountId,characterId:character.id})&&badges.accountId===accountId&&badges.equippedBadgeId===luxeFullSetBadge(set.id)):quickSetEquipped(selection,choice);
       return <Pressable key={choice.id} accessibilityRole="button" accessibilityLabel={contentText(language,set.name)+', '+contentText(language,choice.name)+', '+profileT(language,equipped?"Equipped":"Equip set")}
        accessibilityState={{selected:equipped,disabled:equipped||fullSetBusy}} disabled={equipped||fullSetBusy} onPress={()=>equipSet(set.id,choice.id,set.name)}
        style={({pressed})=>[s.quickChoice,equipped&&s.tileOn,pressed&&s.pressed]}>
        {set.choices.length>1?<Text style={s.quickChoiceName}>{contentText(language,choice.name)}</Text>:null}
        <Text style={equipped?s.equippedMark:s.useMark}>{profileT(language,equipped?"Equipped":"Equip set")}</Text>
       </Pressable>;
      })}
     </View>
     {fullSetTarget===set.id&&(fullSetBusy||fullSetStatus)?<Text accessibilityLiveRegion="polite" style={s.rowMeta}>{profileText(language,fullSetBusy?'Saving full set…':fullSetStatus)}</Text>:null}
    </View>)}
   </View>:category?<>
   <View style={s.filterRow}>
    <Text style={[s.rowName,s.flex]}>{profileText(language,category.label)}</Text>
    {(['Owned','All','Locked'] as const).map(mode=><Pressable key={mode} accessibilityRole="button" accessibilityState={{selected:filter===mode}} onPress={()=>{setFilter(mode);setTryOn(null)}} style={[s.filter,filter===mode&&s.tileOn]}><Text style={s.rowMeta}>{profileT(language,mode)}</Text></Pressable>)}
   </View>
   <GameTextInput accessibilityLabel={profileText(language,'Search cosmetics')} placeholder={profileText(language,'Search cosmetics')} value={query} onChangeText={setQuery}/>
   {visibleRows.length===0?<Text style={s.rowMeta}>{profileT(language,"No entries unlocked for this showcase yet.")}</Text>:null}
   {chip==='effect'&&luxeSignatureEffect(live.scene,live.frame)?<Text style={s.rowMeta}>{profileText(language,'A matching Luxe scene and frame bring their own effect. To show no effect, change the scene or the frame.')}</Text>:null}
   {chip==='icon'?<Text style={s.label}>{profileText(language,'Account-wide')}</Text>:null}
   {chip==='title'?<View style={s.titleList}>
    <View style={s.customTitle}>
     <Text style={s.label}>{profileT(language,"CUSTOM TITLE")}</Text>
     <GameTextInput accessibilityLabel={profileT(language,"Profile title")} value={customTitle} onChangeText={setCustomTitle} maxLength={32} placeholder={profileT(language,"New Adventurer")}/>
     <GameButton compact title={titleDirty?profileT(language,"Save title"):profileT(language,"Title saved")} disabled={!titleDirty} onPress={saveCustomTitle}/>
    </View>
    {visibleRows.map(row=><Pressable key={row.kind+':'+row.id} accessibilityRole="button" accessibilityState={{selected:live.title===row.name||picked?.id===row.id}}
      accessibilityHint={row.unlocked?profileT(language,"Try it on"):profileT(language,"Open the unlock source")} onPress={()=>selectRow(row)}
      style={({pressed})=>[s.titleRow,(live.title===row.name||picked?.id===row.id)&&s.titleRowOn,pressed&&s.pressed]}>
     <View style={s.flex}>
      <Text style={[s.rowName,!row.unlocked&&s.lockedText,row.unlocked&&ownedUltraLuxeTitleColor(state,row.name,C.dark)?{color:ownedUltraLuxeTitleColor(state,row.name,C.dark)}:undefined]}>{contentText(language,row.name)}</Text>
      <Text numberOfLines={2} style={s.rowMeta}>{row.unlocked?profileText(language,row.group):profileSourceText(language,row.sourceLabel??'')+' · '+profileSourceText(language,row.sourceDetail??'')}</Text>
     </View>
     {live.title===row.name?<Text style={s.equippedMark}>{profileT(language,"EQUIPPED")}</Text>
      :row.unlocked?<Text style={s.useMark}>{profileT(language,"PREVIEW")}</Text>
      :<Text style={s.sourceMark}>{contentText(language,row.lockTag)} ›</Text>}
    </Pressable>)}
   </View>:<View style={s.wardrobeSections} onLayout={({nativeEvent:{layout}})=>setGridWidth(previous=>previous===layout.width?previous:layout.width)}>
    {sections.standard.length>0?<>
     {sections.animated.length+sections.premium.length>0?<View style={s.sectionDivider} accessibilityRole="header"><Text style={s.sectionLabel}>{profileT(language,"Static cosmetics")}</Text><View style={s.sectionLine}/></View>:null}
     <View style={s.grid}>
     {sections.standard.map(row=><WardrobeTile key={row.kind+':'+row.id} row={row} width={tileWidth}
      equipped={selectedId===row.id} tryingOn={tryOn?.kind===row.kind&&tryOn?.id===row.id}
      onPress={()=>selectRow(row)}>{artwork(row,Math.round(tileWidth*.72))}</WardrobeTile>)}
    </View></>:null}
    {sections.animated.length>0?<>
     <View style={s.sectionDivider} accessibilityRole="header">
      <Text style={s.sectionLabel}>✦ {profileT(language,"Animated sets")}</Text>
      <View style={s.sectionLine}/>
     </View>
     <View style={s.grid}>
      {sections.animated.map(row=><WardrobeTile key={row.kind+':'+row.id} row={row} width={tileWidth}
       equipped={selectedId===row.id} tryingOn={tryOn?.kind===row.kind&&tryOn?.id===row.id}
       onPress={()=>selectRow(row)}>{artwork(row,Math.round(tileWidth*.72))}</WardrobeTile>)}
     </View>
    </>:null}
    {sections.premium.length>0?<>
     <View style={s.sectionDivider} accessibilityRole="header">
      <Text style={s.sectionLabel}>✦ {profileT(language,"Premium animated sets")}</Text>
      <View style={s.sectionLine}/>
     </View>
     <View style={s.grid}>
      {sections.premium.map(row=><WardrobeTile key={row.kind+':'+row.id} row={row} width={tileWidth}
       equipped={selectedId===row.id} tryingOn={tryOn?.kind===row.kind&&tryOn?.id===row.id}
       onPress={()=>selectRow(row)}>{artwork(row,Math.round(tileWidth*.72))}</WardrobeTile>)}
     </View>
    </>:null}
   </View>}
  </>:null}

  <ProfileUnlockSheet row={sheet} reduceMotion={state.settings.reduceMotion||!active} tryingOn={!!sheet&&tryOn?.id===sheet.id&&tryOn?.kind===sheet.kind}
   artwork={sheet?artwork(sheet,70):null} onClose={()=>setSheet(null)}
   onTryOn={()=>{setTryOn(current=>current&&sheet&&current.id===sheet.id&&current.kind===sheet.kind?null:sheet);setSheet(null)}}
   onNavigateSource={onNavigateSource}/>
 </View>;
}

const WardrobeTile=memo(function WardrobeTile({row,width,equipped,tryingOn,onPress,children}:{
 row:WardrobeRow;width:number;equipped:boolean;tryingOn:boolean;onPress:()=>void;children:ReactNode;
}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const collection=wardrobeCollectionLabel(row);
 const status=equipped?profileT(language,"Equipped"):tryingOn?profileT(language,"Trying on"):row.unlocked?profileT(language,"Available"):profileT(language,"Locked");
 return <Pressable accessibilityRole="button" accessibilityLabel={contentText(language,collection?.fullName??row.name)+', '+status} accessibilityState={{selected:equipped||tryingOn}} onPress={onPress}
   style={({pressed})=>[s.tile,{width},equipped&&s.tileOn,tryingOn&&s.tileTry,pressed&&s.pressed]}>
  <View style={s.tileArt}>
   <View style={[s.artLayer,!row.unlocked&&s.dim]}>{children}</View>
   {equipped?<View style={s.tick}><Text style={s.tickMark}>✓</Text></View>:null}
   {!row.unlocked&&row.lockTag?<View style={s.source}><Text numberOfLines={1} style={s.sourceText}>{contentText(language,row.lockTag)}</Text></View>:null}
  </View>
  {collection?<View style={s.tileName}>
   <Text numberOfLines={1} style={s.tileCollection}>{contentText(language,collection.short)}</Text>
   <Text numberOfLines={1} style={[s.tilePiece,!row.unlocked&&s.lockedText]}>{contentText(language,collection.item)}</Text>
  </View>:<Text numberOfLines={2} style={[s.tileName,!row.unlocked&&s.lockedText]}>{contentText(language,row.name)}</Text>}
  {equipped||tryingOn||!row.unlocked?<Text numberOfLines={1} style={s.tileMeta}>{status}</Text>:null}
 </Pressable>;
},(previous,next)=>previous.row===next.row&&previous.width===next.width&&previous.equipped===next.equipped&&previous.tryingOn===next.tryingOn&&previous.children===next.children);

function makeStyles(C:ThemeColors){return StyleSheet.create({
 quickSets:{gap:7,padding:9,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 quickRow:{gap:6,padding:8,borderRadius:radii.sm,borderWidth:1,backgroundColor:C.panel},
 quickChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},
 quickChoice:{flexGrow:1,minWidth:100,minHeight:44,padding:7,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,justifyContent:'center',alignItems:'center',gap:3},
 quickChoiceName:{fontSize:11,lineHeight:15,color:C.text,fontWeight:'700',textAlign:'center'},
 filterRow:{flexDirection:'row',alignItems:'center',gap:6},filter:{minHeight:48,paddingHorizontal:9,justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line},
 root:{gap:8},flex:{flex:1,minWidth:0},pressed:{opacity:.74},
 wardrobeSections:{gap:8},
 sectionDivider:{flexDirection:'row',alignItems:'center',gap:8,paddingTop:3},
 sectionLabel:{fontSize:11,lineHeight:15,fontWeight:'800',color:C.accent},
 sectionLine:{flex:1,height:StyleSheet.hairlineWidth,backgroundColor:C.lineStrong},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
 tile:{padding:4,gap:3,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tileOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 tileTry:{borderColor:C.warning,backgroundColor:C.warningSurface},
 tileArt:{width:'100%',aspectRatio:1,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,overflow:'hidden',backgroundColor:C.bg},
 premiumFrameThumb:{width:'100%',height:'100%',padding:3,justifyContent:'center',alignItems:'center'},
 premiumFrameLandscape:{width:'100%',aspectRatio:16/9,position:'relative',overflow:'hidden'},
 artLayer:{width:'100%',height:'100%',alignItems:'center',justifyContent:'center'},dim:{opacity:.46},
 fill:{width:'100%',height:'100%'},
 petImage:{width:'86%',height:'86%'},
 blank:{width:'100%',height:'100%',alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
 blankMark:{...typography.bodyStrong,color:C.muted},effectMark:{fontSize:22,lineHeight:26,color:C.accent,fontWeight:'900'},
 tick:{position:'absolute',top:4,right:4,width:18,height:18,borderRadius:99,alignItems:'center',justifyContent:'center',backgroundColor:C.selectionLine},
 tickMark:{fontSize:11,lineHeight:14,color:C.bg,fontWeight:'900'},
 source:{position:'absolute',left:3,right:3,bottom:3,paddingVertical:2,borderRadius:4,borderWidth:1,borderColor:C.warning,backgroundColor:C.warningSurface},
 sourceText:{fontSize:11,lineHeight:14,color:C.warning,fontWeight:'900',textAlign:'center'},
 tileName:{height:28,fontSize:11,lineHeight:14,color:C.text,fontWeight:'700'},
 tileCollection:{fontSize:11,lineHeight:14,fontWeight:'800',color:C.accent},
 tilePiece:{fontSize:11,lineHeight:14,color:C.text,fontWeight:'700'},
 tileMeta:{fontSize:11,lineHeight:14,color:C.disabled,fontWeight:'700'},
 lockedText:{color:C.muted},
 titleList:{gap:7},
 customTitle:{gap:7,padding:10,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 label:{...typography.caption,color:C.accent,fontWeight:'900'},
 titleRow:{minHeight:56,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:8,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 titleRowOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 rowName:{...typography.bodyStrong,color:C.text},
 rowMeta:{...typography.caption,color:C.muted,marginTop:2,lineHeight:15},
 equippedMark:{fontSize:11,color:C.good,fontWeight:'900'},
 useMark:{fontSize:11,color:C.accent,fontWeight:'900'},
 sourceMark:{fontSize:11,color:C.warning,fontWeight:'900'},
});}
