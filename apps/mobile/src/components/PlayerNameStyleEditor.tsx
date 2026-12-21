import {profileT,profileText,profileError} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {NameColorPicker} from './NameColorPicker';
import {PlayerStyledName} from './PlayerStyledName';
import {ownedUltraLuxeTitles} from '../core/ultra-luxe-titles';
import {useUltraLuxeNameSelection} from '../online/useUltraLuxeNameSelection';
import {UltraLuxeNameStylePicker} from './profile/UltraLuxeNameStylePicker';
import {sixLuxeNamesEnabled,type UltraLuxeGradientId} from '../online/ultra-luxe-name-readback';
import {SettingToggle} from './SettingToggle';
import type {GameState} from '../core/types';
import {
  DEFAULT_VIP_NAME_COLOR,SUPPORTER_NAME_PRESETS,normalizeHexColor,normalizePlayerNameStyle,
  isHexColor,playerNameStyleEntitlements,type PlayerNameStylePreference,
} from '../core/player-name-style';
import {ownedStandardSetNameColors,ownsStandardSetNameColor} from '../core/standard-set-name-colors';
import type {SavePlayerNameStyle} from '../core/player-name-style-save';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

type ColorFields={solid:string;a:string;b:string;c:string};
function colorFields(draft:PlayerNameStylePreference,fallback:string|undefined):ColorFields{
 const stored=normalizePlayerNameStyle(draft);
 return {solid:stored.solidColor??fallback??DEFAULT_VIP_NAME_COLOR,
  a:stored.gradientColors?.[0]??SUPPORTER_NAME_PRESETS[0].colors[0],
  b:stored.gradientColors?.[1]??SUPPORTER_NAME_PRESETS[0].colors[1],
  c:stored.gradientColors?.[2]??stored.gradientColors?.[1]??SUPPORTER_NAME_PRESETS[0].colors[2]};
}

