import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {EquipmentCraftingV2CataloguePreview} from '../components/EquipmentCraftingV2CataloguePreview';
import {ScreenHeadingV2} from '../components/GameUiV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';

/** Forge 2.0 — the Equipment v2 catalogue on a real route under Inventory › Enhance,
 * where the UI 2.0 system directory already files `forge`.
 *
 * The catalogue it hosts is authored as a design preview: costs, set bonuses and
 * acquisition are drafts, and no craft command is wired. The banner below states
 * that in the player's own words rather than letting proposed numbers read as
 * final, and the route itself is gated on UI 2.0 by the caller, which is off in
 * every shipping build profile. Remove the banner when the catalogue is
 * balance-approved and crafting is connected.
 */
export function ForgeV2Screen({state,onBack}:{state:GameState;onBack:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 return <View style={s.root}>
  <ScreenHeadingV2 title="Forge 2.0" domain="crafting" onBack={onBack} backLabel="Inventory"/>
  <View style={s.notice}>
   <Text style={s.noticeTitle}>Design preview</Text>
   <Text style={s.noticeBody}>Browse the Equipment 2.0 catalogue, its sets and proposed recipes. Costs, set bonuses and drop sources are drafts, and crafting is not connected yet.</Text>
  </View>
  <View style={s.body}>
   <EquipmentCraftingV2CataloguePreview hideHeading activeClass={state.character?.classId} textScale={state.settings.textScale}/>
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:C.bg},
 body:{flex:1,minHeight:0},
 notice:{margin:spacing.md,marginBottom:0,padding:spacing.sm,gap:2,borderWidth:1,borderLeftWidth:3,borderColor:C.line,borderLeftColor:gameplayAccentV2(C,'crafting'),borderRadius:radii.md,backgroundColor:C.panelRaised},
 noticeTitle:{...typography.bodyStrong,color:gameplayAccentV2(C,'crafting')},
 noticeBody:{...typography.caption,color:C.muted},
});}
