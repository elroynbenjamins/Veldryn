import {gemGradeText,gemTitleText} from '../i18n/gem-grade-text';
/**
 * Gem Codex — Gems 2.0 presentation.
 *
 * The catalog, names, grade labels and artwork are 2.0 (21 merged families).
 * Progression, recipes and loot are still 1.x, so every action here still
 * calls the 1.x handlers with the underlying legacy family id that
 * gem-codex-v2 folds into each 2.0 family.
 */
import {countText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameplayText} from '../i18n/gameplay';
import {professionActionPace} from '../core/profession-action-pace';
import React,{useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {availableGemCombinesV1,availableGemRefinementsV1,resonanceCacheStatusV1} from '../core/gem-progression-v1';
import {type MobileGemGradeV1} from '../content/gems-v1';
import {GEM_GRADE_RARITY_V2,gemFamilyV2,nativeGemStatDisplayV2,type GemFamilyV2,type GemGradeV2} from '../content/gems-v2';
import {GEM_FAMILY_COUNT_V2,GEM_GRADES_V2,gemCodexArtIdV2,gemCodexRowsV2,gemCollectionSummaryV2,gemFamilyIdV2For,type GemCodexRowV2} from '../core/gem-codex-v2';
import {rarityMeta} from '../core/item-rarity';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ProgressLineV2,SectionHeadingV2,StatusDotV2,TabsV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {radii,spacing,touchTargetMin,typography,type ThemeColors} from '../theme/theme';
import {GemArtwork} from './GemArtwork';
import {pityAnticipation} from '../core/progress-anticipation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';
import type {Language} from '../i18n/languages';

type KindFilter='all'|'stat'|'effect';
const PITY_SOURCES_V1=[
 {id:'COP_004',name:'Sunscar Dungeon I',pityAt:32},{id:'COP_005',name:'Sunscar Dungeon II',pityAt:32},{id:'COP_006',name:'Sunscar Dungeon III',pityAt:32},
 {id:'COP_007',name:'Frostmarch Dungeon I',pityAt:32},{id:'COP_008',name:'Frostmarch Dungeon II',pityAt:32},{id:'COP_009',name:'Frostmarch Dungeon III',pityAt:32},
 {id:'ZONE_007',name:'Sunscar Elite',pityAt:240},{id:'ZONE_008',name:'Sunscar Elite II',pityAt:240},{id:'ZONE_009',name:'Frostmarch Elite',pityAt:240},{id:'ZONE_010',name:'Regional Boss',pityAt:100},
] as const;
const GRADE_ROMAN:Readonly<Record<number,string>>={1:'I',2:'II',3:'III',4:'IV',5:'V'};
const CATEGORY_LABEL:Readonly<Record<GemFamilyV2['category'],string>>={stat:'STAT',damage:'DAMAGE',defense:'DEFENSE',support:'SUPPORT',hybrid:'HYBRID'};
const duration=(seconds:number)=>{const total=Math.ceil(seconds),h=Math.floor(total/3600),m=Math.floor(total%3600/60),s=total%60;return h?`${h}h${m?' '+m+'m':''}`:m?`${m}m${s?' '+s+'s':''}`:`${s}s`;};
const trimNumber=(value:number)=>String(Number(value.toFixed(3)));
function formatGemValueV2(language:Language,family:GemFamilyV2,grade:GemGradeV2){
 if(family.kind==='stat')return nativeGemStatDisplayV2(family.familyId,grade).map(row=>'+'+trimNumber(row.value*100)+(row.unit==='percentage_point'?' pp ':'% ')+contentText(language,row.label)).join(' · ');
 const value=trimNumber(family.values[grade]*100);
 if(family.unit==='percentage_point')return '+'+value+' pp';
 return textC(language,'{value}% effect value',{value});
}

/** Five-cell grade ladder: one cell per grade, lit by what the player owns. */
function GradeLadder({row,s,C}:{row:GemCodexRowV2;s:ReturnType<typeof styles>;C:ThemeColors}){
 const language=useGameLanguage();
 return <View style={s.ladder}>{GEM_GRADES_V2.map(grade=>{
  const owned=row.owned[grade-1].quantity,raw=row.raw[grade-1].quantity,lit=owned>0,rawOnly=!lit&&raw>0;
  const color=rarityMeta(GEM_GRADE_RARITY_V2[grade]).color;
  return <View key={grade} accessibilityLabel={textC(language,raw?'{grade} · {owned} refined, {raw} unrefined':'{grade} · {owned} refined',{grade:gemGradeText(language,grade),owned,raw})}
    style={[s.ladderCell,lit&&{borderColor:color,backgroundColor:C.panelRaised},rawOnly&&s.ladderCellRaw]}>
   <Text style={[s.ladderGrade,lit?{color}:rawOnly?{color:C.special}:undefined]}>{GRADE_ROMAN[grade]}</Text>
   <Text style={[s.ladderCount,lit?{color:C.text}:rawOnly?{color:C.special}:undefined]}>{lit?'×'+owned:rawOnly?'◇'+raw:'–'}</Text>
  </View>;
 })}</View>;
}

export function GemCodexModal({visible,state,onClose,onRefine,onCombine,onDismantle,onClaimCache}:{visible:boolean;state:GameState;onClose:()=>void;onRefine:(familyId:string,grade:MobileGemGradeV1)=>Promise<void>|void;onCombine:(familyId:string,fromGrade:1|2|3|4)=>Promise<void>|void;onDismantle:(gemId:string,quantity:number)=>Promise<void>|void;onClaimCache:(familyId:string)=>Promise<void>|void}){
 const {gt,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),accent=gameplayAccentV2(C,'crafting');
 const [tab,setTab]=useState<'codex'|'forge'>('codex'),[filter,setFilter]=useState<KindFilter>('all'),[busy,setBusy]=useState(''),[confirmDismantle,setConfirmDismantle]=useState(''),[confirmCombine,setConfirmCombine]=useState('');
 const [showAllFamilies,setShowAllFamilies]=useState(true),[showProgress,setShowProgress]=useState(false),[expandedFamily,setExpandedFamily]=useState<string|null>(null),[showUnavailableRecipes,setShowUnavailableRecipes]=useState(false),[actionError,setActionError]=useState<string|null>(null);
 const rows=useMemo(()=>gemCodexRowsV2(state),[state]),summary=useMemo(()=>gemCollectionSummaryV2(rows),[rows]);
 const refinements=useMemo(()=>availableGemRefinementsV1(state),[state]),combines=useMemo(()=>availableGemCombinesV1(state),[state]),cache=useMemo(()=>resonanceCacheStatusV1(state,Date.now()),[state]);
 const readyRecipes=refinements.filter(row=>row.ready).length+combines.filter(row=>row.ready).length;
 const filtered=rows.filter(row=>(showAllFamilies||row.collected)&&(filter==='all'||row.family.kind===filter));
 useEffect(()=>{if(!visible){setShowProgress(false);setExpandedFamily(null);setActionError(null);setConfirmCombine('');return;}if(cache.ready&&!cache.claimed)setShowProgress(true)},[visible,cache.ready,cache.claimed]);
 const pityRows=PITY_SOURCES_V1.map(source=>{const misses=Math.max(0,Math.min(source.pityAt-1,Math.floor(state.account.gemPityBySource?.[source.id]??0))),anticipation=pityAnticipation(misses,source.pityAt);return {...source,misses,remaining:anticipation.remaining,anticipation};}).filter(row=>row.misses>0);
 const run=async(familyId:string,grade:1|2|3|4)=>{const key=familyId+':'+grade;if(busy)return;setBusy(key);setActionError(null);try{await onCombine(familyId,grade)}catch(error){setActionError(gameErrorText(language,error,'Could not combine gems.'))}finally{setBusy('');setConfirmCombine('')}};
 const refine=async(familyId:string,grade:MobileGemGradeV1)=>{const key='refine:'+familyId+':'+grade;if(busy)return;setBusy(key);setActionError(null);try{await onRefine(familyId,grade)}catch(error){setActionError(gameErrorText(language,error,'Could not refine gem.'))}finally{setBusy('')}};
 const dismantle=async(gemId:string,grade:MobileGemGradeV1)=>{const key='dismantle:'+gemId;if(busy)return;if(grade>=4&&confirmDismantle!==key){setConfirmDismantle(key);return;}setConfirmDismantle('');setBusy(key);setActionError(null);try{await onDismantle(gemId,1)}catch(error){setActionError(gameErrorText(language,error,'Could not dismantle gem.'))}finally{setBusy('')}};
 const claimCache=async(familyId:string)=>{const key='cache:'+familyId;if(busy)return;setBusy(key);setActionError(null);try{await onClaimCache(familyId)}catch(error){setActionError(gameErrorText(language,error,'Could not claim reward.'))}finally{setBusy('')}};
 const close=()=>{if(busy)return;if(confirmCombine){setConfirmCombine('');return;}if(confirmDismantle){setConfirmDismantle('');return;}onClose();};

 return <GameModalSurface visible={visible} reduceMotion={state.settings.reduceMotion} onClose={close} backdropLabel={gt("Close Gem Codex")} surfaceStyle={s.surface}>
  <GameModalHeader domain="crafting" eyebrow={gt("EQUIPMENT · GEMS 2.0")} title={gt("Gem Codex")} onClose={close} closeDisabled={Boolean(busy)}
    trailing={<View style={s.headerCount}><Text style={[s.headerCountValue,{color:accent}]}>{summary.collected}</Text><Text style={s.headerCountTotal}>/{GEM_FAMILY_COUNT_V2}</Text></View>}/>
  {actionError?<Text accessibilityLiveRegion="polite" style={s.errorMessage}>{actionError}</Text>:null}
  <View style={s.collection}>
   <View style={s.row}><Text style={[s.collectionTitle,{color:C.text}]}>{gt("Families collected")}</Text><Text style={s.collectionHint}>{summary.collected===GEM_FAMILY_COUNT_V2?gt("Complete"):countText(language,GEM_FAMILY_COUNT_V2-summary.collected,gt("to find"))}</Text></View>
   <ProgressLineV2 label={gt("Gem collection")} current={summary.collected} max={GEM_FAMILY_COUNT_V2} domain="crafting" complete={summary.collected===GEM_FAMILY_COUNT_V2}/>
  </View>
  <TabsV2 domain="crafting" active={tab} onChange={next=>{setConfirmCombine('');setConfirmDismantle('');setTab(next)}}
    options={[{id:'codex' as const,label:gt("My Gems")},{id:'forge' as const,label:gt("Forge")+' · '+countText(language,readyRecipes,gt("ready"))}]}/>

  {tab==='codex'?<>
   <View style={s.filterRow}>
      {([{id:'all',label:gt("All")},{id:'stat',label:gt("Stats")},{id:'effect',label:gt("Effects")}] as const).map(option=><Pressable key={option.id} accessibilityRole="button" accessibilityState={{selected:filter===option.id}} onPress={()=>{setFilter(option.id);setExpandedFamily(null)}} style={[s.filterChip,filter===option.id&&s.filterChipActive]}><Text style={[s.filterChipText,filter===option.id&&{color:accent}]}>{option.label}</Text></Pressable>)}
      <Pressable accessibilityRole="button" accessibilityState={{checked:!showAllFamilies}} onPress={()=>{setShowAllFamilies(value=>!value);setExpandedFamily(null)}} style={[s.filterChip,!showAllFamilies&&s.filterChipActive]}><Text style={[s.filterChipText,!showAllFamilies&&{color:accent}]}>{gt("Owned only")}</Text></Pressable>
   </View>
   <ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:showProgress}} onPress={()=>setShowProgress(value=>!value)} style={[s.disclosure,cache.ready&&!cache.claimed&&{borderColor:C.good}]}>
     <View style={s.flex}>
      <Text style={s.disclosureTitle}>{gt("Weekly rewards & drop protection")}</Text>
      <Text style={s.caption}>{cache.ready&&!cache.claimed?gt("Reward ready"):cache.claimed?gt("Claimed"):cache.liveClears+'/3 '+gt("co-op clears")}{pityRows.length?' · '+countText(language,pityRows.length,gt("tracked")):''}</Text>
     </View>
     <Text accessible={false} style={s.expandMark}>{showProgress?'−':'+'}</Text>
    </Pressable>
    {showProgress&&<>
     <View style={[s.card,cache.ready&&!cache.claimed&&s.readyCard,!cache.claimed&&!cache.ready&&cache.remaining===1&&s.nearCard]}>
      <View style={s.row}><View style={s.flex}><Text style={[s.eyebrow,{color:accent}]}>{gt("WEEKLY · LIVE CO-OP")}</Text><Text style={s.name}>{gt("Resonance Cache")}</Text></View>
       <StatusDotV2 label={cache.claimed?gt("Claimed"):cache.ready?gt("Ready"):cache.remaining===1?gt("ONE CLEAR LEFT"):cache.liveClears+'/3'} color={cache.claimed?C.muted:cache.ready?C.good:cache.remaining===1?C.info:C.muted}/>
      </View>
      <ProgressLineV2 label={gt("Live co-op clears")} current={cache.liveClears} max={3} domain="dungeons" complete={cache.ready}/>
      <Text style={[s.description,cache.remaining===1&&!cache.claimed&&!cache.ready&&s.near]}>{cache.claimed?gt("Collected for this UTC week."):cache.ready?gt("Choose one unrefined Grade III Effect Gem."):cache.remaining===1?gt("One more successful Live co-op clear unlocks this weekly cache."):textC(language,cache.remaining===1?'Complete {count} more successful Live co-op clear.':'Complete {count} more successful Live co-op clears.',{count:cache.remaining})}</Text>
      {cache.ready&&!cache.claimed?<>
       <Text style={s.source}>{textC(language,'{dust} Gem Dust · {catalysts} Regional Catalyst',{dust:cache.dustReward,catalysts:cache.regionalCatalysts})}{cache.radiantCatalysts?' · '+textC(language,'{count} Radiant Catalyst',{count:cache.radiantCatalysts}):''}</Text>
       {cache.effectChoices.map(legacyFamilyId=>{
        const familyId=gemFamilyIdV2For(legacyFamilyId),family=familyId?gemFamilyV2(familyId):undefined;
        return <View key={legacyFamilyId} style={s.row}>
         <GemArtwork itemId={gemCodexArtIdV2(familyId??legacyFamilyId,3,true)} size={44} framed={false}/>
         <View style={s.flex}><GameButton compact tone="secondary" title={contentText(language,family?.name??legacyFamilyId)+' · '+gemGradeText(language,3)} disabled={Boolean(busy)} loading={busy==='cache:'+legacyFamilyId} onPress={()=>claimCache(legacyFamilyId)}/></View>
        </View>;
       })}
      </>:null}
     </View>
     {pityRows.length?<View style={s.pityPanel}>
      <View style={s.row}><View style={s.flex}><Text style={[s.eyebrow,{color:accent}]}>{gt("DROP PROTECTION")}</Text><Text style={s.name}>{gt("Gem pity progress")}</Text></View><Text style={s.muted}>{countText(language,pityRows.length,gt("ACTIVE"))}</Text></View>
      <Text style={s.caption}>{gt("Misses are stored account-wide per reward source. A successful gem drop resets only that source.")}</Text>
      {pityRows.slice(0,5).map(row=><View key={row.id} style={[s.pityRow,row.anticipation.band!=='none'&&s.pityNear]}>
       <View style={s.row}><Text style={s.pityName}>{contentText(language,row.name)}</Text>{row.anticipation.band!=='none'?<Text style={row.anticipation.band==='next'?s.pityNext:s.pityAlmost}>{row.anticipation.band==='next'?gt("NEXT ELIGIBLE CLEAR"):row.anticipation.band==='urgent'?gt("VERY CLOSE"):gt("PITY CLOSE")}</Text>:null}</View>
       <ProgressLineV2 label={contentText(language,row.name)} current={row.misses} max={row.pityAt-1} domain={row.anticipation.band!=='none'?'dungeons':'magic'}/>
       <Text style={row.anticipation.band!=='none'?s.pityValueNear:s.pityValue}>{textC(language,row.remaining===1?'{misses}/{pity} · ≤{count} clear to guaranteed drop':'{misses}/{pity} · ≤{count} clears to guaranteed drop',{misses:row.misses,pity:row.pityAt-1,count:row.remaining})}</Text>
      </View>)}
      {pityRows.length>5?<Text style={s.caption}>{textC(language,pityRows.length-5===1?'+{count} more active source tracked.':'+{count} more active sources tracked.',{count:pityRows.length-5})}</Text>:null}
     </View>:null}
    </>}

    {filtered.length===0?<Text style={s.notice}>{gt("No gems of this type yet. Turn off Owned only to explore the full catalog.")}</Text>:null}
    {filtered.map(row=>{
     const family=row.family,expanded=expandedFamily===family.familyId;
     const gradeColor=row.highestOwned?rarityMeta(GEM_GRADE_RARITY_V2[row.highestOwned]).color:C.disabled;
     return <View key={family.familyId} style={[s.card,row.collected&&{borderColor:C.line},!row.collected&&s.cardLocked]}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpandedFamily(value=>value===family.familyId?null:family.familyId)} style={s.row}>
       <View style={[s.artWell,row.collected&&{borderColor:gradeColor},!row.collected&&s.artWellLocked]}>
        <GemArtwork itemId={gemCodexArtIdV2(family.familyId,row.highestOwned??1)} size={46} framed={false}/>
       </View>
       <View style={s.flex}>
        <View style={s.tagRow}>
         <Text style={[s.eyebrow,{color:accent}]}>{textC(language,CATEGORY_LABEL[family.category])}</Text>
         {row.recommended?<Text style={s.recommended}>★ {gt("RECOMMENDED")}</Text>:null}
         {family.mergedFrom?<Text style={s.mergedTag}>{gt("MERGED")}</Text>:null}
        </View>
        <Text style={[s.name,!row.collected&&{color:C.muted}]}>{contentText(language,family.name)}</Text>
       </View>
       {row.equipped?<Text style={s.socketed}>{row.equipped}×{gt("socketed")}</Text>:null}
       {family.kind==='effect'&&row.resonance>0?<Text style={s.resonance}>R{row.resonance}/III</Text>:null}
       <Text accessible={false} style={s.expandMark}>{expanded?'−':'+'}</Text>
      </Pressable>
      <Text numberOfLines={expanded?undefined:2} style={[s.description,!row.collected&&{color:C.muted}]}>{contentText(language,family.description)}</Text>
      <GradeLadder row={row} s={s} C={C}/>
      {expanded?<View style={s.details}>
       {row.highestOwned?<Text style={s.value}>{gemGradeText(language,row.highestOwned)} · {formatGemValueV2(language,family,row.highestOwned)}</Text>
        :<Text style={s.caption}>{gt("Not collected yet.")} · {gemGradeText(language,1)} {formatGemValueV2(language,family,1)}</Text>}
       {family.secondaryDescription?<Text style={s.caption}>{contentText(language,family.secondaryDescription)}</Text>:null}
       {family.kind==='effect'&&family.resonance2?<Text style={s.caption}>{gt("Resonance II")}: {contentText(language,family.resonance2)}</Text>:null}
       {family.kind==='effect'&&family.resonance3?<Text style={s.caption}>{gt("Resonance III")}: {contentText(language,family.resonance3)}</Text>:null}
       <Text style={s.source}>{gt("Source")} · {family.sources.map(source=>contentText(language,source)).join(' · ')}</Text>
       {family.kind==='effect'?<Text style={[s.recipe,row.recipeUnlocked?{color:C.good}:s.muted]}>{row.recipeUnlocked?gt("Recipe unlocked"):gt("Recipe not discovered")}</Text>:null}
       {row.variants.filter(variant=>variant.highestOwned).map(variant=>{
        const grade=variant.highestOwned!,gemId='gem:'+variant.familyId+':g'+grade,key='dismantle:'+gemId;
        return <View key={variant.familyId} style={s.variantRow}>
         <View style={s.flex}>
          <Text style={s.variantName}>{contentText(language,variant.name)} · {gemGradeText(language,grade)}</Text>
          <Text style={s.caption}>{gt("Dismantle value")} · {textC(language,'{count} Gem Dust',{count:({1:1,2:3,3:8,4:22,5:60} as const)[grade]})}</Text>
         </View>
         <GameButton compact tone="secondary" title={confirmDismantle===key?gt("Confirm dismantle"):gt("Dismantle ×1")} disabled={Boolean(busy)} loading={busy===key} onPress={()=>dismantle(gemId,grade)}/>
        </View>;
       })}
      </View>:null}
     </View>;
    })}
   </ScrollView>
  </>:<ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.filterRow}>
    <Text style={[s.caption,s.flex]}>{gt("Refine raw gems or combine grades.")}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{checked:showUnavailableRecipes}} onPress={()=>setShowUnavailableRecipes(value=>!value)} style={[s.filterChip,showUnavailableRecipes&&s.filterChipActive]}><Text style={[s.filterChipText,showUnavailableRecipes&&{color:accent}]}>{showUnavailableRecipes?gt("Ready only"):gt("Show locked")}</Text></Pressable>
   </View>
   {!showUnavailableRecipes&&!readyRecipes?<Text style={s.notice}>{gt("No recipes ready. Show locked to see requirements.")}</Text>:null}
   {(showUnavailableRecipes||refinements.some(row=>row.ready))&&refinements.length?<>
    <SectionHeadingV2 domain="crafting" summary={gt("Turn unrefined finds into socketable gems.")}>{gt("Refine")}</SectionHeadingV2>
    {refinements.filter(row=>showUnavailableRecipes||row.ready).map(row=>{
     const recipe=row.recipe,pace=professionActionPace(state,row.recipe,'forge'),key='refine:'+recipe.familyId+':'+recipe.grade;
     const familyId=gemFamilyIdV2For(recipe.familyId),family=familyId?gemFamilyV2(familyId):undefined;
     const grade=recipe.grade as GemGradeV2;
     return <View key={recipe.id} style={[s.card,row.ready&&s.readyCard]}>
      <View style={s.row}>
       <View style={[s.artWell,{borderColor:rarityMeta(GEM_GRADE_RARITY_V2[grade]).color}]}><GemArtwork itemId={familyId?gemCodexArtIdV2(familyId,grade):recipe.output.itemId} size={44} framed={false}/></View>
       <View style={s.flex}>
        <Text style={[s.eyebrow,{color:accent}]}>{gemGradeText(language,grade).toLocaleUpperCase(language)} · {gt("ENCHANTING LV")} {recipe.level}</Text>
        <Text style={s.name}>{gemTitleText(language,grade,family?.name??recipe.name)}</Text>
       </View>
       <StatusDotV2 label={row.ready?gt("Ready"):gt("Blocked")} color={row.ready?C.good:C.muted}/>
      </View>
      <Text style={s.description}>{gt("Unrefined")} ×{row.raw}{recipe.inputs.slice(1).length?' · '+recipe.inputs.slice(1).map(input=>input.quantity+'× '+input.itemId.replaceAll('_',' ')).join(' · '):''}</Text>
      <Text style={s.source}>{textC(language,'{gold} gold',{gold:recipe.gold.toLocaleString(language)})} · {timeUnits(language,duration(pace.cycleSeconds))} · {textC(language,'+{xp} Enchanting XP',{xp:Math.floor(pace.xpPerAction+1e-9).toLocaleString(language)})}</Text>
      <GameButton compact title={row.ready?gt("Start refinement"):!row.skillReady?gt("Enchanting Lv")+' '+recipe.level:gt("Missing requirements")} disabled={!row.ready||Boolean(busy)} loading={busy===key} onPress={()=>refine(recipe.familyId,recipe.grade)}/>
     </View>;
    })}
   </>:null}
   {(showUnavailableRecipes||combines.some(row=>row.ready))?<>
    <SectionHeadingV2 domain="crafting" summary={gt("Three of a grade become one of the next.")}>{gt("Combine")}</SectionHeadingV2>
    {combines.length?combines.filter(row=>showUnavailableRecipes||row.ready).map(row=>{
      const recipe=row.recipe,pace=professionActionPace(state,row.recipe,'forge'),key=recipe.familyId+':'+recipe.fromGrade;
      const confirming=confirmCombine===key;
      const familyId=gemFamilyIdV2For(recipe.familyId),family=familyId?gemFamilyV2(familyId):undefined;
      const toGrade=recipe.toGrade as GemGradeV2,fromGrade=recipe.fromGrade as GemGradeV2;
      const ingredientList=recipe.inputs.map(input=>input.quantity+'× '+(input.itemId==='GEM_DUST'?textC(language,'Gem Dust'):input.itemId==='REGIONAL_CATALYST'?textC(language,'Regional Catalyst'):input.itemId==='RADIANT_CATALYST'?textC(language,'Radiant Catalyst'):textC(language,'{grade} gem',{grade:gemGradeText(language,fromGrade)}))).join(' · ');
      return <View key={recipe.id} style={[s.card,row.ready&&s.readyCard]}>
       <View style={s.row}>
        <View style={[s.artWell,{borderColor:rarityMeta(GEM_GRADE_RARITY_V2[toGrade]).color}]}><GemArtwork itemId={familyId?gemCodexArtIdV2(familyId,toGrade):recipe.output.itemId} size={44} framed={false}/></View>
        <View style={s.flex}>
         <Text style={[s.eyebrow,{color:accent}]}>{gemGradeText(language,fromGrade).toLocaleUpperCase(language)} → {gemGradeText(language,toGrade).toLocaleUpperCase(language)} · {gt("ENCHANTING LV")} {recipe.level}</Text>
         <Text style={s.name}>{gemTitleText(language,toGrade,family?.name??recipe.name)}</Text>
        </View>
        <StatusDotV2 label={row.ready?gt("Ready"):gt("Blocked")} color={row.ready?C.good:C.muted}/>
       </View>
       <Text style={s.description}>{ingredientList}</Text>
       <Text style={s.source}>{!row.recipeReady?gt("Recipe not discovered")+' · ':!row.skillReady?gt("Enchanting Lv")+' '+recipe.level+' · ':''}{textC(language,'{gold} gold',{gold:recipe.gold.toLocaleString(language)})} · {timeUnits(language,duration(pace.cycleSeconds))} · {textC(language,'+{xp} Enchanting XP',{xp:Math.floor(pace.xpPerAction+1e-9).toLocaleString(language)})}</Text>
       <View style={s.odds}>
        <View style={s.oddsHead}>
         <Text style={[s.oddsValue,{color:recipe.successChancePercent>=70?C.good:C.warning}]}>{recipe.successChancePercent}%</Text>
         <Text style={[s.caption,s.flex]}>{gt("Success: receive 1 higher-grade gem.")}</Text>
        </View>
        <ProgressLineV2 label={gt("success")} current={recipe.successChancePercent} max={100} domain="crafting" complete={recipe.successChancePercent>=70}/>
        <Text style={s.caption}>{gt("Failure: 1 gem lost, 2 returned. Gold and reagents spent.")}</Text>
       </View>
       {confirming?<View style={s.confirm}>
        <Text style={s.caption}>{gt("Confirm this merge? The result is rolled when you claim the finished Forge job.")}</Text>
        <View style={s.filterRow}>
         <GameButton compact tone="secondary" title={gt("Cancel")} disabled={Boolean(busy)} onPress={()=>setConfirmCombine('')}/>
         <GameButton compact title={gt("Confirm merge")+" · "+recipe.successChancePercent+"%"} disabled={!row.ready||Boolean(busy)} loading={busy===key} onPress={()=>run(recipe.familyId,recipe.fromGrade)}/>
        </View>
       </View>:<GameButton compact title={row.ready?gt("Start combine"):!row.recipeReady?gt("Recipe locked"):!row.skillReady?gt("Enchanting Lv")+' '+recipe.level:gt("Missing requirements")} disabled={!row.ready||Boolean(busy)} onPress={()=>{setActionError(null);setConfirmCombine(key)}}/>}
      </View>;
     }):<Text style={s.notice}>{gt("No owned lower-grade gems are currently eligible for combining.")}</Text>}
   </>:null}
  </ScrollView>}
 </GameModalSurface>;
}

