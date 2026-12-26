
import {useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {GameButton} from '../GameButton';
import {GameModalSurface,GameModalHeader} from '../GameModalSurface';
import {useGameTheme} from '../../theme/ThemeContext';
import {companionArtSource} from '../../theme/companion-art';
import {CLASS_ICON_ACCENT} from '../../content/class-icon-colors';
import {dungeonCombatAvatar} from '../../core/dungeon-combat-avatars';
import {readableAccent} from '../../theme/theme';
import {PARTY_EVENT_ROLE_COPY} from '../../content/party-event-content';
import {partyEventCanonicalClassId,partyEventCompanionOwners,partyEventErrorText,partyEventMemberPoints,partyEventRewardTier,type PartyEventInstance,type PartyEventStatus,type PartyEventLoadoutRequest,type PartyEventLoadoutOptions,type PartyEventLoadoutSelection} from '../../core/party-events-live';
import {PartyEventClassIdentity,partyEventCompanionName} from './PartyEventCombatCards';
import type {PartyEventShared} from './party-event-styles';

type Save=(selection?:PartyEventLoadoutRequest)=>Promise<boolean>;
export function PartyEventLineup({event,status,busy,over,onSave,s,gl,n}:PartyEventShared&{event:PartyEventInstance;status:PartyEventStatus;busy:boolean;over:boolean;onSave:Save}){
 const {width,fontScale}=useWindowDimensions(),stacked=width<360||fontScale>=1.35;
 const options=status.loadoutOptions,own=options?.accountId,selection=event.members.find(row=>row.accountId===own)?.selection;
 const [expanded,setExpanded]=useState(false),[editing,setEditing]=useState(false);
 const saved=event.members.filter(member=>member.loadoutSaved).length;
 const editable=!!options&&!options.locked&&event.enrolled&&event.status==='active'&&event.members.some(member=>member.accountId===own);
 const title=gl('Finale lineup')+' · '+n(saved)+' / '+n(event.members.length);
 return <View style={s.card}>
  <View style={s.between}><Text style={[s.cardTitle,s.flex]}>{title}</Text><Text style={event.members.length>0&&saved===event.members.length?s.done:s.warn}>{gl('gear saved')}</Text></View>
  {event.members.length===0?<Text style={s.meta}>{gl('No saved selection')}</Text>:null}
  {!expanded&&event.members.length>0?<View style={s.lineupPreview}>{event.members.map(member=><View key={member.accountId} style={[s.lineupMini,stacked&&{flexBasis:"46%"}]}>
   <PartyEventClassIdentity classId={member.selection?.classId} companionId={member.selection?.companionId} size={38}/>
   <Text numberOfLines={2} style={[s.optionTitle,{textAlign:'center'}]}>{member.name}</Text>{member.selection?<Text numberOfLines={2} style={[s.roleTag,{textAlign:'center'}]}>{gl(PARTY_EVENT_ROLE_COPY[member.selection.role])}</Text>:null}<Text style={member.loadoutSaved?s.done:s.warn}>{gl(member.loadoutSaved?'Saved':'Not saved')}</Text>
  </View>)}</View>:null}
  {event.members.length>0?<GameButton compact tone="secondary" title={gl(expanded?'Hide lineup details':'Review lineup')} onPress={()=>setExpanded(value=>!value)}/>:null}
  {expanded&&event.members.length>0?<View style={s.section}>{event.members.map(member=>{
   const selected=member.selection,points=partyEventMemberPoints(member),reward=partyEventRewardTier(points);
   return <View key={member.accountId} style={s.lineupDetail}>
    <View style={s.between}><PartyEventClassIdentity classId={selected?.classId} companionId={selected?.companionId} size={42}/>
     <View style={s.flex}><Text style={s.optionTitle}>{member.name}</Text>
      {selected?<Text style={s.meta}>{selected.name} · {dungeonCombatAvatar(partyEventCanonicalClassId(selected.classId))?.label??selected.classId} · {gl(PARTY_EVENT_ROLE_COPY[selected.role])}</Text>:<Text style={s.meta}>{gl('No saved selection')}</Text>}
      <Text style={s.meta}>{n(points)} {gl('points')} · {gl(reward==='full'?'Full reward':reward==='participation'?'Participation reward':'No reward yet')}</Text>
     </View>{member.loadoutSaved?<Text style={s.done}>{gl('Saved')}</Text>:null}</View>
    {selected?<View style={s.section}><Text style={s.meta}>{gl('Loadout')}: {selected.loadoutName??gl('Worn equipment')}</Text><Text style={s.meta}>{gl('Companion')}: {selected.companionId?partyEventCompanionName(selected.companionId):gl('No companion')}</Text>{selected.skillMode==='default'?<Text style={s.meta}>{gl('No custom skills saved for this build. Default class skills are used.')}</Text>:null}</View>:null}
   </View>;
  })}<Text style={s.meta}>{gl('{full} Event Points earn the full reward, {some} a smaller one.').replace('{full}','15').replace('{some}','5')}</Text></View>:null}
  {options?.locked?<Text style={s.warn}>{gl('Your event setup is locked.')}</Text>:null}
  {editable?<GameButton compact title={gl('Edit my setup')} disabled={busy} onPress={()=>setEditing(true)}/>:null}
  {!options&&!over?<><Text style={s.meta}>{gl('The finale is fought automatically when the week ends, with the gear each player last saved. Save again after you upgrade.')}</Text><GameButton compact tone="secondary" loading={busy} disabled={busy} title={gl('Save my current gear')} onPress={()=>void onSave()}/></>:null}
  {status.loadoutError?<Text style={s.error}>{gl(partyEventErrorText(status.loadoutError))}</Text>:null}
  {editing&&options?<PartyEventLoadoutPicker key={event.eventId} event={event} options={options} selected={selection} busy={busy} s={s} gl={gl} n={n} onClose={()=>setEditing(false)} onSave={onSave}/>:null}
 </View>;
}

export function PartyEventLoadoutPicker({event,options,selected,busy,onSave,onClose,s,gl,n}:PartyEventShared&{
 event:PartyEventInstance;options:PartyEventLoadoutOptions;selected?:PartyEventLoadoutSelection|null;busy:boolean;onSave:Save;onClose:()=>void;
}){
 const C=useGameTheme();
 const [characterId,setCharacterId]=useState(selected?.characterId??''),[loadoutId,setLoadoutId]=useState<string|null>(selected?.loadoutId??null),[companionId,setCompanionId]=useState<string|null>(selected?.companionId??null);
 const [failed,setFailed]=useState(false);
 const occupied=useMemo(()=>partyEventCompanionOwners(event.members,options.accountId),[event.members,options.accountId]);
 const character=options.characters.find(row=>row.characterId===characterId);
 const selectedPreset=loadoutId===null||!!character?.loadouts.some(row=>row.id===loadoutId);
 const companionAvailable=companionId===null||options.companions.some(row=>row.id===companionId)&&!occupied.has(companionId);
 const locked=options.locked||event.status!=='active'||!event.enrolled||!event.members.some(row=>row.accountId===options.accountId);
 const canSave=!!character&&selectedPreset&&companionAvailable&&!locked&&!busy;
 const chooseCharacter=(id:string)=>{if(id!==characterId){setCharacterId(id);setLoadoutId(null);}};
 const confirm=async()=>{if(!canSave)return;setFailed(false);if(await onSave({eventId:event.eventId,characterId,loadoutId,companionId}))onClose();else setFailed(true);};
 return <GameModalSurface visible={true} onClose={()=>{if(!busy)onClose()}} presentation="dialog" dismissOnBackdrop={!busy}>
  <GameModalHeader title={gl('Choose your finale character')} closeDisabled={busy} onClose={onClose}/>
  <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:10,paddingBottom:8}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <Text style={s.copy}>{gl('Only your own characters. Role is based on class.')}</Text>
   {options.characters.map(row=>{const on=characterId===row.characterId,col=readableAccent(C,CLASS_ICON_ACCENT[partyEventCanonicalClassId(row.classId)!]??C.text);
    return <Pressable key={row.characterId} accessibilityRole="radio" accessibilityState={{selected:on,disabled:busy||locked}} disabled={busy||locked} onPress={()=>chooseCharacter(row.characterId)} style={[s.option,on&&s.optionOn]}>
     <PartyEventClassIdentity classId={row.classId} size={40}/><View style={s.flex}><Text style={s.optionTitle}>{row.name}</Text>
      <Text style={[s.meta,{color:col}]}>{dungeonCombatAvatar(partyEventCanonicalClassId(row.classId))?.label??row.classId} · {gl(PARTY_EVENT_ROLE_COPY[row.role])} · {n(row.level)}</Text></View>
     <View style={[s.radio,on&&s.radioOn]}>{on?<View style={s.radioDot}/>:null}</View>
    </Pressable>;})}
   {character?<><Text style={s.cardTitle}>{gl('Loadout')}</Text>
    {[{id:null,name:gl('Worn equipment')},...character.loadouts].map(row=>{const on=loadoutId===row.id;return <Pressable key={row.id??'worn'} accessibilityRole="radio" accessibilityState={{selected:on,disabled:busy||locked}} disabled={busy||locked} onPress={()=>setLoadoutId(row.id)} style={[s.option,on&&s.optionOn]}>
     <View style={s.flex}><Text style={s.optionTitle}>{row.name}</Text></View><View style={[s.radio,on&&s.radioOn]}>{on?<View style={s.radioDot}/>:null}</View>
    </Pressable>;})}</>:null}
   <Text style={s.cardTitle}>{gl('Companion')}</Text>
   <Text style={s.meta}>{gl('Choose a unique companion for your party.')}</Text>
   {[{id:null,name:gl('No companion')},...options.companions].map(row=>{
    const on=companionId===row.id,owner=row.id?occupied.get(row.id):undefined,disabled=busy||locked||!!owner;
    const art=row.id?companionArtSource(row.id):undefined;
    return <Pressable key={row.id??'none'} accessibilityRole="radio" accessibilityState={{selected:on,disabled}} disabled={disabled} onPress={()=>setCompanionId(row.id)} style={[s.option,on&&s.optionOn,disabled&&s.dim]}>
     {art?<Image accessible={false} source={art} resizeMode="contain" style={{width:34,height:34}}/>:null}
     <View style={s.flex}><Text style={s.optionTitle}>{row.name??(row.id?partyEventCompanionName(row.id):gl('No companion'))}</Text>
      {owner?<Text style={s.warn}>{gl('Selected by {name}').replace('{name}',owner)}</Text>:null}</View><View style={[s.radio,on&&s.radioOn]}>{on?<View style={s.radioDot}/>:null}</View>
    </Pressable>;})}
   {failed?<Text accessibilityRole="alert" style={s.warn}>{gl("Setup could not be saved. Review the selection and try again.")}</Text>:null}
   {locked?<Text style={s.warn}>{gl('Your event setup is locked.')}</Text>:null}
   {!companionAvailable?<Text style={s.warn}>{gl(companionId&&occupied.has(companionId)?'Another party member already selected that companion. Choose a different one.':'That character, loadout or companion is unavailable. Refresh and choose again.')}</Text>:null}
   {!selectedPreset?<Text style={s.warn}>{gl('That character, loadout or companion is unavailable. Refresh and choose again.')}</Text>:null}
   {options.skillMode==='legacy'?<Text style={s.warn}>{gl('Class skills use the current event combat kit. Custom skill selections are not yet active here.')}</Text>:null}
   <Text style={s.meta}>{gl('Saving your setup does not switch your active character.')}</Text>
  </ScrollView>
  <GameButton title={gl('Confirm my setup')} loading={busy} disabled={!canSave} onPress={()=>void confirm()}/>
 </GameModalSurface>;
}
