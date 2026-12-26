import {localizedPercent} from '../i18n/gap-patterns';
import {contentText} from '../i18n/content-text';
import {textD} from '../i18n/screen-copy-d';
import {localizedItemName} from '../i18n/starter-item-names';
import {useEffect,useMemo,useState} from 'react';
import {useGameplayText} from '../i18n/gameplay';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {GameModalSurface} from './GameModalSurface';
import {GUILD_MAJOR_BRANCHES,GUILD_SKILL_NODES,type GuildSkillNode} from '../content/guild-skill-paths';
import {guildBankUiText} from '../i18n/guild-bank-ui';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {ResourceIcon} from './ResourceIcon';
import {GameButton} from './GameButton';
import {ItemIdentityV2} from './ItemIdentityV2';
import {ScreenTitleV2,SectionHeadingV2,StatStripV2} from './GameUiV2';
import {guildSkillArtwork} from '../theme/guild-remaster-art';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';

type Props={
 guildLevel?:number;
 skillPoints?:number;
 metrics?:Record<string,number>;
 canUpgrade?:boolean;
 /** Server-authoritative rank costs; provided for live Guild Skills, never guessed from a static preview. */
 nodeCosts?:Record<string,Array<{rank:number;resourceId:string;amount:number}>>;
 isReleased?:(id:string)=>boolean;
 onSpend?:(id:string)=>void;
 onViewBank?:()=>void;
 initialSkillId?:string;
 onSkillSelected?:(skillId:string|null)=>void;
 personalAvailable?:(resourceId:string)=>number|null;
 onDonate?:(skillId:string,rank:number,resourceId:string)=>void;
};

/** Permanent guild-wide skill trees. The server alone owns points, ranks,
 * release gates and bank balances; this component only presents a snapshot.
 * All skill upgrades require a second, explicit confirmation. */
