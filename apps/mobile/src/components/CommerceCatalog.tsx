import {contentText} from '../i18n/content-text';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {accountText} from '../i18n/account';
import {recentScreenText} from '../i18n/recent-screens';
import {commerceDisplayText} from '../i18n/commerce-display-de';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {CommerceProductRow} from './CommerceProductRow';
import {CommerceBenefitsComparison} from './CommerceBenefitsComparison';
import {CommerceProductBadge} from './CommerceProductBadge';
import {CommerceNameGallery,CommercePackageBenefits} from './CommercePackageBenefits';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {COMMERCE_PRODUCT_BONUSES,SUPPORTER_PLANS,commerceProduct,type CommerceProductId,type SupporterPlanId} from '../content/commerce-products';
import type {ServerCommerceEntitlements} from '../core/account-entitlements';
import {premiumProductRows} from '../core/commerce-presentation';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,type ThemeColors} from '../theme/theme';

export function CommerceCatalog({language:languageOverride,owned,checking=false,ready,signedIn=true,reduceMotion=false,textScale=1,billingStore='google',price,supporterPlanPrice,supporterPlanAvailable,available,onBuy}:{language?:Language;
 owned:ServerCommerceEntitlements|undefined;checking?:boolean;ready:boolean;signedIn?:boolean;reduceMotion?:boolean;textScale?:number;
 billingStore?:'google'|'apple';
 price:(id:CommerceProductId)=>string;
 supporterPlanPrice?:(plan:SupporterPlanId)=>string;
 supporterPlanAvailable?:(plan:SupporterPlanId)=>boolean;
 available:(id:CommerceProductId)=>boolean;
 onBuy:(id:CommerceProductId,plan?:SupporterPlanId)=>void;
}){
 const contextLanguage=useGameLanguage(),language=languageOverride??contextLanguage;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);
 const de=(source:string,params:Record<string,string|number>={})=>commerceDisplayText(language,source,params);
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const effectiveScale=Math.max(fontScale,textScale),stackRows=width<360||effectiveScale>=1.25,stackComparison=width<(language==='en'?390:440)||effectiveScale>=1.15;
 const stackModal=width<360||effectiveScale>=1.25,stackPlans=width<(language==='en'?390:440)||effectiveScale>=1.15;
 const [selected,setSelected]=useState<CommerceProductId|null>(null);
 const [selectedPlan,setSelectedPlan]=useState<SupporterPlanId>('monthly');
 const rows=premiumProductRows(owned,checking);
 const active=rows.filter(row=>row.owned).length;
 const current=selected?rows.find(row=>row.id===selected):undefined;
 const definition=selected?commerceProduct(selected):undefined;
 const bonuses=selected?COMMERCE_PRODUCT_BONUSES[selected]:undefined;
 const planAvailable=current?.id==='supporter_monthly'&&supporterPlanAvailable?supporterPlanAvailable(selectedPlan):true;
 const disabled=!current||!ready||!current.confirmed||current.owned||!available(current.id)||!planAvailable;
 const reason=!signedIn?'Secure your account or sign in before purchasing.'
   :!owned?'Ownership must be checked before checkout.'
   :!available(current?.id??'vip')?(billingStore==='apple'?'This product is not currently available from the App Store.':'This product is not currently available from Google Play.')
   :!ready?'Checkout is unavailable while purchases are being checked.'
   :null;
 const rowPrice=(row:typeof rows[number])=>row.owned?(row.id==='supporter_monthly'?supporterExpiry(owned?.supporterExpiresAt,language):a('Permanent access')):a(price(row.id));
 const confirm=()=>{if(!current||disabled)return;const id=current.id;const plan=id==='supporter_monthly'?selectedPlan:undefined;setSelected(null);setSelectedPlan('monthly');onBuy(id,plan);};
 return <View style={s.root}>
  <View style={[s.ownership,{backgroundColor:C.panelRaised,borderColor:C.lineStrong}]}>
   <View style={s.between}><Text accessibilityRole="header" style={[s.eyebrow,s.flex]}>{recentScreenText(language,'Your account benefits')}</Text><Text style={[s.count,{color:owned?C.good:C.muted}]}>{owned?`${active}/3`:'—'}</Text></View>
   <Text style={s.copy}>{de(!signedIn?'Secure your account to buy':!owned?'Checking verified ownership…':'One-time purchases · VIP and VIP+ stack')}</Text>
   {owned?<Text style={s.copy}>{de('Additional benefits while active · Stacks with permanent upgrades')}</Text>:null}
  </View>
  {rows.map(row=><CommerceProductRow key={row.id} language={language} productId={row.id} price={rowPrice(row)} owned={row.owned} confirmed={row.confirmed} stack={stackRows} onDetails={()=>{setSelectedPlan('monthly');setSelected(row.id)}}/>)}
  <CommerceBenefitsComparison language={language} stack={stackComparison}/>

  <GameModalSurface visible={selected!==null} presentation="dialog" surfaceStyle={s.dialog} reduceMotion={reduceMotion} onClose={()=>setSelected(null)}>
   {current&&definition&&bonuses?<View style={s.modalShell}>
    <GameModalHeader closeHitSlop={2} leading={<CommerceProductBadge productId={current.id} size={42}/>} title={contentText(language,definition.name)} onClose={()=>setSelected(null)}/>
    <Text style={s.modalNote}>{a(bonuses.note)}</Text>
    <ScrollView style={s.modalScroll} contentContainerStyle={s.modalBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <CommerceNameGallery productId={current.id} language={language} stack={stackModal}/>
     {current.id==='supporter_monthly'&&supporterPlanPrice&&!current.owned?<>
      <Text style={s.modalHeading}>{de('Choose your plan')}</Text>
      <View accessibilityRole="radiogroup" style={[s.planPicker,stackPlans&&s.planStack]}>{SUPPORTER_PLANS.map(plan=>{
       const isSelected=selectedPlan===plan.id;
       const planIsAvailable=supporterPlanAvailable?supporterPlanAvailable(plan.id):true;
       return <Pressable key={plan.id} accessibilityRole="radio" accessibilityState={{checked:isSelected,disabled:!planIsAvailable}} disabled={!planIsAvailable}
        onPress={()=>setSelectedPlan(plan.id)}
        style={[s.planOption,stackPlans&&s.planOptionStack,{borderColor:isSelected?C.warning:C.line,backgroundColor:isSelected?C.warningSurface:C.panel2},!planIsAvailable&&{opacity:.45}]}>
        <View style={[s.planHeader,stackPlans&&s.planHeaderStack]}>
         <Text style={[s.planLabel,{color:isSelected?C.text:C.muted}]}>{de(plan.label)}</Text><Text style={[s.planPrice,{color:C.text}]}>{planIsAvailable?supporterPlanPrice(plan.id):a('Unavailable')}</Text>
         {planIsAvailable&&plan.savingsLabel?<View style={[s.planBadge,{backgroundColor:C.warning}]}><Text style={s.planBadgeText}>{de(plan.savingsLabel)}</Text></View>:null}
        </View>
        {planIsAvailable&&plan.id==='semi_annual'?<Text style={[s.planBest,{color:C.warning}]}>{de('Best value')}</Text>:null}
       </Pressable>;
      })}</View>
     </>:null}
     <Text accessibilityRole="header" style={s.modalHeading}>{de('Included benefits')}</Text>
     <CommercePackageBenefits productId={current.id} language={language} stack={stackModal}/>
    </ScrollView>
    <View style={[s.modalFooter,{borderColor:C.line}]}>
     <View style={s.between}><Text style={s.copy}>{billingStore==='apple'?'App Store':'Google Play'}</Text><Text style={s.modalPrice}>{current.id==='supporter_monthly'&&supporterPlanPrice&&!current.owned?(planAvailable?supporterPlanPrice(selectedPlan):a('Unavailable')):rowPrice(current)}</Text></View>
     {current.owned?<Text style={[s.availability,{color:C.good}]}>{de(current.id==='supporter_monthly'?'Supporter benefits are currently active.':'This purchase is permanently owned by your account.')}</Text>:reason?<Text style={[s.availability,{color:C.warning}]}>{de(reason)}</Text>:null}
     <GameButton style={s.purchaseAction} title={current.owned?(current.id==='supporter_monthly'?a('Active'):a('Owned')):!current.confirmed?a('Checking…'):current.id==='supporter_monthly'?a('Subscribe'):a(current.action)}
      disabled={disabled} onPress={confirm}/>

     <Text style={s.disclaimer}>{de(billingStore==='apple'?'Payment and final price are confirmed in the App Store. Purchases are verified against your signed-in VELDRYN account.':'Payment and final price are confirmed in Google Play. Purchases are verified against your signed-in VELDRYN account.')}</Text>
    </View>
   </View>:null}
  </GameModalSurface>
 </View>;
}
function supporterExpiry(value:string|null|undefined,language:Language){
 const expiry=Date.parse(value??'');
 return Number.isFinite(expiry)?accountText(language,'Access until {date}',{date:new Date(expiry).toLocaleDateString(language,{year:'numeric',month:'short',day:'numeric'})}):accountText(language,'Active');
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:6},flex:{flex:1,minWidth:0},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8},
 ownership:{gap:3,padding:8,borderWidth:1,borderRadius:radii.md},
 eyebrow:{fontSize:14,lineHeight:19,fontWeight:'800',color:gameplayAccentV2(C,'events')},
 ownershipText:{fontSize:12,lineHeight:18,color:C.muted,marginTop:3},
 count:{fontSize:15,lineHeight:20,fontWeight:'900'},
 copy:{fontSize:11,lineHeight:17,color:C.muted},
 dialog:{maxWidth:520,padding:12},modalShell:{gap:6,minWidth:0,minHeight:0,flexShrink:1},modalNote:{fontSize:12,lineHeight:17,color:C.muted},
 modalScroll:{flexGrow:0,flexShrink:1,minHeight:0},modalBody:{gap:7,paddingBottom:4},
 modalHeading:{fontSize:13,lineHeight:19,fontWeight:'900',color:C.text},
 planPicker:{flexDirection:'row',gap:5},planStack:{flexDirection:'column'},
 planOption:{flex:1,minWidth:0,minHeight:48,justifyContent:'center',padding:7,borderWidth:1.5,borderRadius:radii.md,gap:3},
 planOptionStack:{flexGrow:0,flexShrink:0},planHeader:{alignItems:'center',justifyContent:'center',gap:2},planHeaderStack:{flexDirection:'row',justifyContent:'space-between',flexWrap:'wrap',gap:6},
 planLabel:{fontSize:12,lineHeight:17,fontWeight:'800',textAlign:'center'},
 planPrice:{fontSize:11,lineHeight:16,fontWeight:'700',color:C.text,textAlign:'center'},
 planBadge:{alignSelf:'flex-start',paddingHorizontal:6,paddingVertical:2,borderRadius:5},
 planBadgeText:{fontSize:10,lineHeight:14,fontWeight:'900',color:'#fff'},
 planBest:{fontSize:10,lineHeight:14,fontWeight:'800'},
 modalFooter:{paddingTop:8,borderTopWidth:1,gap:6},purchaseAction:{minHeight:48},
 modalPrice:{flexShrink:1,fontSize:14,lineHeight:20,fontWeight:'900',color:C.text,textAlign:'right'},
 availability:{fontSize:11,lineHeight:16,fontWeight:'700'},
 disclaimer:{fontSize:11,lineHeight:15,color:C.muted,textAlign:'center'},
});}
