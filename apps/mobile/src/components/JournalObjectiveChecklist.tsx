import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {GameState,SkillId} from '../core/types';
import type {QuestDef} from '../content/quests';
import {GATHERING} from '../content/skills';
import {questDestination,type QuestDestination} from '../core/quest-journal';
import {tutorialArmorChecklist,tutorialNextArmorRow,type TutorialVisualRow} from '../core/first-session-tutorial-visual';
import {tutorialCompanionScoutingEnabled} from '../core/first-session-tutorial';
import {combatCompanionDef} from '../content/combat-companions';
import {TutorialRowIcon} from './FirstSessionTutorialPopup';
import {creationText} from '../i18n/creation';
import {questJournalText} from '../i18n/quest-journal-ui';
import {localizedQuestStoryText} from '../i18n/quest-story-copy';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {ProgressLineV2,SectionHeadingV2} from './GameUiV2';
import {localizedItemName} from '../i18n/starter-item-names';

type ObjectiveRow=TutorialVisualRow&{destination?:QuestDestination;domain?:GameplayDomainV2;localized?:boolean};
/** Read-only objective guidance. Never grant, settle or complete a quest here. */
function armorDestination(row:TutorialVisualRow):QuestDestination|undefined{
 if(row.done||!row.openSkill)return undefined;
 const base={label:row.label,hint:row.detail??row.label,tutorial:true};
 if(row.openSkill==='combat')return {...base,tab:'Combat',zoneId:'GREENFIELDS',monsterId:'MOSS_RAT'};
 if(row.openSkill==='home')return {...base,tab:'Home'};
 if(row.openSkill==='inventory')return {...base,tab:'Inventory'};
 const gathering=GATHERING.find(g=>g.itemId===row.id&&g.skillId===row.openSkill);
 return {...base,tab:'Skills',skillId:row.openSkill as SkillId,recipeId:row.openRecipeId,actionId:gathering?.id,zoneId:gathering?.zoneId,mode:row.openRecipeId?'crafting':'gathering'};
}
function armorDomain(row:TutorialVisualRow):GameplayDomainV2{
 if(row.icon.kind==='gold')return 'quests';
 if(row.openSkill==='combat'||row.id==='EQ2_MOSS_RAT_PELT'||row.id==='MOSS_FIBER')return 'combat';
 if(row.id==='equip')return 'inventory';
 if(row.openRecipeId||row.id==='craft'||row.inputs?.length)return 'crafting';
 if(row.icon.kind==='skill'&&['smithing','tailoring','forge'].includes(row.icon.id))return 'crafting';
 return 'gathering';
}
export function JournalObjectiveChecklist({state,quest,onNavigate}:{state:GameState;quest:QuestDef;onNavigate:(destination:QuestDestination)=>void}){
 const C=useGameTheme(),language=state.settings.language,p=(v:string)=>questJournalText(language,v),t=(v:string)=>{const translated=creationText(language,v);return translated===v?p(v):translated;};
 const progress=state.quests.find(row=>row.questId===quest.id);
 if(!state.character||progress?.status!=='active')return null;
 const scouting=tutorialCompanionScoutingEnabled(state);
 const destination=questDestination(quest,scouting?true:undefined,state);
 let rows:ObjectiveRow[]=[];
 let nextId:string|undefined;
 const questCount=Number.isFinite(progress.progress)?Math.max(0,Math.min(quest.required,progress.progress)):0;
 if(quest.id==='QST_004'){
  const armor=tutorialArmorChecklist(state)??[];
  nextId=tutorialNextArmorRow(armor)?.id;
  rows=armor.map(row=>({...row,...(row.id==='craft'?{have:0,need:1}:{}),domain:armorDomain(row),destination:armorDestination(row)}));
 }else if(quest.id==='QST_003'&&scouting){
  const recruited=(state.account.unlockedCombatCompanionIds??[]).some(id=>!!combatCompanionDef(id));
  rows=[
   {id:'recruit',icon:{kind:'skill',id:'exploration'},label:'Recruit your first companion',have:recruited?1:0,need:1,done:recruited,domain:'companions',destination:recruited?undefined:destination},
   {id:'report',icon:{kind:'skill',id:'exploration'},label:localizedQuestStoryText(language,quest,'description'),localized:true,have:questCount,need:quest.required,done:progress.progress>=quest.required,domain:'gathering',destination:recruited?destination:undefined}
  ];
 }else{
  const domain:GameplayDomainV2=quest.kind==='gather'||quest.kind==='exploration'||quest.kind==='item'?'gathering':quest.kind==='craft'?'crafting':quest.kind==='equip'?'inventory':'combat';
  const icon:TutorialVisualRow['icon']=(quest.kind==='kills'||quest.kind==='boss')&&quest.targetId?{kind:'monster',id:quest.targetId}:quest.kind==='item'&&quest.targetId?{kind:'item',id:quest.targetId}:{kind:'skill',id:quest.skillId??(domain==='gathering'?'mining':'combat')};
  rows=[{id:'objective',icon,label:localizedQuestStoryText(language,quest,'description'),localized:true,have:questCount,need:quest.required,done:progress.progress>=quest.required,domain,destination:quest.id==='QST_001'?{...destination,tab:'Combat',monsterId:'MOSS_RAT',zoneId:'GREENFIELDS'}:destination}];
  if(((quest.kind==='kills'||quest.kind==='boss')&&state.activity?.kind==='combat'&&state.activity.targetId===quest.targetId)||(quest.kind==='gather'&&state.activity&&['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind))){
   const collect:QuestDestination={tab:'Home',label:'Show activity',hint:'Collect your rewards'};
   // Do not send a player back to the start screen while the relevant activity is running.
   rows=rows.map(row=>({...row,destination:undefined}));
   rows.push({id:'collect',icon:{kind:'nav',id:'home'},label:'Collect your rewards',domain,destination:collect});
   nextId='collect';
  }
 }
 if(!rows.length)return null;
 const next=nextId??rows.find(row=>!row.done&&row.destination)?.id;
 return <View style={s.root}><SectionHeadingV2 domain="quests">{p('Requirements')}</SectionHeadingV2>
  {rows.map(row=>{
   const accent=gameplayAccentV2(C,row.domain??'quests'),action=!!row.destination&&!row.done,label=row.localized?row.label:t(row.label),current=Number.isFinite(row.have)?Math.max(0,Math.min(row.need??0,row.have??0)):0;
   const content=<><View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.art,{backgroundColor:C.panel,borderColor:row.done?C.good:accent}]}><TutorialRowIcon icon={row.icon}/></View><View style={s.copy}>{action&&row.id===next?<Text style={[s.next,{color:accent}]}>{p('Next step')}</Text>:null}<Text style={[s.label,{color:C.text}]}>{row.done?'✓ ':''}{label}</Text>{row.detail?<Text style={[s.detail,{color:C.muted}]}>{t(row.detail)}</Text>:null}{row.inputs?.length?<Text style={[s.detail,{color:C.muted}]}>{t('Requires')}: {row.inputs.map(input=>input.quantity+' × '+localizedItemName(language,input.itemId)).join(' · ')}</Text>:null}{row.need!==undefined?<Text style={[s.count,{color:row.done?C.good:accent}]}>{current.toLocaleString(language)} / {row.need.toLocaleString(language)}</Text>:null}{!action&&!row.done&&quest.id==='QST_004'&&row.need!==undefined?<Text style={[s.detail,{color:C.muted}]}>{p('Requirements missing')}</Text>:null}{row.need!==undefined&&row.need>1?<ProgressLineV2 label={label} current={current} max={row.need} domain={row.domain??'quests'} complete={row.done}/>:null}</View>{action?<Text accessible={false} style={[s.arrow,{color:accent}]}>›</Text>:row.done?<Text accessible={false} style={[s.arrow,{color:C.good}]}>✓</Text>:null}</>;
   const style=[s.row,{backgroundColor:row.done?C.goodSurface:row.id===next?C.panelRaised:C.panel2,borderColor:row.done?C.good:row.id===next?accent:C.line,borderLeftColor:row.done?C.good:accent}];
   return action?<Pressable key={row.id} accessibilityRole="button" accessibilityLabel={label+(row.need!==undefined?' · '+current+' / '+row.need:'')+(row.id===next?' · '+p('Next step'):'')} accessibilityHint={row.detail?t(row.detail):undefined} onPress={()=>row.destination&&onNavigate(row.destination)} style={({pressed})=>[style,pressed&&s.pressed]}>{content}</Pressable>:<View key={row.id} style={style}>{content}</View>;
  })}
 </View>;
}
const s=StyleSheet.create({root:{gap:6},row:{minHeight:54,borderWidth:1,borderLeftWidth:3,borderRadius:9,padding:7,gap:8,flexDirection:'row',alignItems:'center'},art:{width:42,height:42,borderRadius:8,borderWidth:1,alignItems:'center',justifyContent:'center'},copy:{flex:1,minWidth:0,gap:3},label:{fontSize:13,lineHeight:19,fontWeight:'700'},detail:{fontSize:12,lineHeight:17},next:{fontSize:11,lineHeight:15,fontWeight:'800'},count:{fontSize:12,lineHeight:17,fontWeight:'800',fontVariant:['tabular-nums']},arrow:{fontSize:22},pressed:{opacity:.72}});
