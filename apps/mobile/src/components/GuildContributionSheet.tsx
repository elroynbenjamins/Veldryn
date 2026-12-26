import {useEffect,useMemo,useRef,useState} from 'react';
import {Keyboard,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {guildContributionAvailable,guildContributionOffer} from '../core/guild-contributions';
import {guildBankResourceName,useGuildBankUiText} from '../i18n/guild-bank-ui';
import {localizedItemName} from '../i18n/starter-item-names';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {guildUpgradeComponentName} from '../theme/guild-upgrade-component-art';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {GameButton} from './GameButton';
import {ResourceArtwork} from './ResourceArtwork';
import {GoldIcon} from './GoldIcon';
import {depositOnlineGuildBank,pendingGuildBankDeposit,type PendingGuildBankDeposit} from '../online/guild-bank';

export {guildContributionAvailable};
export interface GuildContributionSheetProps {
 targetName:string;resourceId:string|null;required:number;allocated?:number;bankAmount:number;
 playerState?:GameState;onClose:()=>void;onReload:()=>Promise<unknown>;onRefreshInventory?:()=>void|Promise<unknown>;
}
/**
 * Donate to the shared Guild Bank from a skill or construction detail.
 * Nothing is earmarked for the selected target, and inventory is never
 * mutated locally. A construction allocation or skill upgrade is a separate
 * existing server command, with its own confirmation.
 */
export function GuildContributionSheet({targetName,resourceId,required,allocated=0,bankAmount,playerState,onClose,onReload,onRefreshInventory}:GuildContributionSheetProps){
 const language=useGameLanguage(),ui=useGuildBankUiText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{height,width,fontScale}=useWindowDimensions(),stackActions=width<350||fontScale>=1.55;
 const resourceName=(id:string)=>guildBankResourceName(language,id,id==='gold'?'Gold':guildUpgradeComponentName(id)??localizedItemName(language,id));
 const scope=JSON.stringify([playerState?.account.longTermAccountScopeId,playerState?.character?.id,resourceId]);
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const alive=useRef(true),flight=useRef(false);
 const [pending,setPending]=useState<PendingGuildBankDeposit|null>(null),[checkedScope,setCheckedScope]=useState<string|null>(null);
 const [quantity,setQuantity]=useState('1'),[busy,setBusy]=useState(false);
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const available=resourceId?guildContributionAvailable(playerState,resourceId):null;
 const offer=guildContributionOffer(required,allocated,bankAmount,available);
 const max=offer.maxDeposit,amount=Number(quantity);
 const valid=!!resourceId&&Number.isSafeInteger(amount)&&amount>=1&&amount<=max;
 const ready=!!resourceId&&checkedScope===scope&&!pending&&!busy&&!notice&&!!onRefreshInventory;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{
  let active=true;
  setPending(null);setCheckedScope(null);setNotice('');setError('');
  setQuantity(String(Math.max(1,Math.min(10,max))));
  if(resourceId)void pendingGuildBankDeposit().then(receipt=>{
   if(active){setPending(receipt);setCheckedScope(scope);}
  }).catch(reason=>{if(active)setError(gameErrorText(language,reason,'Unable to confirm Guild Bank deposit.'));});
  return()=>{active=false};
 // Quantities may change as the authoritative snapshot refreshes. Do not silently
 // replace a player's typed number or clear a saved confirmation on that update.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[scope,retry]);
 const close=()=>{if(!flight.current){Keyboard.dismiss();onClose();}};
 const submit=async(input:{resourceId:string;amount:number},isRetry=false)=>{
  if(flight.current||!resourceId||checkedScope!==scope||notice||(!isRetry&&(!ready||!valid||input.resourceId!==resourceId||input.amount!==amount)))return;
  if(isRetry&&(!pending||pending.resourceId!==input.resourceId||pending.amount!==input.amount))return;
  flight.current=true;setBusy(true);setError('');Keyboard.dismiss();
  const current=()=>alive.current&&scopeRef.current===scope;
  try{
   const receipt=await depositOnlineGuildBank(input);
   if(!current())return;
   setPending(null);
   setNotice(receipt.alreadyProcessed?ui('Saved deposit confirmed. No additional resources were deducted.'):
    ui('{amount} {resource} deposited into the Guild Bank.',{amount:receipt.amount.toLocaleString(language),resource:resourceName(receipt.resourceId)}));
   const refreshed=await Promise.allSettled([Promise.resolve().then(onReload),Promise.resolve().then(()=>onRefreshInventory?.())]);
   if(current()&&refreshed.some(result=>result.status==='rejected'||(result.status==='fulfilled'&&result.value===false)))setError(ui('Deposit confirmed. Bank refresh is unavailable; reopen the Bank to update balances.'));
  }catch(reason){
   if(!current())return;
   setError(gameErrorText(language,reason,'Unable to confirm Guild Bank deposit.'));
   // A timed-out request retains the original durable account receipt. Failure
   // to read it is not permission to issue a fresh donation.
   try{const saved=await pendingGuildBankDeposit();if(current()){setPending(saved);setCheckedScope(scope);}}
   catch{if(current())setCheckedScope(null);}
  }finally{flight.current=false;if(alive.current)setBusy(false);}
 };
 return <GameModalSurface visible={!!resourceId} presentation="dialog" reduceMotion={playerState?.settings.reduceMotion}
  surfaceStyle={{maxHeight:height*.86}} dismissOnBackdrop={!busy} onClose={close}>
  <GameModalHeader domain="social" title={targetName} onClose={close} closeDisabled={busy}/>
  {resourceId?<ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.body}>
   <View style={s.summary}>
    {resourceId==='gold'?<GoldIcon size={44}/>:<ResourceArtwork itemId={resourceId} size={44} framed={false}/>}
    <View style={s.flex}><Text style={s.title}>{resourceName(resourceId)}</Text><Text style={s.copy}>{ui('{count} stored in the shared Bank',{count:bankAmount.toLocaleString(language)})}</Text></View>
   </View>
   <Text style={s.copy}>{ui('Can donate')}: {max.toLocaleString(language)}</Text>
   {error?<Text accessibilityRole="alert" style={s.warn}>{error}</Text>:null}
   {!!notice?<><Text accessibilityRole="alert" style={s.success}>{notice}</Text><GameButton title={ui('Back')} disabled={busy} onPress={close}/></>:
    checkedScope!==scope?<GameButton compact tone="secondary" title={ui('Retry')} disabled={busy} onPress={()=>setRetry(value=>value+1)}/>:
    pending?<View style={s.warning}>
     <Text style={s.copy}>{ui('{amount} {resource} · Retry the saved receipt. Do not create a second donation.',{amount:pending.amount.toLocaleString(language),resource:resourceName(pending.resourceId)})}</Text>
     <GameButton title={ui('Retry saved deposit')} disabled={busy} loading={busy} onPress={()=>void submit(pending,true)}/>
     <GameButton title={ui('Back')} tone="secondary" disabled={busy} onPress={close}/>
    </View>:<>
     <Text style={s.title}>{ui('Donation amount')}</Text>
     <TextInput value={quantity} onChangeText={setQuantity} selectTextOnFocus keyboardType="number-pad" maxLength={7}
      accessibilityLabel={ui('Guild Bank donation amount')} style={s.input} editable={ready&&max>0}/>
     <View style={s.presets}>{[1,10,'Half' as const,'Max' as const].map(choice=>{
      const value=String(choice==='Max'?max:choice==='Half'?Math.max(1,Math.floor(max/2)):Math.min(max,choice));
      return <View key={choice} style={s.flex}><GameButton compact tone="secondary" title={typeof choice==='number'?String(choice):ui(choice)} selected={quantity===value} disabled={!ready||max<=0} onPress={()=>setQuantity(value)}/></View>;
     })}</View>
     {max<=0?<Text style={s.warn}>{offer.missing>0?ui('No unlocked stock available to donate.'):ui('The Guild Bank has enough for current requirements. Upcoming construction unlocks at its required Guild Level.')}</Text>:!valid?<Text style={s.warn}>{ui('Enter a whole number between 1 and {max}.',{max:max.toLocaleString(language)})}</Text>:null}
     <View style={s.preview}><View style={s.flex}><Text style={s.copy}>{ui('Guild Bank')}</Text><Text style={s.title}>{bankAmount.toLocaleString(language)}{valid?' → '+(bankAmount+amount).toLocaleString(language):''}</Text></View>
      <View style={s.flex}><Text style={s.copy}>{ui('Available unlocked: {count}',{count:available===null?'—':available.toLocaleString(language)})}</Text><Text style={s.title}>{available===null?'—':available.toLocaleString(language)}{valid&&available!==null?' → '+(available-amount).toLocaleString(language):''}</Text></View></View>
     <Text style={s.warn}>{ui('This donation is permanent and cannot be withdrawn. Guild Construction or Guild Skills can spend it separately.')}</Text>
     <View style={[s.actions,stackActions&&s.stackActions]}><View style={stackActions?s.fullWidth:s.flex}><GameButton title={ui('Cancel')} tone="secondary" disabled={busy} onPress={close}/></View><View style={stackActions?s.fullWidth:s.actionPrimary}><GameButton title={valid?ui('Donate {amount}',{amount:amount.toLocaleString(language)}):ui('Confirm donation')} accessibilityLabel={ui('Confirm donation')} disabled={!valid||!ready} loading={busy} onPress={()=>void submit({resourceId,amount})}/></View></View>
    </>}
  </ScrollView>:null}
 </GameModalSurface>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 body:{gap:10,padding:12},summary:{flexDirection:'row',alignItems:'center',gap:10},flex:{flex:1,minWidth:0},
 title:{fontSize:14,lineHeight:20,fontWeight:'800',color:C.text},copy:{fontSize:12,lineHeight:18,color:C.muted},
 input:{minHeight:48,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,paddingHorizontal:12,color:C.text,backgroundColor:C.inputBg,fontSize:16},
 actions:{flexDirection:'row',gap:8},stackActions:{flexDirection:'column',alignItems:'stretch'},fullWidth:{width:'100%'},actionPrimary:{flex:1.6,minWidth:0},presets:{flexDirection:'row',flexWrap:'wrap',gap:7},preview:{flexDirection:'row',flexWrap:'wrap',gap:12,padding:10,borderRadius:8,backgroundColor:C.panel},warning:{padding:10,borderRadius:8,gap:8,backgroundColor:C.warningSurface},
 warn:{color:C.warning,fontSize:12,lineHeight:18},success:{color:C.good,fontSize:13,lineHeight:19,fontWeight:'700'},
});}
