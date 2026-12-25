import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {accountText} from '../i18n/account';
import {rarityMeta} from '../core/item-rarity';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {BackHandler,Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState,GearSlot} from '../core/types';
import {
 WORKSHOP_SLOT_LABELS_V2,workshopBonusStatsV2,workshopCodexV2,workshopDurationV2,workshopOddsV2,
 workshopPercentV2,workshopPieceV2,workshopPlayerV2,workshopQualityChanceV2,workshopRareMaterialV2,workshopRecipeV2,workshopSetV2,workshopCraftStatsV2,workshopSumStatsV2,workshopTiersV2,workshopWearBlockV2,workshopSlotCodexV2,workshopSlotPiecesV2,SLOT_ORDER,
 type WorkshopPieceV2,type WorkshopPlayerV2,type WorkshopProfessionV2,type WorkshopSetV2,type WorkshopTabV2,
} from '../core/workshop-v2';
import type {EquipmentV2BaseStats} from '../core/equipment-crafting-v2-foundation';
import {equipmentV2RuntimeArtworkById} from '../theme/equipment-v2-runtime-art.generated';
import {equipmentV2WeaponArtworkSource} from '../theme/equipment-v2-weapon-art.generated';
import {equipmentStandInIconSource,equipmentStandInWeaponArtSource} from '../theme/equipment-art-source';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {displayStat} from '../core/stat-display';
import {germanPercentSpacing} from '../i18n/weapon-bonus-ux';
import {forgeLevel,forgeRarityBonusPercent} from '../core/forge-mastery';
import {rollMultiplierLabel,rollMultiplierStack,rollQualityLuck,rollOutcomeRibbon} from '../core/equipment-roll-outcome';
import type {ItemRarity} from '../core/item-rarity';
import {SLOT_ICONS} from '../theme/slot-icons';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {DisclosureV2,FilterChipV2,ScreenHeadingV2} from './GameUiV2';
import {ReviewMaterialArtworkV2} from './ReviewMaterialArtworkV2';
import {useGameplayText,localizeGameplay} from '../i18n/gameplay';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textA} from '../i18n/screen-copy-a';
import {equipmentSetBonusText} from '../i18n/equipment-set-bonus-text';
import type {Language} from '../i18n/languages';
import {resourceCodexEntryById} from '../core/resource-codex';
import {ResourceCodexDetailSheet} from '../screens/ResourceCodexScreen';
import {hasEq2Icon} from '../theme/eq2-icons.generated';
import {hasResourceArtwork} from '../theme/resource-assets';
import {hasGemArtworkV1,hasRawGemArtworkV1} from '../theme/gem-assets';
import {equipmentCraftAvailability,equipmentCraftQueueModel} from '../core/equipment-crafting-queue';
import {eq2BlueprintSources} from '../content/equipment-v2-items';
import {MONSTERS} from '../content/monsters';
import {progressWithinLevel} from '../core/progression';
import {workingTowardItemSourceEntries,type WorkingTowardDestination} from '../core/working-toward';

/** Workshop 2.0: Codex (sets per tier, Forge queue) → Set (pieces, stats, set bonus) → Piece (stats, recipe, odds, Craft).
 * Crafting reserves a timed Forge job through the shared craft action; the result's rarity and quality are
 * rolled when it is claimed. Stats show the Common base roll only, never a rarity picker.
 *
 * Three variants share this component:
 * - Skills › Smithing / Skills › Tailoring: `scope` fixes the profession, so the profession filter is hidden.
 * - Skills › Forge: combined (`scope` unset) with the profession filter.
 * - `embedded` renders inside the host screen's scroll view, without its own heading or Forge queue card
 *   (the host already shows them); Set and Piece pages get a compact back row instead.
 */
export type WorkshopScopeV2='smithing'|'tailoring';
export type WorkshopForgeActionsV2={
 now:number;
 onCraft:(recipeId:string,quantity:number)=>Promise<unknown>;
 onClaimCraft:(jobId:string)=>void;
 onClaimAllCrafts:()=>void;
 /** Opens the Forge queue, where jobs are reordered, cancelled and claimed. */
 onOpenForge?:()=>void;
 /** The result of the claim that just happened (rarity, quality, Equip). Shown where the player claimed. */
 claimFeedback?:ReactNode;
};
type Forge=WorkshopForgeActionsV2&{state:GameState};
type View_={material?:string;screen:'codex'|'set'|'piece';tier:number;profession:WorkshopProfessionV2;tab:WorkshopTabV2;setId?:string;pieceId?:string;from?:'codex'|'set';equippable:boolean;slot?:GearSlot};
/** Rare sets (T1-T4 rare sets and T5 blueprint sets) wear the Rare gear colour on their name, border and badge. */
const rareSetTone=(C:ThemeColors)=>{const m=rarityMeta('rare');return {fg:C.dark?m.color:m.lightTextColor,bg:m.surface};};
const RARITY_LABEL:Record<string,string>={common:'Common',uncommon:'Uncommon',rare:'Rare',epic:'Epic',legendary:'Legendary',mythic:'Mythic'};
/** Screen copy bound to the current game language. */
function useWorkshopCopy(){
 const language=useGameLanguage();
 return {language,w:(source:string,params?:Record<string,string|number>)=>textA(language,source,params)};
}
type Copy=ReturnType<typeof useWorkshopCopy>['w'];
/** The core view model reports blockers as English sentences; translate their known shapes and keep names as they are. */
function blockerText(value:string,w:Copy){
 let m=/^Needs (\w+) Lv (\d+) \(you are Lv (\d+)\)$/.exec(value);
 if(m)return w('Needs {skill} Lv {level} (you are Lv {current})',{skill:w(m[1]),level:m[2],current:m[3]});
 m=/^Need (\d+) more (.+)$/.exec(value);
 if(m)return w('Need {count} more {item}',{count:m[1],item:w(m[2])});
 m=/^Missing (\d+) materials$/.exec(value);
 if(m)return w('Missing {count} materials',{count:m[1]});
 m=/^Wear from Lv (\d+) \(you are Lv (\d+)\)$/.exec(value);
 if(m)return w('Wear from Lv {level} (you are Lv {current})',{level:m[1],current:m[2]});
 return w(value);
}
/** "4,000 g", in Chinese "4,000金币". */
const goldUnit=(language:Language)=>language==='zh'?'金币':' g';
/** The region stands on the banner, so a set is called by its family. Words that mean something else elsewhere keep the full name. */
const FULL_SET_NAME:ReadonlySet<string>=new Set(['Guard','Stalker']);
function setTitle(language:Language,set:WorkshopSetV2){
 const short=FULL_SET_NAME.has(set.shortName)?set.shortName:contentText(language,set.shortName);
 return language==='en'||short!==set.shortName?short:contentText(language,set.name);
}
function sourceText(value:string,w:Copy){
 const made=/^Made by (\w+)$/.exec(value);
 return made?w('Made by {skill}',{skill:w(made[1])}):w(value);
}
/** Why a craft cannot start, as reported by the shared availability check. */
function reasonText(value:string,w:Copy){
 const patterns:readonly [RegExp,string,readonly string[]][]=[
  [/^Requires character level (\d+)$/,'Requires character level {level}',['level']],
  [/^Requires (\w+) level (\d+)$/,'Requires {skill} level {level}',['skill','level']],
  [/^Requires (.+)$/,'Requires {item}',['item']],
  [/^Need (\d+) gold$/,'Need {count} gold',['count']],
  [/^Need (\d+) (.+)$/,'Need {count} more {item}',['count','item']],
  [/^Equipment crafting backlog is full \((\d+)\/(\d+)\)$/,'Equipment crafting backlog is full ({count}/{max})',['count','max']],
 ];
 for(const [pattern,source,names] of patterns){
  const m=pattern.exec(value);
  if(m)return w(source,Object.fromEntries(names.map((name,i)=>[name,name==='skill'?w(cap(m[i+1])):name==='item'?w(m[i+1]):m[i+1]])));
 }
 return w(value);
}
/** "+5.0% Crit Rate" and "Crit Rate (Guaranteed)": only the stat name is translated. */
function affixText(value:string,w:Copy){
 return value.endsWith(' (Guaranteed)')?w('{stat} (Guaranteed)',{stat:w(value.slice(0,-13))}):w(value);
}
/** The shared gear-rarity palette, in the variant the current theme can read. */
function rarityTone(rarity:string,C:ThemeColors){
 const meta=rarityMeta(rarity as Parameters<typeof rarityMeta>[0]);
 return rarity==='common'?C.muted:C.dark?meta.color:meta.lightTextColor;
}

