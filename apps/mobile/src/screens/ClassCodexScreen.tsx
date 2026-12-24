import {Fragment,useMemo,useState,type ReactNode} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {ScreenTitleV2} from '../components/GameUiV2';
import {SkillIconV2} from '../components/SkillIconV2';
import {StatIcon,type StatIconKind} from '../components/StatIcon';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {CLASSES,type ClassDef} from '../content/classes';
import {CODEX_SET_LABEL,codexBuilds,codexClassSkills,codexEquipment,codexHuntSpeedPercent} from '../content/class-codex-guide';
import {SKILL_UNLOCK_LEVELS_V2,skillsV2PreviewFor} from '../content/skills-v2-preview';
import {CLASS_COMBAT_TRAITS,CLASS_PLAYSTYLE,classSelectionDetails} from '../core/class-selection';
import {CLASS_COMBAT_SCALING,CLASS_EQUIPMENT_ATTACK_SHARE} from '../core/class-stat-identity';
import {EARLY_LEVEL_FULL_STRENGTH_LEVEL} from '../core/early-level-scaling';
import {displayStat} from '../core/stat-display';
import type {ClassId} from '../core/types';
import {classCodexText,statTreePathText} from '../i18n/class-codex';
import {creationT as ct,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizedPercent} from '../i18n/gap-patterns';
import {classEmblemArtwork,classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {classSkillIcon} from '../theme/class-skill-assets';
import {combatGlyphSource} from '../theme/combat-glyph-assets.generated';
import {statIdentityColor} from '../theme/content-identity';
import {equipmentV2WeaponArtworkSource} from '../theme/equipment-v2-weapon-art.generated';
import {gemIconSourceV2} from '../theme/gem-icons-v2';
import {radii,spacing,touchTargetPreferred,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const ROLES=['Tank','Damage','Support'] as const;
const ROLE_ICON:Record<ClassDef['role'],StatIconKind>={Tank:'defense',Damage:'attack',Support:'currentHealth'};
const SECTIONS=['Overview','Scaling','Abilities','Builds'] as const;
type Section=typeof SECTIONS[number];
const SECTION_ICON:Record<Section,StatIconKind>={Overview:'guide',Scaling:'power',Abilities:'arcane',Builds:'gems'};
const STAT_ICON:Readonly<Record<string,StatIconKind>>={
 HP:'health','Max HP':'health',Attack:'attack',Defense:'defense',Armor:'armor',Ward:'ward','Ability Power':'potency',
 'Crit Rate':'critChance','Crit Damage':'critDamage',Accuracy:'accuracy',Speed:'haste',Penetration:'penetration',
 'Dodge chance':'evasion',Healing:'currentHealth','Hunt damage':'power',
};
const statIcon=(stat:string):StatIconKind=>STAT_ICON[stat]??'power';
/** Keeps a number and its percent sign on one line. */
const keep=(text:string)=>text.replace(/(\d) %/g,'$1\u00a0%');
/** The nine classes in roster order, three to a row. */
const GRID_ROWS=[CLASSES.slice(0,3),CLASSES.slice(3,6),CLASSES.slice(6,9)];
/** Highest base value across the nine classes fills a bar. */
const BASE_STATS=([['HP','hp'],['Attack','attack'],['Defense','defense']] as const)
 .map(([label,key])=>({label,key,max:Math.max(...CLASSES.map(row=>row[key]))}));

export function ClassCodexScreen({currentClassId}:{currentClassId?:ClassId}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage();
 const {width,fontScale}=useWindowDimensions(),stacked=width<320||fontScale>=1.3;
 const t=(source:string,params?:Record<string,string|number>)=>keep(classCodexText(language,source,params));
 const [classId,setClassId]=useState<ClassId>(currentClassId??CLASSES[0].id),[section,setSection]=useState<Section>('Overview');
 const selected=CLASSES.find(row=>row.id===classId)!;
 const preview=useMemo(()=>skillsV2PreviewFor(classId),[classId]);
 const builds=useMemo(()=>codexBuilds(classId),[classId]),equipment=useMemo(()=>codexEquipment(classId),[classId]),classSkills=useMemo(()=>codexClassSkills(classId),[classId]);
 const details=classSelectionDetails(classId),huntSpeed=codexHuntSpeedPercent(classId);
 const percent=(value:number,signed=false)=>localizedPercent(language,String(Math.abs(value)),value<0?'−':signed&&value>0?'+':'');
 const roleColors={Tank:C.info,Damage:C.warning,Support:C.special};
 const accent=CLASS_ICON_ACCENT[classId],tint=accent+'1F';
 const [attackShare,defenseShare,hpShare]=CLASS_COMBAT_SCALING[classId].shares;
 const scaling=([['Attack',attackShare],['Defense',defenseShare],['HP',hpShare]] as const);
 const gearShare=CLASS_EQUIPMENT_ATTACK_SHARE[classId];
 const converted=Math.round(Math.abs(2*gearShare-1)*100);
 const statColor=(stat:string)=>statIdentityColor(C,statIcon(stat));
 const heading=(icon:StatIconKind,title:string,trailing?:ReactNode)=><View style={s.headingRow}>
  <View style={[s.headingIcon,{backgroundColor:tint,borderColor:accent}]}><StatIcon kind={icon} size={15} color={C.text}/></View>
  <Text accessibilityRole="header" style={s.heading}>{title}</Text>{trailing}
 </View>;
 const bar=(label:'HP'|'Attack'|'Defense',width:number,value:string)=><View key={label} style={s.barRow} accessible accessibilityLabel={t(label)+' '+value}>
  <StatIcon kind={statIcon(label)} size={18}/>
  <Text style={s.barLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(label)}</Text>
  <View style={s.track}><View style={[s.fill,{width:`${Math.round(width)}%`,backgroundColor:statColor(label)}]}/></View>
  <Text style={[s.barValue,width===0&&{color:C.muted}]}>{value}</Text>
 </View>;
 const cooldown=(seconds:number)=><View style={s.inline}><Image accessible={false} source={combatGlyphSource('cooldown')} style={s.glyph} resizeMode="contain"/><Text style={s.note}>{ct(language,'{seconds}s base cooldown',{seconds})}</Text></View>;
 const percentStat=(icon:StatIconKind,label:string,value:number,color:string)=><View style={s.tile} accessible accessibilityLabel={label+' '+percent(value,true)}>
  <View style={s.inline}><StatIcon kind={icon} size={18} color={color}/><Text style={[s.tileValue,{color}]}>{percent(value,true)}</Text></View><Text style={s.tileLabel}>{label}</Text>
 </View>;

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenTitleV2 title={t('Class Codex')} domain="magic" summary={t('Compare all nine classes.')}/>
  <View style={s.grid}>{GRID_ROWS.map((row,index)=><View key={index} style={s.gridRow}>{row.map(item=>{
   const active=item.id===classId,color=CLASS_ICON_ACCENT[item.id],own=item.id===currentClassId;
   return <Pressable key={item.id} testID={'class-codex-'+item.id} accessibilityRole="button" accessibilityLabel={item.name+', '+ct(language,item.role)+(own?', '+t('Your class'):'')} accessibilityState={{selected:active}}
    onPress={()=>setClassId(item.id)} style={({pressed})=>[s.classCard,active&&{borderColor:color,backgroundColor:color+'24'},pressed&&s.pressed]}>
    <Image accessible={false} source={classEmblemIconArtwork[item.id]} resizeMode="contain" style={s.classIcon}/>
    <Text style={s.className} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{item.name}</Text>
    <View style={s.roleMark}><StatIcon kind={ROLE_ICON[item.role]} size={13} color={roleColors[item.role]}/></View>
    {own?<View style={s.ownMark}><Text style={s.ownMarkText}>✓</Text></View>:null}
   </Pressable>;})}</View>)}</View>

  <View style={[s.hero,{borderColor:accent,backgroundColor:tint}]}>
   <View style={s.skill}>
    <Image accessible={false} source={classEmblemArtwork[classId]} resizeMode="contain" style={s.heroArt}/>
    <View style={s.flex}>
     <Text accessibilityRole="header" style={s.heroName}>{selected.name}</Text>
     <View style={s.wrapRow}>
      <View style={s.inline}><StatIcon kind={ROLE_ICON[selected.role]} size={14} color={roleColors[selected.role]}/><Text style={[s.heroRole,{color:roleColors[selected.role]}]}>{ct(language,selected.role)}</Text></View>
      {classId===currentClassId?<Text style={s.own}>✓ {t('Your class')}</Text>:null}
     </View>
     <Text style={s.note}>{creationText(language,CLASS_COMBAT_TRAITS[classId]).split(' / ').join('\u00a0· ')}</Text>
    </View>
   </View>
   <Text style={s.body}>{creationText(language,CLASS_PLAYSTYLE[classId])}</Text>
  </View>

  <View accessibilityRole="tablist" style={[s.tabs,stacked&&{flexWrap:'wrap'}]}>{SECTIONS.map(id=>{const active=section===id;return <Pressable key={id} testID={'class-codex-tab-'+id} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>setSection(id)} style={[s.tab,stacked&&s.tabStacked,active&&{borderColor:accent,backgroundColor:tint}]}>
   <StatIcon kind={SECTION_ICON[id]} size={18} color={active?C.text:C.muted}/>
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[s.tabText,width<350&&s.tabTextNarrow,active&&s.tabTextActive]}>{t(id)}</Text>
  </Pressable>;})}</View>

  {section==='Overview'?<>
   <View style={s.panel}>{heading('health',t('Base stats'))}
    {BASE_STATS.map(stat=>bar(stat.label,selected[stat.key]/stat.max*100,String(displayStat(selected[stat.key]))))}
    <Text style={s.note}>{t('Full values from level {level}. They are lower before that.',{level:EARLY_LEVEL_FULL_STRENGTH_LEVEL})}</Text>
   </View>
   <View style={s.panel}>{heading('sets',t('Role ratings'))}
    {ROLES.map(role=>{const rating=selected.roleRatings[role.toLowerCase() as 'tank'|'damage'|'support'];
     return <View key={role} style={s.ratingRow} accessible accessibilityLabel={`${ct(language,role)} ${rating}/5`}>
      <StatIcon kind={ROLE_ICON[role]} size={18} color={roleColors[role]}/>
      <Text style={s.ratingLabel}>{ct(language,role)}</Text>
      <View style={s.pips}>{[1,2,3,4,5].map(step=><View key={step} style={[s.pip,step<=rating&&{backgroundColor:roleColors[role],borderColor:roleColors[role]}]}/>)}</View>
     </View>;})}
   </View>
   <View style={s.panel}>{heading('haste',ct(language,'Idle hunting'))}
    <Text style={s.strong}>{t(details.style.name)}</Text>
    <View style={s.tiles}>
     {percentStat('haste',ct(language,'Hunt speed'),huntSpeed,huntSpeed>0?C.good:huntSpeed<0?C.warning:C.text)}
     {percentStat('defense',ct(language,'Damage taken'),details.damageTakenPercent,details.damageTakenPercent>0?C.warning:details.damageTakenPercent<0?C.good:C.text)}
    </View>
   </View>
   <View style={s.panel}>{heading('enhance',ct(language,'Skill progression'))}
    <Text style={s.note}>{t('Combat trains both skills. Bonuses at level 100:')}</Text>
    {classSkills.map(skill=><View key={skill.id} style={s.skill} accessible accessibilityLabel={t(skill.name)+': '+skill.bonuses.map(row=>t(row.label)+' '+percent(row.percent,true)).join(', ')}>
     <Image accessible={false} source={classSkillIcon(skill.id)} style={s.disciplineIcon} resizeMode="contain"/>
     <View style={s.flex}><Text style={s.strong}>{t(skill.name)}</Text>
      <View style={s.wrapRow}>{skill.bonuses.map(row=><View key={row.label} style={s.inline}><StatIcon kind={statIcon(row.label)} size={14}/><Text style={s.note}>{t(row.label)} {percent(row.percent,true)}</Text></View>)}</View>
     </View>
    </View>)}
   </View>
  </>:null}

  {section==='Scaling'?<>
   <View style={s.panel}>{heading('power',t('What your damage scales with'))}
    <Text style={s.body}>{t(attackShare===1?'Attack drives your damage. Defense and HP keep you alive.':'Attack, Defense and HP all add to your damage.')}</Text>
    <View style={s.split}>{scaling.filter(([,share])=>share>0).map(([label,share])=><View key={label} style={{flex:share,backgroundColor:statColor(label)}}/>)}</View>
    {scaling.map(([label,share])=>bar(label,share*100,percent(Math.round(share*100))))}
    <Text style={s.label}>{t('Damage gained from +10%')}</Text>
    <View style={s.tiles}>{scaling.map(([label,share])=>{const gain=Math.round((Math.pow(1.1,share)-1)*100),color=gain?statColor(label):C.muted;
     return <Fragment key={label}>{percentStat(statIcon(label),t(label),gain,color)}</Fragment>;})}</View>
    <Text style={s.note}>{t('Ability Power, critical hits and other bonuses apply on top.')}</Text>
   </View>
   <View style={s.panel}>{heading('enhance',t('Gear conversion'))}
    {converted===0?null:<View style={s.conversion} accessible={false}>
     <View style={s.conversionStat}><StatIcon kind={gearShare>.5?'defense':'attack'} size={24}/><Text style={s.tileLabel}>{t(gearShare>.5?'Defense':'Attack')}</Text></View>
     <View style={s.conversionArrow}><Text style={[s.tileValue,{color:C.text}]}>{percent(converted)}</Text><Text style={[s.arrow,{color:accent}]}>→</Text></View>
     <View style={s.conversionStat}><StatIcon kind={gearShare>.5?'attack':'defense'} size={24}/><Text style={s.tileLabel}>{t(gearShare>.5?'Attack':'Defense')}</Text></View>
    </View>}
    <Text style={s.body}>{converted===0?t('Your gear keeps its Attack and Defense as shown.'):t(gearShare>.5?'{percent}% of the Defense on your gear is turned into Attack.':'{percent}% of the Attack on your gear is turned into Defense.',{percent:converted})}</Text>
   </View>
  </>:null}

  {section==='Abilities'?<>
   <View style={s.panel}>{heading('arcane',t('Resource'))}
    <View style={s.ratingRow} accessible accessibilityLabel={t(preview.resource)+', '+t('Holds up to {count}',{count:preview.cap})}>
     <View style={s.flex}><Text style={s.strong}>{t(preview.resource)}</Text><Text style={s.note}>{t('Holds up to {count}',{count:preview.cap})}</Text></View>
     <View style={s.pips}>{Array.from({length:preview.cap},(_,index)=><View key={index} style={[s.pip,{backgroundColor:accent,borderColor:accent}]}/>)}</View>
    </View>
   </View>
   <Text accessibilityRole="header" style={s.heading}>{t('All skills')}</Text>
   {preview.skills.map((skill,index)=><View key={skill.name} style={[s.panel,s.skill]}>
    <View style={[s.iconFrame,{borderColor:accent}]}><SkillIconV2 classId={classId} name={skill.name} size={42}/></View>
    <View style={s.flex}><Text style={s.strong}>{t(skill.name)}</Text><Text style={s.body}>{t(skill.description)}</Text>
     <View style={s.wrapRow}>{cooldown(skill.cooldownSeconds)}{SKILL_UNLOCK_LEVELS_V2[index]>1?<Text style={s.unlock}>{t('Unlocks at level {level}',{level:SKILL_UNLOCK_LEVELS_V2[index]})}</Text>:null}</View></View>
   </View>)}
  </>:null}

  {section==='Builds'?<>
   <Text accessibilityRole="header" style={s.heading}>{t('Specializations')}</Text>
   {preview.specializations.map(spec=><View key={spec.name} style={[s.panel,s.playstyle,{borderLeftColor:accent}]}>
    <View style={s.skill}>
     <View style={[s.iconFrame,{borderColor:accent}]}><SkillIconV2 classId={classId} name={spec.capstone} capstone size={42}/></View>
     <View style={s.flex}><Text style={s.strong}>{t(spec.name)}</Text><Text style={s.body}>{t(spec.theme)}</Text></View>
    </View>
    <View style={[s.capstone,{backgroundColor:tint}]}><Text style={s.label}>{t('Level 50 capstone')}</Text><Text style={s.note}>{t(spec.capstoneDescription)}</Text></View>
   </View>)}
   <Text accessibilityRole="header" style={s.heading}>{t('Suggested builds')}</Text>
   <Text style={s.note}>{t('Each build follows one path of your Stat Tree. Its keystone works like the gem of the same name.')}</Text>
   {builds.map((build,index)=>{const art=gemIconSourceV2(build.keystoneId,false);return <View key={build.name} style={[s.panel,index===0&&{borderColor:accent}]}>
    <View style={s.skill}>
     <View style={[s.iconFrame,{borderColor:accent,backgroundColor:tint}]}>{art?<Image accessible={false} source={art} style={s.gem} resizeMode="contain"/>:<StatIcon kind="gems" size={26}/>}</View>
     <View style={s.flex}>
      <View style={[s.wrapRow,s.between]}><Text style={s.buildName}>{statTreePathText(language,build.name)}</Text>{index===0?<Text style={s.recommended}>★ {t('Recommended')}</Text>:null}</View>
      <Text style={s.note}>{t('Keystone')}: {t(build.keystone)}</Text>
     </View>
    </View>
    <View style={s.chips}>{build.skills.map(name=><View key={name} style={s.skillChip}><SkillIconV2 classId={classId} name={name} size={28}/><Text style={s.chipText}>{t(name)}</Text></View>)}</View>
    <Text style={s.note}><Text style={s.label}>{t(CODEX_SET_LABEL[build.sets])}</Text>{'  '+build.setStats.map(stat=>t(stat).replace(/ /g,'\u00a0')).join('\u00a0· ')}</Text>
    <View style={s.group}><Text style={s.label}>{t('Bonus rolls')}</Text>
     <View style={s.chips}>{build.bonusRolls.map(stat=><View key={stat} style={[s.chip,{borderColor:statColor(stat)}]}>
      <StatIcon kind={statIcon(stat)} size={14}/><Text style={s.chipText}>{t(stat)}</Text>
     </View>)}</View>
    </View>
   </View>;})}
   <View style={s.panel}>
    {([['Weapons',equipment.weapons],['Off-hands',equipment.offhands]] as const).map(([label,items])=><View key={label} style={s.group}><Text accessibilityRole="header" style={s.label}>{t(label)}</Text>
     {items.map(item=><View key={item.itemId} style={s.skill} accessible accessibilityLabel={t(item.name)+': '+item.stats.map(stat=>t(stat)).join(', ')}>
      <Image accessible={false} source={equipmentV2WeaponArtworkSource(item.itemId)} style={s.disciplineIcon} resizeMode="contain"/>
      <View style={s.flex}><Text style={s.strong}>{t(item.name)}</Text>
       <View style={s.wrapRow}>{item.stats.map(stat=><View key={stat} style={s.inline}><StatIcon kind={statIcon(stat)} size={14}/><Text style={s.note}>{t(stat)}</Text></View>)}</View>
      </View>
     </View>)}
    </View>)}
   </View>
  </>:null}
 </ScrollView>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:10,paddingBottom:110},flex:{flex:1,minWidth:0,gap:2},group:{gap:6},between:{justifyContent:'space-between'},
 inline:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:1},wrapRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:12,rowGap:2},
 grid:{gap:6},gridRow:{flexDirection:'row',gap:6},
 classCard:{flex:1,minWidth:0,minHeight:64,alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:4,paddingVertical:5,borderWidth:1.5,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 classIcon:{width:34,height:34},className:{alignSelf:'stretch',fontSize:12,lineHeight:16,fontWeight:'800',color:C.text,textAlign:'center'},
 roleMark:{position:'absolute',top:6,left:6},
 ownMark:{position:'absolute',top:5,right:5,width:16,height:16,borderRadius:8,alignItems:'center',justifyContent:'center',backgroundColor:C.good},ownMarkText:{fontSize:11,lineHeight:14,fontWeight:'900',color:C.bg},
 hero:{gap:8,padding:10,borderWidth:1.5,borderRadius:radii.lg},heroArt:{width:64,height:64},heroName:{...typography.title,color:C.text},heroRole:{fontSize:13,lineHeight:18,fontWeight:'800'},own:{fontSize:12,lineHeight:18,fontWeight:'700',color:C.good},
 tabs:{flexDirection:'row',gap:4,padding:3,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 tab:{flexGrow:1,flexShrink:1,flexBasis:'auto',minWidth:touchTargetPreferred,minHeight:touchTargetPreferred,alignItems:'center',justifyContent:'center',gap:2,borderRadius:radii.sm,borderWidth:1,borderColor:'transparent',paddingHorizontal:3},tabStacked:{flexBasis:'45%'},
 tabText:{fontSize:12,lineHeight:16,fontWeight:'700',color:C.muted},tabTextNarrow:{fontSize:11},tabTextActive:{color:C.text},
 panel:{gap:9,padding:11,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},playstyle:{borderLeftWidth:4},
 headingRow:{flexDirection:'row',alignItems:'center',gap:8},headingIcon:{width:26,height:26,borderRadius:radii.sm,borderWidth:1,alignItems:'center',justifyContent:'center'},
 heading:{flexShrink:1,fontSize:15,lineHeight:21,fontWeight:'800',color:C.text},strong:{fontSize:14,lineHeight:19,fontWeight:'700',color:C.text},
 body:{fontSize:13,lineHeight:18,color:C.muted},note:{flexShrink:1,fontSize:12,lineHeight:17,color:C.muted},unlock:{fontSize:12,lineHeight:17,color:C.info},
 label:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.accent},
 barRow:{flexDirection:'row',alignItems:'center',gap:8},barLabel:{width:88,fontSize:12,color:C.text,fontWeight:'700'},
 track:{flex:1,height:8,borderRadius:4,overflow:'hidden',backgroundColor:C.panel2},fill:{height:'100%',borderRadius:4},barValue:{minWidth:40,textAlign:'right',fontSize:13,fontWeight:'800',color:C.text},
 split:{flexDirection:'row',gap:2,height:10,borderRadius:5,overflow:'hidden'},
 ratingRow:{flexDirection:'row',alignItems:'center',gap:8},ratingLabel:{flex:1,minWidth:0,fontSize:13,fontWeight:'700',color:C.text},
 pips:{flexDirection:'row',gap:4},pip:{width:16,height:9,borderRadius:3,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tiles:{flexDirection:'row',gap:6},tile:{flex:1,minWidth:0,alignItems:'center',justifyContent:'flex-start',gap:3,paddingVertical:7,paddingHorizontal:4,borderRadius:radii.md,backgroundColor:C.panel2},
 tileValue:{fontSize:17,lineHeight:22,fontWeight:'800'},tileLabel:{fontSize:12,lineHeight:15,fontWeight:'600',color:C.muted,textAlign:'center'},disciplineIcon:{width:34,height:34},
 conversion:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10},conversionStat:{flexDirection:'row',alignItems:'center',gap:4},conversionArrow:{flexDirection:'row',alignItems:'center',gap:6},arrow:{fontSize:20,lineHeight:24,fontWeight:'800'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:5},chip:{flexDirection:'row',alignItems:'center',gap:4,paddingVertical:3,paddingHorizontal:7,borderWidth:1,borderRadius:radii.sm,backgroundColor:C.panel2},chipText:{fontSize:12,lineHeight:16,fontWeight:'700',color:C.text},
 skillChip:{flexDirection:'row',alignItems:'center',gap:6,padding:3,paddingRight:8,borderRadius:radii.sm,backgroundColor:C.panel2,maxWidth:'100%'},
 skill:{flexDirection:'row',alignItems:'center',gap:10},iconFrame:{width:48,height:48,borderRadius:radii.md,borderWidth:1.5,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 gem:{width:38,height:38},glyph:{width:14,height:14},buildName:{flexShrink:1,fontSize:16,lineHeight:21,fontWeight:'800',color:C.text},recommended:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.warning},
 capstone:{gap:2,padding:8,borderRadius:radii.sm},pressed:{opacity:.75},
});}
