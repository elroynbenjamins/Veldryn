import {levelLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Keyboard,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {ConfirmModal} from '../components/ConfirmModal';
import {useAudioPreferences,toggleAudioMute} from '../storage/audio';
import {useHapticsPreference} from '../storage/haptics';
import {CreationLanguagePicker} from '../components/creation/CreationLanguagePicker';
import {SkillIconV2} from '../components/SkillIconV2';
import {classEmblemArtwork,classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {CLASSES} from '../content/classes';
import {BodyPresentation,ClassId,GameState} from '../core/types';
import {characterNameError,normalizeCharacterName} from '../core/character-creation';
import {CLASS_COMBAT_TRAITS,CLASS_PLAYSTYLE,classSelectionDetails} from '../core/class-selection';
import {creationT as ct,creationText} from '../i18n/creation';
import {recentScreenText} from '../i18n/recent-screens';
import {labelCaseV2} from '../ui/label-case';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {t} from '../i18n';
import {UI_THEMES,type ThemeColors,type UiThemeId} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {startupWordmark} from '../theme/startup-art';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
const CLASS_ROLES=['Tank','Damage','Support'] as const;
const classStageArt=require('../../assets/card-backgrounds/kingdom_approach_wide_v2.webp');
const ROLE_GLYPH:Record<'Tank'|'Damage'|'Support',string>={Tank:'◆',Damage:'⚔',Support:'✚'};
const BEST_USE:Record<ClassId,string>={IRONWARDEN:'Party protection · Boss interrupts',BASTION:'Heavy boss hits · Party shields',DREADGUARD:'Long encounters · Self-sustain',WAYFINDER:'Ranged sustained damage · Solo combat',RAVAGER:'Heavy melee · Defense breaking',HEXWEAVER:'Damage over time · Spell interrupts',KNIFE_DANCER:'Critical strikes · Dodging',DAWNKEEPER:'Party healing · Recovery',STONECALLER:'Party shielding · Enemy vulnerability'};
const ROLE_SOLO:Record<'Tank'|'Damage'|'Support',string>={Tank:'Durable, steady combat',Damage:'Offensive, faster-paced combat',Support:'Sustain and utility'};
const ROLE_PARTY:Record<'Tank'|'Damage'|'Support',string>={Tank:'Hold threat and protect allies',Damage:'Defeat enemies and exploit openings',Support:'Heal, shield and empower allies'};

type Step='welcome'|'class'|'identity'|'review';
const CREATION_STEPS:readonly Exclude<Step,'welcome'>[]=['class','identity','review'];
const THEME_IDS=['obsidian','onyx','ember','ivory'] as const;
const LEGACY_BODY:BodyPresentation='male';
type ClassSection='Overview'|'Abilities'|'Builds';
const CLASS_SECTIONS:readonly ClassSection[]=['Overview','Abilities','Builds'];

type Props={
 language?:GameState['settings']['language'];
 onLanguage?:(language:GameState['settings']['language'])=>void;
 themeId?:UiThemeId;
 onTheme?:(themeId:UiThemeId)=>Promise<void>|void;
 reduceMotion?:boolean;
 onReduceMotionChange?:(value:boolean)=>Promise<boolean>;
 settingsBusy?:boolean;
 onSelect:(id:ClassId,name:string,body:BodyPresentation)=>Promise<void>|void;
 onCancel?:()=>void;
 cancelLabel?:string;
 /** Occupied account roles cannot be selected for a second or third character. */
 lockedRoles?:ReadonlyArray<'Tank'|'Damage'|'Support'>;
 onSignInExisting?:()=>void;
};

export function ClassSelectScreen({language:languageProp,onLanguage,themeId,onTheme,reduceMotion=false,onReduceMotionChange,settingsBusy=false,onSelect,onCancel,cancelLabel,lockedRoles=[],onSignInExisting}:Props){
 const gameLanguage=useGameLanguage(),language=languageProp??gameLanguage;
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions();
 const compact=width<360||fontScale>1.25;
 const scroll=useRef<ScrollViewInstance>(null),submitting=useRef(false);
 const [step,setStep]=useState<Step>(onCancel?'class':'welcome');
 const [index,setIndex]=useState(()=>Math.max(0,CLASSES.findIndex(item=>!lockedRoles.includes(item.role))));
 const [name,setName]=useState('');
 const [nameTouched,setNameTouched]=useState(false);
 const [nameFocused,setNameFocused]=useState(false);
 const [section,setSection]=useState<ClassSection>('Overview');
 const [selectedSkill,setSelectedSkill]=useState(0);
 const [selectedBuild,setSelectedBuild]=useState(0);
 const [allSkills,setAllSkills]=useState(false);
 const [confirming,setConfirming]=useState(false);
 const [saving,setSaving]=useState(false);
 const [saveError,setSaveError]=useState('');
 const [audio]=useAudioPreferences();
 const [hapticsOn,setHapticsOn]=useHapticsPreference();
 const [motionPending,setMotionPending]=useState<boolean|null>(null);
 const motionSaving=useRef(false);
 const [motionError,setMotionError]=useState(false);
 const motionValue=motionPending??reduceMotion;
 const saveMotion=async()=>{
  if(!onReduceMotionChange||motionSaving.current||settingsBusy||saving)return;
  motionSaving.current=true;setMotionError(false);setMotionPending(!reduceMotion);
  try{if(!await onReduceMotionChange(!reduceMotion))setMotionError(true);}
  catch{setMotionError(true);}
  finally{motionSaving.current=false;setMotionPending(null);}
 };
 const preferenceToggle=(key:string,label:string,checked:boolean,onPress:()=>void,disabled=false)=><Pressable
  testID={'creation-preference-'+key} accessibilityRole="switch" accessibilityLabel={recentScreenText(language,label)}
  accessibilityState={{checked,disabled}} disabled={disabled} onPress={onPress}
  style={({pressed})=>[s.preferenceToggle,disabled&&s.disabled,pressed&&s.pressed]}>
   <View style={[s.preferenceCard,compact&&s.preferenceCardCompact,checked&&s.preferenceToggleOn]}>
    <Text style={s.preferenceLabel}>{recentScreenText(language,label)}</Text>
    <View accessible={false} style={[s.preferenceTrack,checked&&s.preferenceTrackOn]}><View style={[s.preferenceThumb,checked&&s.preferenceThumbOn]}/></View>
   </View>
 </Pressable>;
 const selected=CLASSES[index]??CLASSES[0];
 const selectedLocked=lockedRoles.includes(selected.role);
 const candidate=useMemo(()=>skillsV2PreviewFor(selected.id),[selected.id]);
 useEffect(()=>{if(selectedLocked){const next=CLASSES.findIndex(item=>!lockedRoles.includes(item.role));if(next>=0)setIndex(next);}},[selectedLocked,lockedRoles.join('|')]);
 const details=useMemo(()=>classSelectionDetails(selected.id),[selected.id]);
 const activeThemeId=themeId??C.id;
 const activeTheme=UI_THEMES[activeThemeId];
 const safeName=normalizeCharacterName(name),nameError=characterNameError(name);
 const stepIndex=CREATION_STEPS.indexOf(step as Exclude<Step,'welcome'>);
 const roleColors={Tank:C.info,Damage:C.warning,Support:C.special};
 const roleColor=roleColors[selected.role];
 const roleClasses=CLASSES.filter(c=>c.role===selected.role);
 const classColumns=roleClasses.length<=2?2:roleClasses.length===3?3:(width<400||fontScale>1.3)?2:4;
 const classWidth=Math.floor((Math.min(width,520)-32-26-(classColumns-1)*8)/classColumns);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false})},[step]);
 const goNext=()=>{
  if(submitting.current||motionSaving.current)return;
  if(step==='class'&&selectedLocked)return;
  if(step==='identity'&&nameError){setNameTouched(true);return;}
  Keyboard.dismiss();setNameFocused(false);setSaveError('');
  if(step==='welcome')setStep('class');
  else if(step==='class')setStep('identity');
  else if(step==='identity')setStep('review');
  // The review step is the confirmation; no second dialog.
  else void finish();
 };
 const goBack=()=>{
  if(submitting.current||motionSaving.current)return;
  Keyboard.dismiss();setSaveError('');setNameFocused(false);
  if(step==='review')setStep('identity');
  else if(step==='identity')setStep('class');
  else if(step==='class'&&!onCancel)setStep('welcome');
  else onCancel?.();
 };
 async function finish(){
  if(submitting.current||motionSaving.current)return;
  const error=characterNameError(name);
  if(selectedLocked){setConfirming(false);setStep('class');return;}
  if(error){setConfirming(false);setNameTouched(true);setSaveError(contentText(language,error));setStep('identity');return;}
  submitting.current=true;setSaving(true);setSaveError('');setConfirming(false);Keyboard.dismiss();
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  try{await onSelect(selected.id,normalizeCharacterName(name),LEGACY_BODY);}
  catch{setSaveError(ct(language,'Your character could not be saved. Your choices are still here; please try again.'));}
  finally{submitting.current=false;setSaving(false);}
 }
 const chooseRole=(role:'Tank'|'Damage'|'Support')=>{
  if(submitting.current||saving||lockedRoles.includes(role))return;
  const nextIndex=CLASSES.findIndex(item=>item.role===role);
  if(nextIndex>=0){setIndex(nextIndex);setSection('Overview');setSelectedSkill(0);setSelectedBuild(0);setAllSkills(false);}
 };
 const selectClass=(nextIndex:number)=>{
  if(submitting.current||!CLASSES[nextIndex]||lockedRoles.includes(CLASSES[nextIndex].role))return;
  setIndex(nextIndex);setSection('Overview');setSelectedSkill(0);setSelectedBuild(0);setAllSkills(false);
 };
 const stepName=step==='class'?t(language,'onboarding.stepClass'):step==='identity'?t(language,'onboarding.stepIdentity'):t(language,'onboarding.stepReview');
 const currentSkill=candidate.skills[selectedSkill]??candidate.skills[0];
 const currentBuild=candidate.specializations[selectedBuild]??candidate.specializations[0];
 return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS==='ios'?'padding':'height'}>
  <View style={s.header}>
   <View style={s.brandRow}>
    <Image accessible accessibilityLabel="Veldryn" source={startupWordmark} resizeMode="contain" style={s.wordmark}/>
    {!!onLanguage&&<CreationLanguagePicker language={language} onChange={onLanguage} disabled={saving||motionPending!==null}/>}
   </View>
   {step!=='welcome'&&<View accessible accessibilityRole="progressbar" accessibilityLabel={ct(language,'Character creation')} accessibilityValue={{min:1,max:3,now:stepIndex+1,text:stepName}} style={s.progress}>
    <View style={s.progressSegments}>{CREATION_STEPS.map((item,i)=><View key={item} style={[s.progressSegment,i<stepIndex&&s.progressSegmentDone,i===stepIndex&&s.progressSegmentActive]}/>)}</View>
    <View style={s.progressCaption}><Text style={s.progressText}>{stepName}</Text><Text style={s.progressText}>{stepIndex+1} / 3</Text></View>
   </View>}
  </View>
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View pointerEvents={saving?'none':'auto'} style={s.section}>
    {step==='welcome'&&<>
     <Text style={s.eyebrow}>{labelCaseV2(ct(language,'CREATE A CHARACTER'),language)}</Text>
     <Text accessibilityRole="header" style={s.heading}>{ct(language,'Your adventure begins here.')}</Text>
     <Text style={s.description}>{ct(language,'Choose your class, name your character, and begin your journey through Asterfall.')}</Text>
     <View style={s.welcomeStage}>
      <View pointerEvents="none" style={s.stageRule}/>
      <View style={s.welcomeEmblems}>
       <Image accessible={false} source={classEmblemArtwork.DAWNKEEPER} resizeMode="contain" style={[s.welcomeSideArt,compact&&s.welcomeSideCompact]}/>
       <Image accessible={false} source={classEmblemArtwork.IRONWARDEN} resizeMode="contain" style={s.welcomeCenterArt}/>
       <Image accessible={false} source={classEmblemArtwork.WAYFINDER} resizeMode="contain" style={[s.welcomeSideArt,compact&&s.welcomeSideCompact]}/>
      </View>
      <Text style={s.stageTitle}>{ct(language,'Enter Asterfall')}</Text>
     </View>
     <View style={s.welcomeCard}><View style={s.welcomeSymbol}><Text style={s.welcomeSymbolText}>✦</Text></View><View style={s.flex}>
      <Text style={s.welcomeCardTitle}>{t(language,'onboarding.chooseCalling')}</Text>
      <Text style={s.welcomeCardCopy}>{ct(language,'Nine unique classes with different combat styles.')}</Text>
     </View></View>
     <View style={s.welcomeCard}><View style={s.welcomeSymbol}><Text style={s.welcomeSymbolText}>✧</Text></View><View style={s.flex}>
      <Text style={s.welcomeCardTitle}>{t(language,'onboarding.characterName')}</Text>
      <Text style={s.welcomeCardCopy}>{ct(language,'Create a name and choose your interface theme.')}</Text>
     </View></View>
     {!!onSignInExisting&&<Pressable accessibilityRole="button" disabled={saving} onPress={onSignInExisting} style={({pressed})=>[s.signIn,pressed&&s.pressed]}>
      <Text style={s.signInText}>{ct(language,'Already played VELDRYN? Sign in to your existing account')}</Text>
     </Pressable>}
    </>}
    {step==='class'&&<>
     <Text style={s.eyebrow}>{labelCaseV2(ct(language,'CREATE A CHARACTER'),language)}</Text>
     <Text accessibilityRole="header" style={s.heading}>{t(language,'onboarding.chooseCalling')}</Text>
     <Text style={s.description}>{creationText(language,'Choose the playstyle that suits you.')}</Text>
     {/* ── Role tabs ── */}
     <View style={s.roleTabs}>{CLASS_ROLES.map(role=>{const locked=lockedRoles.includes(role),active=selected.role===role;return <Pressable key={role} accessibilityRole="tab" accessibilityState={{selected:active,disabled:locked||saving}} disabled={locked||saving} onPress={()=>chooseRole(role)} style={[s.roleTab,active&&s.roleTabActive,locked&&s.classCardLocked]}>
      <Text style={[s.roleTabText,{color:locked?C.muted:roleColors[role]}]}>{ROLE_GLYPH[role]} {ct(language,role)}</Text>
      {locked&&<Text style={s.classLockLabel}>{ct(language,'Role already filled')}</Text>}
     </Pressable>;})}
     </View>
     {/* ── Hero card ── */}
     <View style={[s.hero,{borderColor:roleColor}]}>
      <Image accessible={false} source={classStageArt} resizeMode="cover" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:.18}]}/>
      <Image accessible={false} source={classEmblemArtwork[selected.id]} resizeMode="contain" style={s.cinematicHeroArt}/>
      <Text style={[s.roleTag,{color:roleColor,textAlign:'center'}]}>{ROLE_GLYPH[selected.role]} {ct(language,selected.role)}</Text>
      <Text style={[s.heroTitle,{textAlign:'center'}]} numberOfLines={2}>{selected.name}</Text>
      <Text style={[s.heroDescription,{textAlign:'center'}]}>{creationText(language,selected.description)}</Text>
      <Text style={s.useHint}>{creationText(language,BEST_USE[selected.id])}</Text>
     </View>
     {/* ── Filtered class grid ── */}
     <Text style={s.label}>{recentScreenText(language,'Available classes')} · {roleClasses.length}</Text>
     <View style={s.classGrid}>{CLASSES.map((item,i)=>{
      if(item.role!==selected.role)return null;
      const locked=lockedRoles.includes(item.role);
      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={locked?item.name+' · '+ct(language,'Role already filled'):ct(language,'Select {name}',{name:item.name})} accessibilityState={{selected:!locked&&item.id===selected.id,disabled:saving||locked}} disabled={saving||locked} onPress={()=>selectClass(i)} style={({pressed})=>[s.classCard,{width:classWidth},!locked&&item.id===selected.id&&s.classCardSelected,locked&&s.classCardLocked,pressed&&!locked&&s.pressed]}>
       {!locked&&item.id===selected.id&&<Text style={s.classSelectedMark}>✓</Text>}
       <Image accessible={false} source={classEmblemIconArtwork[item.id]} style={[s.classIcon,locked&&s.classIconLocked]} resizeMode="contain"/>
       <Text style={[s.className,locked&&s.classTextLocked]} adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={2}>{item.name}</Text>
       <Text style={[s.classRole,{color:roleColors[item.role]},locked&&s.classTextLocked]}>{ct(language,item.role)}</Text>
       {locked&&<Text style={s.classLockLabel}>{ct(language,'Role already filled')}</Text>}
      </Pressable>;
     })}</View>
     {/* ── Section tabs ── */}
     <View style={s.sectionTabs}>{CLASS_SECTIONS.map(tab=><Pressable key={tab} accessibilityRole="tab" accessibilityState={{selected:section===tab}} onPress={()=>setSection(tab)} style={[s.sectionTab,section===tab&&s.sectionTabActive]}>
      <Text style={[s.sectionTabText,section===tab&&{color:C.accentSoft}]}>{creationText(language,tab)}</Text>
     </Pressable>)}</View>
     {/* ── Section content ── */}
     {section==='Overview'&&<View style={s.detailsPanel}>
      <Text style={s.traits}>{creationText(language,CLASS_COMBAT_TRAITS[selected.id])}</Text>
      <View style={[s.soloPartyRow,fontScale>1.3&&{flexDirection:'column'}]}>
       <View style={s.flex}><Text style={s.abilityName}>{creationText(language,'Solo')}</Text><Text style={s.abilityDescription}>{creationText(language,ROLE_SOLO[selected.role])}</Text></View>
       <View style={s.flex}><Text style={s.abilityName}>{creationText(language,'In a party')}</Text><Text style={s.abilityDescription}>{creationText(language,ROLE_PARTY[selected.role])}</Text></View>
      </View>
      <Text style={s.label}>{creationText(language,'Role strengths')}</Text>
      <View style={s.ratingRow}>{(['Tank','Damage','Support'] as const).map(role=>{
       const rating=selected.roleRatings[role.toLowerCase() as 'tank'|'damage'|'support'];
       return <View key={role} style={s.ratingItem}>
        <Text style={s.ratingLabel}>{ct(language,role)}</Text>
        <View accessibilityLabel={ct(language,'{role} {value} out of 5',{role:ct(language,role),value:rating})} style={s.ratingBars}>{[1,2,3,4,5].map(n=><View key={n} style={[s.ratingBar,n<=rating&&{backgroundColor:roleColors[role]}]}/>)}</View>
       </View>;
      })}</View>
      <Text style={s.abilityDescription}>{creationText(language,CLASS_PLAYSTYLE[selected.id])}</Text>
     </View>}
     {section==='Abilities'&&<><View style={s.skillGrid}>{candidate.skills.slice(0,allSkills?candidate.skills.length:3).map((ability,i)=>
      <Pressable key={ability.name} accessibilityRole="button" accessibilityState={{selected:i===selectedSkill}} onPress={()=>setSelectedSkill(i)} style={[s.skillCard,{width:fontScale>1.3?'48%':'31.5%' as any},i===selectedSkill&&s.classCardSelected]}>
       <SkillIconV2 classId={selected.id} name={ability.name} size={42}/>
       <Text style={s.className} numberOfLines={2}>{contentText(language,ability.name)}</Text>
      </Pressable>)}
     </View>
     <View style={s.detailsPanel}>
      <Text style={s.abilityName}>{contentText(language,currentSkill.name)}</Text>
      <Text style={s.abilityDescription}>{contentText(language,currentSkill.description)}</Text>
      <Text style={s.detailHint}>{currentSkill.cooldownSeconds}s {creationText(language,'base cooldown')}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:allSkills}} onPress={()=>{if(allSkills&&selectedSkill>=3)setSelectedSkill(0);setAllSkills(v=>!v);}} style={({pressed})=>[s.expandToggle,pressed&&s.pressed]}>
      <Text style={s.expandToggleText}>{allSkills?creationText(language,'Show fewer abilities'):creationText(language,'Explore all {count} abilities',{count:candidate.skills.length})}</Text>
     </Pressable>
     </>}
     {section==='Builds'&&<><View style={s.roleTabs}>{candidate.specializations.map((build,i)=>
      <Pressable key={build.name} accessibilityRole="tab" accessibilityState={{selected:i===selectedBuild}} onPress={()=>setSelectedBuild(i)} style={[s.roleTab,i===selectedBuild&&s.roleTabActive]}>
       <Text style={s.roleTabText}>{contentText(language,build.name)}</Text>
      </Pressable>)}
     </View>
     <View style={s.detailsPanel}>
      <View style={s.v2AbilityRow}>
       <SkillIconV2 classId={selected.id} name={currentBuild.capstone} capstone size={42}/>
       <View style={s.flex}>
        <Text style={s.abilityName}>{contentText(language,currentBuild.name)}</Text>
        <Text style={s.abilityDescription}>{contentText(language,currentBuild.theme)}</Text>
        <Text style={s.detailHint}>{levelLabel(language,50)} {creationText(language,'capstone')} · {contentText(language,currentBuild.capstone)}</Text>
       </View>
      </View>
      <Text style={s.detailHint}>{creationText(language,'Explore later through progression. No build is locked in here.')}</Text>
     </View>
     </>}
     <Text style={s.note}>{ct(language,'Your class cannot be changed after creating this character.')}</Text>
    </>}
    {step==='identity'&&<>
     <Text style={s.eyebrow}>{labelCaseV2(ct(language,'CREATE A CHARACTER'),language)}</Text>
     <Text accessibilityRole="header" style={s.heading}>{ct(language,'Name your adventurer')}</Text>
     <Text style={s.description}>{onTheme?ct(language,'Choose your character name and interface theme.'):ct(language,'Choose your character name.')}</Text>
     <View style={s.identityStage}>
      <Image accessible={false} source={classEmblemArtwork[selected.id]} resizeMode="contain" style={s.identityArt}/>
      <View style={s.flex}>
       <Text style={s.identityClass}>{selected.name}</Text>
       <Text style={[s.identityRole,{color:roleColor}]}>{ct(language,selected.role)}</Text>
      </View>
     </View>
     <View style={s.nameBlock}>
      <Text style={s.label}>{t(language,'onboarding.characterName')}</Text>
      <View style={[s.nameField,nameFocused&&s.nameFieldFocused,nameTouched&&!!nameError&&s.nameFieldError]}>
       <TextInput accessibilityLabel={t(language,'onboarding.characterName')} testID="creation-name" value={name} editable={!saving} maxLength={20} autoCapitalize="words" autoCorrect={false} returnKeyType="done" onChangeText={value=>{setName(value);setNameTouched(true);setSaveError('')}} onFocus={()=>setNameFocused(true)} onBlur={()=>setNameFocused(false)} onSubmitEditing={goNext} style={s.nameInput} underlineColorAndroid="transparent" placeholder={creationText(language,'Enter character name')} placeholderTextColor={C.muted}/>
      </View>
      <View style={s.inputMeta}><Text accessibilityLiveRegion="polite" style={[s.nameHint,nameTouched&&!!nameError&&s.invalidName]}>{nameTouched?(nameError?creationText(language,nameError):ct(language,'Valid name')):ct(language,'2–20 characters · Name required')}</Text><Text style={s.counter}>{name.length}/20</Text></View>
     </View>
     {!!onTheme&&<View style={s.themeBlock}>
      <Text style={s.label}>{labelCaseV2(ct(language,'INTERFACE THEME'),language)}</Text>
      <View style={s.themeGrid}>{THEME_IDS.map(id=>{
       const theme=UI_THEMES[id],isSelected=id===activeThemeId;
       return <Pressable key={id} accessibilityRole="button" accessibilityLabel={creationText(language,'{name} interface theme',{name:contentText(language,theme.name)})} accessibilityState={{selected:isSelected,disabled:saving||motionPending!==null}} disabled={saving||motionPending!==null} onPress={()=>void onTheme?.(id)} style={({pressed})=>[s.themeCard,isSelected&&s.themeSelected,pressed&&s.pressed]}>
        <View style={[s.themePreview,{backgroundColor:theme.bg,borderColor:theme.line}]}>
         <View style={[s.themePreviewPanel,{backgroundColor:theme.panelRaised}]}/>
         <View style={[s.themePreviewAccent,{backgroundColor:theme.accent}]}/>
        </View>
        <Text style={s.themeName} adjustsFontSizeToFit minimumFontScale={0.75} numberOfLines={1}>{contentText(language,theme.name)}{isSelected?' ✓':''}</Text>
       </Pressable>;
      })}</View>
     </View>}
     {!!onReduceMotionChange&&<View style={s.preferenceBlock}>
      <View style={s.preferenceRow}>
       {preferenceToggle('music','Music',audio.music>0,()=>toggleAudioMute('music'),saving)}
       {preferenceToggle('effects','Sound effects',audio.effects>0,()=>toggleAudioMute('effects'),saving)}
      </View>
      <View style={s.preferenceRow}>
       {preferenceToggle('reduce-motion','Reduced motion',motionValue,()=>void saveMotion(),saving||settingsBusy||motionPending!==null)}
       {preferenceToggle('haptics','Haptic feedback',hapticsOn,()=>setHapticsOn(!hapticsOn),saving)}
      </View>
      {motionError&&<Text accessibilityRole="alert" style={s.invalidName}>{recentScreenText(language,'Settings save was not confirmed. Please try again.')}</Text>}
     </View>}
     <Text style={s.note}>{ct(language,'You can change this anytime in Settings.')}</Text>
    </>}
    {step==='review'&&<>
     <Text style={s.eyebrow}>{labelCaseV2(ct(language,'CREATE A CHARACTER'),language)}</Text>
     <Text accessibilityRole="header" style={s.heading}>{t(language,'onboarding.ready')}</Text>
     <Text style={s.description}>{ct(language,'Review your choices before entering Asterfall.')}</Text>
     <View style={s.reviewHero}>
      <View pointerEvents="none" style={s.stageRule}/>
      <Image accessible={false} source={classEmblemArtwork[selected.id]} resizeMode="contain" style={s.reviewArt}/>
      <Text style={s.reviewName}>{safeName}</Text>
      <Text style={s.reviewClass}>{selected.name} · <Text style={{color:roleColor}}>{ct(language,selected.role)}</Text></Text>
      <Text style={s.reviewLevel}>{ct(language,'Lv. {level}',{level:1})}</Text>
     </View>
     <View style={s.summary}>
      <View style={s.summaryRow}><Text style={s.summaryLabel}>{t(language,'onboarding.characterName')}</Text><Text style={s.summaryValue}>{safeName}</Text></View>
      <View style={s.summaryRow}><Text style={s.summaryLabel}>{t(language,'onboarding.stepClass')}</Text><Text style={s.summaryValue}>{selected.name}</Text></View>
      <View style={[s.summaryRow,!onTheme&&s.summaryLast]}><Text style={s.summaryLabel}>{labelCaseV2(ct(language,'ROLE'),language)}</Text><Text style={[s.summaryValue,{color:roleColor}]}>{ct(language,selected.role)}</Text></View>
      {!!onTheme&&<View style={[s.summaryRow,s.summaryLast]}><Text style={s.summaryLabel}>{labelCaseV2(ct(language,'INTERFACE THEME'),language)}</Text><Text style={s.summaryValue}>{contentText(language,activeTheme.name)}</Text></View>}
     </View>
     <View style={s.reviewNote}><Text style={s.reviewNoteText}>{ct(language,'Your class cannot be changed after creating this character.')}</Text></View>
     <View style={s.firstStep}><Text style={s.firstStepTitle}>{recentScreenText(language,'What happens next')}</Text><Text style={s.firstStepDescription}>{ct(language,'A small first hunt. We will explain each new screen when you need it.')}</Text></View>
    </>}
   </View>
  </ScrollView>
  <View style={s.footer}>
   {!!saveError&&<View accessibilityRole="alert" style={s.saveErrorCard}><Text style={s.errorLabel}>{labelCaseV2(ct(language,'CHARACTER SAVE FAILED'),language)}</Text><Text style={s.errorText}>{saveError}</Text></View>}
   <View style={s.actions}>
    {(step!=='welcome'||!!onCancel)&&<Pressable accessibilityRole="button" disabled={saving||motionPending!==null} onPress={goBack} style={({pressed})=>[s.secondaryAction,pressed&&s.pressed]}>
     <Text style={s.secondaryText}>{step==='class'&&onCancel?cancelLabel??t(language,'common.back'):t(language,'common.back')}</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" testID={'creation-next-'+step} disabled={saving||motionPending!==null||(step==='class'&&selectedLocked)||(step==='identity'&&!!nameError)} onPress={goNext} style={({pressed})=>[s.primaryAction,(saving||motionPending!==null||(step==='class'&&selectedLocked)||(step==='identity'&&!!nameError))&&s.disabled,pressed&&s.pressed]}>
     <Text style={s.primaryText}>{saving?ct(language,'Saving character…'):step==='welcome'?labelCaseV2(ct(language,'CREATE A CHARACTER'),language):step==='class'?t(language,'onboarding.chooseIdentity'):step==='identity'?t(language,'onboarding.reviewCharacter'):ct(language,'Enter Asterfall')}</Text>
    </Pressable>
   </View>
  </View>
  <ConfirmModal visible={confirming} reduceMotion={motionValue} title={ct(language,'Create {name}?',{name:safeName})} message={ct(language,'{name} will enter Asterfall as a {className}. Choosing a different class later requires deleting or resetting this character.',{name:safeName,className:selected.name}).replace(/ as a (?=[AEIOU])/,' as an ')} confirmLabel={ct(language,'Enter Asterfall')} onConfirm={finish} onCancel={()=>setConfirming(false)}/>
 </KeyboardAvoidingView>;
}

