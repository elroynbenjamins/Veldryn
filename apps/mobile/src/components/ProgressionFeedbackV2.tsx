/** Private 2.0 settlement-recap design. Inputs must be settled snapshots for any future live adapter. */
import {useMemo,useState} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,RewardBundle} from '../core/types';
import {rewardProgressionMoments} from '../core/reward-game-feel';
import {buildWelcomeBackFromStates} from '../core/welcome-back-v46';
import {progressionNoticeRowsV2,splitProgressNoticesV2,type ProgressNoticeV2} from '../core/progression-feedback-v2';
import {itemDef} from '../content/items';
import {MONSTERS} from '../content/monsters';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {SectionV2,StatStripV2,DisclosureV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {ItemArtwork} from './ItemArtwork';
import {GameButton} from './GameButton';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
export function ProgressionFeedbackV2({before,after,reward,reduceMotion=false,onClose}:{before:GameState;after:GameState;reward:RewardBundle;reduceMotion?:boolean;onClose:()=>void}){
 const C=useGameTheme(),[details,setDetails]=useState(false),[lootOpen,setLootOpen]=useState(false);
 const model=useMemo(()=>{
  const sameCharacter=!!before.character&&before.character.id===after.character?.id;
  const moments=sameCharacter?rewardProgressionMoments(before,after):[];
  const report=sameCharacter?buildWelcomeBackFromStates(before,after,reward,before.activity):null;
  const extra:ProgressNoticeV2[]=[];
  for(const find of report?.rareDiscoveries??[])extra.push({key:'find:'+find.findId,title:find.name,detail:find.rarity+' · '+find.rewardLabel,major:true});
  for(const title of report?.milestones??[])extra.push({key:'journal:'+title,title,detail:'New journal milestone',major:true});
  for(const id of sameCharacter?after.defeatedBossIds:[])if(!before.defeatedBossIds.includes(id)){const boss=MONSTERS.find(m=>m.id===id&&m.boss);if(boss)extra.push({key:'boss:'+id,title:boss.name+' defeated',detail:'First recorded victory',major:true});}
  const loot=reward.items.filter(row=>Number.isSafeInteger(row.quantity)&&row.quantity>0).map((row,index)=>{
   try{const item=itemDef(row.itemId);return {...row,key:row.instanceId??row.itemId+':'+index,name:item.name,rarity:item.rarity,type:item.type};}
   catch{return {...row,key:row.instanceId??row.itemId+':'+index,name:row.itemId,rarity:undefined,type:undefined};}
  });
  // Only authored catalogue rarity is available here, not the physical copy's rolled rarity.
  for(const row of loot.filter(row=>row.type==='material'&&row.rarity==='rare'))extra.push({key:'resource:'+row.key,title:row.name,detail:'Rare resource · ×'+row.quantity,major:false});
  for(const pet of reward.petDrops??[])extra.push({key:'pet:'+pet.petId,title:pet.name,detail:'Pet reward',major:true});
  for(const companion of reward.companionUnlocks??[])extra.push({key:'companion:'+companion.companionId,title:companion.name,detail:'Companion unlocked',major:true});
  const exceptional=loot.filter(row=>row.rarity==='epic'||row.rarity==='legendary'||row.rarity==='mythic');
  for(const row of exceptional)extra.push({key:'loot:'+row.key,title:row.name,detail:'Catalogue '+row.rarity+' · ×'+row.quantity,major:row.type!=='gear'});
  const rows=progressionNoticeRowsV2(moments,extra);
  return {moments,loot,...splitProgressNoticesV2(rows)};
 },[before,after,reward]);
 const unlockDetails=(key:string)=>{const m=model.moments.find(moment=>moment.kind+':'+moment.id===key);if(!m||!m.unlocks.length&&!m.nextMilestone)return null;return <View style={s.unlocks}>{m.unlocks.map((label,i)=><Text key={i} style={[typography.body,{color:C.text}]}>{label}</Text>)}{m.nextMilestone?<Text style={[typography.caption,{color:C.muted}]}>Next {m.kind==='mastery_rank'?'R':'Lv '}{m.nextMilestone.level} · {m.nextMilestone.items.join(' · ')}</Text>:null}</View>};
 const notice=(row:ProgressNoticeV2)=><View key={row.key} style={[s.row,{borderColor:C.line}]}><Text style={[typography.bodyStrong,{color:row.major?C.accent:C.text}]}>{row.title}</Text><Text style={[typography.caption,{color:C.muted}]}>{row.detail}</Text>{unlockDetails(row.key)}</View>;
 return <GameModalSurface visible onClose={onClose} reduceMotion={reduceMotion} surfaceStyle={s.surface}>
  <GameModalHeader eyebrow="PRIVATE QA · EXAMPLE SETTLEMENT" title="Adventure recap" onClose={onClose}/>
  <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <StatStripV2 domain="quests" items={[{label:'XP',value:reward.xp.toLocaleString()},{label:'Gold',value:reward.gold.toLocaleString()},{label:'Items',value:model.loot.reduce((sum,row)=>sum+row.quantity,0).toLocaleString()}]}/>
   {model.featured?<View style={[s.featured,{borderColor:C.accent,backgroundColor:C.accentSurface}]}><Text style={[typography.caption,{color:C.accent}]}>ADVENTURE MILESTONE</Text><Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{model.featured.title}</Text><Text style={[typography.bodyStrong,{color:C.accent}]}>{model.featured.detail}</Text></View>:null}
   {model.remaining.length||model.moments.some(m=>m.unlocks.length||m.nextMilestone)?<DisclosureV2 title="Progress and unlocks" summary={model.remaining.length+' other moments'} expanded={details} onToggle={()=>setDetails(v=>!v)}>
    {model.remaining.map(notice)}
    {model.featured?unlockDetails(model.featured.key):null}
   </DisclosureV2>:null}
   {model.loot.length?<DisclosureV2 title="Loot and resources" summary={model.loot.length+' entries'} expanded={lootOpen} onToggle={()=>setLootOpen(v=>!v)}>{model.loot.map(row=><View key={row.key} style={[s.loot,{borderColor:C.line}]}><ItemIdentityV2 name={row.name} rarity={row.type==='gear'?undefined:row.rarity} details={['× '+row.quantity,...(row.type==='gear'?['Exact roll unavailable']:[])]} artwork={<ItemArtwork itemId={row.itemId} size={36}/>}/></View>)}</DisclosureV2>:null}
   {reward.stoppedReason?<SectionV2 title="Activity stopped" domain="quests"><Text style={[typography.body,{color:C.warning}]}>{reward.stoppedReason}</Text></SectionV2>:null}
   <Text style={[typography.caption,{color:C.muted}]}>Example only · no items, XP, unlocks or claims granted. Catalogue rarity is not an exact equipment roll.</Text>
  </ScrollView>
  <GameButton title="Continue adventure" onPress={onClose}/>
 </GameModalSurface>;
}
const s=StyleSheet.create({surface:{maxHeight:'88%'},content:{gap:spacing.sm,paddingBottom:spacing.sm},featured:{padding:spacing.md,borderLeftWidth:3,borderRadius:8,gap:spacing.xs},row:{gap:spacing.xs,paddingVertical:spacing.xs,borderBottomWidth:StyleSheet.hairlineWidth},unlocks:{gap:spacing.xs,paddingVertical:spacing.xs},loot:{paddingVertical:spacing.xs,borderBottomWidth:1}});
