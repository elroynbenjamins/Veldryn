import {useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {GameModalSurface,GameModalHeader} from '../GameModalSurface';
import type {PartyEventStrategy,PartyEventTargetOrder,PartyEventEnemyRole,PartyEventMember,PartyEventLoadoutOptions} from '../../core/party-events-live';
import {PartyEventCounterHints} from './PartyEventCounterHints';
import type {PartyEventShared} from './party-event-styles';

const ORDER:Readonly<Record<PartyEventTargetOrder,string>>={healers_first:'Healers first',buffers_first:'Buffers first',damage_first:'Damage dealers first',boss_first:'Boss first'};
const ROLE:Readonly<Record<PartyEventEnemyRole,string>>={boss:'Boss',healer:'Healer',buffer:'Buffer',ranger:'Ranger',fighter:'Fighter'};
export function PartyEventStrategyPanel({strategy,busy,onSave,s,gl,n,members=[],options}:PartyEventShared&{strategy:PartyEventStrategy;members?:readonly PartyEventMember[];options?:PartyEventLoadoutOptions;busy:boolean;onSave:(order:PartyEventTargetOrder,revision:number)=>Promise<boolean>}){
 const [draft,setDraft]=useState<{order:PartyEventTargetOrder;revision:number}|null>(null),[failed,setFailed]=useState(false),[details,setDetails]=useState(false);
 const editable=strategy.canEdit&&!busy;
 const stale=draft!==null&&draft.revision!==strategy.revision;
 const save=async()=>{if(!draft||!editable||stale)return;setFailed(false);if(await onSave(draft.order,draft.revision))setDraft(null);else setFailed(true);};
 return <View style={s.card}>
  <Text style={s.cardTitle}>{gl('Enemy intelligence')}</Text>
  <Text style={s.meta}>{gl('Daily path choices can reveal enemy roles.')}</Text>
  {strategy.intel.knownEnemies.map(enemy=><View key={enemy.enemyId} style={s.lineupDetail}>
   <View style={s.between}><Text style={[s.strong,s.flex]}>{gl(enemy.name)}</Text><Text style={s.roleTag}>{gl(ROLE[enemy.role])}</Text></View>
   {details&&enemy.clue?<Text style={s.meta}>{gl(enemy.clue)}</Text>:null}
   {enemy.abilities?.map(ability=><View key={ability.abilityId} style={s.section}><Text style={s.optionTitle}>{gl(ability.name)}</Text>{details?<Text style={s.meta}>{gl(ability.description)}</Text>:null}</View>)}
   <PartyEventCounterHints {...{enemy,members,options,details,s,gl,n}}/>
  </View>)}
  {strategy.intel.knownEnemies.some(enemy=>enemy.clue||enemy.abilities?.length)?<GameButton compact tone="secondary" title={gl(details?'Hide enemy details':'View enemy details')} onPress={()=>setDetails(value=>!value)}/>:null}
  {strategy.intel.unknownCount>0?<Text style={s.warn}>{gl('{count} undiscovered bodyguards').replace('{count}',n(strategy.intel.unknownCount))}</Text>:null}
  <View style={s.section}><Text style={s.cardTitle}>{gl('Attack priority')}</Text><Text style={s.strong}>{gl(ORDER[strategy.targetOrder])}</Text><Text style={s.meta}>{gl('Automatic combat follows this order. Only the leader can change it before the finale locks.')}</Text>
  {strategy.canEdit?<GameButton compact title={gl('Edit attack order')} disabled={!editable} onPress={()=>{setFailed(false);setDraft({order:strategy.targetOrder,revision:strategy.revision})}}/>:null}</View>
  {draft?<GameModalSurface visible={true} presentation="dialog" dismissOnBackdrop={!busy} onClose={()=>{if(!busy)setDraft(null)}}>
   <GameModalHeader title={gl('Attack priority')} closeDisabled={busy} onClose={()=>setDraft(null)}/>
   <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:8,paddingBottom:8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   {(Object.keys(ORDER) as PartyEventTargetOrder[]).map(order=><Pressable key={order} accessibilityRole="radio" accessibilityState={{selected:draft.order===order,disabled:!editable||stale}} disabled={!editable||stale} style={[s.option,draft.order===order&&s.optionOn]} onPress={()=>setDraft({...draft,order})}>
    <Text style={[s.optionTitle,s.flex]}>{gl(ORDER[order])}</Text><View style={[s.radio,draft.order===order&&s.radioOn]}>{draft.order===order?<View style={s.radioDot}/>:null}</View>
   </Pressable>)}
   {stale?<Text style={s.warn}>{gl('The attack order changed. Close and reopen to review it.')}</Text>:null}
   {failed&&!stale?<Text accessibilityRole="alert" style={s.warn}>{gl('Setup could not be saved. Review the selection and try again.')}</Text>:null}
   </ScrollView>
   <GameButton title={gl('Save')} loading={busy} disabled={!editable||stale||draft.order===strategy.targetOrder} onPress={()=>void save()}/>
  </GameModalSurface>:null}
 </View>;
}