export function WorkshopV2({state,onExit,notice,forge:actions,scope,embedded=false,forgeStrip,onScreenChange,initialPieceId,onNavigate,onOpenCompanions}:{
 /** Opens straight on this piece (a guided link); Back returns to the Codex. */
 initialPieceId?:string;
 state:GameState;onExit?:()=>void;exitLabel?:string;notice?:string;forge?:WorkshopForgeActionsV2;
 scope?:WorkshopScopeV2;embedded?:boolean;
 /** Slim Forge status row (crafting / ready counts, Claim) above the page. Defaults to on for the standalone
  * Workshop's Set and Piece pages; an embedding host that shows no Forge status of its own turns it on. */
 forgeStrip?:boolean;
 /** Leaves the Workshop for a material's own source, so a crafted input opens its recipe. */
 onNavigate?:(destination:WorkingTowardDestination)=>void;
 onOpenCompanions?:()=>void;
 /** Called after moving between Codex, Set and Piece, so an embedding screen can scroll back to the top. */
 onScreenChange?:()=>void;
}){
 const language=useGameLanguage();
 // The per-second clock lives in the few rows that show time (see useForgeNow),
 // not here: ticking at the root re-rendered the whole Workshop every second for
 // as long as any Forge job existed, including screens that show no timer.
 const forge:Forge|undefined=actions?{...actions,state}:undefined;
 const {w}=useWorkshopCopy();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),accent=gameplayAccentV2(C,'crafting');
 const player=useMemo(()=>workshopPlayerV2(state),[state]);
 const tiers=useMemo(()=>workshopTiersV2(player.classId),[player.classId]);
 const [v,setV]=useState<View_>(()=>{
  const linked=initialPieceId?workshopPieceV2(initialPieceId,player.classId,false):undefined;
  return {screen:linked?'piece':'codex',pieceId:linked?.id,from:'codex',tier:linked?.tier??startTier(tiers,player,scope),profession:scope??'all',tab:'sets',equippable:true};
 });
 const go=(patch:Partial<View_>)=>{setV(old=>({...old,...patch}));if(patch.screen)onScreenChange?.();};
 const set=v.setId?workshopSetV2(v.setId,player.classId,!v.equippable):undefined;
 const piece=v.pieceId?workshopPieceV2(v.pieceId,player.classId,!v.equippable):undefined;
 const back=()=>v.material?go({material:undefined}):v.screen==='piece'?go({screen:v.from==='set'&&set?'set':'codex'}):v.screen==='set'?go({screen:'codex'}):onExit?.();
 const nested=!!v.material||v.screen!=='codex';
 // Android back walks Material → Piece → Set → Codex before leaving the Workshop.
 useEffect(()=>{if(!nested)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>sub.remove();});
 const codexTitle=scope?w('{skill} Workshop',{skill:w(cap(scope))}):w('Workshop');
 // The region is already on the banner and the piece caption, so headings drop it ("Sunscar Blackscript Boots" → "Blackscript Boots").
 const pieceTitle=piece?language!=='en'?contentText(language,piece.name):piece.name.replace(new RegExp('^'+(tiers.find(t=>t.tier===piece.tier)?.region??'')+' '),''):undefined;
 const title=v.screen==='codex'?codexTitle:v.screen==='set'&&set?setTitle(language,set):pieceTitle??codexTitle;
 const body=<>
   {v.screen==='codex'&&forge&&!embedded?<ForgeQueue forge={forge} s={s} C={C}/>:forge&&(forgeStrip??!embedded)?<ForgeStrip forge={forge} s={s} C={C}/>:null}
   {/* The Piece page shows the claim result beside its own Claim and Craft buttons instead. */}
   {v.screen!=='piece'?forge?.claimFeedback:null}
   {v.screen==='codex'?<Codex v={v} go={go} tiers={tiers} player={player} scope={scope} xp={scope?skillProgress(state,scope):undefined} s={s} C={C} accent={accent}/>:null}
   {v.screen==='set'&&set?<SetPage set={set} player={player} s={s} C={C} open={id=>go({screen:'piece',pieceId:id,from:'set'})}/>:null}
   {v.screen==='piece'&&piece?<PiecePage piece={piece} player={player} forge={forge} state={state} onNavigate={onNavigate} openMaterial={id=>go({material:id})} s={s} C={C}/>:null}
   {v.material?<ResourceCodexDetailSheet key={v.material} itemId={v.material} state={state} onClose={()=>go({material:undefined})} onNavigateSource={onNavigate} onOpenCompanions={onOpenCompanions}/>:null}
 </>;
 if(embedded)return <View style={s.embedded}>
  {v.screen!=='codex'?<ScreenHeadingV2 title={title} domain="crafting" onBack={back} backLabel={w('Back to {name}',{name:v.screen==='piece'&&v.from==='set'&&set?setTitle(language,set):codexTitle})}/>:null}
  {body}
 </View>;
 return <View style={s.root}>
  {/* The Codex needs no heading row: the tier banner names the place, and Android back / the tab bar leave the route. */}
  {nested?<View style={s.head}><ScreenHeadingV2 title={title} domain="crafting" onBack={back} backLabel={w('Back')}/></View>
   :notice&&v.screen==='codex'?<View style={s.head}><Text style={[typography.caption,{color:C.muted}]}>{notice}</Text></View>:null}
  <ScrollView key={v.screen+(v.screen==='codex'?'':v.screen==='set'?v.setId:v.pieceId)} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{body}</ScrollView>
 </View>;
}

/** Profession XP toward the next level, shown in the scoped banner (it replaces the old profession header card). */
function skillProgress(state:GameState,scope:WorkshopScopeV2){
 const row=state.skills.find(r=>r.skillId===scope),level=row?.level??1,p=progressWithinLevel(row?.xp??0,level);
 return {ratio:level>=100?1:Math.max(0,Math.min(1,p.current/Math.max(1,p.need))),mastered:level>=100,label:level>=100?'Mastered':Math.floor(p.current).toLocaleString()+' / '+p.need.toLocaleString()+' XP'};
}
const professionLevel=(p:WorkshopPlayerV2,scope?:WorkshopScopeV2)=>scope?p[scope]:Math.max(p.smithing,p.tailoring);
function startTier(tiers:ReturnType<typeof workshopTiersV2>,p:WorkshopPlayerV2,scope?:WorkshopScopeV2){
 const best=professionLevel(p,scope);
 return [...tiers].reverse().find(t=>t.professionLevel<=best)?.tier??1;
}

type S=ReturnType<typeof makeStyles>;
function Codex({v,go,tiers,player,scope,xp,s,C,accent}:{v:View_;go:(p:Partial<View_>)=>void;tiers:ReturnType<typeof workshopTiersV2>;player:WorkshopPlayerV2;scope?:WorkshopScopeV2;xp?:{ratio:number;label:string;mastered?:boolean};s:S;C:ThemeColors;accent:string}){
 const {w,language}=useWorkshopCopy();
 const level=professionLevel(player,scope);
 const tier=tiers.find(t=>t.tier===v.tier)??tiers[0];
 const full=useMemo(()=>workshopCodexV2(v.tier,v.profession,player.classId,!v.equippable),[v.tier,v.profession,player.classId,v.equippable]);
 const codex=useMemo(()=>workshopSlotCodexV2(full,v.slot),[full,v.slot]);
 const [slotOpen,setSlotOpen]=useState(false);
 useEffect(()=>{if(!slotOpen)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{setSlotOpen(false);return true;});return()=>sub.remove();},[slotOpen]);
 // Slots with nothing at this tier stay in the picker, dimmed, so the grid does not jump around.
 const slotsHere=new Set([...[...full.sets,...full.rare].flatMap(set=>set.pieces),...full.weapons,...full.drops].map(p=>p.slot));
 const allSets=[...codex.sets,...codex.rare];
 // A picked slot skips the sets: one list of the pieces to craft, weapons included.
 const slotPieces=v.slot?workshopSlotPiecesV2(codex,v.slot):null;
 // Never leave an empty tab open while another has matches.
 const counts={sets:slotPieces?slotPieces.length:allSets.length,weapons:slotPieces?0:codex.weapons.length,drops:slotPieces?0:codex.drops.length};
 const wanted=v.tab==='rare'?'sets':v.tab;
 const tab:WorkshopTabV2=counts[wanted]?wanted:(['sets','weapons','drops'] as const).find(id=>counts[id])??'sets';
 const list=tab==='sets'&&!slotPieces?allSets:[];
 const loose=tab==='weapons'?codex.weapons:tab==='drops'?codex.drops:slotPieces??[];
 const region=tier.region+' ';
 const sorted=[...list].sort((a,b)=>Number(locked(a,player))-Number(locked(b,player))||b.pieces.length-a.pieces.length||a.name.localeCompare(b.name));
 return <>
  <View style={[s.banner,{borderLeftColor:tierTone(tier.tier,C)}]}>
   <View style={s.rowBetween}>
    <Text numberOfLines={1} style={[typography.title,{flexShrink:0,color:tierTone(tier.tier,C)}]}>{contentText(language,tier.region)}</Text>
    <Text style={[typography.caption,s.shrink,{color:C.muted,textAlign:'right'}]}>{w('Craft Lv {craft} · Wear Lv {wear}',{craft:tier.professionLevel,wear:tier.wearLevel})}</Text>
   </View>
   {xp?<View style={s.xpRow}><View accessibilityRole="progressbar" accessibilityLabel={w('{skill} XP',{skill:w(cap(scope!))})} accessibilityValue={{min:0,max:100,now:Math.round(xp.ratio*100)}} style={[s.xpTrack,{backgroundColor:C.line}]}><View style={{height:'100%',width:(xp.ratio*100)+'%' as `${number}%`,backgroundColor:accent}}/></View><Text style={[s.tiny,{color:C.muted,fontVariant:['tabular-nums']}]}>{w('Lv {level}',{level})} · {xp.mastered?w('Mastered'):xp.label}</Text></View>:null}
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} showsVerticalScrollIndicator={false}>
    {tiers.map(t=>{const on=t.tier===v.tier,lockedTier=level<t.professionLevel;return <Pressable key={t.tier} accessibilityRole="button" accessibilityLabel={w('Tier {tier}, {region}',{tier:t.tier,region:contentText(language,t.region)})+(lockedTier?', '+w('needs level {level}',{level:t.professionLevel}):'')} accessibilityState={{selected:on}} onPress={()=>go({tier:t.tier,tab:'sets'})}
     style={({pressed})=>[s.tierChip,{borderColor:on?C.selectionLine:C.line,borderBottomColor:tierTone(t.tier,C),backgroundColor:on?C.selection:C.panel2},lockedTier&&!on&&s.lockedChip,pressed&&s.pressed]}>
     <Text style={[typography.bodyStrong,{color:lockedTier?C.muted:tierTone(t.tier,C)}]}>T{t.tier}</Text><Text numberOfLines={1} style={[s.tiny,{color:C.muted}]}>{lockedTier?'🔒 '+t.professionLevel:contentText(language,t.region)}</Text>
    </Pressable>;})}
   </ScrollView>
   {scope?null:<View accessibilityRole="radiogroup" accessibilityLabel={w('Profession')} style={[s.segment,{borderColor:C.line,backgroundColor:C.stage}]}>
    {([['all',w('All')],['smithing',w('Smithing')+' '+player.smithing],['tailoring',w('Tailoring')+' '+player.tailoring]] as const).map(([id,label])=>{const on=v.profession===id;return <Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:on}} hitSlop={4} onPress={()=>go({profession:id})}
     style={({pressed})=>[s.segmentItem,on&&{backgroundColor:C.selection,borderColor:C.selectionLine},pressed&&s.pressed]}>
     <Text style={[typography.caption,{color:on?C.text:C.muted,fontWeight:on?'800':'600'}]}>{label}</Text>
    </Pressable>;})}
   </View>}
  </View>
  <View style={s.chips}><FilterChipV2 icon={v.slot?SLOT_ICONS[v.slot]:undefined} label={v.slot?'▾':w('All')+' ▾'} accessibilityLabel={w('Filter by slot: {slot}',{slot:w(v.slot?WORKSHOP_SLOT_LABELS_V2[v.slot]:'All')})} selected={!!v.slot||slotOpen} onPress={()=>setSlotOpen(open=>!open)} domain="crafting"/><FilterChipV2 label={w(v.equippable?'✓ Equippable':'All classes')} selected={v.equippable} onPress={()=>v.equippable?go({equippable:false}):go({equippable:true,screen:'codex',setId:undefined,pieceId:undefined,material:undefined})} domain="crafting"/><FilterChipV2 label={v.slot?w(WORKSHOP_SLOT_LABELS_V2[v.slot])+' · '+counts.sets:w('Sets · {count}',{count:allSets.length})} selected={tab==='sets'} onPress={()=>go({tab:'sets'})} domain="crafting"/>{v.slot?null:<FilterChipV2 label={w('Weapons · {count}',{count:codex.weapons.length})} selected={tab==='weapons'} onPress={()=>go({tab:'weapons'})} domain="crafting" disabled={!codex.weapons.length}/>}{!v.slot&&codex.drops.length?<FilterChipV2 label={w('Drops · {count}',{count:codex.drops.length})} selected={tab==='drops'} onPress={()=>go({tab:'drops'})} domain="crafting"/>:null}</View>
  {slotOpen?<View testID="workshop-slot-picker" accessibilityRole="radiogroup" style={[s.card,s.slotGrid]}>
   {[undefined,...SLOT_ORDER].map(slot=>{const on=v.slot===slot,empty=!!slot&&!slotsHere.has(slot);return <Pressable key={slot??'all'} accessibilityRole="radio" accessibilityState={{checked:on,disabled:empty}} disabled={empty} onPress={()=>{go({slot});setSlotOpen(false);}}
    style={({pressed})=>[s.slotOption,{borderColor:on?C.selectionLine:C.line,backgroundColor:on?C.selection:C.panel2},empty&&s.slotEmpty,pressed&&s.pressed]}>
    {slot?<Image source={SLOT_ICONS[slot]} style={[s.slotIcon,{tintColor:on?C.text:C.muted}]}/>:<Text style={[s.slotGlyph,{color:on?C.text:C.muted}]}>✦</Text>}<Text numberOfLines={1} style={[typography.caption,s.shrink,{color:C.text,fontWeight:on?'800':'600'}]}>{w(slot?WORKSHOP_SLOT_LABELS_V2[slot]:'All')}</Text>
   </Pressable>;})}
  </View>:null}
  {tab==='drops'?<Text style={[typography.caption,s.note,{color:C.muted}]}>{w("Found in dungeons at this tier. These can't be crafted.")}</Text>:null}
  {tab==='sets'&&!slotPieces&&codex.rare.length?<Text style={[typography.caption,s.note,{color:C.muted}]}>{w('Sets with a Blueprint badge need a rare blueprint drop from hunts.')}</Text>:null}
  {sorted.map(set=><SetRow key={set.id} set={set} player={player} s={s} C={C} onPress={()=>go({screen:'set',setId:set.id})}/>)}
  {loose.map(p=><PieceRow key={p.id} piece={p} player={player} s={s} C={C} name={language==='en'&&p.name.startsWith(region)?p.name.slice(region.length):contentText(language,p.name)} onPress={()=>go({screen:'piece',pieceId:p.id,from:'codex'})}/>)}
  {sorted.length+loose.length===0?<Text style={[typography.body,s.empty,{color:C.muted,borderColor:C.line}]}>{scope?w('Nothing to craft at this tier for {skill}.',{skill:w(cap(scope))}):w('Nothing to craft at this tier.')}</Text>:null}
 </>;
}

