import {useMemo,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {GooglePlayCommercePanel} from '../components/GooglePlayCommercePanel';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {UiIcon} from '../components/UiIcon';
import {LineworkIcon} from '../components/LineworkIcon';
import {BoardTabs} from '../components/BoardTabs';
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
 const compactGerman=state.settings.language==='de'&&width<=380&&Math.max(fontScale,state.settings.textScale)<=1;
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
   <View pointerEvents="none" style={s.heroAccent}><LineworkIcon name="skills" size={38} tint={C.accentSoft}/></View>
   <Text style={s.eyebrow}>{a('SUPPORT THE ADVENTURE')}</Text>
   <Text accessibilityRole="header" style={[s.heroTitle,compactGerman&&s.heroTitleCompact]}>{a('The Realm Store')}</Text>
   <Text style={s.heroDescription}>{a('Permanent upgrades and optional Supporter benefits.')}</Text>
   <Text style={s.heroFooter}>{a('NO PAID PREMIUM CURRENCY · NO PAID PVP POWER')}</Text>
  </View>
  {STORE_COSMETICS_VISIBLE?<BoardTabs compact label={cosmeticCopy("Store categories")} items={[{id:'Memberships',label:cosmeticCopy('Memberships')},{id:'Cosmetics',label:cosmeticCopy('Cosmetics')}] as const} value={section} onChange={changeSection}/>:null}
  <View style={section==='Memberships'?s.visible:s.hidden}>
   <GooglePlayCommercePanel state={state} onChange={onChange} online={online} onRefreshCommerce={onRefreshCommerce}/>
   <Panel>
    <Pressable accessibilityRole="button" accessibilityLabel={a('Redeem code')} accessibilityState={{expanded:showPromoCode}} onPress={()=>setShowPromoCode(value=>!value)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
     <Text style={s.disclosureTitle}>{a('Redeem code')}</Text>
     <UiIcon name={showPromoCode?'close':'next'} size={24}/>
    </Pressable>
    {showPromoCode?<View style={s.redeemContent}>
     <Text style={s.redeemDescription}>{a('Enter a promotional code from an official VELDRYN announcement or event.')}</Text>
     <View style={[s.redeemRow,stackRedeem&&s.redeemStack]}>
      <TextInput accessibilityLabel={a('Redeem code')} autoCapitalize="characters" autoCorrect={false} maxLength={64} value={code} onChangeText={value=>{setCode(value.replace(/\s/g,''));setStatus('')}} placeholder={a('ENTER CODE')} placeholderTextColor={C.muted} style={[s.codeInput,stackRedeem&&s.codeInputStack]}/>
      <GameButton compact loading={redeeming} title={redeeming?a('Checking…'):a('Redeem')} disabled={!code.trim()||redeeming||!onRedeemCode} onPress={()=>void redeem()}/>
     </View>
     {!onRedeemCode?<Text style={s.redeemStatus}>{a('Code redemption will be available when Live-Ops redemption is enabled.')}</Text>:null}
     {status?<Text accessibilityLiveRegion="polite" style={[s.redeemStatus,{color:C.info}]}>{status}</Text>:null}
    </View>:null}
   </Panel>
  </View>
  {STORE_COSMETICS_VISIBLE&&section==='Cosmetics'?<StoreCosmeticsCatalog state={state}/>:null}
 </ScrollView>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:12,paddingBottom:110},
 visible:{gap:12},hidden:{display:'none'},
 hero:{position:'relative',overflow:'hidden',gap:7,padding:15,minHeight:146,borderRadius:12,borderWidth:1,borderColor:C.warning,backgroundColor:C.panelRaised},
 heroAccent:{position:'absolute',right:-8,top:-42,opacity:.12},
 heroSymbol:{fontSize:160,lineHeight:170,fontWeight:'900'},
 eyebrow:{fontSize:10,lineHeight:15,letterSpacing:1.1,fontWeight:'900',color:C.warning},
 heroTitle:{fontSize:23,lineHeight:30,fontWeight:'800',color:C.text,maxWidth:285},
 heroTitleCompact:{fontSize:22,lineHeight:29},
 heroDescription:{fontSize:12,lineHeight:18,color:C.muted,maxWidth:310},
 heroFooter:{fontSize:9,lineHeight:14,fontWeight:'800',letterSpacing:.55,color:C.good,marginTop:3},
 disclosure:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 disclosureTitle:{...typography.bodyStrong,color:C.text},
 disclosureArrow:{fontSize:18,fontWeight:'800',color:C.accent},
 redeemContent:{gap:8,paddingTop:9,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 redeemDescription:{...typography.caption,color:C.muted,lineHeight:18},
 redeemRow:{flexDirection:'row',alignItems:'center',gap:8},
 redeemStack:{flexDirection:'column',alignItems:'stretch'},codeInputStack:{flex:0,width:'100%'},
 codeInput:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:10,paddingHorizontal:12,fontSize:15,fontWeight:'700',letterSpacing:1,color:C.text,backgroundColor:C.inputBg},
 redeemStatus:{...typography.caption,color:C.muted,lineHeight:17},
 pressed:{opacity:.76},
});}
