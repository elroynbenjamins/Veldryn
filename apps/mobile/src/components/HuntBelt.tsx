import {Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {HUNT_CLASS_TECHNIQUES} from '../core/hunt-active-abilities';
import {useGameTheme} from '../theme/ThemeContext';
import {SkillIconV2} from './SkillIconV2';
import type {ActiveHuntSkillEffect} from '../core/game';

export function HuntBelt({state,clock,effects,searching,supportReady}:{searching:boolean;supportReady?:Readonly<Record<string,number>>;state:GameState;clock:number;effects:readonly ActiveHuntSkillEffect[]}){
 const C=useGameTheme(),hero=state.character!,activity=state.activity!;
 const profile=activity.soloHuntTreeV2?.compactSkills;
 const legacy=HUNT_CLASS_TECHNIQUES[hero.classId];
 const skills=profile?profile.selectedIds.map(id=>[...profile.direct,...profile.support??[]].find(s=>s.id===id)):
  [{...legacy,cooldownMs:legacy.cooldownSeconds*1000}];
 return <View style={{flexDirection:'row',paddingVertical:8,backgroundColor:C.stage}}>
  {[0,1,2].map(i=>{
   const skill=skills[i];
   // Use projected support deadlines and observed non-periodic direct hits.
   // A duration marked ↻ is authored metadata, never a predicted cast.
   const period=skill?.cooldownMs??0;
   const elapsed=Math.max(0,clock-(activity.startedAtMs??activity.lastClaimAtMs));
   const direct=profile?.direct.find(s=>s.id===skill?.id);
   const observed=direct&&!direct.dots?.length&&!searching
    ?[...effects].reverse().find(e=>e.source==='class'&&e.name===direct.name&&e.kind==='damage'):undefined;
   const deadline=observed?observed.atMs-(direct?.castTimeMs??0)+period:skill?supportReady?.[skill.id]:undefined;
   const remaining=deadline!==undefined&&deadline>clock?deadline-clock:undefined;
   const ms=profile?remaining??period:period-elapsed%period;
   const lit=!searching&&skill&&effects.some(e=>e.source==='class'&&e.name===skill.name&&clock-e.atMs<1000);
   return <View key={i} style={{flex:1,alignItems:'center',gap:3}}>
    {skill?<><View style={{borderRadius:9,borderWidth:1,borderColor:lit?C.accent:C.line}}>
      <SkillIconV2 classId={hero.classId} name={skill.name} size={36}/>
     </View>
     <Text numberOfLines={1} style={{fontSize:11,color:lit?C.accent:C.text,fontWeight:'700'}}>{skill.name}</Text>
     <Text style={{fontSize:10,color:remaining?C.good:C.muted,fontVariant:['tabular-nums']}}>{profile&&!remaining?'↻ ':''}{Math.ceil(ms/100)/10}s</Text>
    </>:<View style={{height:38,width:38,borderRadius:9,borderColor:C.line,borderWidth:1,alignItems:'center',justifyContent:'center'}}><Text style={{color:C.disabled}}>◇</Text></View>}
   </View>;
  })}
 </View>;
}