function styles(C:ThemeColors){
 const accent=gameplayAccentV2(C,'crafting');
 return StyleSheet.create({
  surface:{maxWidth:650,maxHeight:'90%',borderColor:C.lineStrong},
  errorMessage:{...typography.caption,color:C.bad,paddingHorizontal:spacing.sm,paddingVertical:spacing.sm,backgroundColor:C.warningSurface,borderWidth:1,borderColor:C.bad,borderRadius:radii.sm},
  headerCount:{flexDirection:'row',alignItems:'baseline'},
  headerCountValue:{...typography.hero},
  headerCountTotal:{...typography.body,color:C.muted},
  collection:{gap:spacing.xs,paddingVertical:spacing.sm},
  collectionTitle:{...typography.bodyStrong,flex:1,minWidth:0},
  collectionHint:{...typography.caption,color:C.muted},
  filterChip:{minHeight:44,justifyContent:'center',paddingHorizontal:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel2},
  filterChipActive:{borderColor:C.selectionLine,backgroundColor:C.selection},
  filterChipText:{...typography.bodyStrong,color:C.muted},
  filterRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.xs,paddingVertical:spacing.xs},
  expandMark:{fontSize:22,lineHeight:26,fontWeight:'800',color:C.muted,width:20,textAlign:'center'},
  flex:{flex:1,minWidth:0},
  caption:{...typography.caption,color:C.muted},
  list:{gap:spacing.sm,paddingVertical:spacing.sm,paddingBottom:spacing.xl},
  disclosure:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
  disclosureTitle:{...typography.bodyStrong,color:C.text},
  card:{gap:spacing.xs,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
  cardLocked:{backgroundColor:C.panel,borderColor:C.line,opacity:.82},
  readyCard:{borderColor:C.good},
  nearCard:{borderColor:C.info,backgroundColor:C.infoSurface},
  near:{color:C.info,fontWeight:'700'},
  row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
  tagRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.xs},
  artWell:{width:58,height:58,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.stage},
  artWellLocked:{borderColor:C.line,opacity:.55},
  eyebrow:{fontSize:9,lineHeight:12,fontWeight:'800',letterSpacing:.8},
  recommended:{fontSize:9,lineHeight:12,fontWeight:'800',letterSpacing:.6,color:C.selectionLine},
  mergedTag:{fontSize:9,lineHeight:12,fontWeight:'800',letterSpacing:.6,color:C.special},
  name:{...typography.bodyStrong,color:C.text},
  socketed:{...typography.caption,color:C.info,fontWeight:'700'},
  resonance:{...typography.caption,color:C.special,fontWeight:'800'},
  description:{...typography.body,color:C.text},
  details:{gap:spacing.xs,paddingTop:spacing.xs,borderTopWidth:1,borderTopColor:C.line},
  variantRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingTop:spacing.xs},
  variantName:{...typography.caption,color:C.text,fontWeight:'700'},
  ladder:{flexDirection:'row',gap:spacing.xs,paddingTop:spacing.xs},
  ladderCell:{flex:1,minWidth:0,alignItems:'center',paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:6,backgroundColor:C.stage},
  ladderCellRaw:{borderColor:C.special,borderStyle:'dashed'},
  ladderGrade:{fontSize:10,lineHeight:13,fontWeight:'800',letterSpacing:.5,color:C.disabled},
  ladderCount:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.disabled,fontVariant:['tabular-nums']},
  value:{...typography.bodyStrong,color:accent},
  source:{...typography.caption,color:C.muted},
  recipe:{...typography.caption,fontWeight:'700'},
  odds:{gap:spacing.xs,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel},
  oddsHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
  oddsValue:{...typography.title,fontVariant:['tabular-nums']},
  confirm:{gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:C.warningSurface},
  muted:{color:C.muted},
  notice:{...typography.body,color:C.muted,padding:spacing.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,borderRadius:radii.sm},
  pityPanel:{gap:spacing.xs,padding:spacing.sm,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,backgroundColor:C.stage},
  pityRow:{gap:4},
  pityNear:{padding:5,borderWidth:1,borderColor:C.info,borderRadius:radii.sm,backgroundColor:C.infoSurface},
  pityName:{...typography.caption,color:C.text,fontWeight:'700',flex:1},
  pityAlmost:{fontSize:9,lineHeight:12,color:C.info,fontWeight:'800',letterSpacing:.5},
  pityNext:{fontSize:9,lineHeight:12,color:C.good,fontWeight:'800',letterSpacing:.5},
  pityValue:{...typography.caption,color:C.muted,textAlign:'right'},
  pityValueNear:{...typography.caption,color:C.info,textAlign:'right',fontWeight:'800'},
 });
}