const locked=(set:WorkshopSetV2,p:WorkshopPlayerV2)=>set.rareBlueprint||(set.profession==='smithing'?p.smithing:p.tailoring)<set.professionLevel;

/** Set rows name what the bonuses do; the 2pc/4pc/6pc steps and their numbers live on the set page. */
function SetRow({set,player,s,C,onPress}:{set:WorkshopSetV2;player:WorkshopPlayerV2;s:S;C:ThemeColors;onPress:()=>void}){
 const {w,language}=useWorkshopCopy();
 const owned=set.pieces.filter(p=>player.owns(p.id)).length,prof=set.profession==='smithing'?player.smithing:player.tailoring;
 const rare=set.rare||set.rareBlueprint?rareSetTone(C):null;
 const badge=rare&&set.rareBlueprint?{label:w('RARE · BLUEPRINT'),fg:rare.fg,bg:rare.bg}:prof<set.professionLevel?{label:'🔒 '+w('LV {level}',{level:set.professionLevel}),fg:C.muted,bg:C.panel2}:owned?{label:w('{owned}/{total} OWNED',{owned,total:set.pieces.length}),fg:C.good,bg:C.goodSurface}:rare?{label:w('RARE'),fg:rare.fg,bg:rare.bg}:null;
 const thumbs=[...new Map(set.pieces.map(p=>[p.slot,p])).values()].slice(0,3);
 const stats=setBonusStats(set),role=setRole(set,stats),summary=setSummary(stats);
 // Set pieces share one wear level and no class lock, so the first piece speaks for the set.
 const tooLow=workshopWearBlockV2(set.pieces[0],player)==='level'?w('Can\'t equip yet · Wear Lv {level}',{level:set.wearLevel!}):null;
 return <Pressable accessibilityRole="button" accessibilityLabel={w('{name}, {role} set, {count} pieces',{name:contentText(language,set.name),role:w(ROLE_META[role].label),count:set.pieces.length})+(summary.length?', '+summary.map(([,label])=>lowerLabel(w(label),language)).join(' '+w('and')+' '):'')+(tooLow?', '+tooLow:'')} onPress={onPress} style={({pressed})=>[s.card,s.row,s.setCard,rare&&{borderColor:rare.fg},pressed&&s.pressed]}>
  <View style={s.thumbs}>{thumbs.map((p,i)=><View key={p.id} style={[s.thumb,i>0&&s.thumbFan,{zIndex:3-i}]}><Art id={p.id} slot={p.slot} tier={p.tier} size={32} C={C}/></View>)}</View>
  <View style={s.flex}>
   <View style={s.rowTight}>
    <Text numberOfLines={2} style={[typography.bodyStrong,s.shrink,{color:rare?rare.fg:C.text}]}>{setTitle(language,set)}</Text>
    <Text numberOfLines={1} style={[typography.caption,{color:C.muted}]}><RoleLabel role={role} C={C}/> · {w('{count} pc',{count:set.pieces.length})}</Text>
   </View>
   {summary.length?<Text numberOfLines={1} style={[typography.caption,s.statLine]}>{summary.map(([g,label,tone],i)=><Text key={g}>{i?<Text style={{color:C.muted}}> {w('and')} </Text>:null}<Text style={{color:C[tone] as string}}>{i?lowerLabel(w(label),language):w(label)}</Text></Text>)}</Text>:null}
   {tooLow?<Text style={[typography.caption,{color:C.warning}]}>🔒 {tooLow}</Text>:null}
  </View>
  {badge?<Text style={[s.badge,{color:badge.fg,backgroundColor:badge.bg}]}>{badge.label}</Text>:null}
 </Pressable>;
}