function makeStyles(C:ThemeColors){
 return StyleSheet.create({
 screen:{flex:1,backgroundColor:C.bg},
 header:{backgroundColor:C.panel,borderBottomWidth:1,borderBottomColor:C.line,paddingHorizontal:16,paddingTop:4,paddingBottom:10},
 brandRow:{width:'100%',maxWidth:488,alignSelf:'center',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 wordmark:{width:146,height:48,flexShrink:1},
 progress:{width:'100%',maxWidth:488,alignSelf:'center',gap:5},
 progressSegments:{flexDirection:'row',gap:5},
 progressSegment:{flex:1,height:3,borderRadius:2,backgroundColor:C.lineStrong},
 progressSegmentDone:{backgroundColor:C.accent,opacity:0.65},
 progressSegmentActive:{backgroundColor:C.selectionLine},
 progressCaption:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 progressText:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'800'},
 scroll:{flex:1},root:{width:'100%',maxWidth:520,alignSelf:'center',paddingHorizontal:16,paddingTop:16,paddingBottom:24},
 section:{gap:10,padding:12,borderWidth:1,borderRadius:10,borderColor:C.id==='obsidian'?'#41434B':C.lineStrong,backgroundColor:C.id==='obsidian'?'#24262D':C.panelRaised},
 eyebrow:{fontSize:11,lineHeight:15,fontWeight:'900',color:C.accent},
 heading:{fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:27,lineHeight:34,color:C.accentSoft,fontWeight:'600'},
 description:{fontSize:13,lineHeight:19,color:C.muted,marginBottom:2},
 flex:{flex:1,minWidth:0},
 welcomeStage:{backgroundColor:C.stage,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,minHeight:188,alignItems:'center',justifyContent:'center',overflow:'hidden',padding:10,gap:6},
 stageRule:{position:'absolute',top:0,width:72,height:2,backgroundColor:C.accent,opacity:0.75},
 welcomeEmblems:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:0,minHeight:129},
 welcomeSideArt:{width:76,height:91,opacity:0.85,marginHorizontal:-4},
 welcomeSideCompact:{width:58,marginHorizontal:-2},
 welcomeCenterArt:{width:130,height:130,zIndex:1},
 stageTitle:{fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:21,color:C.accentSoft,fontWeight:'700'},
 welcomeCard:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:10,padding:10,minHeight:60},
 welcomeSymbol:{width:34,height:34,borderRadius:6,backgroundColor:C.panelRaised,alignItems:'center',justifyContent:'center'},
 welcomeSymbolText:{fontSize:24,color:C.accentSoft},
 welcomeCardTitle:{fontSize:14,lineHeight:19,color:C.text,fontWeight:'800'},
 welcomeCardCopy:{fontSize:12,lineHeight:18,color:C.muted},
 signIn:{minHeight:44,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel2,paddingHorizontal:12,paddingVertical:11,alignItems:'center',justifyContent:'center',marginTop:6},
 signInText:{fontSize:12,lineHeight:18,fontWeight:'700',color:C.accentSoft,textAlign:'center'},
 // Role tabs
 roleTabs:{flexDirection:'row',gap:6},
 roleTab:{flex:1,minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.line,borderRadius:6,padding:5,gap:2},
 roleTabActive:{borderColor:C.selectionLine,backgroundColor:C.selection},
 roleTabText:{fontSize:12,fontWeight:'800',color:C.text,textAlign:'center'},
 // Hero card
 cinematicHeroArt:{width:176,height:176,alignSelf:'center'},
 hero:{overflow:'hidden',backgroundColor:C.panel,borderWidth:1,borderRadius:12,padding:12,gap:6,alignItems:'center'},
 heroTitle:{fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:22,lineHeight:27,color:C.accentSoft,fontWeight:'600',marginTop:3,marginBottom:3},
 heroDescription:{fontSize:12,lineHeight:17,color:C.text},
 roleTag:{fontSize:11,lineHeight:16,fontWeight:'900'},
 useHint:{fontSize:12,lineHeight:17,color:C.accent,textAlign:'center'},
 // Class grid
 classGrid:{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'flex-start'},
 classCard:{minHeight:92,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',paddingHorizontal:5,paddingVertical:7,gap:2,position:'relative'},
 classCardSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 classCardLocked:{backgroundColor:C.panel2,borderColor:C.line},
 classIconLocked:{opacity:0.35},
 classTextLocked:{color:C.muted},
 classLockLabel:{fontSize:11,lineHeight:12,fontWeight:'800',textAlign:'center',color:C.muted},
 classSelectedMark:{position:'absolute',right:6,top:3,fontSize:11,fontWeight:'900',color:C.accentSoft},
 classIcon:{width:48,height:48},
 className:{fontSize:11,lineHeight:14,fontWeight:'800',color:C.text,textAlign:'center'},
 classRole:{fontSize:11,lineHeight:14,fontWeight:'700',color:C.muted,textAlign:'center'},
 label:{fontSize:11,lineHeight:16,color:C.muted,fontWeight:'900'},
 // Section tabs (underline style)
 sectionTabs:{flexDirection:'row',borderBottomWidth:1,borderBottomColor:C.line,gap:4},
 sectionTab:{flex:1,minHeight:44,justifyContent:'center',alignItems:'center',borderBottomWidth:2,borderBottomColor:'transparent'},
 sectionTabActive:{borderBottomColor:C.selectionLine,backgroundColor:C.selection},
 sectionTabText:{fontSize:12,fontWeight:'800',color:C.muted,textAlign:'center'},
 // Section content
 detailsPanel:{borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2,padding:12,gap:10},
 soloPartyRow:{flexDirection:'row',gap:12},
 ratingRow:{flexDirection:'row',gap:11},
 ratingItem:{flex:1,gap:6},
 ratingLabel:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'800'},
 ratingBars:{flexDirection:'row',gap:3},
 ratingBar:{height:5,flex:1,borderRadius:3,backgroundColor:C.lineStrong},
 traits:{fontSize:12,lineHeight:18,color:C.accentSoft,fontWeight:'800'},
 abilityName:{fontSize:12,lineHeight:18,color:C.text,fontWeight:'800'},
 abilityDescription:{fontSize:11,lineHeight:17,color:C.muted},
 detailHint:{fontSize:11,lineHeight:16,color:C.muted,fontStyle:'italic'},
 // Skill grid
 skillGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},
 skillCard:{minHeight:75,alignItems:'center',justifyContent:'center',padding:6,gap:4,borderColor:C.line,borderWidth:1,borderRadius:6,backgroundColor:C.panel},
 // Ability rows (builds)
 v2AbilityRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:58,padding:9,borderWidth:1,borderColor:C.line,borderRadius:9,backgroundColor:C.panel},
 // Expand toggle
 expandToggle:{minHeight:44,justifyContent:'center',alignItems:'center'},
 expandToggleText:{color:C.selectionLine,fontWeight:'700',fontSize:13},
 note:{fontSize:11,lineHeight:17,color:C.muted,textAlign:'center'},
 // Identity step
 identityStage:{minHeight:106,flexDirection:'row',alignItems:'center',gap:12,padding:10,backgroundColor:C.stage,borderWidth:1,borderColor:C.lineStrong,borderRadius:12},
 identityArt:{width:82,height:82,flexShrink:0},
 identityClass:{fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:20,lineHeight:25,color:C.accentSoft,fontWeight:'700'},
 identityRole:{fontSize:12,lineHeight:18,fontWeight:'800'},
 nameBlock:{gap:6,marginTop:5},
 nameField:{borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.inputBg,paddingHorizontal:14,paddingVertical:10},
 nameFieldFocused:{borderColor:C.selectionLine},
 nameFieldError:{borderColor:C.bad},
 nameInput:{minHeight:28,fontSize:16,color:C.text,padding:0,fontWeight:'600',includeFontPadding:false},
 inputMeta:{flexDirection:'row',justifyContent:'space-between',gap:6},
 nameHint:{fontSize:11,lineHeight:17,color:C.muted,flexShrink:1},
 invalidName:{color:C.bad},
 counter:{fontSize:11,lineHeight:17,color:C.muted},
 themeBlock:{gap:9,marginTop:9},
 preferenceBlock:{gap:0,marginTop:1},
 preferenceRow:{flexDirection:'row',gap:6,alignItems:'stretch'},
 // The entire 48dp Pressable remains tappable, including the 4dp margins.
 // Adjacent rows never overlap and the visible card can be just 40dp tall.
 preferenceToggle:{flex:1,minWidth:0,minHeight:48,paddingVertical:4,justifyContent:'center'},
 preferenceCard:{flexGrow:1,minHeight:40,paddingHorizontal:7,paddingVertical:4,gap:5,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 preferenceCardCompact:{flexDirection:'column',alignItems:'center',justifyContent:'center'},
 preferenceToggleOn:{borderColor:C.selectionLine,backgroundColor:C.selection},
 preferenceLabel:{fontSize:12,lineHeight:17,color:C.text,fontWeight:'700',flexShrink:1,textAlign:'center'},
 preferenceTrack:{width:28,height:16,borderRadius:8,padding:2,flexShrink:0,backgroundColor:C.panel2,borderWidth:1,borderColor:C.lineStrong,justifyContent:'center',alignItems:'flex-start'},
 preferenceTrackOn:{backgroundColor:C.selectionLine,borderColor:C.selectionLine,alignItems:'flex-end'},
 preferenceThumb:{width:10,height:10,borderRadius:5,backgroundColor:C.muted},
 preferenceThumbOn:{backgroundColor:C.dark?C.bg:C.primaryButtonText},
 themeGrid:{flexDirection:'row',gap:8},
 themeCard:{flex:1,minWidth:0,padding:7,gap:6,borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel},
 themeSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},
 themePreview:{height:37,borderRadius:5,borderWidth:1,padding:6,justifyContent:'flex-end',flexDirection:'row',alignItems:'flex-end',gap:4},
 themePreviewPanel:{height:12,flex:1,borderRadius:2},
 themePreviewAccent:{height:6,flex:1,borderRadius:2},
 themeName:{fontSize:11,lineHeight:16,color:C.text,fontWeight:'800'},
 // Review step
 reviewHero:{backgroundColor:C.stage,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,minHeight:194,padding:12,alignItems:'center',justifyContent:'center',overflow:'hidden',gap:4},
 reviewArt:{width:112,height:112},
 reviewName:{fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:25,lineHeight:31,color:C.accentSoft,fontWeight:'700',textAlign:'center'},
 reviewClass:{fontSize:13,lineHeight:19,color:C.text,textAlign:'center'},
 reviewLevel:{fontSize:11,lineHeight:15,color:C.accent,fontWeight:'900'},
 summary:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:11,paddingHorizontal:12},
 summaryRow:{flexDirection:'row',gap:10,alignItems:'center',justifyContent:'space-between',paddingVertical:10,borderBottomWidth:1,borderBottomColor:C.line},
 summaryLast:{borderBottomWidth:0},
 summaryLabel:{fontSize:12,lineHeight:18,color:C.muted,flexShrink:1},
 summaryValue:{fontSize:12,lineHeight:18,color:C.text,fontWeight:'800',textAlign:'right',flexShrink:1},
 reviewNote:{borderWidth:1,borderColor:C.warning,borderRadius:10,backgroundColor:C.warningSurface,padding:11},
 reviewNoteText:{fontSize:11,lineHeight:17,color:C.warning},
 firstStep:{borderWidth:1,borderColor:C.line,borderRadius:10,backgroundColor:C.panel2,padding:12,gap:4},
 firstStepTitle:{fontSize:11,lineHeight:16,fontWeight:'900',color:C.accent},
 firstStepDescription:{fontSize:12,lineHeight:18,color:C.text},
 // Footer
 footer:{backgroundColor:C.panel,borderTopColor:C.line,borderTopWidth:1,paddingHorizontal:16,paddingTop:10,paddingBottom:12,gap:8},
 actions:{width:'100%',maxWidth:488,alignSelf:'center',flexDirection:'row',gap:9},
 secondaryAction:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.secondaryButtonBorder,borderRadius:10,backgroundColor:C.secondaryButton,paddingHorizontal:10},
 secondaryText:{fontSize:13,lineHeight:18,fontWeight:'800',color:C.secondaryButtonText,textAlign:'center'},
 primaryAction:{flex:2,minHeight:48,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:C.primaryButtonBorder,borderRadius:10,backgroundColor:C.primaryButton,paddingHorizontal:10},
 primaryText:{fontSize:13,lineHeight:19,fontWeight:'900',color:C.primaryButtonText,textAlign:'center'},
 disabled:{opacity:0.4},
 pressed:{opacity:0.75},
 saveErrorCard:{width:'100%',maxWidth:488,alignSelf:'center',borderWidth:1,borderColor:C.bad,borderRadius:10,backgroundColor:C.badSurface,padding:10,gap:4},
 errorLabel:{fontSize:11,lineHeight:15,color:C.bad,fontWeight:'900'},
 errorText:{fontSize:12,lineHeight:18,color:C.bad},
 });
}
