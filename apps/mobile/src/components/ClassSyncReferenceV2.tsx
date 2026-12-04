import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {SectionV2,DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {CombatGlyph} from './CombatGlyph';
import type {CombatGlyphKind} from '../theme/combat-glyph-assets.generated';
import {SYNC_REFERENCE_PAIRS_V2,SYNC_REFERENCE_SCALES_V2} from '../content/sync-reference-v2';
const names:Record<string,string>={IRONWARDEN:'Ironwarden',BASTION:'Bastion',DREADGUARD:'Dreadguard',WAYFINDER:'Wayfinder',RAVAGER:'Ravager',HEXWEAVER:'Hexweaver',KNIFE_DANCER:'Knife Dancer',DAWNKEEPER:'Dawnkeeper',STONECALLER:'Stonecaller'};
const stats:Record<string,string>={healing_received_pct:'Healing received',shield_strength_pct:'Shield strength',damage_reduction_pct:'Damage reduction',dot_strength_pct:'Damage over time strength',lifesteal_strength_pct:'Lifesteal strength',damage_vs_debuffed_pct:'Damage vs. debuffed enemies',armor_pct:'Armor',ward_strength_pct:'Ward strength',crit_chance_pp:'Critical chance',crit_damage_pct:'Critical damage',accuracy_pct:'Accuracy',physical_damage_pct:'Physical damage',execute_damage_pct:'Execute damage',healing_done_pct:'Healing done',resource_generation_pct:'Class resource generation',harmful_effect_resist_pct:'Harmful effect resistance',armor_penetration_pct:'Armor penetration',haste_pct:'Haste',evasion_rating_pct:'Evasion rating',damage_vs_shielded_pct:'Damage vs. shielded enemies',low_hp_damage_pct:'Low HP damage',interrupt_recovery_pct:'Interrupt recovery',penetration_pct:'Penetration'};
const additiveStats=new Set(['crit_chance_pp','armor_penetration_pct','penetration_pct']);
const statGlyph:Readonly<Partial<Record<string,CombatGlyphKind>>>={lifesteal_strength_pct:'life_steal',execute_damage_pct:'execute'};
/** Private reference only, no roster simulation or active entitlement. */
export function ClassSyncReferenceV2({onClose}:{onClose:()=>void}){
 const C=useGameTheme(),[filter,setFilter]=useState<string>('IRONWARDEN'),[expanded,setExpanded]=useState<string|null>(null),[showRules,setShowRules]=useState(false);
 const pairs=SYNC_REFERENCE_PAIRS_V2.filter(p=>filter==='all'||p.classes.some(id=>id===filter));
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
  <View style={s.heading}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,'social')}]}>Class synchronization</Text><GameButton title="Back" tone="secondary" compact onPress={onClose}/></View>
  <Text style={[typography.body,{color:C.text}]}>Compatible classes can form links when participating together in eligible group encounters.</Text>
  <Text style={[typography.caption,{color:C.muted}]}>Draft reference only · not active bonuses, personal CP or confirmed release balance.</Text>
  <SectionV2 title="Class partners" domain="social" summary={pairs.length+' links'}>
   <View style={s.filters}>{['all',...Object.keys(names)].map(id=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:filter===id}} onPress={()=>{setFilter(id);setExpanded(null)}} style={[s.filter,{borderColor:filter===id?C.selectionLine:C.line,backgroundColor:filter===id?C.selection:C.panel}]}><Text style={[typography.caption,{color:C.text,fontWeight:filter===id?'700':'400'}]}>{id==='all'?'All classes':names[id]}</Text></Pressable>)}</View>
   {pairs.map(p=><DisclosureV2 key={p.id} title={p.name} summary={p.classes.map(id=>names[id]).join(' + ')} expanded={expanded===p.id} onToggle={()=>setExpanded(old=>old===p.id?null:p.id)}>
    {p.bonuses.map(([stat,bps])=><View key={stat} style={s.heading}>{statGlyph[stat]?<CombatGlyph kind={statGlyph[stat]!} size={18}/>:null}<Text style={[typography.body,s.flex,{color:C.text}]}>{stats[stat]??'Draft effect'}{additiveStats.has(stat)?' (flat increase)':''}</Text><Text style={[typography.bodyStrong,{color:gameplayAccentV2(C,'social')}]}>{'+'+bps/100+'%'}</Text></View>)}
    <Text style={[typography.caption,{color:C.muted}]}>Unscaled link values. Multiple links are scaled and capped by the server.</Text>
   </DisclosureV2>)}
  </SectionV2>
  <DisclosureV2 title="How multiple links scale" expanded={showRules} onToggle={()=>setShowRules(v=>!v)}>
   {SYNC_REFERENCE_SCALES_V2.slice(1).map((scale,i)=><View key={i} style={s.heading}><Text style={[typography.body,s.flex,{color:C.text}]}>{i+1} {i===0?'link':'links'}</Text><Text style={[typography.bodyStrong,{color:C.text}]}>{scale}% per link</Text></View>)}
   <Text style={[typography.caption,{color:C.muted}]}>Current upstream draft curve. Solo and individual world boss modes do not activate links. Duplicate classes do not multiply a class pair. Final effects require the consolidated server policy.</Text>
  </DisclosureV2>
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},heading:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.sm},flex:{flex:1,minWidth:0},filters:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},filter:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'}});
