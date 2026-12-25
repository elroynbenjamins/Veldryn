import {gemGradeText} from '../i18n/gem-grade-text';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {GEM_TRANSITION_ENABLED_V2} from '../content/gem-transition-v2';
import {LEGACY_GEM_CONVERSION_MAX_ROWS,LEGACY_GEM_CONVERSION_MAX_QUANTITY,legacyGemConversionCandidatesV2,previewLegacyGemConversionV2,type LegacyGemConversionRowV2} from '../core/legacy-gem-conversion-v2';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {gemBatchCapacity} from '../core/equipment-crafting-queue';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import {gemPouch,gemPouchUpgradePreview,gemStorageQuantity} from '../core/gem-pouch';
import {gemPouchBulkSummary} from '../core/gem-pouch-bulk';
import {professionActionPace} from '../core/profession-action-pace';
import {gemPouchBonusDisplayV1} from '../core/gem-pouch-bonus-display';
import {availableGemCombinesV1,availableGemRefinementsV1,gemProgressionMeta,rawGemProgressionMeta,gemProgressionFamily,formatGemRollRangeV1,gemCombineRecipeIdV1,gemCombineRecipeV1,resonanceForFamilyV1} from '../core/gem-progression-v1';
import {GEM_GRADE_RARITY_V1} from '../content/gems-v1';
import {itemRarity,rarityMeta} from '../core/item-rarity';
import type {GameCommand} from '../core/game-commands';
import {itemDef} from '../content/items';
import {localizedItemName} from '../i18n/starter-item-names';
import {gemPouchText} from '../i18n/gem-pouch-ui';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {SectionGuide} from './SectionGuide';
import {upgradeGuideText} from '../i18n/upgrade-guide';
import {ItemArtwork} from './ItemArtwork';
import {InventoryItemHeaderControls} from './InventoryItemHeaderControls';
import {GameButton} from './GameButton';
import {GoldIcon} from './GoldIcon';
import {QuantityStepper} from './QuantityStepper';
import {ConfirmModal} from './ConfirmModal';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,type ThemeColors} from '../theme/theme';

