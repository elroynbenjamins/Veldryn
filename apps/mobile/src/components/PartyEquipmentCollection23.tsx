/** Private collection guide. Exact catalog and server-provided reward
 * tier only. Never infers inventory ownership or reward eligibility.
 * Missing art is an explicitly marked review state, not borrowed gear. */
import {useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {SectionV2} from './GameUiV2';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {partyEquipmentDefinition23,partyEquipmentSetDefinition23} from '../content/party-event-equipment-catalog-23';
import {PARTY_CHEST_FAMILIES_23,type PartyChestView23} from '../core/party-event-chest-claim-23';
import {partyGearFamilyTiers23,isPartyGearTierOffered23,PARTY_GEAR_TIER_FLOORS_23,type PartyGearTier23} from '../../../../backend/src/server/party/weekly-party-gear-tier-policy-23';
type Family=PartyChestView23['family'];
export function PartyEquipmentCollection23({family,gearTier}:{family:Family;gearTier:number|null}){
 const C=useGameTheme();
 const [preview,setPreview]=useState<PartyGearTier23|null>(null);
 const offered=partyGearFamilyTiers23(family);
 // Until settlement tells us the exact tier, display a clearly labeled
 // T1 catalogue example. Never present it as the player's earned tier.
 if(gearTier!==null&&!isPartyGearTierOffered23(family,gearTier))
  return <SectionV2 title="Exclusive equipment" domain="social">
   <Text style={[typography.caption,{color:C.muted}]}>Equipment for this reward tier is not available in the current catalogue.</Text>
  </SectionV2>;
 const tier=preview!==null&&isPartyGearTierOffered23(family,preview)?preview:gearTier??offered[0];
 const previewOnly=gearTier===null||tier!==gearTier;
 const sets=PARTY_CHEST_FAMILIES_23[family].map(id=>partyEquipmentSetDefinition23('T'+tier+'_'+id));
 if(sets.some(set=>!set))return null;
 const missing=sets.some(set=>set?.itemIds.some(id=>{const d=partyEquipmentDefinition23(id);return !d||!hasEquipmentArtwork(d.item);}));
 return <SectionV2 title="Exclusive equipment" domain="social" summary={'T'+tier+(previewOnly?' catalogue preview':' reward pool')}>
  <View style={s.heading}>{offered.map(t=><View key={t} style={s.flex}>
   <GameButton compact tone={tier===t?'primary':'secondary'} title={'T'+t} onPress={()=>setPreview(t)}/>
   <Text style={[typography.caption,s.slot,{color:C.muted}]}>Lv. {PARTY_GEAR_TIER_FLOORS_23[t-1]}+</Text>
  </View>)}</View>
  <Text style={[typography.caption,{color:C.muted}]}>{gearTier===null?'Your reward tier is based on your enrolled character level.':previewOnly?'Preview only · earned reward pool: T'+gearTier+'.':'This is your confirmed reward pool.'} Set pieces must match the same equipment tier.</Text>
  {previewOnly&&gearTier!==null?<GameButton compact tone="secondary" title="Return to earned tier" onPress={()=>setPreview(null)}/>:null}
  {sets.map(set=>{
   if(!set)return null;
   return <View key={set.id} style={[s.card,{borderColor:C.panelRaised}]}>
    <View style={s.heading}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{set.name}</Text>
     <Text style={[typography.caption,{color:C.muted}]}>T{set.tier} · {set.itemIds.length} pieces</Text></View>
    <View style={s.pieces}>{set.itemIds.map(id=>{
     const piece=partyEquipmentDefinition23(id);
     return piece?<View key={id} style={s.piece}>
      <EquipmentArtwork item={piece.item} size={48} compact framed={false}/>
      <Text style={[typography.caption,s.slot,{color:C.text}]}>{piece.slot[0].toUpperCase()+piece.slot.slice(1)}</Text>
     </View>:null;
    })}</View>
    <View style={s.bonus}><Text style={[typography.bodyStrong,{color:C.text}]}>2 pieces</Text>
     <Text style={[typography.caption,{color:C.muted}]}>{set.twoPiece}</Text></View>
    {set.threePiece?<View style={s.bonus}><Text style={[typography.bodyStrong,{color:C.text}]}>3 pieces</Text>
     <Text style={[typography.caption,{color:C.muted}]}>{set.threePiece}</Text>
     <Text style={[typography.caption,{color:C.muted}]}>Reactive effect · review only</Text></View>:null}
   </View>;
  })}
  {missing?<Text style={[typography.caption,{color:C.muted}]}>Dedicated artwork is awaiting approved masters. Neutral markers identify unavailable images.</Text>:null}
 </SectionV2>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:8,padding:spacing.sm,gap:spacing.sm},
 heading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},
 pieces:{flexDirection:'row',gap:spacing.sm},piece:{flex:1,minWidth:0,alignItems:'center',gap:2},
 slot:{textAlign:'center'},bonus:{gap:2}});
