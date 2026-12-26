import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,Text,View,StyleSheet} from 'react-native';
import type {GameState} from '../core/types';
import {DEFAULT_TRAINING_CONFIG,TRAINING_DURATIONS,TRAINING_HP,TRAINING_ARMOR,TRAINING_WARD,TRAINING_ATTACK,TRAINING_INTERVAL,TRAINING_DAMAGE_TYPES,TRAINING_TONICS,TRAINING_SUPPORT_HP,TRAINING_STAT_KEYS,TRAINING_STAT_STEPS,TRAINING_RATE_STEPS,SAVED_TRAINING_BUILD,ZERO_TRAINING_STATS,trainingComparable,type TrainingConfig,type TrainingResult,type TrainingBuild,type TrainingOptions,type TrainingMode,type TrainingStatKey,type TrainingSkillChoice} from '../core/training-grounds';
import {trainingPreviewBase,runTrainingPreview,readTrainingPreviewOptions} from '../online/training-grounds-client';
import {trainingText} from '../i18n/training-grounds';
import {classArtwork} from '../theme/character-assets';
import {useGameTheme} from '../theme/ThemeContext';
import {ScreenHeadingV2,FilterChipV2,TabsV2,ProgressLineV2,StatStripV2} from '../components/GameUiV2';
import {classCodexText} from '../i18n/class-codex';
import {localizedItemName} from '../i18n/starter-item-names';
export const trainingGroundsArtwork=require('../../assets/ui/training_grounds.webp');
export function TrainingGroundsScreen({state,onClose,run=runTrainingPreview,optionsLoader=readTrainingPreviewOptions,configured=Boolean(trainingPreviewBase())}:{state:GameState;onClose:()=>void;run?:(id:string,c:TrainingConfig)=>Promise<TrainingResult>;optionsLoader?:(id:string)=>Promise<TrainingOptions>;configured?:boolean}){
 const C=useGameTheme(),language=state.settings.language,t=(k:Parameters<typeof trainingText>[1])=>trainingText(language,k),character=state.character;
 const [config,setConfig]=useState<TrainingConfig>(DEFAULT_TRAINING_CONFIG),[result,setResult]=useState<TrainingResult|null>(null),[testA,setA]=useState<TrainingResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [options,setOptions]=useState<TrainingOptions|null>(null),[optionsLoading,setOptionsLoading]=useState(false),[optionsError,setOptionsError]=useState(false);
 const [presets,setPresets]=useState<Partial<Record<'A'|'B',{build:TrainingBuild;tonicId:TrainingConfig['tonicId']}>>>({});
 const request=useRef(0),optionsRequest=useRef(0);
 useEffect(()=>{request.current++;optionsRequest.current++;setConfig(DEFAULT_TRAINING_CONFIG);setResult(null);setA(null);setPresets({});setOptions(null);setOptionsLoading(false);setOptionsError(false);setBusy(false);setError('');return()=>{request.current++;optionsRequest.current++;};},[character?.id]);
 const loadOptions=async()=>{if(!configured||!character||optionsLoading)return;const id=++optionsRequest.current;setOptionsLoading(true);setOptionsError(false);
  try{const o=await optionsLoader(character.id);if(optionsRequest.current===id&&o.characterId===character.id)setOptions(o);}
  catch{if(optionsRequest.current===id)setOptionsError(true);}finally{if(optionsRequest.current===id)setOptionsLoading(false);}
 };
 const fmt=(n:number)=>Math.round(n*10)/10===0?'0':n.toLocaleString(language,{maximumFractionDigits:1});
 const set=<K extends keyof TrainingConfig>(k:K,v:TrainingConfig[K])=>{if(busy)return;setConfig(c=>({...c,[k]:v}));setResult(null);setError('');};
 const owned=TRAINING_TONICS.filter(id=>[...state.inventory.stacks,...state.bank.stacks].some(x=>x.itemId===id&&x.quantity>0));
 const customSkills=config.build.skills,invalidSelection=customSkills!==null&&(!options?.canEditSkills||customSkills.length!==options.slots);
 const switchBuild=(kind:TrainingBuild['kind'])=>{set('build',kind==='saved'?SAVED_TRAINING_BUILD:{kind:'hypothetical',skills:null,stats:{...ZERO_TRAINING_STATS}});if(kind==='hypothetical'&&!options)void loadOptions();};
 const updateSkill=(skillId:string,variantId:string)=>{if(!options?.canEditSkills)return;const active=customSkills??options.selectedSkills,old=active.find(x=>x.skillId===skillId);let next:TrainingSkillChoice[];if(old&&old.variantId===variantId)next=active.filter(x=>x.skillId!==skillId);else if(old)next=active.map(x=>x.skillId===skillId?{skillId,variantId}:x);else{if(active.length>=options.slots)return;next=[...active,{skillId,variantId}];}set('build',{...config.build,skills:next});};
 const execute=async()=>{if(!character||busy||!configured||invalidSelection)return;const id=++request.current;setBusy(true);setError('');setResult(null);
  try{const r=await run(character.id,config);if(request.current===id&&r.characterId===character.id)setResult(r);}
  catch(e){if(request.current===id){const code=e instanceof Error?e.message:'training_unavailable';setError(code==='training_tonic_not_owned'?t('tonicMissing'):code==='training_ward_requires_selected_skills'?t('wardRequired'):code==='training_auth_required'?t('auth'):code==='training_busy'?t('busy'):code==='training_invalid_skill_selection'?t('invalidSkills'):code==='training_custom_requires_selected_skills'?t('skillsLocked'):code==='training_unavailable'?t('unavailable'):t('error'));}}
  finally{if(request.current===id)setBusy(false);}
 };
 const group=<K extends keyof TrainingConfig>(title:string,k:K,options:readonly TrainingConfig[K][],label:(v:TrainingConfig[K])=>string)=> <View style={s.group}><Text style={[s.label,{color:C.muted}]}>{title}</Text><View style={s.row}>{options.map(v=><FilterChipV2 key={String(v)} domain="combat" label={label(v)} disabled={busy} selected={config[k]===v} onPress={()=>set(k,v)}/>)}</View></View>;
 const Button=({title,onPress,disabled=false,accessibilityLabel}:{title:string;onPress:()=>void;disabled?:boolean;accessibilityLabel?:string})=><Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel??title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.action,{borderColor:C.line,backgroundColor:disabled?C.panel2:C.selection,opacity:disabled ? .55 : 1}]}><Text style={{color:C.text,fontWeight:'700',textAlign:'center'}}>{title}</Text></Pressable>;
 const compare=!!testA&&!!result&&trainingComparable(testA,result);
 const statLabel:Record<TrainingStatKey,Parameters<typeof trainingText>[1]>={hp:'hpStat',attack:'attackStat',armor:'armorStat',healing:'healingStat',speed:'speed',crit:'crit'};
 const activeSkills=customSkills??options?.selectedSkills??[];
 const savePreset=(slot:'A'|'B')=>setPresets(p=>({...p,[slot]:{build:structuredClone(config.build),tonicId:config.tonicId}}));
 const loadPreset=(slot:'A'|'B')=>{const p=presets[slot];if(!p||busy)return;setConfig(c=>({...c,build:structuredClone(p.build),tonicId:p.tonicId}));setResult(null);setError('');if(p.build.kind==='hypothetical'&&!options)void loadOptions();};
 return <ScrollView contentContainerStyle={s.body}><ScreenHeadingV2 title={t('title')} domain="combat" onBack={onClose} backLabel={t('close')}/>
  <Text style={{color:C.warning,fontSize:12}}>{t('preview')} · {t('safe')}</Text>
  <TabsV2 domain="combat" options={[{id:'damage',label:t('damage'),disabled:busy},{id:'survival',label:t('survival'),disabled:busy},{id:'support',label:t('support'),disabled:busy}]} active={config.mode as TrainingMode} onChange={mode=>{if(mode==='damage'||mode==='survival'||mode==='support')set('mode',mode);}}/>
  <View style={[s.arena,{borderColor:C.line,backgroundColor:C.panel2}]} testID="training-arena">
   <View style={s.actor} testID="training-dummy-top"><Image source={trainingGroundsArtwork} resizeMode="contain" style={s.dummy}/><Text style={[s.name,{color:C.text}]}>{t('dummy')}</Text><Text style={{color:C.muted,fontSize:12}}>{result?fmt(result.dummyHp)+' / '+fmt(result.dummyMaxHp):fmt(config.mode==='damage'?config.hp:1000000)} HP</Text>{result?<View style={{width:'100%'}}><ProgressLineV2 label={t('health')} current={result.dummyHp} max={result.dummyMaxHp} domain="combat"/></View>:null}</View>
   <View style={{height:30,justifyContent:'center',alignItems:'center'}}>{busy?<ActivityIndicator color={C.accent}/>:<Text style={{color:C.muted,fontWeight:'800'}}>↕</Text>}</View>
   {config.mode==='support'?<View style={[s.row,{justifyContent:'center'}]}><Image source={classArtwork.IRONWARDEN} style={{width:44,height:44}} resizeMode="contain"/><Image source={classArtwork.WAYFINDER} style={{width:44,height:44}} resizeMode="contain"/><Text style={{color:C.muted}}>{t('supportAlly')}{result?.support?' · '+result.support.alliesSurvived+' / '+result.support.alliesCount:''}</Text></View>:null}
   <View style={s.actor} testID="training-hero-bottom">{character?<Image source={classArtwork[character.classId]} resizeMode="contain" style={s.hero}/>:null}<Text style={[s.name,{color:C.text}]}>{character?.name??t('current')}</Text><Text style={{color:C.muted,fontSize:12}}>{result?fmt(result.playerHp)+' / '+fmt(result.playerMaxHp)+' HP':t('current')}</Text>{result?<View style={{width:'100%'}}><ProgressLineV2 label={t('current')} current={result.playerHp} max={result.playerMaxHp} domain="combat"/></View>:null}</View>
  </View>
  {group(t('duration'),'duration',TRAINING_DURATIONS,v=>v+'s')}
  {config.mode==='damage'?<>{group(t('health'),'hp',TRAINING_HP,v=>fmt(Number(v)))}{group(t('armor'),'armor',TRAINING_ARMOR,v=>fmt(Number(v)))}{group(t('ward'),'ward',TRAINING_WARD,v=>v+'%')}</>:<>{group(t('attack'),'attack',TRAINING_ATTACK,v=>fmt(Number(v)))}{group(t('interval'),'interval',TRAINING_INTERVAL,v=>Number(v)/1000+'s')}{group(t('type'),'damageType',TRAINING_DAMAGE_TYPES,v=>t(v as 'physical'|'fire'|'ice'|'shadow'|'arcane'|'nature'))}{config.mode==='support'?group(t('supportHp'),'supportHp',TRAINING_SUPPORT_HP,v=>fmt(Number(v))):null}</>}
  {group(t('tonic'),'tonicId',[null,...owned],v=>v?localizedItemName(language,String(v)):t('none'))}
  <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel2}]} testID="training-build-panel">
   <Text style={[s.label,{color:C.muted}]}>{t('build')}</Text>
   <View style={s.row}><FilterChipV2 label={t('current')} selected={config.build.kind==='saved'} onPress={()=>switchBuild('saved')} domain="combat" disabled={busy}/><FilterChipV2 label={t('hypothetical')} selected={config.build.kind==='hypothetical'} onPress={()=>switchBuild('hypothetical')} domain="combat" disabled={busy}/></View>
   {config.build.kind==='hypothetical'?<><Text style={{color:C.warning,fontSize:12}}>{t('hypoDisclaimer')}</Text>
    <Text style={[s.name,{color:C.text}]}>{t('skillChoices')}{options?' · '+activeSkills.length+' / '+options.slots:''}</Text>
    {optionsLoading?<ActivityIndicator color={C.accent}/>:optionsError?<Button title={t('retryOptions')} onPress={()=>void loadOptions()} disabled={busy}/>:options?.canEditSkills?<><Button title={t('useSavedSkills')} onPress={()=>set('build',{...config.build,skills:null})} disabled={busy}/>
      {options.skills.map(skill=><View key={skill.skillId} style={s.group}><Text style={[s.label,{color:C.text}]}>{classCodexText(language,skill.name)}</Text><View style={s.row}>{skill.variants.map(v=><FilterChipV2 key={v.variantId} label={classCodexText(language,v.name)} selected={activeSkills.some(x=>x.skillId===skill.skillId&&x.variantId===v.variantId)} onPress={()=>updateSkill(skill.skillId,v.variantId)} disabled={busy||activeSkills.length>=options.slots&&!activeSkills.some(x=>x.skillId===skill.skillId)} domain="combat"/>)}</View></View>)}
      {invalidSelection?<Text style={{color:C.warning}}>{t('invalidSkills')}</Text>:null}</>:<Text style={{color:C.muted,fontSize:12}}>{t('skillsLocked')}</Text>}
    <Text style={[s.name,{color:C.text}]}>{t('stats')}</Text>
    {TRAINING_STAT_KEYS.map(k=>{const choices:readonly number[]=k==='speed'||k==='crit'?TRAINING_RATE_STEPS:TRAINING_STAT_STEPS,index=choices.indexOf(config.build.stats[k]),value=config.build.stats[k],apply=(next:number)=>set('build',{...config.build,stats:{...config.build.stats,[k]:next}});return <View key={k} testID={'training-stat-'+k} style={s.stepRow}>
      <Text style={[s.label,{color:C.text,flex:1}]}>{t(statLabel[k])}</Text>
      <View style={s.stepControls}><Button title="−" accessibilityLabel={t(statLabel[k])+' −'} onPress={()=>apply(choices[Math.max(0,index-1)])} disabled={busy||index===0}/>
       <Text style={{color:value===0?C.muted:C.accent,textAlign:'center',minWidth:52,fontWeight:'700'}}>{(value>0?'+':'')+value+(k==='speed'||k==='crit'?' pp':'%')}</Text>
       <Button title="+" accessibilityLabel={t(statLabel[k])+' +'} onPress={()=>apply(choices[Math.min(choices.length-1,index+1)])} disabled={busy||index===choices.length-1}/>
      </View></View>;})}
   </>:null}
   <Text style={{color:C.muted,fontSize:12}}>{t('sessionPresets')}</Text>
   {(['A','B'] as const).map(slot=><View key={slot} style={s.line}><Text style={{color:C.text,flex:1}}>{t(slot==='A'?'presetA':'presetB')}</Text><Button title={t('save')} accessibilityLabel={t(slot==='A'?'presetA':'presetB')+' '+t('save')} onPress={()=>savePreset(slot)} disabled={busy||invalidSelection}/><Button title={t('load')} accessibilityLabel={t(slot==='A'?'presetA':'presetB')+' '+t('load')} onPress={()=>loadPreset(slot)} disabled={busy||!presets[slot]}/></View>)}
  </View>
  <Button title={busy?t('running'):t('run')} onPress={()=>void execute()} disabled={!configured||!character||busy||invalidSelection}/>
  {!configured?<Text style={{color:C.warning,fontSize:12}}>{t('serverOnly')}</Text>:null}{error?<Text accessibilityRole="alert" style={{color:C.bad}}>{error}</Text>:null}
  {result?<View style={[s.card,{borderColor:C.line,backgroundColor:C.panel2}]} testID="training-result">
   <Text style={[s.name,{color:C.text}]}>{t('results')}</Text><Text style={{color:C.muted}}>{t(result.skillMode)} · {result.skills.map(name=>classCodexText(language,name)).join(' · ')}</Text>
   <StatStripV2 domain="combat" items={[{label:t('total'),value:fmt(result.damage)},{label:t('dps'),value:result.dps===null?'—':fmt(result.dps)},{label:t(result.config.mode==='support'?'duration':'time'),value:fmt(result.durationMs/1000)+'s'},{label:t('taken'),value:fmt(result.damageTaken)},{label:t('absorbed'),value:fmt(result.shieldAbsorbed)},{label:t('healing'),value:fmt(result.healing)}]}/>
   <Text style={{color:result.config.build.kind==='hypothetical'?C.warning:C.muted}}>{t(result.config.build.kind==='hypothetical'?'hypothetical':'current')} · {t('selected')}: {result.skills.length}</Text>
   {result.config.build.kind==='hypothetical'?<View>{TRAINING_STAT_KEYS.map(k=><View key={k} style={s.line}><Text style={{color:C.muted}}>{t(statLabel[k])}</Text><Text style={{color:C.text}}>{fmt(result.baselineStats[k])} → {fmt(result.effectiveStats[k])}{k==='speed'||k==='crit'?'%':''}</Text></View>)}</View>:null}
   {result.support?<View><StatStripV2 domain="combat" items={[{label:t('allyHealing'),value:fmt(result.support.allyHealing)},{label:t('allyShieldGranted'),value:fmt(result.support.allyShieldGranted)},{label:t('allyShieldAbsorbed'),value:fmt(result.support.allyShieldAbsorbed)},{label:t('alliesSurvived'),value:result.support.alliesSurvived+' / '+result.support.alliesCount}]}/><ProgressLineV2 domain="combat" label={t('supportAlly')} current={result.support.allyEndHp} max={result.support.allyMaxHp}/><Text style={{color:C.muted,fontSize:12}}>{t('overhealDeferred')}</Text></View>:null}
   <Text style={[s.label,{color:C.muted}]}>{t('breakdown')}</Text>{result.breakdown.map(b=><View key={b.abilityId} style={s.line}><Text style={{color:C.text,flex:1}}>{b.abilityId==='BASIC'?t('basic'):classCodexText(language,b.label)}</Text><Text style={{color:C.text}}>{fmt(b.amount)}</Text></View>)}
   {testA?<View><Text style={{color:C.muted}}>{compare?t('compare')+': '+t('dps')+' '+(result.dps!==null&&testA.dps!==null?fmt(testA.dps)+' → '+fmt(result.dps):'—')+' · '+t('time')+' '+fmt(testA.durationMs/1000)+'s → '+fmt(result.durationMs/1000)+'s':t('different')}</Text>{compare&&result.support&&testA.support?<Text style={{color:C.muted}}>{t('allyHealing')} {fmt(testA.support.allyHealing)} → {fmt(result.support.allyHealing)} · {t('allyShieldAbsorbed')} {fmt(testA.support.allyShieldAbsorbed)} → {fmt(result.support.allyShieldAbsorbed)}</Text>:null}</View>:null}
   <Button title={t('pin')} onPress={()=>setA(result)}/>
  </View>:null}
  <Text style={{color:C.muted,fontSize:12}}>{t('limitations')}</Text>
 </ScrollView>;
}
const s=StyleSheet.create({body:{padding:12,gap:12,paddingBottom:24},arena:{borderWidth:1,borderRadius:12,padding:12,alignItems:'center'},actor:{width:'82%',maxWidth:270,alignItems:'center',gap:4},dummy:{width:96,height:96},hero:{width:84,height:84},name:{fontSize:16,fontWeight:'800',textAlign:'center'},group:{gap:5},label:{fontSize:13,fontWeight:'700'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},action:{minHeight:46,borderWidth:1,borderRadius:8,justifyContent:'center',paddingHorizontal:10},card:{borderWidth:1,borderRadius:10,padding:12,gap:8},line:{flexDirection:'row',gap:8,justifyContent:'space-between'},stepRow:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},stepControls:{flexDirection:'row',alignItems:'center',gap:4}});
