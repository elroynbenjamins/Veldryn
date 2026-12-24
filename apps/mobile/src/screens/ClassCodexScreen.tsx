import {Fragment,useMemo,useState,type ReactNode} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {ScreenTitleV2} from '../components/GameUiV2';
import {SkillIconV2} from '../components/SkillIconV2';
import {StatIcon,type StatIconKind} from '../components/StatIcon';
import {CLASS_ICON_ACCENT} from '../content/class-icon-colors';
import {CLASSES,type ClassDef} from '../content/classes';
import {CLASS_CODEX_GUIDE} from '../content/class-codex-guide';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {CLASS_COMBAT_TRAITS,CLASS_PLAYSTYLE,classSelectionDetails} from '../core/class-selection';
import {CLASS_COMBAT_SCALING,CLASS_EQUIPMENT_ATTACK_SHARE} from '../core/class-stat-identity';
import type {ClassId} from '../core/types';
import {classCodexText,type ClassCodexKey} from '../i18n/class-codex';
import {creationT as ct,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {classEmblemArtwork,classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {classSkillIcon} from '../theme/class-skill-assets';
import {combatGlyphSource} from '../theme/combat-glyph-assets.generated';
import {statIdentityColor} from '../theme/content-identity';
import {gemIconSourceV2} from '../theme/gem-icons-v2';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const ROLES=['Tank','Damage','Support'] as const;
const ROLE_ICON:Record<ClassDef['role'],StatIconKind>={Tank:'defense',Damage:'attack',Support:'currentHealth'};
const SECTIONS=['Overview','Scaling','Abilities','Builds'] as const;
type Section=typeof SECTIONS[number];
const SECTION_ICON:Record<Section,StatIconKind>={Overview:'guide',Scaling:'power',Abilities:'arcane',Builds:'gems'};
const STAT_ICON:Readonly<Record<string,StatIconKind>>={
 HP:'health','Max HP':'health',Attack:'attack',Defense:'defense',Armor:'armor',Ward:'ward','Ability Power':'potency',
 'Crit Rate':'critChance','Crit Damage':'critDamage',Accuracy:'accuracy',Speed:'haste',Penetration:'penetration',
};
const statIcon=(stat:string):StatIconKind=>STAT_ICON[stat]??'power';
/** The nine classes in roster order, three to a row. */
const GRID_ROWS=[CLASSES.slice(0,3),CLASSES.slice(3,6),CLASSES.slice(6,9)];
/** Keystone names on the guide match the Keystone gem families. */
const keystoneArt=(name:string)=>gemIconSourceV2('effect2_'+name.toLowerCase().replace(/'/g,'').replace(/ /g,'_'),false);
/** Highest base value across the nine classes fills a bar. */
const BASE_STATS=([['HP','hp'],['Attack','attack'],['Defense','defense']] as const)
 .map(([label,key])=>({label,key,max:Math.max(...CLASSES.map(row=>row[key]))}));

export function ClassCodexScreen({currentClassId}:{currentClassId:ClassId}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage();
 const {width,fontScale}=useWindowDimensions(),stacked=width<350||fontScale>=1.3;
 const t=(key:ClassCodexKey,params?:Record<string,string|number>)=>classCodexText(language,key,params);
 const [classId,setClassId]=useState<ClassId>(currentClassId),[section,setSection]=useState<Section>('Overview');
 const selected=CLASSES.find(row=>row.id===classId)!;
 const preview=useMemo(()=>skillsV2PreviewFor(classId),[classId]);
 const guide=CLASS_CODEX_GUIDE[classId],details=classSelectionDetails(classId);
 const signed=(value:number)=>(value>0?'+':'')+value+'%';
 const roleColors={Tank:C.info,Damage:C.warning,Support:C.special};
 const accent=CLASS_ICON_ACCENT[classId],tint=accent+'1F';
 const [attackShare,defenseShare,hpShare]=CLASS_COMBAT_SCALING[classId].shares;
 const scaling=([['Attack',attackShare],['Defense',defenseShare],['HP',hpShare]] as const);
 const gearShare=CLASS_EQUIPMENT_ATTACK_SHARE[classId];
 const converted=Math.round(Math.abs(2*gearShare-1)*100);
 const sectionLabel=(id:Section)=>id==='Scaling'?t('Scaling'):creationText(language,id);
 const statColor=(stat:string)=>statIdentityColor(C,statIcon(stat));
 const heading=(icon:StatIconKind,title:string,trailing?:ReactNode)=><View style={s.headingRow}>
  <View style={[s.headingIcon,{backgroundColor:tint,borderColor:accent}]}><StatIcon kind={icon} size={17} color={C.text}/></View>
  <Text accessibilityRole="header" style={s.heading}>{title}</Text>{trailing}
 </View>;
 const bar=(label:'HP'|'Attack'|'Defense',percent:number,value:string)=><View key={label} style={s.barRow} accessible accessibilityLabel={t(label)+' '+value}>
  <StatIcon kind={statIcon(label)} size={18}/>
  <Text style={s.barLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(label)}</Text>
  <View style={s.track}><View style={[s.fill,{width:`${Math.round(percent)}%`,backgroundColor:statColor(label)}]}/></View>
  <Text style={[s.barValue,percent===0&&{color:C.muted}]}>{value}</Text>
 </View>;
 const chips=(label:ClassCodexKey,stats:readonly string[])=><View style={s.group}><Text style={s.label}>{t(label)}</Text>
  <View style={s.chips}>{stats.map(stat=><View key={stat} style={[s.chip,{borderColor:statColor(stat)}]}>
   <StatIcon kind={statIcon(stat)} size={14}/><Text style={s.chipText}>{t(stat as ClassCodexKey)}</Text>
  </View>)}</View></View>;
 const cooldown=(seconds:number)=><View style={[s.inline,s.start]}><Image accessible={false} source={combatGlyphSource('cooldown')} style={s.glyph} resizeMode="contain"/><Text style={s.note}>{ct(language,'{seconds}s base cooldown',{seconds})}</Text></View>;
 const percentStat=(icon:StatIconKind,label:string,value:number,color:string)=><View style={s.tile}>
  <StatIcon kind={icon} size={22} color={color}/><Text style={[s.tileValue,{color}]}>{(value>0?'+':'')+value+'%'}</Text><Text style={s.tileLabel}>{label}</Text>
 </View>;

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false}>
  <ScreenTitleV2 title={t('Class Codex')} domain="magic" summary={t('Compare all nine classes before you commit to one.')}/>
  <View style={s.grid}>{GRID_ROWS.map((row,index)=><View key={index} style={s.gridRow}>{row.map(item=>{
   const active=item.id===classId,color=CLASS_ICON_ACCENT[item.id],own=item.id===currentClassId;
   return <Pressable key={item.id} testID={'class-codex-'+item.id} accessibilityRole="button" accessibilityLabel={item.name+', '+ct(language,item.role)+(own?', '+t('Your class'):'')} accessibilityState={{selected:active}}
    onPress={()=>setClassId(item.id)} style={({pressed})=>[s.classCard,active&&{borderColor:color,backgroundColor:color+'24'},pressed&&s.pressed]}>
    <View style={[s.classStripe,{backgroundColor:color,opacity:active?1:.55}]}/>
    <Image accessible={false} source={classEmblemIconArtwork[item.id]} resizeMode="contain" style={s.classIcon}/>
    <Text style={s.className} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{item.name}</Text>
    <View style={s.inline}><StatIcon kind={ROLE_ICON[item.role]} size={12} color={roleColors[item.role]}/><Text style={[s.classRole,{color:roleColors[item.role]}]} numberOfLines={1}>{ct(language,item.role)}</Text></View>
    {own?<View style={s.ownMark}><Text style={s.ownMarkText}>✓</Text></View>:null}
   </Pressable>;})}</View>)}</View>

  <View style={[s.hero,{borderColor:accent,backgroundColor:tint}]}>
   <View style={[s.heroRing,{borderColor:accent}]}><Image accessible={false} source={classEmblemArtwork[classId]} resizeMode="contain" style={s.heroArt}/></View>
   <Text accessibilityRole="header" style={s.heroName}>{selected.name}</Text>
   <View style={[s.rolePill,{borderColor:roleColors[selected.role]}]}>
    <StatIcon kind={ROLE_ICON[selected.role]} size={14} color={roleColors[selected.role]}/>
    <Text style={[s.rolePillText,{color:roleColors[selected.role]}]}>{ct(language,selected.role)}{classId===currentClassId?' · '+t('Your class'):''}</Text>
   </View>
   <Text style={s.heroCopy}>{creationText(language,selected.description)}</Text>
   <View style={[s.chips,s.center]}>{creationText(language,CLASS_COMBAT_TRAITS[classId]).split(' / ').map(trait=><Text key={trait} style={s.trait}>{trait}</Text>)}</View>
  </View>

  <View accessibilityRole="tablist" style={[s.tabs,stacked&&{flexWrap:'wrap'}]}>{SECTIONS.map(id=>{const active=section===id;return <Pressable key={id} testID={'class-codex-tab-'+id} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>setSection(id)} style={[s.tab,stacked&&s.tabStacked,active&&{borderColor:accent,backgroundColor:tint}]}>
   <StatIcon kind={SECTION_ICON[id]} size={20} color={active?C.text:C.muted}/>
   <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[s.tabText,active&&s.tabTextActive]}>{sectionLabel(id)}</Text>
  </Pressable>;})}</View>

  {section==='Overview'?<>
   <View style={[s.panel,s.playstyle,{borderLeftColor:accent}]}><Text style={s.body}>{creationText(language,CLASS_PLAYSTYLE[classId])}</Text></View>
   <View style={s.panel}>{heading('health',t('Base stats'))}
    {BASE_STATS.map(stat=>bar(stat.label,selected[stat.key]/stat.max*100,String(selected[stat.key])))}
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
    <Text style={s.strong}>{details.style.name}</Text>
    <View style={s.tiles}>
     {percentStat('haste',ct(language,'Hunt speed'),details.speedPercent,details.speedPercent>0?C.good:details.speedPercent<0?C.warning:C.text)}
     {percentStat('defense',ct(language,'Damage taken'),details.damageTakenPercent,details.damageTakenPercent>0?C.warning:details.damageTakenPercent<0?C.good:C.text)}
    </View>
   </View>
   <View style={s.panel}>{heading('enhance',ct(language,'Skill progression'))}
    <Text style={s.body}>{creationText(language,details.progression+' bonuses from combat XP.')}</Text>
    <View style={s.tiles}>{details.skills.map(skill=><View key={skill.id} style={s.tile}><Image accessible={false} source={classSkillIcon(skill.id)} style={s.disciplineIcon} resizeMode="contain"/><Text style={s.tileLabel}>{skill.name}</Text></View>)}</View>
   </View>
  </>:null}

  {section==='Scaling'?<>
   <View style={s.panel}>{heading('power',t('What your damage scales with'))}
    <Text style={s.body}>{t(attackShare===1?'Only Attack raises your damage. Defense and HP keep you alive but add no damage.':'Attack, Defense and HP all add to your damage.')}</Text>
    <View style={s.split}>{scaling.filter(([,share])=>share>0).map(([label,share])=><View key={label} style={{flex:share,backgroundColor:statColor(label)}}/>)}</View>
    {scaling.map(([label,share])=>bar(label,share*100,Math.round(share*100)+'%'))}
    <Text style={s.label}>{t('Damage gained from +10%')}</Text>
    <View style={s.tiles}>{scaling.map(([label,share])=>{const gain=Math.round((Math.pow(1.1,share)-1)*100),color=gain?statColor(label):C.muted;
     return <Fragment key={label}>{percentStat(statIcon(label),t(label),gain,color)}</Fragment>;})}</View>
    <Text style={s.note}>{t('Ability Power, critical hits and other bonuses apply on top.')}</Text>
   </View>
   <View style={s.panel}>{heading('enhance',t('Gear conversion'))}
    {converted===0?null:<View style={s.conversion} accessible={false}>
     <View style={s.conversionStat}><StatIcon kind={gearShare>.5?'defense':'attack'} size={30}/><Text style={s.tileLabel}>{t(gearShare>.5?'Defense':'Attack')}</Text></View>
     <View style={s.conversionArrow}><Text style={[s.tileValue,{color:C.text}]}>{converted}%</Text><StatIcon kind="penetration" size={30} color={accent}/></View>
     <View style={s.conversionStat}><StatIcon kind={gearShare>.5?'attack':'defense'} size={30}/><Text style={s.tileLabel}>{t(gearShare>.5?'Attack':'Defense')}</Text></View>
    </View>}
    <Text style={s.body}>{converted===0?t('Your gear keeps its Attack and Defense as shown.'):t(gearShare>.5?'{percent}% of the Defense on your gear is turned into Attack.':'{percent}% of the Attack on your gear is turned into Defense.',{percent:converted})}</Text>
   </View>
  </>:null}

  {section==='Abilities'?<>
   <View style={s.panel}>{heading('arcane',t('Resource'))}
    <View style={s.ratingRow} accessible accessibilityLabel={preview.resource+' '+preview.cap}>
     <Text style={[s.strong,s.flex]}>{preview.resource}</Text>
     <View style={s.pips}>{Array.from({length:preview.cap},(_,index)=><View key={index} style={[s.pip,{backgroundColor:accent,borderColor:accent}]}/>)}</View>
    </View>
   </View>
   <Text accessibilityRole="header" style={s.heading}>{t('All skills')}</Text>
   {preview.skills.map(skill=><View key={skill.name} style={[s.panel,s.skill]}>
    <View style={[s.iconFrame,{borderColor:accent}]}><SkillIconV2 classId={classId} name={skill.name} size={46}/></View>
    <View style={s.flex}><Text style={s.strong}>{skill.name}</Text><Text style={s.body}>{skill.description}</Text>{cooldown(skill.cooldownSeconds)}</View>
   </View>)}
  </>:null}

  {section==='Builds'?<>
   <Text accessibilityRole="header" style={s.heading}>{t('Specializations')}</Text>
   {preview.specializations.map(spec=><View key={spec.name} style={[s.panel,s.playstyle,{borderLeftColor:accent}]}>
    <View style={s.skill}>
     <View style={[s.iconFrame,{borderColor:accent}]}><SkillIconV2 classId={classId} name={spec.capstone} capstone size={46}/></View>
     <View style={s.flex}><Text style={s.strong}>{spec.name}</Text><Text style={s.body}>{spec.theme}</Text></View>
    </View>
    <View style={[s.capstone,{backgroundColor:tint}]}><Text style={s.label}>Lv 50 {creationText(language,'capstone')} · {spec.capstone}</Text><Text style={s.note}>{spec.capstoneDescription}</Text></View>
   </View>)}
   <Text accessibilityRole="header" style={s.heading}>{t('Suggested builds')}</Text>
   {guide.builds.map((build,index)=>{const art=keystoneArt(build.keystone);return <View key={build.name} style={[s.panel,index===0&&{borderColor:accent,borderWidth:2}]}>
    <View style={s.skill}>
     <View style={[s.iconFrame,{borderColor:accent,backgroundColor:tint}]}>{art?<Image accessible={false} source={art} style={s.gem} resizeMode="contain"/>:<StatIcon kind="gems" size={30}/>}</View>
     <View style={s.flex}><Text style={s.buildName}>{build.name}</Text><Text style={s.note}>{t('Keystone gem')}: {build.keystone}</Text></View>
     {index===0?<Text style={s.recommended}>★ {t('Recommended')}</Text>:null}
    </View>
    {chips('Set stats',build.setStats)}
    {chips('Bonus rolls',build.bonusRolls)}
    {build.skills.length?<View style={s.group}><Text style={s.label}>{t('Skills to use')}</Text>
     <View style={s.tiles}>{build.skills.map(name=><View key={name} style={s.tile}><SkillIconV2 classId={classId} name={name} size={38}/><Text style={s.tileLabel}>{name}</Text></View>)}</View>
    </View>:null}
   </View>;})}
   <View style={s.panel}>{heading('armor',t('Equipment'))}
    {([['attack','Weapon',guide.weapon],['armor','Armor type',guide.armor]] as const).map(([icon,label,text])=><View key={label} style={s.skill}>
     <View style={[s.headingIcon,{borderColor:statColor(icon==='attack'?'Attack':'Armor')}]}><StatIcon kind={icon} size={18}/></View>
     <View style={s.flex}><Text style={s.label}>{t(label)}</Text><Text style={s.body}>{text}</Text></View>
    </View>)}
   </View>
  </>:null}
 </ScrollView>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:spacing.md,paddingBottom:110},flex:{flex:1,minWidth:0,gap:3},group:{gap:7},center:{justifyContent:'center'},start:{justifyContent:'flex-start'},
 inline:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
 grid:{gap:7},gridRow:{flexDirection:'row',gap:7},
 classCard:{flex:1,minWidth:0,height:108,alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:4,borderWidth:1.5,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,overflow:'hidden'},
 classStripe:{position:'absolute',top:0,left:0,right:0,height:3},
 classIcon:{width:50,height:50},className:{alignSelf:'stretch',fontSize:12.5,fontWeight:'900',color:C.text,textAlign:'center'},classRole:{fontSize:10,fontWeight:'800',flexShrink:1},
 ownMark:{position:'absolute',top:7,right:6,width:17,height:17,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:C.good},ownMarkText:{fontSize:11,lineHeight:14,fontWeight:'900',color:C.bg},
 hero:{alignItems:'center',gap:8,padding:16,borderWidth:1.5,borderRadius:radii.lg},
 heroRing:{width:146,height:146,borderRadius:73,borderWidth:1.5,alignItems:'center',justifyContent:'center',backgroundColor:C.panel},
 heroArt:{width:128,height:128},heroName:{...typography.hero,color:C.text,textAlign:'center'},heroCopy:{...typography.body,color:C.muted,textAlign:'center',lineHeight:20},
 rolePill:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:5,paddingHorizontal:12,borderWidth:1,borderRadius:99,backgroundColor:C.panel},rolePillText:{fontSize:11,fontWeight:'900',textTransform:'uppercase',flexShrink:1},
 trait:{fontSize:11,fontWeight:'800',color:C.text,paddingVertical:4,paddingHorizontal:9,borderRadius:99,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 tabs:{flexDirection:'row',gap:4,padding:4,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 tab:{flex:1,minWidth:0,minHeight:54,alignItems:'center',justifyContent:'center',gap:4,borderRadius:radii.sm,borderWidth:1,borderColor:'transparent',paddingHorizontal:3},tabStacked:{flexBasis:'45%'},
 tabText:{fontSize:11,fontWeight:'800',color:C.muted},tabTextActive:{color:C.text},
 panel:{gap:10,padding:12,borderWidth:1,borderColor:C.line,borderRadius:radii.lg,backgroundColor:C.panel},playstyle:{borderLeftWidth:4},
 headingRow:{flexDirection:'row',alignItems:'center',gap:9},headingIcon:{width:30,height:30,borderRadius:radii.sm,borderWidth:1,alignItems:'center',justifyContent:'center'},
 heading:{flexShrink:1,fontSize:15,lineHeight:21,fontWeight:'800',color:C.text},strong:{fontSize:14,lineHeight:20,fontWeight:'800',color:C.text},
 body:{fontSize:13,lineHeight:20,color:C.muted},note:{flexShrink:1,fontSize:12,lineHeight:18,color:C.muted},
 label:{fontSize:11,fontWeight:'900',letterSpacing:.6,color:C.accent,textTransform:'uppercase'},
 barRow:{flexDirection:'row',alignItems:'center',gap:8},barLabel:{width:74,fontSize:12,color:C.text,fontWeight:'700'},
 track:{flex:1,height:10,borderRadius:5,overflow:'hidden',backgroundColor:C.panel2},fill:{height:'100%',borderRadius:5},barValue:{width:40,textAlign:'right',fontSize:13,fontWeight:'900',color:C.text},
 split:{flexDirection:'row',gap:2,height:14,borderRadius:7,overflow:'hidden'},
 ratingRow:{flexDirection:'row',alignItems:'center',gap:9},ratingLabel:{flex:1,minWidth:0,fontSize:13,fontWeight:'700',color:C.text},
 pips:{flexDirection:'row',gap:5},pip:{width:16,height:10,borderRadius:3,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tiles:{flexDirection:'row',gap:7},tile:{flex:1,minWidth:0,alignItems:'center',gap:4,paddingVertical:9,paddingHorizontal:4,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tileValue:{fontSize:18,fontWeight:'900'},tileLabel:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.muted,textAlign:'center'},disciplineIcon:{width:36,height:36},
 conversion:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:12},conversionStat:{alignItems:'center',gap:4},conversionArrow:{alignItems:'center'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:5,paddingHorizontal:8,borderWidth:1,borderRadius:8,backgroundColor:C.panel2},chipText:{fontSize:11,fontWeight:'800',color:C.text},
 skill:{flexDirection:'row',alignItems:'center',gap:11},iconFrame:{width:54,height:54,borderRadius:radii.md,borderWidth:1.5,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 gem:{width:44,height:44},glyph:{width:14,height:14},buildName:{fontSize:16,fontWeight:'900',color:C.text},recommended:{fontSize:11,fontWeight:'900',color:C.warning},
 capstone:{gap:3,padding:9,borderRadius:radii.sm},pressed:{opacity:.75},
});}