export type PrestigeNamePicker={verifiedOwnedIds:readonly string[];selectedId?:string|null;saving?:boolean;error?:string;onSelect:(id:UltraLuxeGradientId|null)=>void};
export function PlayerNameStyleEditor({state,previewName,draft,onDraftChange,onSaveNameStyle,onInputDirtyChange,resetVersion=0,active=true,prestige}:{
 state:GameState;previewName?:string;draft:PlayerNameStylePreference;onDraftChange:(style:PlayerNameStylePreference)=>void;
 onSaveNameStyle:SavePlayerNameStyle;onInputDirtyChange?:(dirty:boolean)=>void;resetVersion?:number;active?:boolean;
 prestige?:PrestigeNamePicker;
}){
 const language=useGameLanguage();
 const privateSelection=useUltraLuxeNameSelection(!prestige&&active&&(ownedUltraLuxeTitles(state).length>0||sixLuxeNamesEnabled&&!!state.account.unlockedTitleIds?.some(id=>id.startsWith('ascendant-'))));
 const privatePicker=prestige??privateSelection;
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),entitlements=playerNameStyleEntitlements(state);
 const fieldKey=JSON.stringify(colorFields(draft,state.account.vipPlusNameColor));
 const [fields,setFields]=useState<ColorFields>(()=>JSON.parse(fieldKey)),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const [stop,setStop]=useState<'a'|'b'|'c'>('a');
 const savingRef=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{setFields(JSON.parse(fieldKey) as ColorFields);},[fieldKey,resetVersion]);
 useEffect(()=>{setMessage('');},[resetVersion]);
 const inputDirty=JSON.stringify(fields)!==fieldKey;
 useEffect(()=>{onInputDirtyChange?.(inputDirty);},[inputDirty,onInputDirtyChange]);
 useEffect(()=>()=>onInputDirtyChange?.(false),[onInputDirtyChange]);
 const playerName=previewName?.trim()||state.character?.name||'Adventurer';
 const setColors=ownedStandardSetNameColors(state);
 const canApply=draft.mode==='default'||draft.mode==='solid'&&(entitlements.canUseSolidRgb||ownsStandardSetNameColor(state,draft.solidColor))||draft.mode==='gradient'&&entitlements.canUseAdvanced;
 const editField=(key:keyof ColorFields,value:string)=>{setFields(current=>({...current,[key]:value}));setMessage('');};
 const previewStyle=(style:PlayerNameStylePreference)=>{const normalized=normalizePlayerNameStyle(style);setFields(colorFields(normalized,state.account.vipPlusNameColor));onDraftChange(normalized);setMessage('');};
 const chooseSolid=()=>previewStyle({mode:'solid',solidColor:normalizeHexColor(fields.solid),animation:'none'});
 const pickSolid=(hex:string)=>{setFields(current=>({...current,solid:hex}));previewStyle({mode:'solid',solidColor:hex,animation:'none'});};
 const pickStop=(hex:string)=>{const next={...fields,[stop]:hex} as ColorFields;setFields(next);previewStyle({mode:'gradient',gradientColors:[normalizeHexColor(next.a),normalizeHexColor(next.b),normalizeHexColor(next.c)],animation:draft.mode==='gradient'?draft.animation??'flow':'flow'});};
 const choosePreset=(preset:(typeof SUPPORTER_NAME_PRESETS)[number])=>previewStyle({mode:'gradient',gradientColors:[...preset.colors],animation:preset.animation});
 const chooseCustom=()=>previewStyle({mode:'gradient',gradientColors:[normalizeHexColor(fields.a),normalizeHexColor(fields.b),normalizeHexColor(fields.c)],animation:draft.mode==='gradient'?draft.animation??'none':'none'});
 const save=async()=>{
  if(!canApply||inputDirty||savingRef.current)return;
  savingRef.current=true;setSaving(true);setMessage('');
  try{await onSaveNameStyle(draft);if(mounted.current)setMessage('Name style saved.');}
  catch(error){if(mounted.current)setMessage(profileError(language,error,'Could not save name style.'));}
  finally{savingRef.current=false;if(mounted.current)setSaving(false);}
 };
 return <View style={s.root}>
  <View style={s.head}><View style={s.flex}><Text style={s.eyebrow}>{profileT(language,"PLAYER NAME STYLE")}</Text><Text style={s.title}>{profileT(language,"Chat & social identity")}</Text></View><View style={[s.entitlement,entitlements.supporter&&s.supporter]}><Text style={[s.entitlementText,entitlements.supporter&&s.supporterText]}>{entitlements.supporter?'SUPPORTER':entitlements.vipPlus?'VIP+':profileT(language,"LOCKED")}</Text></View></View>
  <Text style={s.copy}>{profileT(language,"VIP+ permanently unlocks a solid RGB/HEX name color. Supporter stacks with VIP+ and unlocks multi-color gradients and slow motion styles while active.")}</Text>
  <View style={s.preview}><Text style={s.previewLabel}>{profileT(language,"LIVE PREVIEW")}</Text><PlayerStyledName name={playerName} nameStyle={draft} reduceMotion={state.settings.reduceMotion||!active} style={s.previewName}/></View>
  <UltraLuxeNameStylePicker {...privatePicker} previewName={playerName} active={active} reduceMotion={state.settings.reduceMotion}/>
  {privatePicker.error?<Text accessibilityRole="alert" style={s.message}>{profileText(language,privatePicker.error)}</Text>:null}
  {setColors.length?<View style={s.section}>
   <Text style={s.sectionTitle}>{profileT(language,"SET COLORS")}</Text>
   <Text style={s.meta}>{profileT(language,"Each animated set you own brings its own name color.")}</Text>
   <View accessibilityRole="radiogroup" style={s.presets}>{setColors.map(row=>{const on=draft.mode==='solid'&&normalizeHexColor(draft.solidColor)===row.color;return <Pressable key={row.setKey} accessibilityRole="radio" accessibilityState={{selected:on,disabled:saving}} accessibilityLabel={row.setName} disabled={saving} onPress={()=>pickSolid(row.color)} style={({pressed})=>[s.preset,on&&s.stopOn,pressed&&s.pressed,saving&&s.disabled]}><Text numberOfLines={1} style={[s.presetName,{color:row.color}]}>{row.setName}</Text><Text style={s.presetMeta}>{row.color}</Text></Pressable>;})}</View>
  </View>:null}
  <View style={s.section}>
   <Text style={s.sectionTitle}>{profileT(language,"VIP+ · SOLID RGB")}</Text>
   <Text style={s.meta}>{entitlements.vipPlus?profileT(language,"Permanent unlock active."):profileT(language,"Requires VIP+ for permanent use. Active Supporter can also use solid colors while subscribed.")}</Text>
   <NameColorPicker label="Name color" accessibilityLabel={profileT(language,"Solid player name color")} value={fields.solid} disabled={!entitlements.canUseSolidRgb||saving} onChangeText={value=>editField('solid',value)} onPick={pickSolid}/>
   <View style={s.action}><GameButton compact title={profileT(language,"Preview solid")} tone="secondary" disabled={!entitlements.canUseSolidRgb||saving||!isHexColor(fields.solid)} onPress={chooseSolid}/></View>
  </View>
  <View style={s.section}>
   <Text style={s.sectionTitle}>{profileT(language,"SUPPORTER · ADVANCED STYLES")}</Text>
   <Text style={s.meta}>{entitlements.supporter?profileT(language,"Subscription active · gradients and motion are available."):profileT(language,"Requires active Supporter. Your saved gradient remains stored and VIP+ falls back to its permanent solid color.")}</Text>
   <View style={s.presets}>{SUPPORTER_NAME_PRESETS.map(preset=><Pressable key={preset.id} accessibilityRole="button" accessibilityState={{disabled:!entitlements.canUseAdvanced||saving}} disabled={!entitlements.canUseAdvanced||saving} onPress={()=>choosePreset(preset)} style={({pressed})=>[s.preset,pressed&&s.pressed,(!entitlements.canUseAdvanced||saving)&&s.disabled]}><PlayerStyledName name={preset.name} nameStyle={{mode:'gradient',gradientColors:[...preset.colors],animation:preset.animation}} reduceMotion={state.settings.reduceMotion||!active} style={s.presetName}/><Text style={s.presetMeta}>{preset.id==='prismatic'?profileT(language,"Spectrum flow"):preset.colors.join(' → ')}</Text></Pressable>)}</View>
   <Text style={s.customTitle}>{profileT(language,"CUSTOM 3-COLOR GRADIENT")}</Text>
   <View style={s.stops}>{(['a','b','c'] as const).map((key,index)=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:stop===key}} accessibilityLabel={profileT(language,'Gradient color {index}',{index:index+1})} disabled={!entitlements.canUseAdvanced||saving} onPress={()=>setStop(key)} style={({pressed})=>[s.stop,stop===key&&s.stopOn,pressed&&s.pressed,(!entitlements.canUseAdvanced||saving)&&s.disabled]}><View style={[s.stopSwatch,{backgroundColor:isHexColor(fields[key])?normalizeHexColor(fields[key]):C.panel2}]}/><Text style={[s.stopText,stop===key&&s.stopTextOn]}>{profileT(language,'Color {index}',{index:index+1})}</Text></Pressable>)}</View>
   <NameColorPicker label={profileT(language,'Color {index}',{index:stop==='a'?1:stop==='b'?2:3})} value={fields[stop]} disabled={!entitlements.canUseAdvanced||saving} onChangeText={value=>editField(stop,value)} onPick={pickStop}/>

   <GameButton compact title={profileT(language,"Preview custom gradient")} tone="secondary" disabled={!entitlements.canUseAdvanced||saving} onPress={chooseCustom}/>
   <SettingToggle label={profileT(language,"Slow flowing gradient")} description={profileT(language,"Reduced Motion always renders this as a static gradient.")} value={draft.mode==='gradient'&&draft.animation==='flow'} disabled={!entitlements.canUseAdvanced||draft.mode!=='gradient'||saving} onValueChange={value=>{if(draft.mode==='gradient'){onDraftChange({...draft,animation:value?'flow':'none'});setMessage('');}}}/>
  </View>
  {inputDirty?<Text style={s.meta}>{profileT(language,"Preview your color changes before saving.")}</Text>:null}
  <View style={s.footer}><GameButton compact title={profileT(language,"Use default name")} tone="secondary" disabled={saving} onPress={()=>previewStyle({mode:'default',animation:'none'})}/><View style={s.save}><GameButton title={saving?profileT(language,"Saving…"):profileT(language,"Save name style")} loading={saving} disabled={!canApply||inputDirty||saving} onPress={()=>save()}/></View></View>
  {message?<Text accessibilityRole="alert" style={s.message}>{profileText(language,message)}</Text>:null}
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:spacing.md},head:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.9},title:{...typography.title,color:C.text},
 entitlement:{paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},entitlementText:{fontSize:8,color:C.muted,fontWeight:'900',letterSpacing:.6},supporter:{borderColor:C.info,backgroundColor:C.infoSurface},supporterText:{color:C.info},
 copy:{...typography.body,color:C.muted,lineHeight:20},preview:{minHeight:68,justifyContent:'center',alignItems:'center',gap:4,padding:10,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.bg},previewLabel:{fontSize:8,color:C.muted,fontWeight:'900',letterSpacing:.8},previewName:{fontSize:24,fontWeight:'900'},
 section:{gap:8,paddingTop:4},sectionTitle:{...typography.bodyStrong,color:C.text},meta:{...typography.caption,color:C.muted,lineHeight:17},inputRow:{flexWrap:'wrap',flexDirection:'row',alignItems:'center',gap:8},colorField:{flex:1,minWidth:140},action:{minWidth:118},presets:{flexDirection:'row',flexWrap:'wrap',gap:7},preset:{minHeight:48,minWidth:112,flexGrow:1,padding:8,gap:2,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},presetName:{...typography.bodyStrong},presetMeta:{fontSize:8.5,lineHeight:12,color:C.muted},pressed:{opacity:.72},disabled:{opacity:.42},customTitle:{fontSize:9,color:C.accent,fontWeight:'900',letterSpacing:.65,marginTop:2},colorInputs:{gap:7},stops:{flexDirection:'row',gap:6},stop:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',gap:4,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},stopOn:{borderColor:C.selectionLine,backgroundColor:C.selection},stopSwatch:{width:22,height:22,borderRadius:99,borderWidth:1,borderColor:C.line},stopText:{fontSize:9,color:C.muted,fontWeight:'800'},stopTextOn:{color:C.text},footer:{flexWrap:'wrap',flexDirection:'row',alignItems:'center',gap:8},save:{flex:1},message:{...typography.caption,color:C.info,lineHeight:17},
});}