function SetPage({set,player,s,C,open}:{set:WorkshopSetV2;player:WorkshopPlayerV2;s:S;C:ThemeColors;open:(id:string)=>void}){
 const owned=set.pieces.filter(p=>player.owns(p.id)).length,prof=set.profession==='smithing'?player.smithing:player.tailoring;
 const total=workshopSumStatsV2(set.pieces.map(p=>workshopCraftStatsV2(p,42)));
 const {w,language}=useWorkshopCopy();
 const [beforeRole,afterRole]=w('{role} set').split('{role}');
 return <>
  <View style={[s.card,s.gap]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}><Text style={{color:profColor(set.profession,C)}}>{w(cap(set.profession))}</Text> · {beforeRole}<RoleLabel role={setRole(set,setBonusStats(set))} C={C}/>{afterRole} · <Text style={{color:tierTone(set.tier,C)}}>T{set.tier}</Text></Text>
   <Text style={[typography.caption,{color:C.muted}]}>{w('Tier {tier} · Craft at Lv {craft} · Wear from Lv {wear} · {count} pieces · {owned} owned',{tier:set.tier,craft:set.professionLevel,wear:set.wearLevel??'—',count:set.pieces.length,owned})}</Text>
   {set.rare?<Text style={[s.notice,{color:rareSetTone(C).fg,backgroundColor:rareSetTone(C).bg}]}>{w('Rare set. Stronger base stats and a bigger set bonus than other Tier {tier} sets. Each piece costs more materials and needs {material}, a rare hunt drop.',{tier:set.tier,material:contentText(language,workshopRareMaterialV2(set.tier)?.name)||w('a rare material')})}</Text>:null}
   {set.rareBlueprint?<Text style={[s.notice,{color:rareSetTone(C).fg,backgroundColor:rareSetTone(C).bg}]}>{w('Rare set. Needs its blueprint, a rare drop from Frostmarch hunts. One copy teaches the whole set. You can still compare stats.')}</Text>
    :prof<set.professionLevel?<Text style={[s.notice,{color:C.muted,backgroundColor:C.panel2}]}>{w('🔒 Needs {skill} Lv {level} (you are Lv {current}). You can still compare stats.',{skill:w(cap(set.profession)),level:set.professionLevel,current:prof})}</Text>:null}
   {workshopWearBlockV2(set.pieces[0],player)==='level'?<Text testID="workshop-set-wear-block" style={[s.notice,{color:C.warning,backgroundColor:C.panel2}]}>{w('Your character can\'t equip this yet. Wear from Lv {level} (you are Lv {current}).',{level:set.wearLevel!,current:player.characterLevel})}</Text>:null}
   <Text style={[typography.bodyStrong,{color:C.text}]}>{w('Set bonus')}</Text>
   {set.bonuses?set.bonuses.map(b=>{const on=owned>=b.pieces;return <View key={b.pieces} style={[s.bonusRow,{backgroundColor:on?C.goodSurface:C.panel2}]}>
    <Text style={[s.badge,{color:C.accent,backgroundColor:C.accentSurface}]}>{w('{count}pc',{count:b.pieces})}</Text>
    <Text style={[typography.body,s.flex,{color:bonusTone(b.label,C)}]}>{equipmentSetBonusText(language,b.label,value=>localizeGameplay(language,value))}</Text>
    <Text style={[typography.caption,{color:on?C.good:C.muted}]}>{on?w('Active'):Math.min(owned,b.pieces)+'/'+b.pieces}</Text>
   </View>;}):<Text style={[typography.caption,{color:C.muted}]}>{w('Set bonus not decided yet for this set.')}</Text>}
  </View>
  <Text style={[s.sectionLabel,{color:C.muted}]}>{w('PIECES · TYPICAL COMMON ROLL')}</Text>
  {set.pieces.map(p=><PieceRow key={p.id} piece={p} player={player} s={s} C={C} name={w(WORKSHOP_SLOT_LABELS_V2[p.slot])} onPress={()=>open(p.id)}/>)}
  <View style={[s.card,s.gap,{backgroundColor:C.stage}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{w('Full set total')}</Text>
   <StatChips stats={total} s={s} C={C}/>
   <Text style={[typography.caption,{color:C.muted}]}>{w('{count} pieces, typical Common roll, before set bonus and bonus stats.',{count:set.pieces.length})}</Text>
  </View>
 </>;
}

function PieceRow({piece,player,s,C,name,onPress}:{piece:WorkshopPieceV2;player:WorkshopPlayerV2;s:S;C:ThemeColors;name:string;onPress:()=>void}){
 const language=useGameLanguage();
 const r=piece.recipe,own=player.owns(piece.id);
 const {w}=useWorkshopCopy();
 const block=workshopWearBlockV2(piece,player);
 const blockLabel=block==='class'?w('OTHER CLASS'):block==='level'?'🔒 '+w('Wear Lv {level}',{level:piece.wearLevel!}):null;
 return <Pressable accessibilityRole="button" accessibilityLabel={contentText(language,piece.name)+(own?', '+w('owned'):'')+(blockLabel?', '+blockLabel:'')} onPress={onPress} style={({pressed})=>[s.card,s.row,pressed&&s.pressed]}>
  <View style={[s.artBox,{borderColor:own?C.good:C.line}]}><Art id={piece.id} slot={piece.slot} tier={piece.tier} size={44} C={C}/></View>
  <View style={s.flex}>
   <View style={s.rowTight}><Text numberOfLines={2} style={[typography.bodyStrong,s.shrink,{color:C.text}]}>{name}</Text>{own?<Text style={[s.badge,{color:C.good,backgroundColor:C.goodSurface}]}>{w('OWNED')}</Text>:null}{blockLabel?<Text numberOfLines={1} style={[s.badge,s.noShrink,{color:C.warning,backgroundColor:C.panel2}]}>{blockLabel}</Text>:null}</View>
   <StatChips stats={workshopCraftStatsV2(piece,50)} s={s} C={C}/>
   <Text style={[s.tiny,{color:C.muted}]}>{r?r.gold.toLocaleString()+goldUnit(language)+' · '+timeUnits(language,workshopDurationV2(r.seconds))+' · '+w(r.inputs.length===1?'{count} material':'{count} materials',{count:r.inputs.length}):w(WORKSHOP_SLOT_LABELS_V2[piece.slot])+' · '+w('Dungeon chest drop')+(piece.wearLevel?' · '+w('wear Lv {level}',{level:piece.wearLevel}):'')}</Text>
  </View>
  <Text style={[typography.title,{color:C.disabled}]}>›</Text>
 </Pressable>;
}

function PiecePage({piece,player,forge,state,onNavigate,openMaterial,s,C}:{piece:WorkshopPieceV2;player:WorkshopPlayerV2;forge?:Forge;state:GameState;onNavigate?:(destination:WorkingTowardDestination)=>void;openMaterial:(id:string)=>void;s:S;C:ThemeColors}){
 // Q50 Common is the neutral roll every craft starts from, and the stats the live item carries.
 // A craft started now keeps this Forge rarity bonus until it is claimed, so the shown chances include it.
 const rarityBonus=forgeRarityBonusPercent(forgeLevel(state));
 const recipe=workshopRecipeV2(piece,player),stats=workshopCraftStatsV2(piece,50),odds=workshopOddsV2(rarityBonus),bonus=workshopBonusStatsV2(piece);
 const {w,language}=useWorkshopCopy();
 const [oddsOpen,setOddsOpen]=useState(false);
 // Met = green; not yet = muted with a lock (locked content is not an error).
 // Bars compare this piece's own stats against each other, so the profile reads at a glance.
 const statPeak=Math.max(...STAT_KEYS.map(k=>stats[k]),1);
 const req=(ok:boolean,label:string)=><Text key={label} style={[s.badge,{color:ok?C.good:C.muted,backgroundColor:ok?C.goodSurface:C.panel2}]}>{ok?'✓ ':'🔒 '}{label}</Text>;
 return <>
  <View style={s.row}>
   <View style={[s.artBox,s.artLarge]}><Art id={piece.id} slot={piece.slot} tier={piece.tier} size={80} C={C}/></View>
   <View style={[s.flex,s.gapSm]}>
    <Text style={[typography.caption,{color:C.muted}]}><Text style={{color:tierTone(piece.tier,C),fontWeight:'800'}}>T{piece.tier}</Text> {w(WORKSHOP_SLOT_LABELS_V2[piece.slot])} · <RoleLabel role={piece.role} C={C}/> · {recipe?w(cap(recipe.profession)):w('Dungeon drop')}{piece.setName?' · '+w(piece.setName):''}</Text>
    <View style={s.miniChips}>
     {recipe?req(recipe.profLevel>=recipe.professionLevel,w(cap(recipe.profession))+' '+recipe.professionLevel):null}
     {piece.wearLevel?req(player.characterLevel>=piece.wearLevel,w('Wear Lv {level}',{level:piece.wearLevel})):null}
     {recipe?.blueprintId?req(recipe.blueprintKnown||recipe.blueprintOwned,w(recipe.blueprintKnown?'Blueprint known':recipe.blueprintOwned?'Blueprint owned':'Blueprint')):null}
    </View>
   </View>
  </View>

  {workshopWearBlockV2(piece,player)==='class'?<Text testID="workshop-piece-class-block" style={[s.notice,{color:C.warning,backgroundColor:C.panel2}]}>{w('This gear belongs to another class. Your character can\'t equip it.')}</Text>:null}

  <View style={[s.card,s.gap]}>
   <View style={s.rowBetween}><Text style={[typography.bodyStrong,{color:C.text}]}>{w('Stats')}</Text><Text style={[typography.caption,{color:C.muted}]}>{w('Common · Q50')}</Text></View>
   {STAT_KEYS.filter(k=>stats[k]>0).map(k=><View key={k} style={s.gapXs}>
    <View style={s.rowBetween}><Text style={[typography.body,{color:C.muted}]}>{w(STAT_META[k].label)}</Text><Text style={[typography.bodyStrong,{color:C.text,fontVariant:['tabular-nums']}]}>{displayStat(stats[k])}</Text></View>
    <View style={[s.bar,{backgroundColor:C.panel2}]}><View style={{height:'100%',borderRadius:3,width:(stats[k]/statPeak*100)+'%' as `${number}%`,backgroundColor:statColor(k,C)}}/></View>
   </View>)}
   {recipe?<Text style={[typography.caption,{color:C.muted}]}>{w('The base roll every craft starts from. Open Craft odds to see what quality and rarity do to it.')}</Text>:null}
  </View>

  {recipe?<RecipeCard recipe={recipe} player={player} state={state} onNavigate={onNavigate} openMaterial={openMaterial} s={s} C={C}/>
   :<View style={[s.card,s.gapXs]}><Text style={[typography.bodyStrong,{color:C.text}]}>{w('How to get it')}</Text><Text style={[typography.body,{color:C.muted}]}>{w("Found in Regional Chests from Tier {tier} dungeons. It can't be crafted.",{tier:piece.tier})}</Text></View>}

  <View style={[s.card,s.gap]}>
   <View style={s.rowBetween}><Text style={[typography.bodyStrong,{color:C.text}]}>{w('Bonus stats')}</Text><Text style={[typography.caption,{color:C.muted}]}>{w('1 random at Common')}</Text></View>
   <View style={s.miniChips}>{bonus.map(b=><Text key={b.affix} style={[s.statChip,{color:C.text,backgroundColor:C.panel2}]}>{affixText(b.label,w)} <Text style={{color:C.muted}}>{b.range}</Text></Text>)}</View>
  </View>

  {recipe?<DisclosureV2 title={w('Craft odds')} summary={w('Common {common} · Rare or better {rare} · Q75+ {good}',{common:workshopPercentV2(odds.rarities[0].chance),rare:workshopPercentV2(odds.rareOrBetter),good:workshopPercentV2(odds.goodOrBetter)})} expanded={oddsOpen} onToggle={()=>setOddsOpen(o=>!o)}>
   <StatRollCardV2 piece={piece} base={stats} rarityBonus={rarityBonus} w={w} language={language} s={s} C={C}/>
  </DisclosureV2>:null}

  {recipe?<View style={[s.card,s.gapXs,{borderColor:recipe.blockers.length?C.warning:C.good}]}>
   {recipe.blockers.length?recipe.blockers.map(b=><Text key={b} style={[typography.body,{color:C.warning}]}>• {blockerText(b,w)}</Text>)
    :<Text style={[typography.bodyStrong,{color:C.good}]}>{w('You have everything for this craft.')}</Text>}
   {recipe.blueprintId&&!recipe.blueprintKnown?<Text style={[typography.caption,{color:C.muted}]}>{blueprintHint(recipe.blueprintId,recipe.blueprintOwned,w)}</Text>:null}
   {recipe.wearNote?<Text style={[typography.caption,{color:C.muted}]}>{blockerText(recipe.wearNote,w)}</Text>:null}
   {forge?<CraftButton forge={forge} pieceId={piece.id} gold={recipe.gold} seconds={recipe.seconds} s={s} C={C}/>:null}
  </View>:null}
 </>;
}

/** The Workshop's stat roll, read as the arithmetic the Forge actually performs:
 * one base budget, times a quality roll, times a rarity roll. Both legs are
 * explorable, because the question this screen answers is "what might I get?".
 *
 * The multipliers come from equipment-roll-outcome, the single module that reads
 * what the Forge mints, so this preview cannot drift from the claimed item.
 */
const ROLL_QUALITY_PRESETS=[0,25,50,75,100] as const;
function StatRollCardV2({piece,base,rarityBonus,w,language,s,C}:{piece:WorkshopPieceV2;base:EquipmentV2BaseStats;rarityBonus:number;w:Copy;language:Language;s:S;C:ThemeColors}){
 // Q50 Common is the neutral roll: both multipliers are exactly 1.
 const [quality,setQuality]=useState<number>(50);
 const [rarity,setRarity]=useState<ItemRarity>('common');
 const ribbon=useMemo(()=>rollOutcomeRibbon(piece.id,rarityBonus),[piece.id,rarityBonus]);
 const stack=useMemo(()=>rollMultiplierStack(piece.id,1,rarity,quality),[piece.id,rarity,quality]);
 // Within the previewed rarity, so the figure keeps discriminating at the top end.
 const luck=useMemo(()=>rollQualityLuck(quality),[quality]);
 const tone=rarityTone(rarity,C);
 const keys=STAT_KEYS.filter(k=>base[k]>0);
 const neutral=(k:typeof keys[number])=>base[k];
 const rolled=(k:typeof keys[number])=>base[k]*stack.total;
 // Bars compare this piece's own stats against each other, so the profile reads at a
 // glance, exactly as before. Scaling to the piece's best possible roll instead would
 // leave the common case a sliver and lose the profile. The roll's size is carried by
 // the ghost: at Q50 Common it sits under the bar, a good roll pushes past it, and a
 // poor one leaves it sticking out behind.
 const peak=Math.max(...keys.map(k=>Math.max(rolled(k),neutral(k))),1);
 const mult=(value:number)=>germanPercentSpacing(language,rollMultiplierLabel(value)),pct=(share:number)=>germanPercentSpacing(language,workshopPercentV2(share));
 // The disclosure around this already supplies the frame and the "Craft odds" title,
 // so the card chrome and a second heading would only nest one box inside another.
 return <View style={s.gap}>
  <View style={s.rowBetween}>
   <Text style={[typography.body,{color:C.muted}]}>{w('If this craft rolls')}</Text>
   <Text style={[typography.bodyStrong,{color:tone,fontVariant:['tabular-nums']}]}>{w(RARITY_LABEL[rarity])} · Q{quality}</Text>
  </View>

  {keys.map(k=><View key={k} style={s.gapXs}>
   <View style={s.rowBetween}>
    <Text style={[typography.body,{color:C.muted}]}>{w(STAT_META[k].label)}</Text>
    <Text style={[typography.bodyStrong,{color:C.text,fontVariant:['tabular-nums']}]}>{displayStat(rolled(k))}</Text>
   </View>
   <View style={[s.bar,{backgroundColor:C.panel2}]}>
    <View style={{height:'100%',borderRadius:3,width:(rolled(k)/peak*100)+'%' as `${number}%`,backgroundColor:statColor(k,C)}}/>
    {/* The neutral Q50 Common roll, edged and drawn over the bar so it stays visible whether this
        roll is above it or below it. A filled band behind would vanish on a good roll. */}
    <View style={[s.rollGhost,{left:(neutral(k)/peak*100)+'%' as `${number}%`,backgroundColor:C.text}]}/>
   </View>
  </View>)}
  <Text style={[typography.caption,{color:C.muted}]}>{w('The tick is a Q50 Common craft — the neutral roll every other outcome is measured against.')}</Text>

  <View style={[s.stackRow,{borderTopColor:C.line}]}>
   <Text style={[typography.body,{color:C.muted}]}>{w('Base roll')}</Text>
   <Text style={[typography.bodyStrong,{color:C.muted,fontVariant:['tabular-nums']}]}>{mult(1)}</Text>
  </View>

  <View style={s.gapXs}>
   <View style={s.rowBetween}>
    <Text style={[typography.body,{color:C.text}]}>{w('× Quality')} <Text style={{color:C.accent,fontVariant:['tabular-nums']}}>Q{quality}</Text></Text>
    <Text style={[typography.bodyStrong,{color:C.accent,fontVariant:['tabular-nums']}]}>{mult(stack.qualityMultiplier)}</Text>
   </View>
   <View style={s.miniChips}>
    {ROLL_QUALITY_PRESETS.map(q=><Pressable key={q} accessibilityRole="button" accessibilityState={{selected:q===quality}}
      accessibilityLabel={w('Preview quality {quality}',{quality:q})} onPress={()=>setQuality(q)}
      style={({pressed})=>[s.rollChip,{borderColor:q===quality?C.accent:C.line,backgroundColor:q===quality?C.accentSurface:C.panel2},pressed&&s.pressed]}>
     <Text style={[typography.caption,{color:q===quality?C.accent:C.muted,fontWeight:'700',fontVariant:['tabular-nums']}]}>Q{q}</Text>
    </Pressable>)}
   </View>
   <Text style={[typography.caption,{color:C.muted}]}>{quality===0?w('The floor. Every craft rolls at least this.')
     :w('{percent} of crafts reach Q{quality} or better.',{percent:pct(workshopQualityChanceV2(quality)),quality})}</Text>
  </View>

  <View style={s.gapXs}>
   <View style={s.rowBetween}>
    <Text style={[typography.body,{color:C.text}]}>{w('× Rarity')} <Text style={{color:tone}}>{w(RARITY_LABEL[rarity])}</Text></Text>
    <Text style={[typography.bodyStrong,{color:tone,fontVariant:['tabular-nums']}]}>{mult(stack.rarityMultiplier)}</Text>
   </View>
   <View style={s.miniChips}>
    {ribbon.lanes.map(lane=>{const on=lane.rarity===rarity,laneTone=rarityTone(lane.rarity,C);
     return <Pressable key={lane.rarity} accessibilityRole="button" accessibilityState={{selected:on}}
       accessibilityLabel={w('Preview {rarity}, {percent} of crafts',{rarity:w(RARITY_LABEL[lane.rarity]),percent:pct(lane.chance)})} onPress={()=>setRarity(lane.rarity)}
       style={({pressed})=>[s.rollChip,{borderColor:on?laneTone:C.line,backgroundColor:on?C.panelRaised:C.panel2},pressed&&s.pressed]}>
      <Text style={[typography.caption,{color:on?laneTone:C.muted,fontWeight:'700'}]}>{w(RARITY_LABEL[lane.rarity])}</Text>
      <Text style={[typography.caption,{color:C.muted,fontSize:10,fontVariant:['tabular-nums']}]}>{pct(lane.chance)}</Text>
     </Pressable>;})}
   </View>
  </View>

  <View style={[s.stackRow,{borderTopColor:C.lineStrong}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{w('= This craft')}</Text>
   <Text style={[typography.bodyStrong,{color:C.good,fontVariant:['tabular-nums']}]}>{mult(stack.total)}</Text>
  </View>
  <Text style={[typography.caption,{color:C.muted}]}>
   {w('Q{quality} beats {percent} of {rarity} crafts.',{quality,percent:pct(luck),rarity:w(RARITY_LABEL[rarity])})}
  </Text>
 </View>;
}

function blueprintHint(blueprintId:string,owned:boolean,w:Copy){
 if(owned)return w('Your first craft from this set uses the blueprint and teaches every piece for good.');
 const names=eq2BlueprintSources(blueprintId).map(id=>w(MONSTERS.find(m=>m.id===id)?.name??id));
 return w('Rare drop from {sources}. One copy teaches the whole set.',{sources:names.length?names.join(', '):w('Frostmarch hunts')});
}

/** The host clock can tick as slowly as once a minute. While a job is still running, tick every second so the
 * inline progress and the moment a craft becomes claimable are never stale. Only the caller re-renders. */
function useForgeNow(forge:Forge){
 const [tick,setTick]=useState(()=>Date.now());
 const now=Math.max(forge.now,tick);
 const running=equipmentCraftQueueModel(forge.state,now).jobs.some(job=>!job.ready);
 useEffect(()=>{if(!running)return;const timer=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(timer);},[running]);
 return now;
}

function CraftButton({forge,pieceId,gold,seconds,s,C}:{forge:Forge;pieceId:string;gold:number;seconds:number;s:S;C:ThemeColors}){
 const language=useGameLanguage();
 const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 const now=useForgeNow(forge);
 const {w}=useWorkshopCopy();
 const recipeId='CRAFT_'+pieceId;
 const queue=equipmentCraftQueueModel(forge.state,now),availability=equipmentCraftAvailability(forge.state,recipeId,now,queue);
 // The queue itself is the confirmation: this piece's jobs are read from saved state, so they are still here
 // after leaving and returning, and a second tap is visibly a second craft.
 const jobs=queue.jobs.filter(job=>job.recipeId===recipeId)
  .sort((a,b)=>Number(b.ready)-Number(a.ready)||a.completesAtMs-b.completesAtMs);
 const queued=jobs.length>0,disabled=busy||!availability.ready;
 const craft=async()=>{
  setBusy(true);setError(null);
  try{await forge.onCraft(recipeId,1);}
  catch(cause){setError(gameErrorText(language,cause,'Could not start this craft.'));}
  finally{setBusy(false);}
 };
 const cost=gold.toLocaleString()+goldUnit(language)+' · '+timeUnits(language,workshopDurationV2(seconds));
 return <View style={s.gapXs}>
  {queued?<View testID="workshop-piece-jobs" accessibilityLiveRegion="polite" style={[s.pieceJobs,{borderColor:jobs[0].ready?C.good:C.lineStrong,backgroundColor:jobs[0].ready?C.goodSurface:C.panel2}]}>
   <Text style={[typography.caption,{color:jobs[0].ready?C.good:C.muted,fontWeight:'800'}]}>{w('IN THE FORGE · {count}',{count:jobs.length})}</Text>
   {jobs.map(job=>{const progress=Math.max(.02,Math.min(1,1-job.remainingSeconds/Math.max(1,job.durationSeconds)));return <View key={job.id} style={s.gapXs}>
    <View style={s.rowBetween}>
     <Text style={[typography.body,s.flex,{color:job.ready?C.good:C.text,fontVariant:['tabular-nums']}]}>{job.ready?w('Ready · rarity revealed on claim'):job.waiting?w('Waiting · starts in {time}',{time:workshopDurationV2(job.startInSeconds)}):w('Crafting · {time} left',{time:workshopDurationV2(job.remainingSeconds)})}</Text>
     {job.ready?<Pressable accessibilityRole="button" accessibilityLabel={w('Claim {name}',{name:contentText(language,job.name)})} onPress={()=>forge.onClaimCraft(job.id)} style={({pressed})=>[s.claimChip,{borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton},pressed&&s.pressed]}><Text style={[typography.bodyStrong,{color:C.primaryButtonText}]}>{w('Claim')}</Text></Pressable>:null}
    </View>
    {job.active?<View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.round(progress*100)}} style={[s.bar,{backgroundColor:C.bg}]}><View style={{height:'100%',borderRadius:3,width:(progress*100)+'%' as `${number}%`,backgroundColor:C.selectionLine}}/></View>:null}
   </View>;})}
  </View>:null}
  {forge.claimFeedback}
  {/* Once one is in the Forge the button steps back to the secondary style and says so: crafting a second copy stays one tap, but is never mistaken for retrying the first. */}
  <Pressable accessibilityRole="button" accessibilityState={{disabled,busy}} accessibilityLabel={w(queued?'Craft another for {gold} gold':'Craft for {gold} gold',{gold:gold.toLocaleString()})} disabled={disabled} onPress={()=>void craft()}
   style={({pressed})=>[s.craftButton,queued?{borderWidth:1,borderColor:disabled?C.line:C.secondaryButtonBorder,backgroundColor:disabled?C.panel2:C.secondaryButton}:{backgroundColor:disabled?C.panel2:C.primaryButton},pressed&&s.pressed]}>
   <Text style={[typography.bodyStrong,{color:disabled?C.disabled:queued?C.secondaryButtonText:C.primaryButtonText}]}>{busy?w('Starting…'):w(queued?'Craft another · {cost}':'Craft · {cost}',{cost})}</Text>
  </Pressable>
  {!availability.ready&&!busy?<Text style={[typography.caption,{color:C.muted}]}>{reasonText(availability.reason,w)}</Text>:null}
  {error?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.bad}]}>{error}</Text>:null}
  {queued&&forge.onOpenForge?<Pressable accessibilityRole="button" testID="workshop-open-forge" onPress={forge.onOpenForge} style={({pressed})=>[s.linkRow,pressed&&s.pressed]}><Text style={[typography.caption,{color:C.muted}]}>{w('Reorder or cancel in the Forge queue ›')}</Text></Pressable>:null}
 </View>;
}

