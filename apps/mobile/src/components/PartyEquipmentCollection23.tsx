/** Private collection guide. Exact catalog and server-provided reward
 * tier only. Never infers inventory ownership or reward eligibility.
 * Missing art is an explicitly marked review state, not borrowed gear. */
import {StyleSheet,Text,View} from 'react-native';
import {SectionV2} from './GameUiV2';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {partyEquipmentDefinition23,partyEquipmentSetDefinition23} from '../content/party-event-equipment-catalog-23';
import {PARTY_CHEST_FAMILIES_23,type PartyChestView23} from '../core/party-event-chest-claim-23';
import {partyGearFamilyTiers23,isPartyGearTierOffered23} from '../../../../backend/src/server/party/weekly-party-gear-tier-policy-23';
type Family=PartyChestView23['family'];
export function PartyEquipmentCollection23({family,gearTier}:{family:Family;gearTier:number|null}){
 const C=useGameTheme();
 // Until settlement tells us the exact tier, display a clearly labeled
 // T1 catalogue example. Never present it as the player's earned tier.
 if(gearTier!==null&&!isPartyGearTierOffered23(family,gearTier))
  return <SectionV2 title="Exclusive equipment" domain="social">
   <Text style={[typography.caption,{color:C.muted}]}>Equipment for this reward tier is not available in the current catalogue.</Text>
  </SectionV2>;
 const tier=gearTier??1;
 const sets=PARTY_CHEST_FAMILIES_23[family].map(id=>partyEquipmentSetDefinition23('T'+tier+'_'+id));
 if(sets.some(set=>!set))return null;
 const missing=sets.some(set=>set?.itemIds.some(id=>{const d=partyEquipmentDefinition23(id);return !d||!hasEquipmentArtwork(d.item);}));
 return <SectionV2 title="Exclusive equipment" domain="social" summary={gearTier===null?'T1 catalogue preview':'T'+tier+' reward pool'}>
  <Text style={[typography.caption,{color:C.muted}]}>Available tiers: {partyGearFamilyTiers23(family).map(t=>'T'+t).join(' · ')}</Text>
  <Text style={[typography.caption,{color:C.muted}]}>{gearTier===null?'Example collection; your reward tier is confirmed at settlement.':'All five pieces belong to this adventure family.'} Set pieces must match the same equipment tier. Collection preview is not an ownership or reward claim.</Text>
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
