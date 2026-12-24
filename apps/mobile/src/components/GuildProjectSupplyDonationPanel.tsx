import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {GameButton} from './GameButton';
import {FilterChipV2,ProgressLineV2,SectionHeadingV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {ResourceArtwork} from './ResourceArtwork';
import {useGameTheme} from '../theme/ThemeContext';
import {useOnlineGuildProjectUiText} from '../i18n/online-guild-project-ui';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import type {ThemeColors} from '../theme/theme';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import type {OnlineGuildProjectResourceGoal,OnlineGuildProjectSupplyItem,OnlineGuildProjectSupplyAllowance} from '../online/guild-projects-v18';

export function GuildProjectSupplyDonationPanel({goals,inventory,busy,personalShareCap,supplyAllowances,onDonate}:{
 goals:readonly OnlineGuildProjectResourceGoal[];
 inventory:readonly OnlineGuildProjectSupplyItem[];
 busy:boolean;
 /** Server snapshot's per-member share limit (1 for solo guilds, 0.5 for multi-member). */
 personalShareCap?:number;
 supplyAllowances?:readonly OnlineGuildProjectSupplyAllowance[];
 onDonate:(itemId:string,quantity:number)=>void;
}){
 const language=useGameLanguage(),ui=useOnlineGuildProjectUiText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [quantity,setQuantity]=useState('1');
 const activeGoals=goals.filter(goal=>goal.resourceId.startsWith('supply:')&&goal.current<goal.target);
 const available=inventory.filter(item=>item.available>0&&item.value>0&&
  activeGoals.some(goal=>goal.resourceId==='supply:'+item.category));
 const usable=available.find(item=>{
  const goal=activeGoals.find(row=>row.resourceId==='supply:'+item.category);
  const share=supplyAllowances?.find(row=>row.category===item.category);
  return !!goal&&(share?.remainingPersonal??Math.ceil(goal.target*(personalShareCap??1)))>=item.value
   &&goal.target-goal.current>=item.value;
 });
 const selected=available.find(item=>item.itemId===selectedId)??usable??available[0];
 const goal=activeGoals.find(row=>row.resourceId==='supply:'+selected?.category);
 const allowance=supplyAllowances?.find(row=>row.category===selected?.category);
 const goalRemaining=goal?Math.max(0,Math.min(goal.target-goal.current,allowance?.remainingGoal??Infinity)):0;
 // Always constrain quick entry by inventory, outstanding category supply and
 // the project's per-member cap. Previous donations remain server-authoritative.
 const share=Number.isFinite(personalShareCap)?Math.max(0,Math.min(1,personalShareCap!)):1;
 const personalSupplyCeiling=allowance?.remainingPersonal??(goal?Math.ceil(goal.target*share):0);
 const personalLimitReached=!!allowance&&allowance.remainingPersonal===0;
 const maxQuantity=selected&&goal&&selected.value>0?Math.max(0,Math.min(10000,Math.floor(selected.available),
  Math.floor(goalRemaining/selected.value),Math.floor(personalSupplyCeiling/selected.value))):0;
 const amount=Number(quantity),units=selected?amount*selected.value:0;
 useEffect(()=>{
  setQuantity(current=>{
   if(!current)return current; // Allow clearing the text input while editing.
   const entered=Number(current);
   return Number.isFinite(entered)&&entered>maxQuantity?String(maxQuantity):current;
  });
 },[maxQuantity,selected?.itemId]);
 const quantityProblem=!selected||!goal?null
  :personalLimitReached?ui('Your personal contribution limit is reached. Other members can finish this goal.')
  :maxQuantity<1?ui('No more of this material can be donated to this goal.')
  :!Number.isSafeInteger(amount)||amount<1?ui('Enter a positive whole number of resources.')
  :amount>10000?ui('You can donate up to 10,000 items at once.')
  :amount>selected.available?ui('You only have {count} eligible items available.',{count:selected.available.toLocaleString(language)})
  :units>goalRemaining?ui('That exceeds the remaining {count} supply needed.',{count:goalRemaining.toLocaleString(language)})
  :amount>maxQuantity?ui('The maximum available donation is {count} items.',{count:maxQuantity.toLocaleString(language)})
  :null;
 const valid=!!selected&&!!goal&&quantityProblem===null&&amount>=1;
 if(!goals.some(goal=>goal.resourceId.startsWith('supply:')))return null;
 return <View style={s.root}>
  <SectionHeadingV2 domain="quests">{ui('Supply donations')}</SectionHeadingV2>
  <Text style={s.muted}>{ui('Donated resources are permanently consumed to help your Guild.')}</Text>
  {goals.filter(row=>row.resourceId.startsWith('supply:')).map(row=>{
   const label=row.resourceId==='supply:wood'?ui('Wood supplies'):row.resourceId==='supply:fish'?ui('Food supplies'):ui('Ore supplies');
   const pct=row.target>0?Math.min(100,row.current/row.target*100):100;
   const personal=supplyAllowances?.find(entry=>row.resourceId==='supply:'+entry.category);
   return <View key={row.resourceId} style={s.goal}>
    <View style={s.between}><Text style={s.text}>{label}</Text><Text style={[s.amount,pct>=100&&s.done]}>{row.current.toLocaleString(language)} / {row.target.toLocaleString(language)}</Text></View>
    <ProgressLineV2 label={label} current={row.current} max={Math.max(1,row.target)} domain="quests" complete={pct>=100}/>
    {personal?<Text style={[s.muted,personal.remainingPersonal===0&&row.current<row.target&&s.limitReached]}>
     {personal.remainingPersonal===0&&row.current<row.target?ui('Personal limit reached'):
      ui('Your share: {donated} / {limit} supply',{donated:personal.donated.toLocaleString(language),limit:personal.personalLimit.toLocaleString(language)})}
    </Text>:null}
   </View>;
  })}
  {available.length?<View style={s.selector}>
   <Text accessibilityRole="header" style={s.headingSmall}>{ui('Your available materials')}</Text>
   <View style={s.options}>
    {available.map(item=><Pressable key={item.itemId} accessibilityRole="button"
     accessibilityLabel={ui('{name} · {count} owned · {value} supply each',{name:item.name,count:item.available,value:item.value})}
     accessibilityState={{selected:item.itemId===selected?.itemId}}
     disabled={busy} onPress={()=>{setSelectedId(item.itemId);setQuantity('1');}}
     style={({pressed})=>[s.option,selected?.itemId===item.itemId&&s.chosen,pressed&&s.pressed]}>
     <ItemIdentityV2 name={contentText(language,item.name)} artwork={<ResourceArtwork itemId={item.itemId} size={34} framed={false}/>} details={[item.available.toLocaleString(language)+' × '+item.value.toLocaleString(language)+' '+ui('supply')]}/>
    </Pressable>)}
   </View>
   <View style={s.between}>
    <Text style={s.headingSmall}>{ui('Quantity')}</Text>
    <TextInput value={quantity} onChangeText={next=>{
     const digits=next.replace(/\D/g,'');
     setQuantity(digits?String(Math.min(Number(digits),maxQuantity)):'' );
    }} keyboardType="number-pad"
     editable={!busy} maxLength={5} selectTextOnFocus
     accessibilityLabel={ui('Donation quantity')}
     style={s.quantity} placeholderTextColor={C.muted}/>
   </View>
   {selected&&goal?<View style={s.limitInfo}>
    <Text style={s.muted}>{ui('{remaining} supply still needed · You own {owned} of this resource',{remaining:goalRemaining.toLocaleString(language),owned:selected.available.toLocaleString(language)})}</Text>
    <Text style={[s.limitText,personalLimitReached&&s.limitReached]}>{allowance
     ?ui('Up to {count} items ({supply} supply) available now.',{
       count:maxQuantity.toLocaleString(language),supply:(maxQuantity*selected.value).toLocaleString(language)})
     :ui('Up to {count} items ({supply} supply) · Earlier donations may reduce this.',{
       count:maxQuantity.toLocaleString(language),supply:(maxQuantity*selected.value).toLocaleString(language)})}</Text>
   </View>:null}
   {maxQuantity>0?<View style={s.presets}>
    <FilterChipV2 domain="quests" label={ui('Half')} disabled={busy} selected={quantity===String(Math.max(1,Math.floor(maxQuantity/2)))} onPress={()=>setQuantity(String(Math.max(1,Math.floor(maxQuantity/2))))}/>
    <FilterChipV2 domain="quests" label={ui('Max')} disabled={busy} selected={quantity===String(maxQuantity)} onPress={()=>setQuantity(String(maxQuantity))}/>
   </View>:null}
   <GameButton title={valid?ui('Donate {value} supply',{value:units.toLocaleString(language)}):ui('Donate supplies')}
    disabled={busy||!valid} loading={busy} onPress={()=>{if(valid&&selected)onDonate(selected.itemId,amount)}}/>
   {quantityProblem?<View style={s.problem}><Text accessibilityRole="alert" style={s.problemText}>{quantityProblem}</Text></View>:null}
   <Text style={s.muted}>{ui('Your personal limit also accounts for earlier donations. The server confirms every donation.')}</Text>
  </View>:activeGoals.length?<Text style={s.muted}>{ui('No eligible common resources are available for the unfinished supply goals. Check your inventory or gather more.')}</Text>
    :<Text style={s.muted}>{ui('All supply goals are complete. No further donations are needed.')}</Text>}
 </View>;
}
function styles(C:ThemeColors){const quest=gameplayAccentV2(C,'quests');return StyleSheet.create({
 root:{gap:10,padding:14,backgroundColor:C.panel,borderRadius:16},
 headingSmall:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 text:{fontSize:14,lineHeight:19,fontWeight:'700',color:C.text},
 amount:{fontSize:13,fontWeight:'800',color:quest,fontVariant:['tabular-nums']},done:{color:C.good},
 muted:{fontSize:12,lineHeight:17,color:C.muted},
 problem:{paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderLeftColor:C.warning,borderRadius:12,backgroundColor:C.panelRaised},problemText:{fontSize:13,lineHeight:18,color:C.text},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 goal:{gap:6},
 selector:{gap:9,marginTop:4},options:{flexDirection:'row',flexWrap:'wrap',gap:7},
 limitInfo:{gap:3},limitText:{fontSize:12,lineHeight:17,fontWeight:'700',color:C.good},
 limitReached:{color:C.warning},
 presets:{flexDirection:'row',gap:8,justifyContent:'flex-end'},
 option:{flexDirection:'row',alignItems:'center',gap:6,width:'48%',minWidth:140,minHeight:56,flexGrow:1,borderRadius:12,borderWidth:1.5,
  borderColor:'transparent',backgroundColor:C.panel2,paddingVertical:8,paddingHorizontal:10},
 chosen:{borderColor:quest,backgroundColor:C.panelRaised},pressed:{opacity:.75},
 quantity:{minWidth:74,maxWidth:112,textAlign:'center',color:C.text,backgroundColor:C.inputBg,
  borderColor:C.lineStrong,borderWidth:1,borderRadius:10,minHeight:44,fontSize:15},
});}
