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
import {CommerceProductBadge} from './CommerceProductBadge';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {COMMERCE_PRODUCT_BONUSES,SUPPORTER_PLANS,commerceProduct,type CommerceProductId,type SupporterPlanId} from '../content/commerce-products';
import type {ServerCommerceEntitlements} from '../core/account-entitlements';
import {premiumProductRows} from '../core/commerce-presentation';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,type ThemeColors} from '../theme/theme';

export function CommerceCatalog({language:languageOverride,owned,checking=false,ready,signedIn=true,reduceMotion=false,billingStore='google',price,supporterPlanPrice,supporterPlanAvailable,available,onBuy}:{language?:Language;
 owned:ServerCommerceEntitlements|undefined;checking?:boolean;ready:boolean;signedIn?:boolean;reduceMotion?:boolean;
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
 const {width,height,fontScale}=useWindowDimensions();
 const twoColumns=width>=(language==='de'?440:390)&&fontScale<(language==='de'?1.2:1.35);
 const [selected,setSelected]=useState<CommerceProductId|null>(null);
 const [selectedPlan,setSelectedPlan]=useState<SupporterPlanId>('monthly');
 const rows=premiumProductRows(owned,checking);
 const permanent=rows.filter(row=>row.id!=='supporter_monthly');
 const supporter=rows.find(row=>row.id==='supporter_monthly')!;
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
   <View style={s.between}><View style={s.flex}><Text style={s.eyebrow}>{recentScreenText(language,'Your account benefits')}</Text><Text style={s.ownershipText}>{de(!signedIn?'Secure your account to buy':!owned?'Checking verified ownership…':active?'Your active and permanent upgrades':'Your adventure starts here')}</Text></View>
    <Text style={[s.count,{color:owned?C.good:C.muted}]}>{owned?`${active}/3`:'—'}</Text>
   </View>
   <View style={s.chips}>{rows.map(row=><View key={row.id} style={[s.chip,{borderColor:row.owned?C.good:C.line,backgroundColor:row.owned?C.goodSurface:C.panel2}]}><Text style={[s.chipText,{color:row.owned?C.good:C.muted}]}>{!owned?'○':row.owned?'✓':'○'} {contentText(language,row.title)}</Text></View>)}</View>
  </View>
  <View style={s.heading}><Text accessibilityRole="header" style={s.title}>{de('Permanent Upgrades')}</Text><Text style={s.copy}>{de('One-time purchases · VIP and VIP+ stack')}</Text></View>
  <View style={[s.permanent,twoColumns&&s.twoColumns]}>{permanent.map(row=><View key={row.id} style={twoColumns?s.column:undefined}>
   <CommerceProductRow language={language} productId={row.id} price={rowPrice(row)} owned={row.owned} confirmed={row.confirmed} compact={twoColumns} onDetails={()=>setSelected(row.id)}/>
  </View>)}</View>
  <View style={s.heading}><Text accessibilityRole="header" style={s.title}>{de('Supporter')}</Text><Text style={s.copy}>{de('Additional benefits while active · Stacks with permanent upgrades')}</Text></View>
  <CommerceProductRow language={language} productId={supporter.id} price={rowPrice(supporter)} owned={supporter.owned} confirmed={supporter.confirmed} onDetails={()=>setSelected(supporter.id)}/>

  <GameModalSurface visible={selected!==null} presentation="sheet" reduceMotion={reduceMotion} onClose={()=>setSelected(null)}>
   {current&&definition&&bonuses?<View style={s.modalShell}>
    <GameModalHeader eyebrow={de(definition.billing==='subscription'?'SUBSCRIPTION':'ONE-TIME UPGRADE')} title={contentText(language,definition.name)} onClose={()=>setSelected(null)}/>
    <ScrollView style={{maxHeight:Math.max(180,height*.46)}} contentContainerStyle={s.modalBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <View style={[s.modalHero,{borderColor:C.lineStrong,backgroundColor:C.panelRaised}]}>
      <View style={[s.modalIcon,{borderColor:current.id==='supporter_monthly'?C.warning:current.id==='vip_plus'?C.special:gameplayAccentV2(C,'events'),backgroundColor:C.panel2}]}>
       <CommerceProductBadge productId={current.id} size={52}/>
      </View>
      <View style={s.flex}><Text style={s.modalTitle}>{contentText(language,definition.name)}</Text><Text style={s.copy}>{de(definition.description)}</Text></View>
     </View>
     {current.id==='supporter_monthly'&&supporterPlanPrice&&!current.owned?<>
      <Text style={s.modalHeading}>{de('Choose your plan')}</Text>
      <View style={s.planPicker}>{SUPPORTER_PLANS.map(plan=>{
       const isSelected=selectedPlan===plan.id;
       const planIsAvailable=supporterPlanAvailable?supporterPlanAvailable(plan.id):true;
       return <Pressable key={plan.id} accessibilityRole="radio" accessibilityState={{checked:isSelected}} disabled={!planIsAvailable}
        onPress={()=>setSelectedPlan(plan.id)}
        style={[s.planOption,{borderColor:isSelected?C.warning:C.line,backgroundColor:isSelected?C.warningSurface:C.panel2},!planIsAvailable&&{opacity:.45}]}>
        <View style={s.planHeader}>
         <Text style={[s.planLabel,{color:isSelected?C.text:C.muted}]}>{de(plan.label)}</Text>
         {plan.savingsLabel?<View style={[s.planBadge,{backgroundColor:C.warning}]}><Text style={s.planBadgeText}>{de(plan.savingsLabel)}</Text></View>:null}
        </View>
        <Text style={[s.planPrice,{color:C.text}]}>{supporterPlanPrice(plan.id)}</Text>
        {plan.id==='semi_annual'?<Text style={[s.planBest,{color:C.warning}]}>{de('Best value')}</Text>:null}
       </Pressable>;
      })}</View>
     </>:null}
     <View style={s.between}><Text style={s.modalHeading}>{de('Included benefits')}</Text><Text style={s.copy}>{de('{count} benefits',{count:bonuses.items.length})}</Text></View>
     {bonuses.items.map(item=><View key={item} style={s.benefit}><Text style={s.benefitTick}>✓</Text><Text style={s.benefitText}>{a(item)}</Text></View>)}
     <Text style={s.copy}>{a(bonuses.note)}</Text>
    </ScrollView>
    <View style={[s.modalFooter,{borderColor:C.line}]}>
     <View style={s.between}><Text style={s.copy}>{billingStore==='apple'?'App Store':'Google Play'}</Text><Text style={s.modalPrice}>{current.id==='supporter_monthly'&&supporterPlanPrice&&!current.owned?supporterPlanPrice(selectedPlan):rowPrice(current)}</Text></View>
     {current.owned?<Text style={[s.availability,{color:C.good}]}>{de(current.id==='supporter_monthly'?'Supporter benefits are currently active.':'This purchase is permanently owned by your account.')}</Text>:reason?<Text style={[s.availability,{color:C.warning}]}>{de(reason)}</Text>:null}
     <GameButton title={current.owned?(current.id==='supporter_monthly'?a('Active'):a('Owned')):!current.confirmed?a('Checking…'):current.id==='supporter_monthly'?a('Subscribe'):a(current.action)}
      disabled={disabled} onPress={confirm}/>
     <GameButton compact title={a('Close')} tone="secondary" onPress={()=>setSelected(null)}/>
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
 root:{gap:11},flex:{flex:1,minWidth:0},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 ownership:{gap:10,padding:12,borderWidth:1,borderRadius:radii.md},
 eyebrow:{fontSize:14,lineHeight:19,fontWeight:'800',color:gameplayAccentV2(C,'events')},
 ownershipText:{fontSize:12,lineHeight:18,color:C.muted,marginTop:3},
 count:{fontSize:19,lineHeight:24,fontWeight:'900'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{borderWidth:1,borderRadius:7,paddingHorizontal:8,paddingVertical:6},
 chipText:{fontSize:11,lineHeight:15,fontWeight:'800'},
 heading:{gap:3,marginTop:2},
 title:{fontSize:16,lineHeight:22,fontWeight:'800',color:C.text},
 copy:{fontSize:11,lineHeight:17,color:C.muted},
 permanent:{gap:9},twoColumns:{flexDirection:'row'},column:{flex:1,minWidth:0},
 modalShell:{gap:9,minWidth:0},
 modalBody:{gap:10,paddingBottom:12},
 modalHero:{flexDirection:'row',alignItems:'center',gap:10,padding:11,borderWidth:1,borderRadius:radii.md},
 modalIcon:{width:62,height:62,borderWidth:1,borderRadius:radii.md,alignItems:'center',justifyContent:'center'},
 modalTitle:{fontSize:17,lineHeight:23,fontWeight:'800',color:C.text},
 modalHeading:{fontSize:13,lineHeight:19,fontWeight:'900',color:C.text},
 benefit:{flexDirection:'row',alignItems:'flex-start',gap:8,minHeight:29,paddingVertical:6,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 benefitTick:{fontSize:13,color:C.good,fontWeight:'800'},
 benefitText:{flex:1,minWidth:0,fontSize:12,lineHeight:18,color:C.text},
 planPicker:{gap:8},
 planOption:{padding:10,borderWidth:1.5,borderRadius:radii.md,gap:4},
 planHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 planLabel:{fontSize:13,lineHeight:18,fontWeight:'800'},
 planPrice:{fontSize:12,lineHeight:17,fontWeight:'700',color:C.text},
 planBadge:{alignSelf:'flex-start',paddingHorizontal:6,paddingVertical:2,borderRadius:5},
 planBadgeText:{fontSize:10,lineHeight:14,fontWeight:'900',color:'#fff'},
 planBest:{fontSize:10,lineHeight:14,fontWeight:'800'},
 modalFooter:{paddingTop:10,paddingBottom:12,borderTopWidth:1,gap:9},
 modalPrice:{flexShrink:1,fontSize:14,lineHeight:20,fontWeight:'900',color:C.text,textAlign:'right'},
 availability:{fontSize:11,lineHeight:16,fontWeight:'700'},
 disclaimer:{fontSize:11,lineHeight:15,color:C.muted,textAlign:'center'},
});}
