import {Text,View} from 'react-native';
import type {PartyEventIntelEnemy,PartyEventLoadoutOptions,PartyEventMember} from '../../core/party-events-live';
import {partyEventGuardCounterHint,type PartyCounterChoice} from '../../core/party-event-counter-hints';
import {partyEventCompanionName} from './PartyEventCombatCards';
import type {PartyEventShared} from './party-event-styles';
const REASONS:Readonly<Record<PartyCounterChoice['kind'],string>>={interrupt:'Interrupt',cleanse_dot:'Remove damage over time',cleanse_debuff:'Remove harmful effects',party_protect:'Party protection',protect:'Protection',heal:'Recovery',weaken:'Reduce enemy damage',expose:'Increase damage received'};
/** The short tip is always visible after discovery; exact personal options use the
 * existing enemy-details expansion and require no separate modal or extra action. */
export function PartyEventCounterHints({enemy,members,options,details,s,gl}:PartyEventShared&{enemy:PartyEventIntelEnemy;members:readonly PartyEventMember[];options?:PartyEventLoadoutOptions;details:boolean}){
 const hint=partyEventGuardCounterHint(enemy,members,options);
 if(!hint)return null;
 return <View style={s.section}>
  <Text style={s.meta}>{gl('Counter: {advice}').replace('{advice}',gl(hint.advice))}</Text>
  {details&&hint.choices.length>0?<View style={s.section}>
   <Text style={s.optionTitle}>{hint.characterName} · {hint.loadoutName??gl('Worn equipment')}</Text>
   {hint.choices.map(choice=>{
    const name=choice.type==='companion'?gl(partyEventCompanionName(choice.name)):gl(choice.name),variant=choice.variant?gl(choice.variant):null;
    return <View key={choice.type+':'+choice.name+':'+choice.state} style={{gap:2}} accessible accessibilityLabel={[name,variant,gl(REASONS[choice.kind]),gl(choice.state==='saved'?'In your saved setup':'Unlocked alternative')].filter(Boolean).join(', ')}>
     <Text style={[s.strong,{flexShrink:1}]}>{name}{variant?' · '+variant:''}</Text>
     <Text style={s.meta}>{gl(choice.state==='saved'?'In your saved setup':'Unlocked alternative')} · {gl(REASONS[choice.kind])}</Text>
    </View>;})}
   {hint.choices.some(row=>row.state==='unlocked')?<Text style={s.meta}>{gl('Alternatives replace a skill slot or companion; they do not equip automatically.')}</Text>:null}
   {hint.choices.some(row=>row.kind==='interrupt')?<Text style={s.meta}>{gl('Automatic interrupts react to an active cast; they may target another enemy.')}</Text>:null}
  </View>:null}
 </View>;
}
