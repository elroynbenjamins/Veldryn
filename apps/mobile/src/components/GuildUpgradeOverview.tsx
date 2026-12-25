import {useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {GUILD_SKILL_NODES} from '../content/guild-skill-paths';
import {guildConstructionBlueprint} from '../content/guild-construction-blueprints';
import {guildContributionOffer} from '../core/guild-contributions';
import {guildConstructionProgress} from '../core/guild-construction-progress';
import {loadOnlineGuildSkills,type GuildSkillsSnapshot} from '../online/guild-skills';
import {loadGuildFocus} from '../online/guild-focus';
import type {GuildFocus} from '../core/guild-focus';
import type {GuildTokenShopSnapshot} from '../online/guild-token-shop';
import {contentText} from '../i18n/content-text';
import {localizedItemName} from '../i18n/starter-item-names';
import {guildBankResourceName} from '../i18n/guild-bank-ui';
import {guildRedesignText} from '../i18n/guild-redesign';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {guildFacilityArtwork,guildSkillArtwork} from '../theme/guild-remaster-art';
import {guildUpgradeComponentName} from '../theme/guild-upgrade-component-art';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {StatBar} from './StatBar';
import {SectionHeadingV2} from './GameUiV2';

type Card={kind:'skill'|'construction';id:string;name:string;benefit:string;rank?:number;ready:boolean;points:boolean;known:boolean;required:number;current:number;
 missing:Array<{resourceId:string;amount:number}>;art:ReturnType<typeof guildSkillArtwork>};
const constructionArt={
 forge:'workshop',library:'training_room',hall:'banner_gallery',treasury:'trophy_room',war_room:'raid_memorial',expedition:'expedition_board',
} as const;
function buildCards(shop:GuildTokenShopSnapshot|null,skills:GuildSkillsSnapshot|null):Card[]{
 const cards:Card[]=[];
 if(skills){
  const bank=new Map(skills.bank.map(row=>[row.resourceId,row.amount]));
  for(const node of skills.nodes){
   if(!node.released||node.rank>=node.maxRank)continue;
   const def=GUILD_SKILL_NODES.find(row=>row.id===node.id),rank=node.rank+1;
   if(!def)continue;
   const costs=node.costs.filter(row=>row.rank===rank&&row.amount>0);
   const missing=costs.map(row=>({resourceId:row.resourceId,amount:Math.max(0,row.amount-(bank.get(row.resourceId)??0))})).filter(row=>row.amount>0);
   const suffix=def.id==='fellowship_membership'?'': '%';
   const amount=(def.id==='fellowship_projects'?'-':'+')+rank*node.perTier+suffix;
   cards.push({kind:'skill',id:node.id,name:node.name,benefit:amount+' '+def.label,rank,ready:costs.length>0&&missing.length===0&&skills.skillPoints>0,
    points:skills.skillPoints>0,known:costs.length>0,current:costs.length-missing.length,required:costs.length,missing,art:guildSkillArtwork(node.id)});
  }
 }
 if(shop){
  const bank=new Map((shop.bank?.balances??[]).map(row=>[row.resourceId,row.amount]));
  const known=shop.bank!==null&&!shop.unavailableSections?.includes('constructionCosts');
  for(const template of shop.constructionTemplates){
   const progress=shop.construction.find(row=>row.templateId===template.id);
   if(!template.enabled||template.guildLevel>shop.guildLevel||progress?.completed||!template.id.startsWith('construction_'))continue;
   const def=guildConstructionBlueprint(template.id);
   if(!def)continue;
   const req=[...(template.gold>0?[{key:'gold',required:template.gold}]:[]),...template.materials.map(row=>({key:row.materialKey,required:row.amount}))];
   const totals=guildConstructionProgress(req,progress?.resources);
   const missing=known?req.map(row=>({resourceId:row.key,amount:guildContributionOffer(row.required,progress?.resources[row.key]??0,bank.get(row.key)??0,null).missing})).filter(row=>row.amount>0):[];
   const kind=template.id.replace(/^construction_/,'').replace(/_\d+$/,'') as keyof typeof constructionArt;
   cards.push({kind:'construction',id:template.id,name:def.name,benefit:def.benefit,ready:known&&req.length>0&&missing.length===0,points:true,
    known:known&&req.length>0,current:totals.funded,required:totals.required,missing,art:guildFacilityArtwork(constructionArt[kind]??'banner_gallery')});
  }
 }
 return cards;
}

export function GuildUpgradeOverview({shop,onOpenSkills,onOpenConstruction,onOpenBank,onOpenShop,onOpenLegacy,refreshKey,onRefresh}:{
 shop:GuildTokenShopSnapshot|null;onOpenSkills:(skillId?:string)=>void;onOpenConstruction:(templateId?:string)=>void;
 onOpenBank:()=>void;onOpenShop:()=>void;onOpenLegacy:()=>void;refreshKey?:number;onRefresh?:()=>void;
}){
 const language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const ui=(key:Parameters<typeof guildRedesignText>[1],params:Parameters<typeof guildRedesignText>[2]={})=>guildRedesignText(language,key,params);
 const [skills,setSkills]=useState<GuildSkillsSnapshot|null>(null),[focus,setFocus]=useState<GuildFocus|null>(null);
 const [loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setFailed(false);
  void Promise.allSettled([loadOnlineGuildSkills(),loadGuildFocus()]).then(([skill,priority])=>{
   if(!active)return;
   setSkills(skill.status==='fulfilled'?skill.value:null);
   setFailed(skill.status==='rejected'||skill.value===null);
   setFocus(priority.status==='fulfilled'?priority.value?.focus??null:null);
   setLoading(false);
  });
  return()=>{active=false};
 },[refreshKey,retry,shop?.guildLevel]);
 const cards=useMemo(()=>buildCards(shop,skills),[shop,skills]);
 const pinned=focus?cards.find(row=>row.id===focus.targetId&&row.kind===focus.kind):undefined;
 const prioritized:Card[]=pinned?[pinned]:[];
 // One representative of each workload, without pretending that bank stock
 // is reserved for it. Actual officer focus is shown first when configured.
 if(!prioritized.some(row=>row.kind==='skill')){
  const next=cards.find(row=>row.kind==='skill'&&row.known&&!row.ready);
  if(next)prioritized.push(next);
 }
 if(!prioritized.some(row=>row.kind==='construction')){
  const next=cards.filter(row=>row.kind==='construction'&&row.known&&!row.ready).sort((a,b)=>b.current-a.current)[0];
  if(next)prioritized.push(next);
 }
 const ready=cards.filter(row=>row.ready&&!prioritized.some(other=>other.id===row.id&&other.kind===row.kind)).slice(0,4);
 const number=(n:number)=>n.toLocaleString(language);
 const material=(id:string)=>guildBankResourceName(language,id,id==='gold'?contentText(language,'Gold'):guildUpgradeComponentName(id)??localizedItemName(language,id));
 const open=(row:Card)=>row.kind==='skill'?onOpenSkills(row.id):onOpenConstruction(row.id);
 const renderCard=(row:Card)=>{
  const progressLabel=row.kind==='skill'?ui('{count} / {total} bank requirements ready',{count:number(row.current),total:number(row.required)}):
   ui('{current} / {total} materials allocated',{current:number(row.current),total:number(row.required)});
  const status=!row.known?ui('Guild progression data unavailable'):row.ready?ui('Bank ready'):row.missing.length?ui('Needs materials'):!row.points?ui('No skill point available'):ui('Needs materials');
  const missing=row.missing.slice(0,2).map(item=>number(item.amount)+' '+material(item.resourceId)).join(' · ')+(row.missing.length>2?' …':'');
  return <Pressable key={row.kind+':'+row.id} accessibilityRole="button" accessibilityLabel={contentText(language,row.name)+' · '+status} onPress={()=>open(row)} style={({pressed})=>[s.card,pressed&&s.pressed]}>
   <View style={s.cardHead}><Image source={row.art} accessible={false} resizeMode="contain" style={s.art}/>
    <View style={s.flex}><Text style={s.title}>{contentText(language,row.name)}{row.rank?' · '+contentText(language,'Rank')+' '+row.rank:''}</Text>
     <Text style={s.benefit}>{row.kind==='skill'?row.benefit.split(' ')[0]+' '+contentText(language,row.benefit.split(' ').slice(1).join(' ')):contentText(language,row.benefit)}</Text>
     <Text style={s.copy}>{status}</Text></View><Text style={s.chevron}>›</Text></View>
   {row.known?<><StatBar rounded label={progressLabel} current={row.current} max={Math.max(1,row.required)}/>{missing?<Text style={s.warning}>{ui('Missing: {materials}',{materials:missing})}</Text>:null}</>:null}
   <Text style={s.link}>{ui('View requirements')} ›</Text>
  </Pressable>;
 };
 return <View style={s.root}>
  <View style={s.summary}>{skills?<Text style={[s.copy,s.flex]}>{ui('{count} skill points',{count:number(skills.skillPoints)})} · {ui('{count} active skills',{count:number(skills.nodes.filter(row=>row.rank>0).length)})}</Text>:<View style={s.flex}/>}{onRefresh?<GameButton compact tone="secondary" title={contentText(language,'Refresh')} disabled={loading} onPress={onRefresh}/>:null}</View>
  {loading?<ActivityIndicator color={C.accent}/>:null}
  {failed?<View style={s.card}><Text accessibilityRole="alert" style={s.warning}>{ui('Guild progression data unavailable')}</Text><GameButton compact tone="secondary" title={contentText(language,'Retry')} onPress={()=>setRetry(value=>value+1)}/></View>:null}
  <SectionHeadingV2 domain="social">{ui('Current priorities')}</SectionHeadingV2>
  {prioritized.length?prioritized.map(renderCard):!loading&&shop&&skills?<Text style={s.copy}>{ui('No upgrades waiting for supplies')}</Text>:null}
  <SectionHeadingV2 domain="social">{ui('Ready to progress')}</SectionHeadingV2>
  {ready.length?ready.map(renderCard):!loading&&shop&&skills?<Text style={s.copy}>{ui('No ready upgrades')}</Text>:null}
  <Text style={s.copy}>{ui('Bank supplies are shared, not reserved.')}</Text>
  <View style={s.links}>
   <GameButton compact tone="secondary" title={ui('Guild Skills')} onPress={()=>onOpenSkills()}/>
   <GameButton compact tone="secondary" title={ui('Guild Construction')} onPress={()=>onOpenConstruction()}/>
   <GameButton compact tone="secondary" title={ui('Guild Bank')} onPress={onOpenBank}/>
   <GameButton compact tone="secondary" title={ui('Guild Shop')} onPress={onOpenShop}/>
   <GameButton compact tone="secondary" title={ui('Guild Legacy')} onPress={onOpenLegacy}/>
  </View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:10,minWidth:0},summary:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},card:{padding:10,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel,gap:6,minHeight:44},
 cardHead:{flexDirection:'row',alignItems:'center',gap:9},flex:{flex:1,minWidth:0},art:{width:54,height:54},
 title:{fontSize:15,lineHeight:21,fontWeight:'800',color:C.text},benefit:{fontSize:12,lineHeight:18,color:C.good,fontWeight:'700'},copy:{fontSize:12,lineHeight:18,color:C.muted},
 warning:{fontSize:12,lineHeight:18,color:C.warning},link:{fontSize:12,lineHeight:18,fontWeight:'800',color:C.accent,textAlign:'right'},chevron:{fontSize:20,color:C.selectionLine},
 links:{gap:7},pressed:{opacity:.72},
});}
