/**
 * Stat tree screen (Stats 2.0): a character's stat growth, on its own screen.
 *
 * Split out of the combat build screen so Stats and Skills are two
 * destinations rather than two tabs of one: the Skills hub already offers them
 * as separate buttons, so a tab bar repeating that choice was a second set of
 * controls for a choice the player had already made.
 *
 * Stat growth has its own point pool, separate from talent points, and nothing
 * chosen here is saved to the character or sent to the server unless a server
 * tree is injected; the local board is a draft kept while the app is open.
 */
import React,{useEffect,useMemo,useState} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {ClassId} from '../core/types';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import {PassiveTreeV2Modal,type PassiveTreeUiV2,type PassiveTreeCommandV2} from '../components/PassiveTreeV2Modal';
import {ChoiceLoadoutV2Preview} from '../components/ChoiceLoadoutV2Preview';
declare const process:{env:Record<string,string|undefined>};
import type {ChoiceLoadoutRepositoryV2} from '../core/choice-loadout-repository-v2';
import {StatTreeBoardV2} from '../components/StatTreeBoardV2';
import {statTreeSanitizeV2,statTreeV2} from '../core/stat-tree-concept-v2';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';

/** Local stat tree picks per character, kept while the app is open. */
const statPicks=new Map<string,readonly string[]>();
/** Dev and store-capture fixtures only: preload a character's local stat tree picks. */
export function seedStatTreePicksForReview(characterId:string|undefined,classId:ClassId,taken:readonly string[]){statPicks.set((characterId??'local')+':'+classId,taken);}

export function StatTreeScreen({
 classId,level,characterLabel,characterId,onClose,passiveTree,onPassiveMutation,onPassiveRefresh,loadoutRepository,authoritative,
}:{classId:ClassId;level:number;characterLabel?:string;characterId?:string;onClose?:()=>void;passiveTree?:PassiveTreeUiV2;onPassiveMutation?:(command:PassiveTreeCommandV2)=>Promise<void>;onPassiveRefresh?:()=>Promise<void>;loadoutRepository?:ChoiceLoadoutRepositoryV2;authoritative?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const data=skillsV2PreviewFor(classId);
 const [showPassiveTree,setShowPassiveTree]=useState(false);
 useEffect(()=>{setShowPassiveTree(false);},[classId,characterId,passiveTree?.characterId,passiveTree?.version]);
 const scopedTree=characterId&&passiveTree?.classId===classId&&passiveTree.characterId===characterId?passiveTree:undefined;
 const statKey=(characterId??'local')+':'+classId,statTree=statTreeV2(classId);
 const [statTaken,setStatTaken]=useState<readonly string[]>(()=>statTreeSanitizeV2(statTree,statPicks.get(statKey)??[],level));
 useEffect(()=>{
  // Never carry another character's stat picks.
  setStatTaken(statTreeSanitizeV2(statTreeV2(classId),statPicks.get((characterId??'local')+':'+classId)??[],level));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[classId,characterId,characterLabel,level]);
 const changeStats=(next:readonly string[])=>{statPicks.set(statKey,next);setStatTaken(next);};
 const authoritativeOnline=authoritative||process.env.EXPO_PUBLIC_SERVER_GAMEPLAY==='true';
 if(authoritativeOnline)return <ScrollView showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.root}>{loadoutRepository?.classId===classId&&loadoutRepository.characterId===characterId?<ChoiceLoadoutV2Preview initialSection="stats" repository={loadoutRepository} onClose={onClose??(()=>{})}/>:<Text style={s.previewText}>Connecting to the confirmed Stat Tree…</Text>}</ScrollView>;
 if(loadoutRepository?.classId===classId&&loadoutRepository.characterId===characterId)return <ScrollView showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.root}><ChoiceLoadoutV2Preview initialSection="stats" repository={loadoutRepository} onClose={onClose??(()=>{})}/></ScrollView>;
 return <><ScrollView showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false}>
  <View style={s.topRow}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>Stats</Text>
    <Text style={s.subtitle}>{characterLabel&&characterLabel!==data.name?characterLabel+' · ':''}{data.name} · {data.role} · Lv {level}</Text></View>
   {onClose?<GameButton title="Close" tone="secondary" compact onPress={onClose}/>:null}
  </View>
  {!scopedTree?<Text accessibilityRole="alert" style={s.previewText}>Practice tree only. Points and bonuses are not applied to your character.</Text>:null}
  <View style={s.section}>
   {scopedTree?<Panel style={s.panel}>
    <View style={s.between}><Text style={s.sectionLabel}>STAT TREE</Text><Text style={s.pointCount}>{scopedTree.pointsAvailable} available / {scopedTree.pointsTotal} earned</Text></View>
    <Text style={s.helper}>Separate from your skills. Choose your character stat growth along {scopedTree.paths.length||'its'} paths.</Text>
    {scopedTree.effects.length?scopedTree.effects.slice(0,8).map(effect=><View key={effect.stat} style={s.between}><Text style={s.mutedSmall}>{effect.label}</Text><Text style={s.statValue}>{(effect.value>0?'+':'')+String(Math.round(effect.value*100)/100)+(effect.unit==='flat'?'':'%')}</Text></View>)
      :<Text style={s.mutedSmall}>No stat nodes allocated yet.</Text>}
    <GameButton title="Open stat tree" onPress={()=>setShowPassiveTree(true)}/>
   </Panel>:<StatTreeBoardV2 classId={classId} level={level} taken={statTaken} onChange={changeStats}/>}
  </View>
  {!scopedTree?<Text style={s.previewText}>Preview · choices here are not saved to your character yet.</Text>:null}
 </ScrollView>{scopedTree?<PassiveTreeV2Modal visible={showPassiveTree} tree={scopedTree} onClose={()=>setShowPassiveTree(false)} onMutate={onPassiveMutation} onRefresh={onPassiveRefresh}/>:null}</>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,paddingBottom:40,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
 flex:{flex:1,minWidth:0},topRow:{flexDirection:'row',alignItems:'center',gap:8},
 title:{...typography.hero,color:gameplayAccentV2(C,'magic')},subtitle:{...typography.caption,color:C.muted},
 previewText:{...typography.caption,color:C.muted,textAlign:'center'},
 section:{gap:spacing.md},panel:{gap:spacing.sm},
 sectionLabel:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 statValue:{...typography.bodyStrong,color:C.text},
 mutedSmall:{...typography.caption,color:C.muted},
 helper:{...typography.body,color:C.muted},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},
 pointCount:{...typography.bodyStrong,color:C.good},
});}