export function GuildSpecializationPaths({guildLevel,skillPoints,metrics,nodeCosts,canUpgrade=false,isReleased,onSpend,onViewBank,initialSkillId,onSkillSelected,personalAvailable,onDonate}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),quest=gameplayAccentV2(C,'quests'),social=gameplayAccentV2(C,'social');
 const {language}=useGameplayText();
 const de=(value:string)=>contentText(language,value);
 const t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);
 const {width:windowWidth,fontScale}=useWindowDimensions();
 const narrow=windowWidth<350||fontScale>=1.25;
 const [selected,setSelected]=useState<string|null>(()=>initialSkillId&&GUILD_SKILL_NODES.some(n=>n.id===initialSkillId)?initialSkillId:null);
 const [review,setReview]=useState(false);
 const [reviewSignature,setReviewSignature]=useState('');
 useEffect(()=>{setSelected(initialSkillId&&GUILD_SKILL_NODES.some(n=>n.id===initialSkillId)?initialSkillId:null);setReview(false);},[initialSkillId]);
 const known=metrics!==undefined;
 const groups=GUILD_MAJOR_BRANCHES.map(id=>({id,label:de(id),nodes:GUILD_SKILL_NODES.filter(n=>n.major===id)}));
 const node=GUILD_SKILL_NODES.find(n=>n.id===selected)??GUILD_SKILL_NODES[0];
 const rank=(id:string)=>Math.min(3,Math.max(0,Math.floor(metrics?.[`guild_skill_${id}`]??0)));
 const level=rank(node.id);
 // The live server snapshot is the only source of payable amounts. The local
 // catalogue is used solely for offline/demo previews and release planning.
 const currentPublishedCosts=nodeCosts?.[node.id]?.filter(row=>row.rank===level+1)??[];
 const cost=nodeCosts
  ?Object.fromEntries(currentPublishedCosts.map(row=>[row.resourceId,row.amount]))
  :node.costs[level]??{};
 const costsKnown=nodeCosts===undefined||currentPublishedCosts.length>0;
 const released=isReleased?.(node.id)??true;
 const affordable=known&&costsKnown&&Object.entries(cost).length>0&&Object.entries(cost).every(([id,n])=>(metrics?.[`guild_bank_${id}`]??0)>=n);
 const ready=known&&released&&canUpgrade&&!!onSpend&&(skillPoints??0)>0&&level<3&&affordable;
 const signature=JSON.stringify([node.id,level,Object.entries(cost).sort(([a],[b])=>a.localeCompare(b))]);
 useEffect(()=>{if(review&&reviewSignature!==signature)setReview(false);},[review,reviewSignature,signature]);
 const bonus=(n:GuildSkillNode,r:number,compact=false)=>n.id==='fellowship_projects'
  ? (r===0?t('0% saved'):t('-{percent}% materials',{percent:r*5})+(r===3&&!compact?t(' · +10% completion Tokens'):''))
  :n.id==='fellowship_quests'?t('+{percent}% Tokens',{percent:r*10})
  :n.id==='fellowship_membership'?t('+{count} members',{count:r*n.perTier})
  :'+'+localizedPercent(language,String(r*n.perTier));
 const active=known?GUILD_SKILL_NODES.filter(n=>rank(n.id)>0):[];
 const selectSkill=(id:string|null)=>{setSelected(id);setReview(false);onSkillSelected?.(id);};
 const close=()=>setReview(false);
 const confirm=()=>{
  if(!ready||reviewSignature!==signature)return;
  setReview(false);
  onSpend?.(node.id);
 };
 const resources=Object.entries(cost);
 const materialRow=(id:string,needed:number,modal=false)=>{
  const owned=Math.max(0,metrics?.[`guild_bank_${id}`]??0),missing=Math.max(0,needed-owned),remaining=owned-needed;
  const name=id==='gold'?t('Gold'):localizedItemName(language,id);
  const personal=!modal?personalAvailable?.(id):undefined;
  return <View key={id} style={[s.material,narrow&&s.materialCompact]}>
   <View style={s.flex}><ItemIdentityV2 name={name} artwork={<ResourceIcon resourceId={id} size={30}/>} details={[`${de('Bank')} ${owned.toLocaleString(language)} / ${needed.toLocaleString(language)}`,...(!modal&&personal!=null?[`${guildBankUiText(language,'Inventory')}: ${personal.toLocaleString(language)}`]:[])]}/></View>
   {modal
    ?<Text style={[s.materialAmount,{color:remaining>=0?C.good:C.warning}]}>{t(remaining>=0?'{count} left':'{count} short',{count:Math.abs(remaining).toLocaleString(language)})}</Text>
    :<View style={s.materialRight}><Text style={[s.materialAmount,{color:quest}]}>{needed.toLocaleString()}</Text><Text style={[s.materialStatus,{color:missing?C.warning:C.good}]}>{missing?de('Missing')+' '+missing.toLocaleString():de('Ready')}</Text></View>}
   {!modal&&released&&costsKnown&&missing>0&&personal!=null&&personal>0&&onDonate?<GameButton compact title={guildBankUiText(language,'Donate')} tone="secondary" onPress={()=>onDonate(node.id,level+1,id)}/>:null}
  </View>;
 };

 return <View style={s.root}>
  <ScreenTitleV2 title={de('Guild Skills')} domain="social" summary={guildLevel===undefined?de('Shared guild progression'):t('Guild Level {level} · +2 per level-up',{level:guildLevel})}/>
  <StatStripV2 domain="quests" items={[
   {label:de('Skill points'),value:skillPoints===undefined?'—':skillPoints.toLocaleString()},
   {label:de('Active skills'),value:known?`${active.length} / ${GUILD_SKILL_NODES.length}`:'—'},
   {label:de('Ranks earned'),value:known?String(GUILD_SKILL_NODES.reduce((sum,n)=>sum+rank(n.id),0)):'—'},
  ]}/>
  {!selected?<View accessibilityLabel={de('Guild Skill branches')} style={s.catalogue}>
   {groups.map(group=><View key={group.id} style={s.branch}>
    <SectionHeadingV2 domain="social">{group.label}</SectionHeadingV2>
    <View style={s.branchRows}>{group.nodes.map(n=>{
     const current=rank(n.id),live=isReleased?.(n.id)??true;
     const published=nodeCosts?.[n.id]?.filter(row=>row.rank===current+1)??[];
     const nextCosts=nodeCosts?Object.fromEntries(published.map(row=>[row.resourceId,row.amount])):n.costs[current]??{};
     const requirementsKnown=Object.entries(nextCosts).length>0;
     const materialsReady=known&&requirementsKnown&&Object.entries(nextCosts).every(([id,n])=>(metrics?.[`guild_bank_${id}`]??0)>=n);
     const status=!live?de('Not released'):!known?de('Live skill ranks and bank materials are unavailable in this preview.'):current>=3?de('Max rank'):!requirementsKnown?de('The Guild Bank upgrade costs are unavailable. Refresh Guild Skills before upgrading.'):!materialsReady?de('Missing materials'):!(skillPoints??0)?de('No Guild Skill points remaining.'):de('Ready');
     return <Pressable key={n.id} accessibilityRole="button"
      accessibilityLabel={t(live?'{name}, rank {rank} of 3. View skill.':'{name}, rank {rank} of 3, not released. View skill.',{name:de(n.name),rank:known?current:'—'})}
      onPress={()=>selectSkill(n.id)} style={({pressed})=>[s.skillRow,narrow&&s.skillRowCompact,pressed&&s.pressed]}>
      <View style={s.rowIdentity}><Image source={guildSkillArtwork(n.id)} resizeMode="contain" style={s.tileIcon} accessible={false}/>
       <View style={s.flex}><Text style={s.tileName}>{de(n.name)}</Text>
        <Text style={s.copy}>{de(n.label)} · {known?bonus(n,current,true):'—'}{current<3&&known?' · '+de('Next rank')+' '+bonus(n,current+1,true):''}</Text>
       </View>
      </View>
      <View style={[s.rowStatus,narrow&&s.rowStatusCompact]}>
       <Text style={s.copy}>{t('Rank {rank} / 3',{rank:known?current:'—'})}</Text>
       <View style={s.rankDots}>{[1,2,3].map(k=><View key={k} style={[s.rankDot,{backgroundColor:known&&current>=k?quest:C.panel2}]}/>)}</View>
       <Text style={[s.materialStatus,{color:live&&known&&(current>=3||materialsReady&&(skillPoints??0)>0)?C.good:C.muted}]}>{status}</Text>
      </View>
      <Text accessible={false} style={s.compareArrow}>›</Text>
     </Pressable>;
    })}</View>
   </View>)}
   {onViewBank?<GameButton compact title={de('Open Guild Bank')} tone="secondary" onPress={onViewBank}/>:null}
  </View>:null}

  {selected?<View style={s.detail}>
   <View style={s.detailNavigation}><GameButton compact title={guildBankUiText(language,'Back')} tone="secondary" onPress={()=>selectSkill(null)}/>{onViewBank?<GameButton compact title={de('Open Guild Bank')} tone="secondary" onPress={onViewBank}/>:null}</View>

   <View style={[s.header,narrow&&s.headerCompact]}>
    <Image source={guildSkillArtwork(node.id)} resizeMode="contain" style={s.detailIcon} accessible={false}/>
    <View style={s.flex}><Text style={[s.scope,{color:social}]}>{de(node.scope)}</Text><Text accessibilityRole="header" style={s.detailTitle}>{de(node.name)}</Text><Text style={s.copy}>{t('Rank {rank} / 3',{rank:known?level:'—'})}</Text></View>
    <View accessible={false} style={s.detailPips}>{[1,2,3].map(k=><View key={k} style={[s.detailPip,{backgroundColor:known&&level>=k?quest:C.panel2}]}/>)}</View>
   </View>
   <Text style={s.body}>{de(node.summary)}{node.major==='Vanguard'?' '+de('Bonuses apply only in Guild encounters.'):''}</Text>
   <View style={s.compare}>
    <View style={s.compareCell}><Text style={s.compareLabel}>{de('Current bonus')}</Text><Text style={s.compareValue}>{known?bonus(node,level):'—'}</Text></View>
    <Text accessible={false} style={s.compareArrow}>→</Text>
    <View style={s.compareCell}><Text style={s.compareLabel}>{de(level>=3?'Max rank':'Next rank')}</Text><Text style={[s.compareValue,{color:C.good}]}>{known?(level>=3?de('MAX'):bonus(node,level+1)):'—'}</Text></View>
   </View>
   {known&&level<3?<View style={s.costSection}>
    <SectionHeadingV2 domain="quests" summary={de('1 Skill Point')}>{de('Upgrade cost')}</SectionHeadingV2>
    <View style={s.materials}>{resources.map(([id,needed])=>materialRow(id,needed))}</View>
    {!costsKnown?<Notice color={C.warning} s={s}>{de("The Guild Bank upgrade costs are unavailable. Refresh Guild Skills before upgrading.")}</Notice>:!released?<Notice color={C.warning} s={s}>{de("This bonus has not been released yet. You can review it but cannot upgrade it.")}</Notice>:!canUpgrade?<Text style={s.copy}>{de("Only Guild Officers and Leaders may allocate skill points.")}</Text>:!(skillPoints??0)?<Text style={s.copy}>{de("Earn Guild XP to receive more skill points.")}</Text>:!affordable?<Notice color={C.warning} s={s}>{de("Deposit the missing materials or Gold into the Guild Bank before upgrading.")}</Notice>:null}
    <GameButton title={de('Upgrade · Review cost')} disabled={!ready} onPress={()=>{setReviewSignature(signature);setReview(true);}}/>
   </View>:known?<Notice color={C.good} s={s}>{de('Maximum rank reached.')}</Notice>:<Text style={s.copy}>{de('Live skill ranks and bank materials are unavailable in this preview.')}</Text>}
  </View>:null}

  <GameModalSurface visible={review} onClose={close} presentation="dialog" backdropLabel={de('Dismiss upgrade confirmation')} surfaceStyle={s.modalCard}>
     <ScrollView style={s.modalScroll} contentContainerStyle={s.modalBody} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
      <SectionHeadingV2 domain="quests">{de('Confirm guild upgrade')}</SectionHeadingV2>
      <View style={s.header}><Image source={guildSkillArtwork(node.id)} style={s.detailIcon} resizeMode="contain" accessible={false}/>
       <View style={s.flex}><Text style={s.modalTitle}>{de(node.name)}</Text><Text style={s.copy}>{t('Rank {from} → Rank {to} of 3',{from:level,to:level+1})}</Text></View>
      </View>
      <View style={s.compare}>
       <View style={s.compareCell}><Text style={s.compareLabel}>{de('Before')}</Text><Text style={s.compareValue}>{bonus(node,level)}</Text></View>
       <Text accessible={false} style={s.compareArrow}>→</Text>
       <View style={s.compareCell}><Text style={s.compareLabel}>{de('After')}</Text><Text style={[s.compareValue,{color:C.good}]}>{bonus(node,level+1)}</Text></View>
      </View>
      <SectionHeadingV2 domain="quests">{de('Bank materials & Gold · 1 Skill Point')}</SectionHeadingV2>
      <View style={s.materials}>{resources.map(([id,needed])=>materialRow(id,needed,true))}</View>
      <Text style={s.copy}>{de('This permanently spends 1 Guild Skill point, materials and Guild Bank Gold shown above. The server will recheck permissions and balances.')}</Text>
     </ScrollView>
     <View style={s.modalActions}>
      <GameButton title={de('Confirm upgrade')} disabled={!ready||reviewSignature!==signature} onPress={confirm}/>
      <GameButton title={de('Cancel')} tone="secondary" onPress={close}/>
     </View>
  </GameModalSurface>
 </View>;
}
/** Left-edge notice, the 2.0 pattern for blockers and confirmations. */
function Notice({color,children,s}:{color:string;children:string;s:ReturnType<typeof styles>}){
 return <View style={[s.notice,{borderLeftColor:color}]}><Text style={s.noticeText}>{children}</Text></View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:14,minWidth:0},flex:{flex:1,minWidth:0},header:{flexDirection:'row',alignItems:'center',gap:10},headerCompact:{flexWrap:'wrap'},
 scope:{fontSize:12,lineHeight:16,fontWeight:'700'},
 copy:{fontSize:12,lineHeight:18,color:C.muted},body:{fontSize:14,lineHeight:20,color:C.text},
 active:{flexDirection:'row',gap:6,flexWrap:'wrap'},activeChip:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:6,borderRadius:12,backgroundColor:C.panel2},
 activeDot:{width:7,height:7,borderRadius:4},activeText:{fontSize:12,lineHeight:16,color:C.text,fontWeight:'700'},
 catalogue:{gap:14},branch:{gap:8},branchRows:{gap:6},
 skillRow:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,paddingVertical:10,borderRadius:12,backgroundColor:C.panel,minHeight:64},skillRowCompact:{flexDirection:'column',alignItems:'stretch'},rowIdentity:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:8},rowStatus:{maxWidth:'36%',alignItems:'flex-end',gap:3},rowStatusCompact:{maxWidth:'100%',alignItems:'flex-start'},detailNavigation:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8},
 tileIcon:{width:40,height:40},statusRow:{flexDirection:'row',alignItems:'center',gap:4},unreleased:{fontSize:11,lineHeight:14,fontWeight:'700'},
 tileName:{fontSize:14,lineHeight:18,color:C.text,fontWeight:'800'},
 tileBonus:{fontSize:11,lineHeight:14,fontWeight:'700'},rankDots:{flexDirection:'row',gap:3},rankDot:{width:12,height:5,borderRadius:2},
 detail:{gap:12,paddingTop:14,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},detailPips:{flexDirection:'row',gap:3},detailPip:{width:14,height:6,borderRadius:2},
 detailIcon:{width:48,height:48},detailTitle:{fontSize:18,lineHeight:24,fontWeight:'800',color:C.text},
 compare:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:12,paddingHorizontal:14,borderRadius:14,backgroundColor:C.panel},
 compareCell:{flex:1,minWidth:0,gap:2},compareLabel:{fontSize:12,lineHeight:16,fontWeight:'600',color:C.muted},compareValue:{fontSize:22,lineHeight:28,fontWeight:'800',color:C.text,fontVariant:['tabular-nums']},compareArrow:{fontSize:17,fontWeight:'800',color:C.muted},
 costSection:{gap:10},
 materials:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},material:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10,minHeight:56,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 materialCompact:{flexDirection:'column',alignItems:'stretch'},materialRight:{alignItems:'flex-end',minWidth:64},materialAmount:{fontSize:14,lineHeight:18,fontWeight:'800',fontVariant:['tabular-nums']},materialStatus:{fontSize:11,lineHeight:15,fontWeight:'600'},
 notice:{paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderRadius:12,backgroundColor:C.panelRaised},noticeText:{fontSize:13,lineHeight:18,color:C.text},
 pressed:{opacity:.75},
 modalCard:{maxWidth:440,padding:0,overflow:'hidden'},
 modalScroll:{flexShrink:1},modalBody:{padding:16,gap:12},modalTitle:{fontSize:18,lineHeight:24,color:C.text,fontWeight:'800'},
 modalActions:{padding:14,gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
});}