/** One row that follows the player through the Workshop: what the Forge is doing, and Claim the moment something is ready. */
function ForgeStrip({forge,s,C}:{forge:Forge;s:S;C:ThemeColors}){
 const language=useGameLanguage();
 const {w}=useWorkshopCopy();
 const now=useForgeNow(forge);
 const model=equipmentCraftQueueModel(forge.state,now);
 if(!model.jobs.length)return null;
 const ready=model.jobs.filter(job=>job.ready),next=model.jobs.filter(job=>job.active).sort((a,b)=>a.completesAtMs-b.completesAtMs)[0];
 const summary=[model.ready?w('{count} ready',{count:model.ready}):'',model.active?w('{count} crafting',{count:model.active})+(next?' · '+timeUnits(language,workshopDurationV2(next.remainingSeconds)):''):'',model.waiting?w('{count} waiting',{count:model.waiting}):''].filter(Boolean).join(' · ');
 return <View testID="workshop-forge-strip" style={[s.forgeStrip,{borderColor:ready.length?C.good:C.line,backgroundColor:ready.length?C.goodSurface:C.panel}]}>
  <Pressable accessibilityRole="button" accessibilityLabel={w('Forge · {summary}',{summary})} disabled={!forge.onOpenForge} onPress={forge.onOpenForge} style={({pressed})=>[s.forgeStripMain,pressed&&s.pressed]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{w('Forge')}</Text>
   <Text numberOfLines={1} style={[typography.caption,s.flex,{color:ready.length?C.good:C.muted,fontVariant:['tabular-nums']}]}>{summary}</Text>
   {!ready.length&&forge.onOpenForge?<Text style={{color:C.muted}}>›</Text>:null}
  </Pressable>
  {ready.length?<Pressable accessibilityRole="button" accessibilityLabel={ready.length>1?w('Claim all {count}',{count:ready.length}):w('Claim {name}',{name:contentText(language,ready[0].name)})} onPress={()=>ready.length>1?forge.onClaimAllCrafts():forge.onClaimCraft(ready[0].id)} style={({pressed})=>[s.claimChip,{borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton},pressed&&s.pressed]}><Text style={[typography.bodyStrong,{color:C.primaryButtonText}]}>{ready.length>1?w('Claim all {count}',{count:ready.length}):w('Claim')}</Text></Pressable>:null}
 </View>;
}

function ForgeQueue({forge,s,C}:{forge:Forge;s:S;C:ThemeColors}){
 const language=useGameLanguage();
 const {w}=useWorkshopCopy();
 const now=useForgeNow(forge);
 const model=equipmentCraftQueueModel(forge.state,now);
 if(!model.jobs.length)return null;
 const jobs=[...model.jobs].sort((a,b)=>Number(b.ready)-Number(a.ready)||a.completesAtMs-b.completesAtMs).slice(0,4);
 return <View style={[s.card,s.gapSm]}>
  <View style={s.rowBetween}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{w('Forge')}</Text>
   <Text style={[typography.caption,{color:C.muted}]}>{[model.active?w('{count} crafting',{count:model.active}):'',model.waiting?w('{count} waiting',{count:model.waiting}):'',model.ready?w('{count} ready',{count:model.ready}):''].filter(Boolean).join(' · ')}</Text>
  </View>
  {jobs.map(job=><View key={job.id} style={s.rowBetween}>
   <Text numberOfLines={1} style={[typography.body,s.flex,{color:C.text}]}>{contentText(language,job.name)}</Text>
   {job.ready?<Pressable accessibilityRole="button" accessibilityLabel={w('Claim {name}',{name:contentText(language,job.name)})} onPress={()=>forge.onClaimCraft(job.id)} style={({pressed})=>[s.claimChip,{borderColor:C.good},pressed&&s.pressed]}><Text style={[typography.bodyStrong,{color:C.good}]}>{w('Claim')}</Text></Pressable>
    :<Text style={[typography.caption,{color:C.muted,fontVariant:['tabular-nums']}]}>{job.waiting?w('Starts in {time}',{time:workshopDurationV2(job.startInSeconds)}):timeUnits(language,workshopDurationV2(job.remainingSeconds))}</Text>}
  </View>)}
  {model.ready>1?<Pressable accessibilityRole="button" onPress={forge.onClaimAllCrafts} style={({pressed})=>[s.craftButton,{backgroundColor:C.goodSurface},pressed&&s.pressed]}><Text style={[typography.bodyStrong,{color:C.good}]}>{w('Claim all {count}',{count:model.ready})}</Text></Pressable>:null}
 </View>;
}

type RecipeView=NonNullable<ReturnType<typeof workshopRecipeV2>>;
function RecipeCard({recipe,player,state,onNavigate,openMaterial,s,C}:{recipe:RecipeView;player:WorkshopPlayerV2;state:GameState;onNavigate?:(destination:WorkingTowardDestination)=>void;openMaterial:(id:string)=>void;s:S;C:ThemeColors}){
 const language=useGameLanguage();
 const [openInput,setOpenInput]=useState<string|null>(null);
 const {w}=useWorkshopCopy();
 return <View style={[s.card,s.gap]}>
   <View style={s.rowBetween}><Text style={[typography.bodyStrong,{color:C.text}]}>{w('Recipe')}</Text><Text style={[typography.caption,{color:recipe.missing?C.warning:C.good}]}>{(n=>n?w(n===1?'{count} material short':'{count} materials short',{count:n}):w('All materials on hand'))(recipe.inputs.filter(i=>i.missing).length)}</Text></View>
   <View style={s.strip}>
    <Stat label={w('Gold')} value={recipe.gold.toLocaleString()} tone={player.gold<recipe.gold?C.bad:C.accent} s={s} C={C}/>
    <Stat label={w('Time')} value={timeUnits(language,workshopDurationV2(recipe.seconds))} tone={C.text} s={s} C={C}/>
    <Stat label={w('{skill} XP',{skill:w(cap(recipe.profession))})} value={'+'+recipe.xp.toLocaleString()} tone={C.good} s={s} C={C}/>
   </View>
   {recipe.inputs.map(i=>{const open=openInput===i.itemId;return <View key={i.itemId} style={[s.inputWrap,{borderTopColor:C.line}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={w('{name}, have {have} of {need}',{name:contentText(language,i.name),have:i.have,need:i.need})} accessibilityState={{expanded:open}} onPress={()=>setOpenInput(open?null:i.itemId)} style={({pressed})=>[s.inputRow,pressed&&s.pressed]}>
     <MaterialIcon itemId={i.itemId} name={contentText(language,i.name)} size={24} box={30} C={C}/>
     <View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{contentText(language,i.name)}</Text><Text style={[s.tiny,{color:C.muted}]}>{sourceText(i.source,w)}{i.region?' · '+i.region:''}</Text></View>
     <View style={s.right}><Text style={[typography.bodyStrong,{color:i.missing?C.warning:C.good,fontVariant:['tabular-nums']}]}>{i.have} / {i.need}</Text><Text style={[s.tiny,{color:C.muted}]}>{i.missing?w('need {count}',{count:i.missing}):w('ready')}</Text></View>
     <Text style={[typography.body,{color:C.disabled}]}>{open?'⌃':'⌄'}</Text>
    </Pressable>
    {open?<View style={[s.parts,{backgroundColor:C.stage}]}>{i.parts.length?<Text style={[s.tiny,{color:C.muted}]}>{w('Made from')}</Text>:null}{i.parts.map(p=><Pressable key={p.itemId} disabled={!resourceCodexEntryById(p.itemId)} accessibilityRole="button" accessibilityLabel={contentText(language,p.name)} onPress={()=>openMaterial(p.itemId)} style={s.rowTight}>
     <MaterialIcon itemId={p.itemId} name={contentText(language,p.name)} size={16} box={22} C={C}/>
     <Text style={[typography.caption,s.flex,{color:C.text}]}>{contentText(language,p.name)}</Text>
     <Text style={[typography.caption,{color:i.missing&&p.have<Math.ceil(p.perOutput*i.missing)?C.warning:C.muted}]}>{i.missing?p.have+' / '+Math.ceil(p.perOutput*i.missing):w('{count} each',{count:fmtPer(p.perOutput)})}</Text>
    </Pressable>)}
     <MaterialSourceLink itemId={i.itemId} name={contentText(language,i.name)} state={state} onNavigate={onNavigate} openMaterial={openMaterial} s={s} C={C}/>
    </View>:null}
   </View>;})}
  </View>;
}

/** Every material opens the shared Codex; craftable inputs also retain a separate recipe shortcut. */
function MaterialSourceLink({itemId,name,state,onNavigate,openMaterial,s,C}:{itemId:string;name:string;state:GameState;onNavigate?:(destination:WorkingTowardDestination)=>void;openMaterial:(id:string)=>void;s:S;C:ThemeColors}){
 const craft=useMemo(()=>{
  if(!onNavigate)return undefined;
  const source=workingTowardItemSourceEntries(state,itemId)[0]?.destination;
  return source?.kind==='skills'&&source.recipeId?source:undefined;
 },[state,itemId,onNavigate]);
 const {gt,language}=useGameplayText();
 const label=accountText(language,'Where to get it')+' ›';
 const w=(source:string,params?:Record<string,string|number>)=>textA(language,source,params);
 return <View><Pressable accessibilityRole="button" accessibilityLabel={w('Where to get {name}',{name})}
  onPress={()=>openMaterial(itemId)} style={({pressed})=>[s.linkRow,pressed&&s.pressed]}>
  <Text style={[typography.bodyStrong,{color:C.accent}]}>{label}</Text>
 </Pressable>{craft&&onNavigate?<Pressable accessibilityRole="button" accessibilityLabel={w('Craft {name}',{name})} onPress={()=>onNavigate(craft)} style={s.linkRow}><Text style={[typography.bodyStrong,{color:C.accent}]}>{gt('Craft')} ›</Text></Pressable>:null}</View>;
}

const STAT_KEYS=['attack','defense','hp'] as const;
const STAT_META={attack:{label:'Attack',short:'Atk',glyph:'⚔'},defense:{label:'Defense',short:'Def',glyph:'⛨'},hp:{label:'Health',short:'HP',glyph:'♥'}} as const;
const statColor=(k:typeof STAT_KEYS[number],C:ThemeColors)=>k==='attack'?C.warning:k==='defense'?C.info:C.good;
function StatChips({stats,s,C}:{stats:EquipmentV2BaseStats;s:S;C:ThemeColors}){
 const {w}=useWorkshopCopy();
 return <View style={s.miniChips}>{STAT_KEYS.filter(k=>stats[k]>=.5).map(k=><Text key={k} accessibilityLabel={displayStat(stats[k])+' '+w(STAT_META[k].label)} style={[s.statChip,{color:statColor(k,C),backgroundColor:C.stage}]}>{STAT_META[k].glyph} {displayStat(stats[k])} {w(STAT_META[k].short)}</Text>)}</View>;
}
function Stat({label,value,tone,s,C}:{label:string;value:string;tone:string;s:S;C:ThemeColors}){
 return <View style={[s.stat,{backgroundColor:C.stage}]}><Text style={[typography.bodyStrong,{color:tone,fontVariant:['tabular-nums']}]}>{value}</Text><Text style={[s.tiny,{color:C.muted}]}>{label}</Text></View>;
}
function Art({id,slot,tier,size,C}:{id:string;slot:GearSlot;tier:number;size:number;C:ThemeColors}):ReactNode{
 const {w}=useWorkshopCopy();
 const src=(Object.prototype.hasOwnProperty.call(equipmentV2RuntimeArtworkById,id)?equipmentV2RuntimeArtworkById[id]:undefined)??equipmentStandInIconSource(id);
 if(src)return <Image source={src} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>;
 const weaponSrc=equipmentV2WeaponArtworkSource(id)??equipmentStandInWeaponArtSource(id);
 if(weaponSrc)return <Image source={weaponSrc} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>;
 // Art pending: a slot icon in the tier colour, so the card still reads as gear of that tier.
 const tone=tierTone(tier,C);
 return <View accessibilityLabel={w(WORKSHOP_SLOT_LABELS_V2[slot])} style={{alignItems:'center',justifyContent:'center',gap:size>=60?4:0}}>
  <Image source={SLOT_ICONS[slot]} style={{width:Math.round(size*.55),height:Math.round(size*.55),tintColor:tone,opacity:.85}}/>
  {size>=44?<Text style={{color:C.muted,fontSize:size>=60?12:9,fontWeight:'800',letterSpacing:.4}}>{size>=60?w(WORKSHOP_SLOT_LABELS_V2[slot]):SLOT_SHORT[slot]}</Text>:null}
 </View>;
}
/** One colour per tier, shared with tool and material icons: T1 grey, T2 green, T3 blue, T4 purple, T5 orange. */
function tierTone(tier:number,C:ThemeColors){return [C.muted,C.muted,C.good,C.info,C.special,C.warning][tier]??C.muted;}
/** Role colours echo the stat colours: damage ↔ Attack, tank ↔ Defense, support ↔ Health. */
/** Hybrid (purple) marks sets whose bonuses mix offence with defence or sustain. */
type RoleKey='tank'|'damage'|'support'|'hybrid'|'any';
const ROLE_META:Record<RoleKey,{glyph:string;label:string;tone:keyof ThemeColors}>={
 tank:{glyph:'⛨',label:'Tank',tone:'info'},damage:{glyph:'⚔',label:'Damage',tone:'warning'},support:{glyph:'✚',label:'Support',tone:'good'},
 hybrid:{glyph:'◆',label:'Hybrid',tone:'special'},any:{glyph:'◇',label:'Any role',tone:'muted'},
};
function RoleLabel({role,C}:{role:string;C:ThemeColors}){
 const meta=ROLE_META[(role in ROLE_META?role:'any') as RoleKey];
 const {w}=useWorkshopCopy();
 return <Text style={{color:C[meta.tone] as string}}>{meta.glyph} {w(meta.label)}</Text>;
}
/** Set bonus stats in the order they unlock, each named once. */
/** The simplified Combat 2.0 set stats (set content folds retired Power, Potency, Haste, Evasion and Tenacity into these). */
type SetStat='Max HP'|'Armor'|'Ward'|'Speed'|'Ability Power'|'Accuracy'|'Penetration'|'Crit Rate'|'Crit Damage';
const SET_STAT_RE=/Max HP|Armor|Ward|Speed|Ability Power|Accuracy|Penetration|Crit Rate|Crit Damage/gi;
/** Set rows summarise bonuses in at most two plain groups ("Health and reduced damage"); exact stats live on the set page. */
type SetGroup='health'|'reduced'|'attack'|'crit'|'power'|'speed';
const STAT_GROUP:Record<SetStat,SetGroup>={
 'Max HP':'health',Armor:'reduced',Ward:'reduced',Accuracy:'attack',Penetration:'attack','Crit Rate':'crit','Crit Damage':'crit',
 'Ability Power':'power',Speed:'speed',
};
/** Listed in this order, so the role-defining group leads: tank → health + reduced damage, damage → attack + critical damage,
 * support → health + ability power. */
const GROUP_META:readonly [SetGroup,string,keyof ThemeColors][]=[
 ['health','Health','good'],['reduced','Reduced damage','info'],['attack','Attack','warning'],['crit','Critical damage','warning'],
 ['power','Ability power','warning'],['speed','Speed','good'],
];
/** Exact stat names, used when a set grants two stats or fewer. */
const STAT_NAME:Record<SetStat,string>={
 'Max HP':'Health',Armor:'Armor',Ward:'Ward',Speed:'Speed',Accuracy:'Accuracy',Penetration:'Penetration',
 'Ability Power':'Ability power','Crit Rate':'Critical chance','Crit Damage':'Critical damage',
};
const groupRank=(st:SetStat)=>GROUP_META.findIndex(([g])=>g===STAT_GROUP[st]);
/** Up to two parts: the exact stats when there are two or fewer, otherwise the two leading groups. */
function setSummary(stats:readonly SetStat[]):readonly [string,string,keyof ThemeColors][]{
 const exact=(list:readonly SetStat[])=>[...list].sort((a,b)=>groupRank(a)-groupRank(b)).map(st=>[st,STAT_NAME[st],GROUP_META[groupRank(st)][2]] as [string,string,keyof ThemeColors]);
 if(stats.length<=2)return exact(stats);
 const groups=new Set(stats.map(st=>STAT_GROUP[st]));
 // Three stats in one group would read as a single word: name the first two instead.
 return groups.size<2?exact(stats.slice(0,2)):GROUP_META.filter(([g])=>groups.has(g)).slice(0,2);
}
/** Ability Power and Speed serve every role, so only these two sides make a set Hybrid. */
const OFFENCE=new Set<SetStat>(['Accuracy','Penetration','Crit Rate','Crit Damage']);
const GUARD=new Set<SetStat>(['Max HP','Armor','Ward']);
function setBonusStats(set:WorkshopSetV2):SetStat[]{
 const out:SetStat[]=[];
 for(const b of set.bonuses??[])for(const m of b.label.matchAll(SET_STAT_RE)){
  const st=(Object.keys(STAT_GROUP) as SetStat[]).find(k=>k.toLowerCase()===m[0].toLowerCase());
  if(st&&!out.includes(st))out.push(st);
 }
 return out;
}
function setRole(set:WorkshopSetV2,stats:readonly SetStat[]):RoleKey{
 if(set.role==='all'||stats.some(st=>OFFENCE.has(st))&&stats.some(st=>GUARD.has(st)))return 'hybrid';
 return set.role in ROLE_META?set.role as RoleKey:'any';
}
/** Stat colours match the roles: offence orange, protection blue, health and speed green. */
function statTone(stat:string,C:ThemeColors){
 if(/Max HP|Speed/i.test(stat))return C.good;
 if(/Armor|Ward/i.test(stat))return C.info;
 if(/Ability Power|Accuracy|Penetration|Crit/i.test(stat))return C.warning;
 return C.text;
}
const bonusTone=statTone;
const SLOT_SHORT:Record<GearSlot,string>={helmet:'HLM',chest:'CHT',gloves:'GLV',legs:'LEG',boots:'BTS',weapon:'WPN',offhand:'OFF',cape:'CPE',amulet:'AMU',ring:'RNG'};
/** Real art where the client has it; otherwise a small typed glyph so materials stay distinguishable. */
const MAT_GLYPHS:readonly [RegExp,string,keyof ThemeColors][]=[[/fasten|rivet|clasp|buckle|strap|binding/i,'◎','warning'],[/lining|padd|quilt/i,'▦','special'],[/ingot|\bbar\b/i,'▰','text'],[/plate|scale|mail/i,'▣','info'],[/plank|log|wood|pine|bark|timber/i,'≡','accent'],[/weave|cloth|linen|silk|flax|thread|wool|fabric/i,'▤','info'],[/hide|leather|pelt|fur/i,'◗','accentSoft'],[/gem|glass|crystal|shard|amber|jewel|quartz/i,'◆','special'],[/ore|iron|stone|rock/i,'▲','muted'],[/resin|sap|oil|venom|essence|ink|dye|wax|polish/i,'●','warning'],[/fiber|reed|bloom|mint|herb|moss|leaf|petal/i,'✿','good'],[/fin|carp|fish|eel/i,'≈','info']];
function MaterialIcon({itemId,name,size,box,C}:{itemId:string;name:string;size:number;box:number;C:ThemeColors}){
 const real=hasEq2Icon(itemId)||hasResourceArtwork(itemId)||hasGemArtworkV1(itemId)||hasRawGemArtworkV1(itemId);
 const g=MAT_GLYPHS.find(([re])=>re.test(name));
 return <View accessible={false} style={{width:box,height:box,borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.stage,alignItems:'center',justifyContent:'center'}}>
  {real?<ReviewMaterialArtworkV2 itemId={itemId} size={size}/>:<Text style={{fontSize:Math.round(size*.7),lineHeight:size,color:g?C[g[2]] as string:C.muted}}>{g?g[1]:'■'}</Text>}
 </View>;
}
/** German nouns keep their capital letter mid-sentence. */
const lowerLabel=(label:string,language:Language)=>language==='de'?label:label.toLocaleLowerCase(language);
const profColor=(p:string,C:ThemeColors)=>p==='smithing'?C.warning:C.info;
const cap=(t:string)=>t[0].toUpperCase()+t.slice(1);
const fmtPer=(n:number)=>String(Math.round(n*100)/100);

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:C.bg},
 embedded:{gap:spacing.sm},
 lockedChip:{opacity:.7},
 segment:{flexDirection:'row',borderWidth:1,borderRadius:radii.md,padding:2,gap:2,marginTop:spacing.xs},
 segmentItem:{flex:1,minHeight:32,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,borderWidth:1,borderColor:'transparent'},
 pills:{flexDirection:'row',gap:spacing.xs,flexWrap:'wrap'},
 pill:{minHeight:32,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:spacing.md,borderWidth:1,borderRadius:999},
 xpRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,marginVertical:2},
 xpTrack:{flex:1,height:5,borderRadius:3,overflow:'hidden'},
 head:{paddingHorizontal:spacing.md,paddingTop:spacing.sm},
 content:{padding:spacing.md,gap:spacing.sm,paddingBottom:spacing.xl*2},
 banner:{borderLeftWidth:3,gap:2,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panelRaised},
 rail:{gap:spacing.xs,paddingTop:spacing.xs},
 tierChip:{minHeight:36,flexDirection:'row',gap:6,borderWidth:1,borderBottomWidth:3,borderRadius:radii.md,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.sm+2},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 slotGrid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 slotOption:{width:'31%',flexGrow:1,minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.xs,paddingHorizontal:spacing.sm,borderWidth:1,borderRadius:radii.md},
 slotIcon:{width:20,height:20},
 slotGlyph:{fontSize:18,lineHeight:22,width:20,textAlign:'center'},
 slotEmpty:{opacity:.4},
 card:{padding:spacing.md,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 rowTight:{flexDirection:'row',alignItems:'center',gap:spacing.xs},
 rowBetween:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:spacing.sm},
 gap:{gap:spacing.sm},gapSm:{gap:spacing.xs},gapXs:{gap:spacing.xs},
 flex:{flex:1,minWidth:0},shrink:{flexShrink:1},noShrink:{flexShrink:0},right:{alignItems:'flex-end'},
 pressed:{opacity:.75},
 thumbs:{flexDirection:'row'},
 thumbFan:{marginLeft:-10},
 setCard:{paddingVertical:spacing.sm},
 statLine:{marginTop:2},
 thumb:{width:34,height:34,borderRadius:radii.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.stage,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 artBox:{width:52,height:52,borderRadius:radii.md,borderWidth:1,backgroundColor:C.stage,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 artLarge:{width:92,height:92,borderRadius:radii.lg,borderColor:C.lineStrong},
 miniChips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs,alignItems:'center',marginTop:2},
 miniChip:{fontSize:11,lineHeight:15,fontWeight:'700',paddingHorizontal:6,paddingVertical:2,borderRadius:radii.sm,overflow:'hidden'},
 statChip:{fontSize:12,lineHeight:16,fontWeight:'700',paddingHorizontal:7,paddingVertical:3,borderRadius:radii.sm,overflow:'hidden'},
 badge:{fontSize:10,lineHeight:14,fontWeight:'800',letterSpacing:.4,paddingHorizontal:6,paddingVertical:3,borderRadius:radii.sm,overflow:'hidden'},
 tiny:{fontSize:11,lineHeight:15},
 note:{paddingHorizontal:spacing.xs},
 notice:{...typography.caption,padding:spacing.sm,borderRadius:radii.md,overflow:'hidden'},
 bonusRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.sm,paddingVertical:6,borderRadius:radii.md},
 sectionLabel:{fontSize:12,fontWeight:'800',letterSpacing:.8,marginTop:spacing.xs,paddingHorizontal:spacing.xs},
 empty:{padding:spacing.lg,borderWidth:1,borderStyle:'dashed',borderRadius:radii.lg,textAlign:'center'},
 bar:{height:6,borderRadius:3,overflow:'hidden'},
 rollGhost:{position:'absolute',top:0,bottom:0,width:4,marginLeft:-4,borderLeftWidth:1,borderRightWidth:1,borderColor:C.bg},
 rollChip:{minHeight:touchTargetMin,minWidth:52,alignItems:'center',justifyContent:'center',gap:1,borderWidth:1,borderRadius:radii.md,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs},
 stackRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:spacing.sm,borderTopWidth:1,paddingTop:spacing.sm},
 strip:{flexDirection:'row',gap:spacing.xs},
 stat:{flex:1,alignItems:'center',paddingVertical:spacing.sm,borderRadius:radii.md},
 inputWrap:{borderTopWidth:1,paddingTop:spacing.xs},
 inputRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:touchTargetMin},
 linkRow:{minHeight:touchTargetMin,justifyContent:'center'},
 craftButton:{minHeight:touchTargetMin,borderRadius:radii.md,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.md},
 forgeStrip:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.md,paddingVertical:spacing.xs,borderWidth:1,borderRadius:radii.md},
 forgeStripMain:{flex:1,minWidth:0,minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm},
 pieceJobs:{gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderRadius:radii.md},
 claimChip:{minHeight:36,minWidth:touchTargetMin,borderWidth:1,borderRadius:radii.md,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.sm},
 parts:{marginLeft:38,marginTop:spacing.xs,padding:spacing.sm,borderRadius:radii.md,gap:spacing.xs},
});}
