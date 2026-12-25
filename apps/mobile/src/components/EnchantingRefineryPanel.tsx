import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {textD} from '../i18n/screen-copy-d';
import {localizedItemName} from '../i18n/starter-item-names';
import {enchantingLevel as accountEnchantingLevel} from '../core/account-enchanting-progress';
import {useGameplayText} from '../i18n/gameplay';
import {professionActionPace} from '../core/profession-action-pace';
import {gemBatchCapacity} from '../core/equipment-crafting-queue';
import {useCallback,useMemo,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {availableGemRefinementsV1,availableGemCombinesV1,availableGemResearchV1,GEM_RESEARCH_V1,gemResearchXpV1,gemCombineRecipeIdV1,gemCombineRecipeV1,combinedGemQuantityV1} from '../core/gem-progression-v1';
import {mobileGemItemIdV1} from '../content/gems-v1';
import {GEM_TRANSITION_ENABLED_V2} from '../content/gem-transition-v2';
import {itemDef} from '../content/items';
import {SectionGuide} from './SectionGuide';
import {formatLocalizedNumber} from '../i18n/translator';
import {gemPouchText} from '../i18n/gem-pouch-ui';
import {upgradeGuideText} from '../i18n/upgrade-guide';
import {ConfirmModal} from './ConfirmModal';
import {GemArtwork} from './GemArtwork';
import {GameButton} from './GameButton';
import {GoldIcon} from './GoldIcon';
import {QuantityStepper} from './QuantityStepper';
import {Panel} from './Panel';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const duration=(seconds:number)=>seconds>=3600?Math.round(seconds/3600*10)/10+'h':seconds>=60?Math.ceil(seconds/60)+'m':seconds+'s';

export function EnchantingRefineryPanel({state,onCommand}:{state:GameState;onCommand:(command:GameCommand)=>Promise<void>}){
 const {gt,gl,language}=useGameplayText();
 const gp=(source:string,params?:Record<string,string|number>)=>gemPouchText(language,source,params);
 const t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);
 const itemName=(id:string)=>localizedItemName(language,id);
 // Core returns English reasons; map the ones carrying numbers onto translatable templates.
 const researchReason=(reason:string)=>{const source=reason.replace(/\.$/,''),level=/^Requires Enchanting level (\d+)$/.exec(source),need=/^Need (\d+) (Gem Dust|Gold)$/.exec(source);return level?t('Requires Enchanting level {level}',{level:level[1]}):need?t('Need {count} '+need[2],{count:need[1]}):t(source)};
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const rows=useMemo(()=>{try{return availableGemRefinementsV1(state).sort((a,b)=>b.recipe.grade-a.recipe.grade||a.recipe.name.localeCompare(b.recipe.name))}catch(error){console.warn('[EnchantingRefineryPanel] Refinement unavailable',error);return []}},[state]);
 const research=useMemo(()=>{try{return availableGemResearchV1(state)}catch(error){console.warn('[EnchantingRefineryPanel] Research unavailable',error);return []}},[state]);
 const level=accountEnchantingLevel(state);
 const [qtys,setQtys]=useState<Record<string,number>>({});
 const setQty=useCallback((id:string,val:number)=>setQtys(prev=>({...prev,[id]:val})),[]);
 const mergeRows=useMemo(()=>{try{return availableGemCombinesV1(state).sort((a,b)=>b.recipe.fromGrade-a.recipe.fromGrade||a.recipe.name.localeCompare(b.recipe.name))}catch(error){console.warn('[EnchantingRefineryPanel] Merge unavailable',error);return []}},[state]);
 const [mergeQtys,setMergeQtys]=useState<Record<string,number>>({});
 const setMergeQty=useCallback((id:string,val:number)=>setMergeQtys(prev=>({...prev,[id]:val})),[]);
 const [pendingCombine,setPendingCombine]=useState<{familyId:string;grade:1|2|3|4;quantity:number}|null>(null);
 const combineRecipe=pendingCombine?gemCombineRecipeV1(gemCombineRecipeIdV1(pendingCombine.familyId,pendingCombine.grade),GEM_TRANSITION_ENABLED_V2?2:1):undefined;
 const pendingCombineXp=combineRecipe?Math.floor(professionActionPace(state,combineRecipe,'forge').xpPerAction+1e-9):0;
 return <Panel>
  <View style={s.head}><View style={s.flex}><Text style={s.eyebrow}>{gt("ENCHANTING · GEM REFINERY")}</Text><Text style={s.title}>{gt("Refine unrefined gems")}</Text><Text style={s.copy}>{gt("Gem drops preserve their family and grade, but cannot be socketed until refined. Refinement uses Enchanting, Gold and regional reagents.")}</Text></View><Text style={s.level}>{t('Lv {level}',{level})}</Text><SectionGuide scope={state.character?.id??''} area="gems" section="refinery" placement="header" guide={{title:'Gems & Gear Upgrades',body:'Refine unrefined gems before socketing. Review the matching socket and roll range before installing a gem.',detail:'Gem merging can fail. Review the displayed odds, reserved materials and Gold before starting; claim the finished job to resolve it.'}} context={upgradeGuideText(language,'Enchanting Lv. {level} · {ready} refinement recipes ready',{level,ready:rows.filter(row=>row.ready).length})} translate={value=>upgradeGuideText(language,value)}/></View>
  {rows.length===0?<View style={s.empty}><Text style={s.emptyTitle}>{gt("No unrefined gems owned")}</Text><Text style={s.copy}>{gt("Regional enemies, elites, bosses and co-op dungeons can drop unrefined gems. Their family and grade are already fixed when they drop.")}</Text></View>:rows.slice(0,8).map(row=>{
    const r=row.recipe,pace=professionActionPace(state,r,'forge'),reagents=r.inputs.slice(1).map(input=>input.quantity+'× '+itemName(input.itemId)).join(' · ');
    const reason=!row.skillReady?t('Enchanting Lv {level}',{level:r.level}):!row.goldReady?t('{gold} Gold',{gold:formatLocalizedNumber(language,r.gold)}):!row.inputReady?gt("Missing reagents"):gt("Ready");
    // Never offer more than the Forge, Gold and reagents can take in one batch.
    const max=row.ready?gemBatchCapacity(state,r.id,'refine',Date.now()):0,qty=Math.max(1,Math.min(qtys[r.id]??1,max));
    return <View key={r.id} style={[s.row,row.ready&&s.readyRow]}>
      <GemArtwork itemId={r.output.itemId} size={46} framed={false}/>
      <View style={s.flex}><View style={s.rowHead}><Text style={s.name}>{contentText(language,r.name)}</Text>{row.ready?<Text style={s.ready}>{gt("Ready").toLocaleUpperCase(language)}</Text>:null}</View>
        <Text style={s.meta}>{t('Unrefined owned ×{count} · +{xp} Enchanting XP',{count:row.raw,xp:formatLocalizedNumber(language,Math.floor(pace.xpPerAction+1e-9))})} · {timeUnits(language,duration(pace.cycleSeconds))}</Text>
        <View style={s.costLine}>{reagents?<Text style={s.reagents}>{reagents}</Text>:null}<GoldIcon size={13}/><Text style={s.reagents}>{r.gold.toLocaleString()}</Text></View>
        {max>1?<View style={s.qtyRow}><QuantityStepper value={qty} max={max} onChange={val=>setQty(r.id,val)} disabled={!row.ready}/>
        {qty>1?<View style={s.costLine}><Text style={s.reagents}>{r.inputs.slice(1).map(input=>(input.quantity*qty)+'× '+itemName(input.itemId)).join(' · ')}</Text><GoldIcon size={13}/><Text style={s.reagents}>{(r.gold*qty).toLocaleString()}</Text></View>:null}</View>:null}
      </View>
      <View style={s.action}><GameButton compact title={row.ready?(qty>1?gt("Refine")+' ×'+qty:gt("Refine")):reason} disabled={!row.ready} onPress={()=>{const q=qty;setQty(r.id,1);onCommand({type:'gem_refine',args:{familyId:r.familyId,grade:r.grade,quantity:q}})}}/></View>
    </View>;
  })}
  {rows.length>8?<Text style={s.more}>{t('+{count} more unrefined gem stacks are available.',{count:rows.length-8})}</Text>:null}
  <View style={s.mergeBlock}><View style={s.head}><View style={s.flex}><Text style={s.eyebrow}>{gp("ENCHANTING · GEM MERGE")}</Text><Text style={s.title}>{gp("Merge refined gems")}</Text><Text style={s.copy}>{gp("Combine 3 identical refined gems into 1 higher-grade gem. Merge can fail — review the odds, materials and Gold before starting.")}</Text></View></View>
   {mergeRows.length===0?<View style={s.empty}><Text style={s.emptyTitle}>{gp("No mergeable gems owned")}</Text><Text style={s.copy}>{gp("Refine gems first, then collect 3 of the same family and grade to merge them into a higher grade.")}</Text></View>:mergeRows.slice(0,8).map(row=>{
    const r=row.recipe,pace=professionActionPace(state,r,'forge'),owned=combinedGemQuantityV1(state,mobileGemItemIdV1(r.familyId,r.fromGrade));
    const reagents=r.inputs.slice(1).map(input=>input.quantity+'× '+itemName(input.itemId)).join(' · ');
    const reason=!row.recipeReady?gt("Recipe locked"):!row.skillReady?gp("Enchanting Lv {level} required",{level:r.level}):!row.goldReady?gp("{gold} Gold needed",{gold:formatLocalizedNumber(language,r.gold)}):!row.inputReady?gp("Missing gems/reagents"):gt("Ready");
    const max=row.ready?gemBatchCapacity(state,r.id,'combine',Date.now()):0,qty=Math.max(1,Math.min(mergeQtys[r.id]??1,max));
    return <View key={r.id} style={[s.row,row.ready&&s.readyRow]}>
      <GemArtwork itemId={r.output.itemId} size={46} framed={false}/>
      <View style={s.flex}><View style={s.rowHead}><Text style={s.name}>{contentText(language,r.name)}</Text><Text style={row.ready?s.ready:s.blocked}>{row.ready?gt("Ready").toLocaleUpperCase(language):gt("Blocked").toLocaleUpperCase(language)}</Text></View>
        <Text style={s.meta}>{gp("Refined owned ×{owned} · G{from} → G{to} · {chance}% success · +{xp} XP",{owned,from:r.fromGrade,to:r.toGrade,chance:r.successChancePercent,xp:formatLocalizedNumber(language,Math.floor(pace.xpPerAction+1e-9))})} · {timeUnits(language,duration(pace.cycleSeconds))}</Text>
        <View style={s.costLine}><Text style={s.reagents}>{gp("{count}× gems",{count:3})}{reagents?' · '+reagents:''}</Text><GoldIcon size={13}/><Text style={s.reagents}>{r.gold.toLocaleString()}</Text></View>
        {max>1?<View style={s.qtyRow}><QuantityStepper value={qty} max={max} onChange={val=>setMergeQty(r.id,val)} disabled={!row.ready}/>
        {qty>1?<View style={s.costLine}><Text style={s.reagents}>{gp("{count}× gems",{count:3*qty})}{reagents?' · '+r.inputs.slice(1).map(input=>(input.quantity*qty)+'× '+itemName(input.itemId)).join(' · '):''}</Text><GoldIcon size={13}/><Text style={s.reagents}>{(r.gold*qty).toLocaleString()}</Text></View>:null}</View>:null}
      </View>
      <View style={s.action}><GameButton compact title={row.ready?(qty>1?gp("Merge")+' ×'+qty:gp("Merge 3 gems")):reason} disabled={!row.ready} onPress={()=>{const q=qty;setMergeQty(r.id,1);setPendingCombine({familyId:r.familyId,grade:r.fromGrade,quantity:q})}}/></View>
    </View>;
   })}
   {mergeRows.length>8?<Text style={s.more}>{gp("+{count} more mergeable gem stacks available.",{count:mergeRows.length-8})}</Text>:null}
  </View>
  <ConfirmModal visible={!!pendingCombine} title={pendingCombine&&pendingCombine.quantity>1?gp("Merge gems")+' ×'+pendingCombine.quantity+'?':gp("Merge gems?")} message={combineRecipe?upgradeGuideText(language,pendingCombine&&pendingCombine.quantity>1?'Queue {count} merge jobs. Reserve {materials} and {gold} Gold total for a chance to produce {count}× {result}.':'Reserve {materials} and {gold} Gold for a chance to produce 1× {result} in the Forge queue.',{count:pendingCombine?.quantity??1,materials:combineRecipe.inputs.map(input=>((input.quantity*(pendingCombine?.quantity??1)))+'× '+itemName(input.itemId)).join(', '),gold:(combineRecipe.gold*(pendingCombine?.quantity??1)).toLocaleString(),result:itemName(combineRecipe.output.itemId)})+'\n'+upgradeGuideText(language,'Merge success: {chance}% · Failure: 1 gem lost, 2 returned. Gold and reagents spent.',{chance:combineRecipe.successChancePercent})+'\n'+upgradeGuideText(language,'Merge outcome is rolled when you claim the finished Forge job.')+'\n'+gp('+{xp} Enchanting XP on claim',{xp:pendingCombineXp.toLocaleString()}):''} confirmLabel={pendingCombine&&pendingCombine.quantity>1?t('Start {count} merges',{count:pendingCombine.quantity}):gp("Start merge")} reduceMotion={state.settings.reduceMotion} onConfirm={()=>{const pending=pendingCombine;setPendingCombine(null);if(pending)void onCommand({type:'gem_combine',args:{familyId:pending.familyId,grade:pending.grade,quantity:pending.quantity}})}} onCancel={()=>setPendingCombine(null)}/>
  <View style={s.researchBlock}><Text style={s.eyebrow}>{t('EFFECT GEM RESEARCH · LV {level}',{level:GEM_RESEARCH_V1.level})}</Text><Text style={s.copy}>{gt("Found an Effect Gem family but missed its recipe drop? Study one unrefined copy to permanently discover that family’s combine recipe.")}</Text>
   {research.length===0?<Text style={s.meta}>{gt("No researchable Effect Gem families owned right now.")}</Text>:research.slice(0,5).map(row=>{const family=row.family!;return <View key={family.familyId} style={s.researchRow}><View style={s.flex}><Text style={s.name}>{contentText(language,family.name)}</Text><Text style={s.meta}>{t('Consumes 1 lowest-grade unrefined copy · {dust} Gem Dust · {gold} Gold · +{xp} XP',{dust:GEM_RESEARCH_V1.dust,gold:formatLocalizedNumber(language,GEM_RESEARCH_V1.gold),xp:gemResearchXpV1(state)})}</Text></View><View style={s.action}><GameButton compact title={row.ready?gt("Research"):researchReason(row.reason)} disabled={!row.ready} onPress={()=>onCommand({type:'gem_research',args:{familyId:family.familyId}})}/></View></View>;})}
  </View>
 </Panel>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},head:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},eyebrow:{...typography.caption,color:C.special,fontWeight:'900',letterSpacing:.8},title:{...typography.title,color:C.text},copy:{...typography.caption,color:C.muted},level:{...typography.bodyStrong,color:C.special,paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.special,borderRadius:8},empty:{gap:2,paddingTop:spacing.sm,borderTopWidth:1,borderTopColor:C.line},emptyTitle:{...typography.bodyStrong,color:C.text},row:{minHeight:76,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.sm,borderTopWidth:1,borderTopColor:C.line},readyRow:{borderTopColor:C.good},rowHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},name:{...typography.bodyStrong,color:C.text,flex:1},meta:{...typography.caption,color:C.info},reagents:{...typography.caption,color:C.muted},ready:{...typography.caption,color:C.good,fontWeight:'900'},blocked:{...typography.caption,color:C.warning,fontWeight:'900'},action:{width:116},costLine:{flexDirection:'row',alignItems:'center',gap:3,flexWrap:'wrap'},qtyRow:{gap:6,paddingTop:4},more:{...typography.caption,color:C.muted,textAlign:'center',paddingTop:4},mergeBlock:{gap:6,paddingTop:8,borderTopWidth:1,borderTopColor:C.line},researchBlock:{gap:6,paddingTop:8,borderTopWidth:1,borderTopColor:C.line},researchRow:{minHeight:58,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:5,borderTopWidth:1,borderTopColor:C.line}
});}
