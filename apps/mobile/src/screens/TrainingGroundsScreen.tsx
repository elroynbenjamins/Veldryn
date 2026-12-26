import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,Text,View,StyleSheet} from 'react-native';
import type {GameState} from '../core/types';
import {DEFAULT_TRAINING_CONFIG,TRAINING_DURATIONS,TRAINING_HP,TRAINING_ARMOR,TRAINING_WARD,TRAINING_ATTACK,TRAINING_INTERVAL,TRAINING_DAMAGE_TYPES,TRAINING_TONICS,trainingComparable,type TrainingConfig,type TrainingResult} from '../core/training-grounds';
import {trainingPreviewBase,runTrainingPreview} from '../online/training-grounds-client';
import {trainingText} from '../i18n/training-grounds';
import {classArtwork} from '../theme/character-assets';
import {useGameTheme} from '../theme/ThemeContext';
import {ScreenHeadingV2,FilterChipV2,TabsV2,ProgressLineV2,StatStripV2} from '../components/GameUiV2';
import {classCodexText} from '../i18n/class-codex';
import {localizedItemName} from '../i18n/starter-item-names';
export const trainingGroundsArtwork=require('../../assets/ui/training_grounds.webp');
export function TrainingGroundsScreen({state,onClose,run=runTrainingPreview,configured=Boolean(trainingPreviewBase())}:{state:GameState;onClose:()=>void;run?:(id:string,c:TrainingConfig)=>Promise<TrainingResult>;configured?:boolean}){
 const C=useGameTheme(),language=state.settings.language,t=(k:Parameters<typeof trainingText>[1])=>trainingText(language,k),character=state.character;
 const [config,setConfig]=useState<TrainingConfig>(DEFAULT_TRAINING_CONFIG),[result,setResult]=useState<TrainingResult|null>(null),[testA,setA]=useState<TrainingResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef(0);useEffect(()=>{request.current++;setResult(null);setA(null);setBusy(false);setError('');return()=>{request.current++;};},[character?.id]);
 const fmt=(n:number)=>Math.round(n*10)/10===0?'0':n.toLocaleString(language,{maximumFractionDigits:1});
 const set=<K extends keyof TrainingConfig>(k:K,v:TrainingConfig[K])=>{if(busy)return;setConfig(c=>({...c,[k]:v}));setResult(null);setError('');};
 const owned=TRAINING_TONICS.filter(id=>[...state.inventory.stacks,...state.bank.stacks].some(x=>x.itemId===id&&x.quantity>0));
 const execute=async()=>{if(!character||busy||!configured)return;const id=++request.current;setBusy(true);setError('');setResult(null);
  try{const r=await run(character.id,config);if(request.current===id&&r.characterId===character.id)setResult(r);}
  catch(e){if(request.current===id){const code=e instanceof Error?e.message:'training_unavailable';setError(code==='training_tonic_not_owned'?t('tonicMissing'):code==='training_ward_requires_selected_skills'?t('wardRequired'):code==='training_auth_required'?t('auth'):code==='training_busy'?t('busy'):code==='training_unavailable'?t('unavailable'):t('error'));}}
  finally{if(request.current===id)setBusy(false);}
 };
 const group=<K extends keyof TrainingConfig>(title:string,k:K,options:readonly TrainingConfig[K][],label:(v:TrainingConfig[K])=>string)=> <View style={s.group}><Text style={[s.label,{color:C.muted}]}>{title}</Text><View style={s.row}>{options.map(v=><FilterChipV2 key={String(v)} domain="combat" label={label(v)} disabled={busy} selected={config[k]===v} onPress={()=>set(k,v)}/>)}</View></View>;
 const Button=({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean})=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.action,{borderColor:C.line,backgroundColor:disabled?C.panel2:C.selection,opacity:disabled ? .55 : 1}]}><Text style={{color:C.text,fontWeight:'700',textAlign:'center'}}>{title}</Text></Pressable>;
 const compare=!!testA&&!!result&&trainingComparable(testA,result);
 return <ScrollView contentContainerStyle={s.body}><ScreenHeadingV2 title={t('title')} domain="combat" onBack={onClose} backLabel={t('close')}/>
  <Text style={{color:C.warning,fontSize:12}}>{t('preview')} · {t('safe')}</Text>
  <TabsV2 domain="combat" options={[{id:'damage',label:t('damage'),disabled:busy},{id:'survival',label:t('survival'),disabled:busy},{id:'support',label:t('support')+' · '+t('later'),disabled:true}]} active={config.mode} onChange={mode=>{if(mode==='damage'||mode==='survival')set('mode',mode);}}/>
  <View style={[s.arena,{borderColor:C.line,backgroundColor:C.panel2}]} testID="training-arena">
   <View style={s.actor} testID="training-dummy-top"><Image source={trainingGroundsArtwork} resizeMode="contain" style={s.dummy}/><Text style={[s.name,{color:C.text}]}>{t('dummy')}</Text><Text style={{color:C.muted,fontSize:12}}>{result?fmt(result.dummyHp)+' / '+fmt(result.dummyMaxHp):fmt(config.mode==='damage'?config.hp:1000000)} HP</Text>{result?<View style={{width:'100%'}}><ProgressLineV2 label={t('health')} current={result.dummyHp} max={result.dummyMaxHp} domain="combat"/></View>:null}</View>
   <View style={{height:30,justifyContent:'center',alignItems:'center'}}>{busy?<ActivityIndicator color={C.accent}/>:<Text style={{color:C.muted,fontWeight:'800'}}>↕</Text>}</View>
   <View style={s.actor} testID="training-hero-bottom">{character?<Image source={classArtwork[character.classId]} resizeMode="contain" style={s.hero}/>:null}<Text style={[s.name,{color:C.text}]}>{character?.name??t('current')}</Text><Text style={{color:C.muted,fontSize:12}}>{result?fmt(result.playerHp)+' / '+fmt(result.playerMaxHp)+' HP':t('current')}</Text>{result?<View style={{width:'100%'}}><ProgressLineV2 label={t('current')} current={result.playerHp} max={result.playerMaxHp} domain="combat"/></View>:null}</View>
  </View>
  {group(t('duration'),'duration',TRAINING_DURATIONS,v=>v+'s')}
  {config.mode==='damage'?<>{group(t('health'),'hp',TRAINING_HP,v=>fmt(Number(v)))}{group(t('armor'),'armor',TRAINING_ARMOR,v=>fmt(Number(v)))}{group(t('ward'),'ward',TRAINING_WARD,v=>v+'%')}</>:<>{group(t('attack'),'attack',TRAINING_ATTACK,v=>fmt(Number(v)))}{group(t('interval'),'interval',TRAINING_INTERVAL,v=>Number(v)/1000+'s')}{group(t('type'),'damageType',TRAINING_DAMAGE_TYPES,v=>t(v as 'physical'|'fire'|'ice'|'shadow'|'arcane'|'nature'))}</>}
  {group(t('tonic'),'tonicId',[null,...owned],v=>v?localizedItemName(language,String(v)):t('none'))}
  <Button title={busy?t('running'):t('run')} onPress={()=>void execute()} disabled={!configured||!character||busy}/>
  {!configured?<Text style={{color:C.warning,fontSize:12}}>{t('serverOnly')}</Text>:null}{error?<Text accessibilityRole="alert" style={{color:C.bad}}>{error}</Text>:null}
  {result?<View style={[s.card,{borderColor:C.line,backgroundColor:C.panel2}]} testID="training-result">
   <Text style={[s.name,{color:C.text}]}>{t('results')}</Text><Text style={{color:C.muted}}>{t(result.skillMode)} · {result.skills.map(name=>classCodexText(language,name)).join(' · ')}</Text>
   <StatStripV2 domain="combat" items={[{label:t('total'),value:fmt(result.damage)},{label:t('dps'),value:result.dps===null?'—':fmt(result.dps)},{label:t('time'),value:fmt(result.durationMs/1000)+'s'},{label:t('taken'),value:fmt(result.damageTaken)},{label:t('absorbed'),value:fmt(result.shieldAbsorbed)},{label:t('healing'),value:fmt(result.healing)}]}/>
   <Text style={[s.label,{color:C.muted}]}>{t('breakdown')}</Text>{result.breakdown.map(b=><View key={b.abilityId} style={s.line}><Text style={{color:C.text,flex:1}}>{b.abilityId==='BASIC'?t('basic'):classCodexText(language,b.label)}</Text><Text style={{color:C.text}}>{fmt(b.amount)}</Text></View>)}
   {testA?<View><Text style={{color:C.muted}}>{compare?t('compare')+': '+t('dps')+' '+(result.dps!==null&&testA.dps!==null?fmt(testA.dps)+' → '+fmt(result.dps):'—')+' · '+t('time')+' '+fmt(testA.durationMs/1000)+'s → '+fmt(result.durationMs/1000)+'s':t('different')}</Text></View>:null}
   <Button title={t('pin')} onPress={()=>setA(result)}/>
  </View>:null}
  <Text style={{color:C.muted,fontSize:12}}>{t('limitations')}</Text>
 </ScrollView>;
}
const s=StyleSheet.create({body:{padding:12,gap:12,paddingBottom:24},arena:{borderWidth:1,borderRadius:12,padding:12,alignItems:'center'},actor:{width:'82%',maxWidth:270,alignItems:'center',gap:4},dummy:{width:96,height:96},hero:{width:84,height:84},name:{fontSize:16,fontWeight:'800',textAlign:'center'},group:{gap:5},label:{fontSize:13,fontWeight:'700'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},action:{minHeight:46,borderWidth:1,borderRadius:8,justifyContent:'center',paddingHorizontal:10},card:{borderWidth:1,borderRadius:10,padding:12,gap:8},line:{flexDirection:'row',gap:8,justifyContent:'space-between'}});