const PAGE_SIZE=30;
/** Compact, account-wide storage drawer. Empty slots are intentional and never consume normal inventory. */
export function GemPouchPanel({state,busy=false,standalone=false,onUpgrade,onAction,onFavorite,onLock}:{state:GameState;busy?:boolean;standalone?:boolean;onUpgrade?:()=>void|Promise<unknown>;onAction?:(command:GameCommand)=>void|Promise<unknown>;onFavorite?:(itemId:string)=>void|Promise<unknown>;onLock?:(itemId:string)=>void|Promise<unknown>}){
  const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
  const language=useGameLanguage();
  const p=(source:string,params?:Record<string,string|number>)=>gemPouchText(language,source,params);
  const [drawerOpen,setDrawerOpen]=useState(false),[page,setPage]=useState(0),[selected,setSelected]=useState<string|null>(null);
  const [gridWidth,setGridWidth]=useState(300);
  const [gemSelectMode,setGemSelectMode]=useState(false),[gemSelectedIds,setGemSelectedIds]=useState<string[]>([]);
  const [gemBulkPending,setGemBulkPending]=useState<{kind:'sell'|'dismantle';ids:string[]}|null>(null);
  const expanded=standalone||drawerOpen;
  const columns=gridWidth>=600?8:gridWidth>=440?6:gridWidth>=345?5:4;
  const slotWidth=Math.max(54,Math.floor((gridWidth-(columns-1)*5)/columns));
  const [pendingSell,setPendingSell]=useState<{itemId:string;quantity:number}|null>(null),[pendingDismantle,setPendingDismantle]=useState<{itemId:string;quantity:number}|null>(null);
  const [pendingCombine,setPendingCombine]=useState<{familyId:string;grade:1|2|3|4;quantity:number}|null>(null);
  const [sellQty,setSellQty]=useState(1),[dismantleQty,setDismantleQty]=useState(1),[mergeQty,setMergeQty]=useState(1),[refineQty,setRefineQty]=useState(1);
  const resetQty=useCallback(()=>{setSellQty(1);setDismantleQty(1);setMergeQty(1);setRefineQty(1);},[]);
  // A chosen quantity belongs to the gem it was chosen for. Whichever way the
  // details close or change (header, backdrop, paging, an action), start at 1.
  useEffect(()=>{resetQty();},[selected,resetQty]);
  const [conversionOpen,setConversionOpen]=useState(false),[conversionCounts,setConversionCounts]=useState<Record<string,number>>({});
  const [conversionReview,setConversionReview]=useState(false),[conversionPage,setConversionPage]=useState(0);
  const [conversionCharacter,setConversionCharacter]=useState<string|null>(null);
  const closeConversion=()=>{setConversionOpen(false);setConversionReview(false);setConversionCounts({});};
  const conversionCandidates=useMemo(()=>GEM_TRANSITION_ENABLED_V2?legacyGemConversionCandidatesV2(state):[],[state]);
  const conversionRows:LegacyGemConversionRowV2[]=useMemo(()=>Object.entries(conversionCounts).filter(([,quantity])=>quantity>0).map(([itemId,quantity])=>({itemId,quantity,expectedOutputId:conversionCandidates.find(row=>row.itemId===itemId)?.outputId})),[conversionCounts,conversionCandidates]);
  const conversionQuote=useMemo(()=>{
    if(!conversionOpen||!conversionRows.length)return {quote:undefined,error:''};
    if(state.character?.id!==conversionCharacter)return {quote:undefined,error:'Character changed; reopen conversion.'};
    try{return {quote:previewLegacyGemConversionV2(state,conversionRows),error:''};}catch(error){return {quote:undefined,error:gameErrorText(language,error,'Review your selection')};}
  },[state,conversionRows,conversionOpen,conversionCharacter]);
  const conversionError=conversionQuote.error,conversionTotal=conversionQuote.quote?.total??0;
  const conversionPages=Math.max(1,Math.ceil(conversionCandidates.length/12)),shownConversionPage=Math.min(conversionPage,conversionPages-1);
  const eligibleConversions=conversionCandidates.filter(row=>!row.protectedGem);
  const changeConversion=(itemId:string,quantity:number)=>setConversionCounts(previous=>{
    if(quantity>0&&!previous[itemId]&&Object.values(previous).filter(n=>n>0).length>=LEGACY_GEM_CONVERSION_MAX_ROWS)return previous;
    const next={...previous};if(quantity>0)next[itemId]=quantity;else delete next[itemId];return next;
  });
  const pouch=gemPouch(state),used=pouch.stacks.length,upgrade=gemPouchUpgradePreview(state);
  const gemBulk=useMemo(()=>gemPouchBulkSummary(state,gemSelectedIds),[state,gemSelectedIds]);
  const pendingGemBulk=useMemo(()=>gemPouchBulkSummary(state,gemBulkPending?.ids??[]),[state,gemBulkPending]);
  const eligiblePendingGemIds=gemBulkPending?.kind==='sell'?pendingGemBulk.sellableIds:pendingGemBulk.dismantleIds;
  const gemBulkValid=!!gemBulkPending&&gemBulkPending.ids.length===eligiblePendingGemIds.length
    &&gemBulkPending.ids.every(id=>eligiblePendingGemIds.includes(id));
  const startGemBulk=(kind:'sell'|'dismantle')=>{
    const ids=kind==='sell'?gemBulk.sellableIds:gemBulk.dismantleIds;
    if(ids.length)setGemBulkPending({kind,ids});
  };
  const toggleGemSelection=(id:string)=>setGemSelectedIds(current=>current.includes(id)?current.filter(value=>value!==id):current.length<100?[...current,id]:current);
  const pages=Math.ceil(pouch.capacity/PAGE_SIZE),shownPage=Math.min(page,pages-1),start=shownPage*PAGE_SIZE;
  const entries=Array.from({length:Math.min(PAGE_SIZE,pouch.capacity-start)},(_,index)=>pouch.stacks[start+index]);
  const selectedStack=pouch.stacks.find(stack=>stack.itemId===selected);
  const selectedItem=selectedStack?itemDef(selectedStack.itemId):undefined;
  const selectedBonus=selectedStack?gemPouchBonusDisplayV1(selectedStack.itemId):undefined;
  const selectedMeta=selectedStack?gemProgressionMeta(selectedStack.itemId):undefined;
  const selectedRaw=selectedStack?rawGemProgressionMeta(selectedStack.itemId):undefined;
  const grade=selectedMeta?.grade??selectedRaw?.grade;
  const family=gemProgressionFamily(selectedMeta?.familyId??selectedRaw?.familyId??'');
  const rollRange=family&&grade?formatGemRollRangeV1(family.familyId,grade):undefined;
  const refinement=selectedRaw?availableGemRefinementsV1(state).find(row=>row.recipe.familyId===selectedRaw.familyId&&row.recipe.grade===selectedRaw.grade):undefined;
  const combination=selectedMeta&&selectedMeta.grade<5?availableGemCombinesV1(state).find(row=>row.recipe.familyId===selectedMeta.familyId&&row.recipe.fromGrade===selectedMeta.grade):undefined;
  // Batch limits come from the reducer's own start rules, so "Max" can never
  // queue a batch that fails on the Forge backlog, Gold or a reagent.
  const refineMax=refinement?.ready?gemBatchCapacity(state,refinement.recipe.id,'refine',Date.now()):0;
  const mergeMaxBatches=combination?.ready?gemBatchCapacity(state,combination.recipe.id,'combine',Date.now()):0;
  const within=(value:number,max:number)=>Math.max(1,Math.min(value,max));
  const refineCount=within(refineQty,refineMax),mergeCount=within(mergeQty,mergeMaxBatches);
  const sellCount=within(sellQty,selectedStack?.quantity??1),dismantleCount=within(dismantleQty,selectedStack?.quantity??1);
  const combineRecipe=pendingCombine?gemCombineRecipeV1(gemCombineRecipeIdV1(pendingCombine.familyId,pendingCombine.grade),GEM_TRANSITION_ENABLED_V2?2:1):undefined;
  const combineXp=combination?Math.floor(professionActionPace(state,combination.recipe,'forge').xpPerAction+1e-9):0;
  const pendingCombineXp=combineRecipe?Math.floor(professionActionPace(state,combineRecipe,'forge').xpPerAction+1e-9):0;
  const selectedRarity=selectedItem?rarityMeta(grade?GEM_GRADE_RARITY_V1[grade]:itemRarity(selectedItem)):undefined;
  const favorite=!!selectedStack&&!!state.settings.favoriteItemIds?.includes(selectedStack.itemId),locked=!!selectedStack&&!!state.settings.lockedItemIds?.includes(selectedStack.itemId);
  const protectedGem=favorite||locked;
  const canUpgrade=!!upgrade&&(state.character?.level??0)>=upgrade.level&&(state.character?.gold??0)>=upgrade.cost&&!busy;
  return <View style={s.container}>
    <View style={s.guideHeading}><Pressable accessible={!standalone} accessibilityRole={standalone?undefined:'button'} accessibilityLabel={standalone?undefined:p(expanded?'Collapse Gem Pouch':'Expand Gem Pouch')} accessibilityState={standalone?undefined:{expanded}} disabled={standalone} onPress={()=>setDrawerOpen(value=>!value)} style={[s.heading,s.flex]}>
      <View style={s.flex}><Text accessibilityRole={standalone?'header':undefined} style={s.title}>{p('Gem Pouch')}</Text><Text style={s.meta}>{p('{used}/{capacity} slots · Shared across characters',{used,capacity:pouch.capacity})}</Text></View>
      {!standalone?<Text style={s.chevron}>{expanded?'−':'+'}</Text>:null}
    </Pressable><SectionGuide scope={state.character?.id??''} area="gems" section="pouch" placement="header" guide={{title:'Gems & Gear Upgrades',body:'Refine unrefined gems before socketing. Review the matching socket and roll range before installing a gem.',topics:[{id:'socket',title:'Gems & Gear Upgrades',body:'Replacing a different gem destroys the old one. Reapplying the same gem consumes one copy and keeps the better roll.'},{id:'merge',title:'Merge gems',body:'Gem merging can fail. Review the displayed odds, reserved materials and Gold before starting; claim the finished job to resolve it.'}]}} context={upgradeGuideText(language,'Gem Pouch: {used}/{capacity} occupied slots',{used,capacity:pouch.capacity})} translate={value=>{const translated=upgradeGuideText(language,value);return translated===value?p(value):translated;}}/></View>
    {expanded?<View style={s.body}>
      <Text style={s.hint}>{p('Tap a gem to inspect or manage it. Shared across characters; socketing and Enchanting use stored gems automatically.')}</Text>
      {conversionCandidates.length>0?<GameButton compact tone="secondary" title={p('Convert legacy gems')} disabled={busy||!onAction} onPress={()=>{setConversionCounts({});setConversionPage(0);setConversionReview(false);setConversionCharacter(state.character?.id??null);setConversionOpen(true)}}/>:null}
      <View style={s.actions}>
        <GameButton compact tone="secondary" title={p(gemSelectMode?'Done selecting':'Select gems')} disabled={busy||!onAction||!used} onPress={()=>{setGemSelectMode(value=>!value);setGemSelectedIds([])}}/>
        {gemSelectMode?<GameButton compact tone="secondary" title={p('Select shown')} disabled={busy||entries.every(stack=>!stack||gemSelectedIds.includes(stack.itemId))} onPress={()=>setGemSelectedIds(current=>[...new Set([...current,...entries.filter((stack):stack is NonNullable<typeof stack>=>!!stack).map(stack=>stack.itemId)])].slice(0,100))}/>:null}
        {gemSelectMode&&gemSelectedIds.length?<GameButton compact tone="secondary" title={p('Clear')} disabled={busy} onPress={()=>setGemSelectedIds([])}/>:null}
      </View>
      {gemSelectMode&&gemSelectedIds.length?<View style={s.refinement}>
        <Text style={s.itemName}>{p('{count} selected gem stacks',{count:gemSelectedIds.length})}</Text>
        <Text style={s.meta}>{p('Protected gems and gems needed for goals are excluded. Whole stacks only.')}</Text>
        <View style={s.actions}>
          <GameButton compact tone="secondary" title={p('Sell eligible · {count} · {gold}g',{count:gemBulk.sellableIds.length,gold:gemBulk.sellGold.toLocaleString(language)})} disabled={busy||!onAction||!gemBulk.sellableIds.length} onPress={()=>startGemBulk('sell')}/>
          <GameButton compact tone="danger" title={p('Dismantle eligible · {count}',{count:gemBulk.dismantleIds.length})} disabled={busy||!onAction||!gemBulk.dismantleIds.length} onPress={()=>startGemBulk('dismantle')}/>
        </View>
        {gemBulk.protectedCount>0?<Text style={s.meta}>{p('{count} protected stacks are excluded.',{count:gemBulk.protectedCount})}</Text>:null}
      </View>:null}
      <View style={s.grid} onLayout={event=>{const width=Math.floor(event.nativeEvent.layout.width);setGridWidth(previous=>previous===width?previous:width)}}>{entries.map((stack,index)=><Pressable key={stack?.itemId??'empty-'+(start+index)} accessibilityRole={gemSelectMode?'checkbox':'button'} accessibilityLabel={stack?p('{name}, {count} owned. Tap for details and actions',{name:localizedItemName(language,stack.itemId),count:stack.quantity}):p('Empty Gem Pouch slot')} accessibilityHint={stack?p('Opens gem details and actions'):undefined} accessibilityState={stack?{selected:gemSelectMode?gemSelectedIds.includes(stack.itemId):stack.itemId===selected}:undefined} disabled={!stack} onPress={()=>{if(!stack)return;if(gemSelectMode)toggleGemSelection(stack.itemId);else setSelected(stack.itemId)}} style={[s.slot,{width:slotWidth,minHeight:Math.max(slotWidth,62)},stack&&s.filled,(gemSelectMode?!!stack&&gemSelectedIds.includes(stack.itemId):stack?.itemId===selected)&&s.selected,stack&&{borderColor:rarityMeta(gemProgressionMeta(stack.itemId)?.grade?GEM_GRADE_RARITY_V1[gemProgressionMeta(stack.itemId)!.grade]:itemRarity(itemDef(stack.itemId))).color}]}>
        {stack?<><ItemArtwork itemId={stack.itemId} size={Math.min(42,slotWidth-12)}/><Text numberOfLines={1} style={s.quantity}>×{stack.quantity}</Text></>:<Text style={s.emptyMark}>·</Text>}
      </Pressable>)}</View>
      {pages>1?<View style={s.paging}><GameButton compact tone="secondary" title={p('Previous')} disabled={shownPage===0} onPress={()=>{setSelected(null);setPage(p=>Math.max(0,p-1))}}/><Text style={s.meta}>{shownPage+1}/{pages}</Text><GameButton compact tone="secondary" title={p('Next')} disabled={shownPage===pages-1} onPress={()=>{setSelected(null);setPage(p=>Math.min(pages-1,p+1))}}/></View>:null}
      <View style={s.upgrade}><View style={s.flex}><Text style={s.itemName}>{upgrade?p('Next: {count} slots',{count:upgrade.capacity}):p('Maximum capacity reached')}</Text>{upgrade?<Text style={s.meta}>{p('Level {level} · {gold} Gold',{level:upgrade.level,gold:upgrade.cost.toLocaleString(language)})}{!canUpgrade?p(' · Requires level and Gold'):''}</Text>:null}</View>
        <GameButton compact tone="secondary" title={p(upgrade?'Upgrade':'Maxed')} disabled={!canUpgrade||!onUpgrade} onPress={()=>onUpgrade?.()}/></View>
    </View>:null}
    <GameModalSurface visible={!!selectedStack} reduceMotion={state.settings.reduceMotion} onClose={()=>{setSelected(null);resetQty()}}
      backdropLabel={p('Close Gem Pouch item details')} surfaceStyle={s.sheet}>
      <GameModalHeader domain="inventory" eyebrow={p('GEM POUCH · ACCOUNT STORAGE')} title={selectedItem?localizedItemName(language,selectedItem.id):p('Gem details')} onClose={()=>setSelected(null)}
        trailing={selectedStack?<InventoryItemHeaderControls favorite={favorite} locked={locked}
          onFavorite={onFavorite?()=>onFavorite(selectedStack.itemId):undefined}
          onLock={onLock?()=>onLock(selectedStack.itemId):undefined}
          disabled={busy} onClose={()=>setSelected(null)} showClose={false}/>:undefined}/>
      {selectedStack&&selectedItem?<ScrollView style={s.sheetScroll} contentContainerStyle={s.sheetBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <View style={s.gemHero}>
          <View style={[s.largeArt,{borderColor:selectedRarity?.color??C.lineStrong}]}><ItemArtwork itemId={selectedStack.itemId} size={76}/></View>
          <View style={s.flex}>
            <Text style={[s.gemGrade,{color:selectedRarity?.color??C.accent}]}>{p(selectedRaw?'UNREFINED':selectedMeta?.kind==='stat'?'STAT GEM':selectedMeta?.kind==='effect'?'EFFECT GEM':'GEM')}{grade?' · G'+grade:''}</Text>
            <Text style={s.itemName}>{contentText(language,family?.name??localizedItemName(language,selectedItem.id))}{grade?' · '+(selectedRaw?p('Raw'):gemGradeText(language,grade)):''}</Text>
            <Text style={s.meta}>{p('{count} in Gem Pouch · Account-wide',{count:selectedStack.quantity})}</Text>
          </View>
        </View>
        {rollRange?<View style={s.rollPanel}>
          <Text style={s.rollEyebrow}>{p(selectedRaw?'AFTER REFINING':'POSSIBLE SOCKET ROLL')}</Text>
          <Text style={s.rollValue}>{contentText(language,rollRange)}</Text>
          <Text style={s.meta}>{p(selectedRaw?'Refine this gem before it can be socketed.':'One of nine equally likely rolls. Higher rolls give stronger bonuses.')}</Text>
          {family?<View style={s.gradeProgress}>
            {([1,2,3,4,5] as const).map(g=><View key={g} style={[s.gradeRow,grade===g&&s.gradeRowActive]}>
              <Text style={[s.gradeLabel,grade===g&&{color:C.accent}]}>{'G'+g}</Text>
              <Text style={[s.gradeBonus,grade===g&&{color:C.good}]}>{contentText(language,formatGemRollRangeV1(family.familyId,g))}</Text>
              {grade===g?<Text style={s.gradeMark}>●</Text>:null}
            </View>)}
          </View>:null}
        </View>:null}
        <View style={s.detail}>
          <Text style={s.itemName}>{p('What it does')}</Text>
          {selectedBonus?<Text style={[s.buffText,!selectedBonus.active&&{color:C.muted}]}>{contentText(language,selectedBonus.bonus)}</Text>:null}
          {selectedBonus?.detail?<Text style={s.meta}>{contentText(language,selectedBonus.detail)}</Text>:null}
          {selectedBonus?.resonanceTiers?.length?<View style={s.resonanceInfo}>
            <Text style={s.itemName}>{p('Resonance bonuses')}</Text>
            {selectedBonus.resonanceTiers.map(tier=>{const active=selectedMeta?resonanceForFamilyV1(state,selectedMeta.familyId).resonance>=tier.rank:false;return <Text key={tier.rank} style={[s.meta,active&&{color:C.good}]}>{(active?'✓ ':'○ ')+contentText(language,tier.label)+' · '+contentText(language,tier.description)}</Text>;})}
          </View>:null}
          {selectedRaw?<Text style={s.meta}>{p('Unrefined — refine before socketing.')}</Text>:null}
          {protectedGem?<Text style={[s.meta,{color:C.warning}]}>{p('★ Protected: remove Favorite and Lock before selling or dismantling.')}</Text>:null}
        </View>
        <Text style={s.actionTitle}>{p('ACTIONS')}</Text>
        {selectedRaw&&refinement?<View style={s.refinement}>
          <Text style={s.itemName}>{p('Refine · G{grade}',{grade:selectedRaw.grade})}</Text>
          <View style={s.costRow}><GoldIcon size={14}/><Text style={s.meta}>{p('Requires Lv {level} · {gold} Gold · {materials}',{level:refinement.recipe.level,gold:refinement.recipe.gold.toLocaleString(language),materials:refinement.recipe.inputs.map(input=>input.quantity+'× '+localizedItemName(language,input.itemId)).join(', ')})}</Text></View>
          {refineMax>1?<><QuantityStepper value={refineCount} max={refineMax} onChange={setRefineQty} disabled={!onAction||busy}/>
          {refineCount>1?<View style={s.costRow}><GoldIcon size={14}/><Text style={s.meta}>{(refinement.recipe.gold*refineCount).toLocaleString(language)} · {refinement.recipe.inputs.map(input=>(input.quantity*refineCount)+'× '+localizedItemName(language,input.itemId)).join(', ')}</Text></View>:null}</>:null}
          <GameButton compact title={p(refinement.ready?(refineCount>1?'Refine ×{count}':'Refine'):'Refinement unavailable',{count:refineCount})} disabled={!onAction||busy||!refinement.ready} onPress={()=>{const qty=refineCount;setSelected(null);resetQty();return onAction?.({type:'gem_refine',args:{familyId:selectedRaw.familyId,grade:selectedRaw.grade,quantity:qty}})}}/>
        </View>:null}
        {combination?<View style={s.refinement}>
          <View style={s.costRow}><Text style={s.itemName}>{p('Merge')} · G{combination.recipe.fromGrade} → G{combination.recipe.toGrade}</Text><Text style={[s.meta,{color:C.warning}]}>{upgradeGuideText(language,'Merge success: {chance}%',{chance:combination.recipe.successChancePercent})}</Text></View>
          <Text style={[s.meta,{color:C.good}]}>{'→ '+localizedItemName(language,combination.recipe.output.itemId)}</Text>
          <View style={s.costRow}><GoldIcon size={14}/><Text style={s.meta}>{combination.recipe.gold.toLocaleString(language)}</Text><Text style={s.meta}>· {combination.recipe.inputs.map(input=>input.quantity+'× '+localizedItemName(language,input.itemId)).join(', ')}</Text></View>
          {!combination.recipeReady?<Text style={[s.meta,{color:C.warning}]}>{p('Discover this Effect Gem recipe first.')}</Text>:null}
          {!combination.skillReady?<Text style={[s.meta,{color:C.warning}]}>{p('Enchanting Lv {level} required',{level:combination.recipe.level})}</Text>:null}
          {!combination.inputReady?<Text style={[s.meta,{color:C.warning}]}>{p('Missing: {materials}',{materials:combination.recipe.inputs.filter(input=>gemStorageQuantity(state,input.itemId)<input.quantity).map(input=>(input.quantity-gemStorageQuantity(state,input.itemId))+'× '+localizedItemName(language,input.itemId)).join(', ')})}</Text>:null}
          {protectedGem?<Text style={[s.meta,{color:C.warning}]}>{p('Unfavorite and unlock first.')}</Text>:null}
          {combination.ready&&mergeMaxBatches>1&&!protectedGem?<><QuantityStepper value={mergeCount} max={mergeMaxBatches} onChange={setMergeQty} disabled={!onAction||busy}/>
          {mergeCount>1?<View style={s.costRow}><GoldIcon size={14}/><Text style={s.meta}>{(combination.recipe.gold*mergeCount).toLocaleString(language)} · {p('{gems} gems · {jobs} jobs',{gems:combination.recipe.inputs[0].quantity*mergeCount,jobs:mergeCount})}</Text></View>:null}</>:null}
          <GameButton compact title={p(mergeCount>1?'Merge ×{count}':'Merge 3 gems',{count:mergeCount})} disabled={!onAction||busy||!combination.ready||protectedGem} onPress={()=>{const qty=mergeCount;setSelected(null);resetQty();setPendingCombine({familyId:combination.recipe.familyId,grade:combination.recipe.fromGrade,quantity:qty})}}/>
        </View>:null}
        {selectedItem.value>0?<View style={s.refinement}>
          <View style={s.costRow}><Text style={s.itemName}>{p('Sell')}</Text><GoldIcon size={14}/><Text style={s.meta}>{selectedItem.value.toLocaleString(language)} {p('each')}</Text></View>
          {selectedStack.quantity>1?<QuantityStepper value={sellCount} max={selectedStack.quantity} onChange={setSellQty} disabled={!onAction||busy||protectedGem}/>:null}
          <GameButton compact tone="secondary" title={sellCount>1?p('Sell ×{count} · {gold} Gold',{count:sellCount,gold:(sellCount*selectedItem.value).toLocaleString(language)}):p('Sell')} disabled={!onAction||busy||protectedGem||selectedItem.value<=0} onPress={()=>{const qty=sellCount;setSelected(null);resetQty();setPendingSell({itemId:selectedStack.itemId,quantity:qty})}}/>
        </View>:null}
        {selectedMeta?<View style={s.refinement}>
          <Text style={s.itemName}>{p('Dismantle')}</Text>
          {selectedStack.quantity>1?<QuantityStepper value={dismantleCount} max={selectedStack.quantity} onChange={setDismantleQty} disabled={!onAction||busy||protectedGem}/>:null}
          <GameButton compact tone="secondary" title={dismantleCount>1?p('Dismantle ×{count}',{count:dismantleCount}):p('Dismantle')} disabled={!onAction||busy||protectedGem} onPress={()=>{const quantity=dismantleCount;setSelected(null);setPendingDismantle({itemId:selectedStack.itemId,quantity})}}/>
        </View>:null}
      </ScrollView>:null}
    </GameModalSurface>
    <GameModalSurface visible={conversionOpen} reduceMotion={state.settings.reduceMotion} onClose={closeConversion} backdropLabel={p('Close legacy conversion')} surfaceStyle={s.sheet}>
      <GameModalHeader domain="inventory" title={p(conversionReview?'Review conversion':'Convert legacy gems')} onClose={closeConversion}/>
      <ScrollView style={s.sheetScroll} contentContainerStyle={s.sheetBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        <Text style={s.meta}>{p('Free, 1:1 conversion. Grade and raw/refined status stay the same. Equipped gems are not converted. Conversion is permanent.')}</Text>
        {conversionReview?<View style={s.refinement}>
          <Text style={s.itemName}>{p('You will receive')}</Text>
          {conversionQuote.quote?.outputs.map(output=><View key={output.itemId} style={s.gemHero}><ItemArtwork itemId={output.itemId} size={34}/><Text style={s.itemName}>{output.quantity}× {localizedItemName(language,output.itemId)}</Text></View>)}
          <Text style={s.meta}>{p('Pouch slots: {before} → {after}',{before:conversionQuote.quote?.pouchSlotsBefore??0,after:conversionQuote.quote?.pouchSlotsAfter??0})}</Text>
          <Text style={s.meta}>{p('Converted gems use the usual gem storage. No gold or XP is exchanged.')}</Text>
        </View>:<>
        <View style={s.actions}>
          <GameButton compact tone="secondary" title={p(eligibleConversions.length>LEGACY_GEM_CONVERSION_MAX_ROWS?'Select first 100 eligible':'Select all eligible')} disabled={busy||!eligibleConversions.length} onPress={()=>setConversionCounts(Object.fromEntries(eligibleConversions.slice(0,LEGACY_GEM_CONVERSION_MAX_ROWS).map(row=>[row.itemId,Math.min(row.quantity,LEGACY_GEM_CONVERSION_MAX_QUANTITY)])))}/>
          <GameButton compact tone="secondary" title={p('Clear')} disabled={busy||!conversionRows.length} onPress={()=>setConversionCounts({})}/>
        </View>
        <Text style={s.meta}>{p('{count} selected stacks · {protected} protected',{count:conversionRows.length,protected:conversionCandidates.length-eligibleConversions.length})}</Text>
        {conversionCandidates.slice(shownConversionPage*12,(shownConversionPage+1)*12).map(row=>{const amount=conversionCounts[row.itemId]??0,maximum=Math.min(row.quantity,LEGACY_GEM_CONVERSION_MAX_QUANTITY),before=gemPouchBonusDisplayV1(row.itemId),after=gemPouchBonusDisplayV1(row.outputId),selectionFull=!amount&&conversionRows.length>=LEGACY_GEM_CONVERSION_MAX_ROWS;return <View key={row.itemId} style={s.refinement}>
          <View style={s.gemHero}><ItemArtwork itemId={row.itemId} size={38}/><View style={s.flex}><Text style={s.itemName}>{localizedItemName(language,row.itemId)}</Text><Text style={s.meta}>{contentText(language,before.bonus)}</Text>{before.detail?<Text style={s.meta}>{contentText(language,before.detail)}</Text>:null}</View></View>
          <View style={s.gemHero}><ItemArtwork itemId={row.outputId} size={38}/><View style={s.flex}><Text style={[s.itemName,{color:C.good}]}>{'→ '+localizedItemName(language,row.outputId)}</Text><Text style={s.meta}>{contentText(language,after.detail??after.bonus)}</Text></View></View>
          {row.protectedGem?<Text style={[s.meta,{color:C.warning}]}>{p(row.protection??'Protected gem · not eligible')}</Text>:<View style={s.actions}>
            <GameButton compact tone="secondary" title="−" disabled={busy||amount<=0} onPress={()=>changeConversion(row.itemId,Math.max(0,amount-1))}/>
            <Text style={s.itemName}>{amount}/{row.quantity}</Text>
            <GameButton compact tone="secondary" title="+" disabled={busy||selectionFull||amount>=maximum} onPress={()=>changeConversion(row.itemId,Math.min(maximum,amount+1))}/>
            <GameButton compact tone="secondary" title={p('Max')} disabled={busy||selectionFull||amount>=maximum} onPress={()=>changeConversion(row.itemId,maximum)}/>
          </View>}
        </View>})}
        {conversionPages>1?<View style={s.paging}><GameButton compact tone="secondary" title={p('Previous')} disabled={shownConversionPage===0} onPress={()=>setConversionPage(shownConversionPage-1)}/><Text style={s.meta}>{shownConversionPage+1}/{conversionPages}</Text><GameButton compact tone="secondary" title={p('Next')} disabled={shownConversionPage===conversionPages-1} onPress={()=>setConversionPage(shownConversionPage+1)}/></View>:null}
        </>}
        {conversionError?<Text style={[s.meta,{color:C.warning}]}>{conversionError}</Text>:null}
        <Text style={s.itemName}>{p('Convert {count} gems · Free · 100% success',{count:conversionTotal})}</Text>
        {conversionReview?<><GameButton tone="secondary" title={p('Back to selection')} disabled={busy} onPress={()=>setConversionReview(false)}/><GameButton title={p('Confirm conversion')} disabled={busy||!onAction||!conversionTotal||!!conversionError} onPress={()=>{const rows=conversionRows;closeConversion();return onAction?.({type:'gem_convert_legacy',args:{rows}})}}/></>:<GameButton title={p('Review conversion')} disabled={busy||!conversionTotal||!!conversionError} onPress={()=>setConversionReview(true)}/>}

      </ScrollView>
    </GameModalSurface>
    <ConfirmModal visible={!!pendingCombine} title={p(pendingCombine&&pendingCombine.quantity>1?'Merge gems ×{count}?':'Merge gems?',{count:pendingCombine?.quantity??1})} message={combineRecipe?upgradeGuideText(language,pendingCombine&&pendingCombine.quantity>1?'Queue {count} merge jobs. Reserve {materials} and {gold} Gold total for a chance to produce {count}× {result}.':'Reserve {materials} and {gold} Gold for a chance to produce 1× {result} in the Forge queue.',{count:pendingCombine?.quantity??1,materials:combineRecipe.inputs.map(input=>((input.quantity*(pendingCombine?.quantity??1)))+'× '+localizedItemName(language,input.itemId)).join(', '),gold:(combineRecipe.gold*(pendingCombine?.quantity??1)).toLocaleString(language),result:localizedItemName(language,combineRecipe.output.itemId)})+'\n'+upgradeGuideText(language,'Merge success: {chance}% · Failure: 1 gem lost, 2 returned. Gold and reagents spent.',{chance:combineRecipe.successChancePercent})+'\n'+upgradeGuideText(language,'Merge outcome is rolled when you claim the finished Forge job.')+'\n'+p('+{xp} Enchanting XP on claim',{xp:pendingCombineXp.toLocaleString(language)}):''} confirmLabel={p(pendingCombine&&pendingCombine.quantity>1?'Start {count} merges':'Start merge',{count:pendingCombine?.quantity??1})} reduceMotion={state.settings.reduceMotion} onConfirm={()=>{const pending=pendingCombine;setPendingCombine(null);if(pending)void onAction?.({type:'gem_combine',args:{familyId:pending.familyId,grade:pending.grade,quantity:pending.quantity}})}} onCancel={()=>setPendingCombine(null)}/>
    <ConfirmModal visible={!!pendingSell} title={p('Sell gems from Gem Pouch?')} message={pendingSell?p('{count}× {name} · {gold} Gold. This cannot be undone.',{count:pendingSell.quantity,name:localizedItemName(language,pendingSell.itemId),gold:(pendingSell.quantity*itemDef(pendingSell.itemId).value).toLocaleString(language)}):''} confirmLabel={p('Sell gems')} danger reduceMotion={state.settings.reduceMotion} onConfirm={()=>{const pending=pendingSell;setPendingSell(null);if(pending)void onAction?.({type:'gem_pouch_sell',args:pending})}} onCancel={()=>setPendingSell(null)}/>
    <ConfirmModal visible={gemBulkPending!==null} title={p(gemBulkPending?.kind==='sell'?'Sell selected gems?':'Dismantle selected gems?')}
      message={gemBulkPending?.kind==='sell'
        ?p('Sell {count} gem stacks for {gold} Gold? Gold is added to the active character.',{count:pendingGemBulk.sellableIds.length,gold:pendingGemBulk.sellGold.toLocaleString(language)})
        :p('Dismantle {count} gem stacks into {dust} Gem Dust? Materials go to Inventory or Bank.',{count:pendingGemBulk.dismantleIds.length,dust:pendingGemBulk.dismantleDust.toLocaleString(language)})}
      confirmLabel={p(gemBulkPending?.kind==='sell'?'Sell selected':'Dismantle selected')} danger reduceMotion={state.settings.reduceMotion}
      confirmDisabled={!gemBulkValid||busy||!onAction}
      onConfirm={()=>{const pending=gemBulkPending;setGemBulkPending(null);if(!pending||!gemBulkValid)return;setGemSelectedIds([]);setGemSelectMode(false);void onAction?.({type:pending.kind==='sell'?'gem_pouch_bulk_sell':'gem_pouch_bulk_dismantle',args:{ids:pending.ids}})}}
      onCancel={()=>setGemBulkPending(null)}/>
    <ConfirmModal visible={!!pendingDismantle} title={pendingDismantle&&pendingDismantle.quantity>1?p('Dismantle {count} gems?',{count:pendingDismantle.quantity}):p('Dismantle this gem?')} message={pendingDismantle?(pendingDismantle.quantity>1?p('Convert {count}× {name} into Gem Dust? This cannot be undone.',{count:pendingDismantle.quantity,name:localizedItemName(language,pendingDismantle.itemId)}):p('Convert 1× {name} into Gem Dust? This cannot be undone.',{name:localizedItemName(language,pendingDismantle.itemId)})):''} confirmLabel={pendingDismantle&&pendingDismantle.quantity>1?p('Dismantle {count}',{count:pendingDismantle.quantity}):p('Dismantle')} danger reduceMotion={state.settings.reduceMotion} onConfirm={()=>{const pending=pendingDismantle;setPendingDismantle(null);if(pending)void onAction?.({type:'gem_dismantle',args:{gemId:pending.itemId,quantity:pending.quantity}})}} onCancel={()=>setPendingDismantle(null)}/>
  </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 guideHeading:{flexDirection:'row',alignItems:'center',gap:6},
 container:{borderRadius:12,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},
 heading:{minHeight:58,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,flexDirection:'row',alignItems:'center',gap:12},
 flex:{flex:1,minWidth:0},title:{...typography.bodyStrong,color:C.text},meta:{...typography.caption,color:C.muted},chevron:{fontSize:22,color:C.accent,fontWeight:'800'},
 body:{gap:spacing.sm,padding:spacing.sm,borderTopWidth:1,borderTopColor:C.line},
 hint:{...typography.caption,color:C.muted,paddingHorizontal:4},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:5,justifyContent:'flex-start'},
 slot:{minHeight:66,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.bg,padding:2},
 filled:{borderColor:C.lineStrong,backgroundColor:C.panel2},selected:{borderColor:C.accent},
 quantity:{...typography.caption,color:C.text,fontWeight:'800'},emptyMark:{fontSize:16,color:C.muted,opacity:.45},
 sheet:{maxWidth:640,maxHeight:'88%'},sheetScroll:{flexShrink:1},sheetBody:{gap:spacing.md,paddingBottom:spacing.md},
 gemHero:{flexDirection:'row',alignItems:'center',gap:spacing.md},
 largeArt:{width:84,height:84,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:12,backgroundColor:C.panel2},
 gemGrade:{...typography.caption,fontWeight:'900'},detail:{padding:spacing.md,gap:spacing.xs,borderRadius:10,backgroundColor:C.panel2},
 rollPanel:{gap:6,padding:spacing.md,borderWidth:1,borderColor:C.selectionLine,borderRadius:10,backgroundColor:C.panelRaised},
 rollEyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.4},
 rollValue:{fontSize:20,lineHeight:25,color:C.good,fontWeight:'900'},
 gradeProgress:{gap:3,marginTop:3},gradeRow:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:5,borderRadius:7},gradeRowActive:{backgroundColor:C.selection},
 gradeLabel:{width:25,...typography.caption,color:C.muted,fontWeight:'800'},gradeBonus:{flex:1,...typography.caption,color:C.text},gradeMark:{fontSize:10,color:C.accent},
 resonanceInfo:{gap:5,marginTop:7},
 buffText:{fontSize:16,lineHeight:23,color:C.good,fontWeight:'800'},
 actionTitle:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.6},
 refinement:{gap:spacing.sm,padding:spacing.md,borderWidth:1,borderColor:C.line,borderRadius:10},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},costRow:{flexDirection:'row',alignItems:'center',gap:4,flexWrap:'wrap'},itemName:{...typography.bodyStrong,color:C.text},
 paging:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 upgrade:{flexDirection:'row',alignItems:'center',gap:10,paddingTop:spacing.sm,borderTopWidth:1,borderTopColor:C.line}
 });}
