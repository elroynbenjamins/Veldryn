import {useState} from 'react';
import {Text,View,ScrollView} from 'react-native';
import {FAITH_BLESSING_GROUPS,FAITH_BLESSINGS,faithBlessingEffectLabel} from '../content/faith';
import {ChoiceLoadoutExtrasV2} from '../components/ChoiceLoadoutExtrasV2';
import {GameButton} from '../components/GameButton';
import {SectionV2,StatStripV2} from '../components/GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import type {LoadoutExtrasOptionsV2,LoadoutExtrasV2} from '../core/choice-loadout-repository-v2';
const level=25;
// Legacy authored catalogue is used only as a review fixture; final 2.0 resolver not wired.
const options:LoadoutExtrasOptionsV2={faith:FAITH_BLESSING_GROUPS.flatMap(g=>FAITH_BLESSINGS.filter(b=>g.families.includes(b.family)&&b.level<=level).map(b=>({id:b.id,category:g.id,label:b.name+' · '+faithBlessingEffectLabel(b)}))),pets:[],companions:[]};
export function FaithLoadoutV2Review({onClose}:{onClose:()=>void}){
 const C=useGameTheme(),[saved,setSaved]=useState<LoadoutExtrasV2>({faith:{},petId:null,companionId:null}),[edit,setEdit]=useState(false);
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:spacing.md,gap:spacing.md}}>
  <Text accessibilityRole="header" style={[typography.hero,{color:C.text}]}>Faith · loadout review</Text>
  <Text style={[typography.caption,{color:C.muted}]}>Local fixture · Faith Lv {level} · current authored blessing catalogue, not finalized 2.0 effects. No ownership, XP or active bonuses changed.</Text>
  <StatStripV2 domain="magic" items={[{label:'Selected categories',value:Object.keys(saved.faith).length+'/'+FAITH_BLESSING_GROUPS.length}]}/>
  <SectionV2 title="Blessings by category" domain="magic">
   {FAITH_BLESSING_GROUPS.map(g=><View key={g.id} style={{gap:spacing.xs}}><Text style={[typography.bodyStrong,{color:C.text}]}>{g.label}</Text><Text style={[typography.body,{color:C.muted}]}>{options.faith.find(o=>o.category===g.id&&o.id===saved.faith[g.id])?.label??'None'}</Text></View>)}
   <GameButton title="Edit fixture choices" onPress={()=>setEdit(true)}/>
  </SectionV2>
  <GameButton compact title="Back" tone="secondary" onPress={onClose}/>
  {edit?<ChoiceLoadoutExtrasV2 initial={saved} options={options} busy={false} onCancel={()=>setEdit(false)} onSave={async next=>{setSaved(next);setEdit(false)}}/>:null}
 </ScrollView>;
}
