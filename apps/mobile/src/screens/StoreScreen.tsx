import {useMemo,useRef,useState} from 'react';
import {ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {GooglePlayCommercePanel} from '../components/GooglePlayCommercePanel';
import {GameButton} from '../components/GameButton';
import {LineworkIcon} from '../components/LineworkIcon';
import {DisclosureV2,ScreenTitleV2,TabsV2} from '../components/GameUiV2';
import {recentScreenText} from '../i18n/recent-screens';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {StoreCosmeticsCatalog} from '../components/StoreCosmeticsCatalog';
import {PROFILE_COSMETICS_STORE_RELEASED} from '../core/release-flags';
import type {GameState} from '../core/types';
import {profileText} from '../i18n/profile';
import {accountText} from '../i18n/account';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,type ThemeColors} from '../theme/theme';

type Props={
 state:GameState;
 onChange:(next:GameState)=>void;
 online?:boolean;
 onRefreshCommerce?:(expectedAccountId:string)=>Promise<void>;
 onRedeemCode?:(code:string)=>Promise<string|void>|string|void;
};
type StoreSection='Memberships'|'Cosmetics';
// Fully authored below, but never player-visible until its dedicated release gate is approved.
const STORE_COSMETICS_VISIBLE=PROFILE_COSMETICS_STORE_RELEASED;

/** Store remains independent of Settings. Billing stays mounted when switching
 * categories so purchase and restoration callbacks are never lost. */
export function StoreScreen({state,onChange,online=false,onRefreshCommerce,onRedeemCode}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const a=(text:string)=>accountText(state.settings.language,text);
 const {width,fontScale}=useWindowDimensions();
 const stackRedeem=state.settings.language==='de'&&(width<=380||Math.max(fontScale,state.settings.textScale)>=1.2);
 const cosmeticCopy=(source:string)=>state.settings.language==='de'?profileText('de',source):source;
 const [section,setSection]=useState<StoreSection>('Memberships');
 const scrollRef=useRef<ScrollViewInstance>(null);
 const changeSection=(next:StoreSection)=>{setSection(next);scrollRef.current?.scrollTo({y:0,animated:false});};
 const [showPromoCode,setShowPromoCode]=useState(false);
 const [code,setCode]=useState(''),[status,setStatus]=useState(''),[redeeming,setRedeeming]=useState(false);
 const redeemFlight=useRef(false);
 const redeem=async()=>{
  const normalized=code.trim().toUpperCase();
  if(!normalized||redeemFlight.current||!onRedeemCode)return;
  redeemFlight.current=true;setStatus('');setRedeeming(true);
  try{
   const result=await onRedeemCode(normalized);
   setStatus(result??a('Code submitted.'));
   setCode('');
  }catch(error){setStatus(error instanceof Error?error.message:a('Unable to redeem this code.'));}
  finally{redeemFlight.current=false;setRedeeming(false);}
 };
 return <ScrollView ref={scrollRef} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <View style={s.hero}>
   <ScreenTitleV2 title={a('The Realm Store')} domain="events" summary={a('Permanent upgrades and optional Supporter benefits.')} trailing={<View pointerEvents="none" style={s.heroAccent}><LineworkIcon name="skills" size={34} tint={gameplayAccentV2(C,'events')}/></View>}/>
   <Text style={s.heroFooter}>{recentScreenText(state.settings.language,'No paid premium currency · no paid PvP power')}</Text>
  </View>
  {STORE_COSMETICS_VISIBLE?<View accessibilityLabel={cosmeticCopy("Store categories")}><TabsV2 domain="events" active={section} onChange={changeSection} options={[{id:'Memberships' as const,label:cosmeticCopy('Memberships')},{id:'Cosmetics' as const,label:cosmeticCopy('Cosmetics')}]}/></View>:null}
  <View style={section==='Memberships'?s.visible:s.hidden}>
   <GooglePlayCommercePanel state={state} onChange={onChange} online={online} onRefreshCommerce={onRefreshCommerce}/>
   <DisclosureV2 title={a('Redeem code')} expanded={showPromoCode} onToggle={()=>setShowPromoCode(value=>!value)}>
    <View style={s.redeemContent}>
     <Text style={s.redeemDescription}>{a('Enter a promotional code from an official VELDRYN announcement or event.')}</Text>
     <View style={[s.redeemRow,stackRedeem&&s.redeemStack]}>
      <TextInput accessibilityLabel={a('Redeem code')} autoCapitalize="characters" autoCorrect={false} maxLength={64} value={code} onChangeText={value=>{setCode(value.replace(/\s/g,''));setStatus('')}} placeholder={recentScreenText(state.settings.language,'Enter code')} placeholderTextColor={C.muted} style={[s.codeInput,stackRedeem&&s.codeInputStack]}/>
      <GameButton compact loading={redeeming} title={redeeming?a('Checking…'):a('Redeem')} disabled={!code.trim()||redeeming||!onRedeemCode} onPress={()=>void redeem()}/>
     </View>
     {!onRedeemCode?<Text style={s.redeemStatus}>{a('Code redemption will be available when Live-Ops redemption is enabled.')}</Text>:null}
     {status?<Text accessibilityLiveRegion="polite" style={[s.redeemStatus,{color:gameplayAccentV2(C,'events')}]}>{status}</Text>:null}
    </View>
   </DisclosureV2>
  </View>
  {STORE_COSMETICS_VISIBLE&&section==='Cosmetics'?<StoreCosmeticsCatalog state={state}/>:null}
 </ScrollView>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:12,paddingBottom:110},
 visible:{gap:12},hidden:{display:'none'},
 hero:{gap:8,paddingBottom:12,borderBottomWidth:1,borderBottomColor:C.line},
 heroAccent:{opacity:.5},
 heroFooter:{...typography.caption,fontWeight:'700',color:C.good},
 redeemContent:{gap:8,paddingTop:9,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 redeemDescription:{...typography.caption,color:C.muted,lineHeight:18},
 redeemRow:{flexDirection:'row',alignItems:'center',gap:8},
 redeemStack:{flexDirection:'column',alignItems:'stretch'},codeInputStack:{flex:0,width:'100%'},
 codeInput:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:12,fontSize:15,fontWeight:'700',color:C.text,backgroundColor:C.inputBg},
 redeemStatus:{...typography.caption,color:C.muted,lineHeight:17},
});}
