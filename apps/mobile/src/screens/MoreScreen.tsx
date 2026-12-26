import {characterRosterText} from '../i18n/character-roster';
import type {ReleaseNoteMode} from '../core/release-notes';
import {RANKINGS_RELEASED} from '../core/release-flags';
import {RateAppCard} from '../components/RateAppCard';
import {DiscordButton} from '../components/DiscordButton';
import {LineworkIcon} from '../components/LineworkIcon';
import {navigationLinework} from '../components/NavigationLinework';
import {accountText} from '../i18n/account';
import {classCodexText} from '../i18n/class-codex';
import {questJournalText} from '../i18n/quest-journal-ui';
import {skillGuideUi} from '../i18n/skill-guide-ui';
import {useMemo,useState} from 'react';
import {UiIcon} from '../components/UiIcon';
import {TutorialBeacon} from '../components/TutorialBeacon';
import {ThemedNavigationIcon} from '../components/ThemedNavigationIcon';
import {Image,Linking,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {t} from '../i18n';
import {GameState} from '../core/types';
import {CLASSES} from '../content/classes';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {accountLayoutPresentation,PROGRESSIVE_ACCOUNT_DESTINATIONS,type ProgressiveAccountDestination} from '../core/account-navigation-layout';
import {useAccountLayout,useAccountNavigationReveal} from '../storage/account-navigation-preferences';
import {accountNavigationText,type AccountNavigationCopy} from '../i18n/account-navigation-ui';
import type {QuickNavDestination} from '../core/quick-navigation';
import {FEATURE_HUB_QA_ENABLED,type FeatureHubPreviewRoute} from '../core/feature-hub-routes';
import {liveModeText,type LiveModeTextKey} from '../i18n/live-modes';
import type {LiveMode} from '../core/live-modes';

export type MoreDestination='Dungeon'|'Home'|'Party'|'Recruitment'|'Activity'|'DailySupplies'|'AccountBonuses'|'RewardsInbox'|'NewUnlocks'|'Quests'|'Companions'|'Skills'|'Events'|'Friends'|'Guild'|'Settings'|'Arena'|'Rankings'|'Collections'|'ResourceCodex'|'SkillGuide'|'Profile'|'MasteryHall'|'AdventurersJournal'|'Bestiary'|'WorldMilestones'|'Store'|'ClassCodex';
type AccountModuleId='adventure'|'social'|'rewards'|'collection'|'account';
const sections:ReadonlyArray<{id:AccountModuleId;label:string;icon:MoreDestination;domain:GameplayDomainV2;items:readonly MoreDestination[]}>= [
  {id:'adventure',label:'Adventure',icon:'Dungeon',domain:'dungeons',items:['Dungeon','Home','AdventurersJournal','Quests','Events']},
  {id:'social',label:'Social',icon:'Guild',domain:'social',items:['Party','Recruitment','Friends','Guild','Rankings']},
  {id:'rewards',label:'Rewards & bonuses',icon:'DailySupplies',domain:'quests',items:['DailySupplies','RewardsInbox','AccountBonuses','NewUnlocks']},
  {id:'collection',label:'Character & collection',icon:'Profile',domain:'magic',items:['Activity','Profile','Companions','Collections','MasteryHall']},
  {id:'account',label:'Knowledge & account',icon:'ResourceCodex',domain:'inventory',items:['Bestiary','ResourceCodex','ClassCodex','SkillGuide','Store']},
];
// Device-session presentation only; never written to a character or server save.
let rememberedModules:ReadonlySet<AccountModuleId>=new Set<AccountModuleId>(['adventure']);


function iconForDestination(id:MoreDestination):QuickNavDestination{
  if(id==='Dungeon')return 'Dungeon';
  if(id==='Activity'||id==='ClassCodex'||id==='Profile'||id==='NewUnlocks'||id==='AccountBonuses')return 'Character';
  if(id==='DailySupplies'||id==='RewardsInbox'||id==='Rankings')return 'Events';
  if(id==='Arena')return 'Party';
  if(id==='Recruitment')return 'Social';
  if(id==='Collections'||id==='ResourceCodex')return 'Inventory';
  if(id==='Store')return 'Inventory';
  if(id==='MasteryHall'||id==='SkillGuide')return 'Skills';
  if(id==='AdventurersJournal')return 'AdventurersJournal';
  if(id==='Bestiary'||id==='WorldMilestones')return 'World';
  return id;
}
const customAccountIcons:Partial<Record<MoreDestination,keyof typeof navigationLinework>>={Activity:'roster',Profile:'identity',NewUnlocks:'unlocks',AccountBonuses:'bonuses',DailySupplies:'supplies',RewardsInbox:'inbox',Rankings:'trophy',Arena:'arena',Collections:'collection',ResourceCodex:'codex',MasteryHall:'mastery',Store:'store'};
const shortDestinationLabels:Partial<Record<MoreDestination,AccountNavigationCopy>>={DailySupplies:'daily',RewardsInbox:'inbox',AccountBonuses:'bonuses',NewUnlocks:'unlocks',Bestiary:'monsters',ClassCodex:'classes',SkillGuide:'guide',MasteryHall:'mastery',Events:'events',Rankings:'rankings',Recruitment:'recruit'};
const accountDomains:Record<MoreDestination,GameplayDomainV2>={Dungeon:'dungeons',Home:'inventory',Party:'social',Recruitment:'social',Activity:'magic',DailySupplies:'quests',AccountBonuses:'magic',RewardsInbox:'quests',NewUnlocks:'events',Quests:'quests',Companions:'companions',Skills:'gathering',Events:'events',Friends:'social',Guild:'social',Settings:'inventory',Arena:'combat',Rankings:'combat',Collections:'events',ResourceCodex:'crafting',SkillGuide:'quests',Profile:'magic',MasteryHall:'gathering',AdventurersJournal:'quests',Bestiary:'combat',WorldMilestones:'quests',Store:'inventory',ClassCodex:'magic'};
function MoreIcon({id,size=28,muted=false,tintOverride}:{id:MoreDestination;size?:number;muted?:boolean;tintOverride?:string}){
 const C=useGameTheme(),tint=tintOverride??gameplayAccentV2(C,accountDomains[id]),custom=customAccountIcons[id];return custom?<LineworkIcon name={custom} size={size} muted={muted} tint={tint}/>:<ThemedNavigationIcon destination={iconForDestination(id)} size={size} muted={muted} tint={tint}/>;
}
function itemMeta(language:GameState['settings']['language'],id:MoreDestination){
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

  switch(id){
    case 'Dungeon':return {title:a('Dungeons'),description:a('Browse dungeons, prepare Echoes and join expeditions')};
    case 'Home':return {title:a("Home"),description:a("Current activity and account overview")};
    case 'Party':return {title:a("Party"),description:a("Your team, weekly contracts, invites and chat")};
    case 'Recruitment':return {title:a("Recruitment"),description:a("Find Parties, players and Guilds")};
    case 'Activity':return {title:a("Characters"),description:a("Switch, reroll or safely delete characters")};
    case 'DailySupplies':return {title:a("Daily Supplies"),description:a("28-claim track and +10% activity boosts")};
    case 'AccountBonuses':return {title:a("Account Bonuses"),description:a("Permanent and temporary modifiers")};
    case 'RewardsInbox':return {title:a("Rewards Inbox"),description:a("Unclaimed party, guild, dungeon and event rewards")};
    case 'Quests':return {title:t(language,'more.quests'),description:questJournalText(language,'Daily, weekly and monthly quests and contracts')};
    case 'Companions':return {title:a("Companions"),description:a("Train, equip and master your roster")};
    case 'Skills':return {title:t(language,'more.skills'),description:t(language,'more.skillsDescription')};
    case 'Events':return {title:a("Event hub"),description:a("Annual festival calendar and past event history")};
    case 'Friends':return {title:t(language,'more.friends'),description:t(language,'more.friendsDescription')};
    case 'Guild':return {title:t(language,'more.guild'),description:t(language,'more.guildDescription')};
    case 'Store':return {title:a("Store"),description:a("VIP, VIP+, Supporter and purchase restore")};
    case 'Settings':return {title:t(language,'more.settings'),description:t(language,'more.settingsDescription')};
    case 'Arena':return {title:a("Arena"),description:a("Three-character squad mode · In Development")};
    case 'Rankings':return {title:a("Leaderboards"),description:a("Server-calculated prestige boards")};
    case 'Collections':return {title:a("Collections"),description:a("Collectibles and account bonuses")};
    case 'ResourceCodex':return {title:a('Codex'),description:a('Browse resources, companion materials and crafting recipes')};
    case 'ClassCodex':return {title:classCodexText(language,'Class Codex'),description:classCodexText(language,'Roles, damage scaling and builds')};
    case 'SkillGuide':return {title:skillGuideUi(language,'Skill Guide'),description:skillGuideUi(language,'Browse skills, training and unlocks.')};
    case 'Profile':return {title:a("Profile"),description:a("Identity, showcase and customization")};
    case 'NewUnlocks':return {title:a('New Unlocks'),description:a('Titles, pets, emotes and profile cosmetics you earned.')};
    case 'MasteryHall':return {title:a("Mastery Hall"),description:a("Account-wide R50 profession records and prestige")};
    case 'AdventurersJournal':return {title:questJournalText(language,'Journal'),description:questJournalText(language,'Story chapters, discoveries and records')};
    case 'Bestiary':return {title:a("Monster Codex"),description:a("Creatures, enemy types, drops and mastery")};
    case 'WorldMilestones':return {title:a("World Milestones"),description:a("Recent public achievements across Veldryn")};
  }
}

const LIVE_MODE_TITLES:Record<LiveMode,LiveModeTextKey>={world_boss:'World Bosses',player_market:'Player Market'};
const LIVE_MODE_ICONS:Record<LiveMode,keyof typeof navigationLinework>={world_boss:'roadmapWorldBoss',player_market:'roadmapPlayerMarket'};
const LIVE_MODE_DOMAINS:Record<LiveMode,GameplayDomainV2>={world_boss:'combat',player_market:'inventory'};
export function MoreScreen({language,character,accountStatus='local',onNavigate,onOpenAdminQa,onOpenUpdates,onOpenRoadmap,onOpenGuildProjects,onOpenFeaturePreview,liveModes=[],onOpenLiveMode,newReleaseAvailable=false,companionAttention=false,companionUnlocked=true,lockedDestinations={},dailySuppliesAttention=false,friendRequestCount=0,guildAttentionCount=0,guildProjectRewardCount=0,socialAttentionCount=0,newUnlockCount=0,questRewardCount=0,journalRewardCount=0,characterSlotReady,unlockNoticeScope,unlockPopupDestinations=[]}:{unlockPopupDestinations?:readonly ProgressiveAccountDestination[];unlockNoticeScope?:string;characterSlotReady?:number;language:GameState['settings']['language'];character?:GameState['character'];accountStatus?:'guest'|'pending'|'linked'|'local';onNavigate:(destination:MoreDestination)=>void;onOpenAdminQa?:()=>void;onOpenUpdates?:(mode:ReleaseNoteMode)=>void;onOpenRoadmap?:()=>void;onOpenGuildProjects?:()=>void;onOpenFeaturePreview?:(route:FeatureHubPreviewRoute)=>void;liveModes?:readonly LiveMode[];onOpenLiveMode?:(mode:LiveMode)=>void;newReleaseAvailable?:boolean;companionAttention?:boolean;companionUnlocked?:boolean;lockedDestinations?:Partial<Record<MoreDestination,string>>;dailySuppliesAttention?:boolean;friendRequestCount?:number;guildAttentionCount?:number;guildProjectRewardCount?:number;socialAttentionCount?:number;newUnlockCount?:number;questRewardCount?:number;journalRewardCount?:number}){
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),singleColumn=width<350||fontScale>=1.25||(language==='de'&&width<=380);
  const [expandedModules,setExpandedModules]=useState(rememberedModules);
  const selectedLayout=useAccountLayout(),presentation=accountLayoutPresentation(selectedLayout,width,fontScale,language);
  const compactUtilities=width>=375&&fontScale<1.2;
  const navText=(key:AccountNavigationCopy)=>accountNavigationText(language,key);
  const className=CLASSES.find(row=>row.id===character?.classId)?.name??character?.classId??'';
  const toggleSection=(id:AccountModuleId)=>{
    const next=new Set(rememberedModules);
    if(next.has(id))next.delete(id);else next.add(id);
    rememberedModules=next;
    setExpandedModules(next);
  };
  const lockedReason=(id:MoreDestination)=>(lockedDestinations[id]?a(lockedDestinations[id]!):undefined)??(id==='Companions'&&!companionUnlocked?a("Complete Into Ironwood (Level 10)."):'');
  const attentionLabel=(id:MoreDestination)=>{
    if(lockedReason(id))return '';
    if(id==='Activity'&&characterSlotReady)return characterRosterText(language,'Character slot {count} is ready. Create your next character.',{count:characterSlotReady});
    if(id==='AdventurersJournal'&&journalRewardCount>0)return questJournalText(language,'{count} chapter rewards ready',{count:journalRewardCount});
    if(id==='Quests'&&questRewardCount>0)return a('{count} quest rewards ready',{count:questRewardCount});
    if(id==='Party'&&socialAttentionCount>0)return a('{count} Party updates',{count:socialAttentionCount});
    if(id==='Friends'&&friendRequestCount>0)return a('{count} incoming friend requests',{count:friendRequestCount});
    if(id==='Guild'&&guildAttentionCount>0)return a('{count} guild updates',{count:guildAttentionCount});
    if(id==='Companions'&&companionUnlocked&&companionAttention)return a("companion actions ready");
    if(id==='DailySupplies'&&dailySuppliesAttention)return a("Daily Supplies ready");
    if(id==='NewUnlocks'&&newUnlockCount>0)return a('{count} new unlocks',{count:newUnlockCount});
    return '';
  };
  const attention=(id:MoreDestination)=>{
    if(lockedReason(id))return null;
    if(id==='Activity'&&characterSlotReady)return <AttentionDot label={characterRosterText(language,'Character slot {count} is ready. Create your next character.',{count:characterSlotReady})}/>;
    if(id==='AdventurersJournal'&&journalRewardCount>0)return <AttentionCount count={journalRewardCount} label={questJournalText(language,'{count} chapter rewards ready',{count:journalRewardCount})}/>;
    if(id==='Quests'&&questRewardCount>0)return <AttentionCount count={questRewardCount} label={a('{count} quest rewards ready',{count:questRewardCount})}/>;
    if(id==='Party'&&socialAttentionCount>0)return <AttentionCount count={socialAttentionCount} label={a("Party updates")}/>;
    if(id==='Friends'&&friendRequestCount>0)return <AttentionCount count={friendRequestCount} label={a("Incoming friend requests")}/>;
    if(id==='Guild'&&guildAttentionCount>0)return <AttentionCount count={guildAttentionCount} label={a("Guild updates")}/>;
    if(id==='Companions'&&companionUnlocked&&companionAttention)return <AttentionDot label={a("Companion actions ready")}/>;
    if(id==='DailySupplies'&&dailySuppliesAttention)return <AttentionDot label={a("Daily Supplies ready")}/>;
    if(id==='NewUnlocks'&&newUnlockCount>0)return <AttentionCount count={newUnlockCount} label={a('New Unlocks')}/>;
    return null;
  };
  const attentionPriority:MoreDestination[]=['Activity','NewUnlocks','AdventurersJournal','Quests','DailySupplies','Companions','Party','Friends','Guild'];
  const visibleDestination=(id:MoreDestination)=>(id!=='Rankings'||RANKINGS_RELEASED)&&!lockedReason(id);
  const attentionDestinations=attentionPriority.filter(id=>visibleDestination(id)&&!!attentionLabel(id));
  const reveal=useAccountNavigationReveal(unlockNoticeScope,PROGRESSIVE_ACCOUNT_DESTINATIONS.filter(visibleDestination),unlockPopupDestinations);
  const revealIds=reveal.ids.filter(visibleDestination);
  const attentionTotal=Number(!!characterSlotReady&&!lockedReason('Activity'))+(lockedReason('AdventurersJournal')?0:journalRewardCount)+(lockedReason('Quests')?0:questRewardCount)+(lockedReason('Party')?0:socialAttentionCount)+(lockedReason('Friends')?0:friendRequestCount)+(lockedReason('Guild')?0:guildAttentionCount)+Number(!lockedReason('Companions')&&companionAttention)+Number(!lockedReason('DailySupplies')&&dailySuppliesAttention)+newUnlockCount;
  return <ScrollView testID={'account-layout-view-'+presentation} contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <TutorialBeacon id="more-shortcuts"><View style={s.header}><Text accessibilityRole="header" style={s.heading}>{a("Account")}</Text>{attentionTotal>0?<View accessible accessibilityLabel={`${attentionTotal} ${a("NEEDS ATTENTION")}`} style={s.headerAttention}><Text style={s.headerAttentionValue}>{attentionTotal>99?'99+':attentionTotal}</Text></View>:null}</View></TutorialBeacon>

    {character&&<View style={s.profileCard}>
      <View style={s.profileAvatar}><Image accessible={false} source={classEmblemIconArtwork[character.classId]} resizeMode="contain" style={s.avatarArt}/></View>
      <View style={s.profileCopy}><Text numberOfLines={1} style={s.profileName}>{character.name}</Text><Text numberOfLines={2} style={s.profileMeta}>{className} · {a('Level')} {character.level}</Text>
        <Text style={[s.profileStatus,accountStatus==='linked'&&s.profileLinked]}>{accountStatus==='guest'?a('Guest account'):accountStatus==='pending'?a('Account setup pending'):accountStatus==='linked'?a('Linked account'):a('Local character')}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={a('Profile')} onPress={()=>onNavigate('Profile')} style={({pressed})=>[s.profileAction,pressed&&s.pressed]}><Text style={s.profileActionText}>{a('Profile')}</Text></Pressable>
    </View>}
    {(accountStatus==='guest'||accountStatus==='pending')?<Pressable accessibilityRole="button" accessibilityLabel={a('Secure guest account')} accessibilityHint={a('Open Account settings to add an email and protect your progress.')} onPress={()=>onNavigate('Settings')} style={({pressed})=>[s.securityCard,pressed&&s.pressed]}>
     <View style={s.securityIcon}><Text style={s.securityIconText}>◇</Text></View>
     <View style={s.flex}><Text style={s.securityTitle}>{a('Secure your progress')}</Text><Text style={s.securityDescription}>{a(accountStatus==='pending'?'Complete email verification or password setup in Account settings.':'Link an email to protect access to this guest account.')}</Text></View>
     <Text style={s.securityArrow}>›</Text>
    </Pressable>:null}
    <View style={s.accountShortcutRow}>
     <Pressable accessibilityRole="button" accessibilityLabel={a('Store')} accessibilityHint={a('Open the Veldryn Store')} onPress={()=>onNavigate('Store')} style={({pressed})=>[s.accountShortcut,!compactUtilities&&s.utilityHalf,pressed&&s.pressed]}>
      <LineworkIcon name="store" size={20} tint={gameplayAccentV2(C,accountDomains.Store)}/><Text style={s.utilityLabel}>{a('Store')}</Text>
     </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={t(language,'more.settings')} onPress={()=>onNavigate('Settings')} style={({pressed})=>[s.accountShortcut,!compactUtilities&&s.utilityHalf,pressed&&s.pressed]}>
      <LineworkIcon name="settings" size={20} tint={gameplayAccentV2(C,accountDomains.Settings)}/><Text style={s.utilityLabel}>{t(language,'more.settings')}</Text>
     </Pressable>
     {onOpenRoadmap?<Pressable accessibilityRole="button" accessibilityLabel={a('Community Roadmap')} accessibilityHint={a('Vote on upcoming features and improvements')} onPress={onOpenRoadmap} style={({pressed})=>[s.accountShortcut,!compactUtilities&&s.utilityHalf,pressed&&s.pressed]}>
      <LineworkIcon name="world" size={20} tint={gameplayAccentV2(C,'inventory')}/><Text style={s.utilityLabel}>{navText('roadmap')}</Text>
     </Pressable>:null}
     <DiscordButton label={a('Join Discord')} displayLabel={navText('discord')} compact style={[s.discordShortcut,!compactUtilities&&s.utilityHalf]} onPress={()=>void Linking.openURL('https://discord.gg/cnUDHhQ7Qb')}/>
    </View>
    {onOpenUpdates?<View style={s.accountShortcutRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={a("Update Highlights")} accessibilityHint={a("New features and major improvements")} onPress={()=>onOpenUpdates('highlights')} style={({pressed})=>[s.accountShortcut,s.utilityHalf,pressed&&s.pressed]}>
        <LineworkIcon name="events" size={22} tint={gameplayAccentV2(C,'events')}/><Text style={s.utilityLabel}>{navText('highlights')}</Text>{newReleaseAvailable?<AttentionDot label={a("New update available")}/>:null}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={a("Detailed Patch Notes")} accessibilityHint={a("Full changes, balancing and fixes")} onPress={()=>onOpenUpdates('details')} style={({pressed})=>[s.accountShortcut,s.utilityHalf,pressed&&s.pressed]}>
        <LineworkIcon name="journal" size={22} tint={C.muted}/><Text style={s.utilityLabel}>{navText('patchNotes')}</Text>
      </Pressable>
    </View>:null}
    {liveModes.length>0&&onOpenLiveMode?<View style={s.directGroup}>
       <Text accessibilityRole="header" style={s.sectionLabel}>{liveModeText(language,'Early access').toLocaleUpperCase(language)}</Text>
       <View style={s.tileGrid}>{liveModes.map(mode=>{const title=liveModeText(language,LIVE_MODE_TITLES[mode]);return <Pressable key={mode} testID={'live-mode-'+mode} accessibilityRole="button" accessibilityLabel={title} onPress={()=>onOpenLiveMode(mode)} style={({pressed})=>[s.tileCell,(singleColumn||liveModes.length===1)&&s.fullTile,pressed&&s.modulePressed]}>
        <LineworkIcon name={LIVE_MODE_ICONS[mode]} size={24} tint={gameplayAccentV2(C,LIVE_MODE_DOMAINS[mode])}/><Text style={s.moduleRowTitle}>{title}</Text>
       </Pressable>;})}</View>
      </View>:null}
    {FEATURE_HUB_QA_ENABLED&&onOpenFeaturePreview?<View style={s.quickSection}>
       <Text style={s.sectionLabel}>FEATURE HUB QA · DEVELOPER ONLY</Text>
       {([
        ['WorldBossPreview','World Bosses'],
        ['PartyEventPreview','Party Events'],
        ['PlayerMarketPreview','Player Market'],
       ] as const).map(([route,label])=><Pressable key={route} accessibilityRole="button" accessibilityLabel={'Preview '+label} onPress={()=>onOpenFeaturePreview(route)} style={({pressed})=>[s.releaseRow,pressed&&s.pressed]}>
        <Text style={s.releaseTitle}>{label} · Preview</Text><Text style={s.sectionChevron}>›</Text>
       </Pressable>)}
      </View>:null}
    {attentionDestinations.includes('Activity')?<Pressable testID="account-character-slot-ready" accessibilityRole="button" accessibilityLabel={attentionLabel('Activity')} onPress={()=>onNavigate('Activity')} style={({pressed})=>[s.readyAction,pressed&&s.modulePressed]}>
      <MoreIcon id="Activity" size={24}/><Text style={s.readyText}>{attentionLabel('Activity')}</Text><UiIcon name="next" size={18}/>
    </Pressable>:null}
    {guildProjectRewardCount>0&&onOpenGuildProjects&&visibleDestination('Guild')?<Pressable accessibilityRole="button"
        accessibilityLabel={a('Guild Project reward ready')} accessibilityHint={a('Open Guild Projects to claim')}
        onPress={onOpenGuildProjects} style={({pressed})=>[s.guildClaimAction,pressed&&s.pressed]}>
      <MoreIcon id="Guild" size={25}/><View style={s.flex}><Text style={s.guildClaimTitle}>{a('Guild Project reward ready')}</Text><Text style={s.guildClaimDetail}>{a('Open Guild Projects to claim')}</Text></View>
      <AttentionCount count={guildProjectRewardCount} label={a('Guild Project rewards ready')}/><UiIcon name="next" size={18}/>
    </Pressable>:null}
    {revealIds.length>0?<View style={s.reveal} accessibilityLiveRegion="polite">
      <Pressable accessibilityRole="button" accessibilityLabel={navText('new')+': '+revealIds.map(id=>itemMeta(language,id).title).join(' · ')} onPress={()=>{reveal.dismiss();onNavigate(revealIds[0]);}} style={s.revealAction}><Text style={s.readyText}>{navText('new')}</Text>
       <Text style={s.moduleSummary}>{revealIds.map(id=>itemMeta(language,id).title).join(' · ')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={navText('dismiss')} onPress={reveal.dismiss} style={s.closeReveal}><Text style={s.moduleChevron}>×</Text></Pressable>
    </View>:null}
    <View style={s.modules}>
      {sections.map(section=>{
        // Profile and Store already have permanent direct header shortcuts.
        const items=section.items.filter(visibleDestination).filter(id=>id!=='Profile'&&id!=='Store');
        if(!items.length)return null;
        const expanded=expandedModules.has(section.id),tint=gameplayAccentV2(C,section.domain);
        const pending=items.filter(id=>!!attentionLabel(id)).length;
        const summary=items.slice(0,3).map(id=>itemMeta(language,id).title).join(' · ');
        const renderDestination=(id:MoreDestination,index:number)=>{
          const meta=itemMeta(language,id),alert=attentionLabel(id);
          const glyph=presentation==='glyph',tiles=presentation==='tiles';
          const short=shortDestinationLabels[id];
          return <Pressable key={id} testID={'account-destination-'+id} accessibilityRole="button"
            accessibilityLabel={alert?meta.title+', '+alert:meta.title} accessibilityHint={meta.description}
            onPress={()=>onNavigate(id)}
            style={({pressed})=>[glyph?s.glyphCell:tiles?s.tileCell:s.moduleRow,tiles&&index===items.length-1&&items.length%2===1&&s.fullTile,glyph&&index>0&&s.glyphDivider,pressed&&s.modulePressed]}>
            <MoreIcon id={id} size={glyph?26:24}/>
            {glyph?<Text style={s.glyphTitle}>{short?navText(short):meta.title}</Text>:<Text style={s.moduleRowTitle}>{meta.title}</Text>}
            {glyph?<View style={s.glyphBadge}>{attention(id)}</View>:attention(id)}
            {presentation==='dropdown'?<UiIcon name="next" size={16}/>:null}
          </Pressable>;
        };
        return presentation==='dropdown'?<View key={section.id} testID={'account-section-'+section.id} style={s.module}>
          <Pressable testID={'account-module-'+section.id} accessibilityRole="button"
            accessibilityLabel={a(section.label)+(pending?', '+pending+' '+a('NEEDS ATTENTION'):'')}
            accessibilityHint={summary} accessibilityState={{expanded}}
            onPress={()=>toggleSection(section.id)}
            style={({pressed})=>[s.moduleHeader,{borderLeftColor:tint},pressed&&s.modulePressed]}>
            <View style={[s.moduleIcon,{borderColor:tint}]}><MoreIcon id={section.icon} size={24} tintOverride={tint}/></View>
            <View style={s.flex}><Text style={[s.moduleTitle,{color:tint}]}>{a(section.label)}</Text>
              <Text numberOfLines={singleColumn?undefined:2} style={s.moduleSummary}>{summary}</Text></View>
            {pending>0?<AttentionCount count={pending} label={a('NEEDS ATTENTION')}/>:<Text style={s.moduleCount}>{items.length}</Text>}
            <Text accessible={false} style={s.moduleChevron}>{expanded?'⌃':'⌄'}</Text>
          </Pressable>
          {expanded&&<View style={s.moduleBody}>{items.map(renderDestination)}</View>}
        </View>:<View key={section.id} testID={'account-section-'+section.id} style={s.directGroup}>
          <Text accessibilityRole="header" style={[s.directHeading,{color:tint}]}>{a(section.label)}</Text>
          <View style={presentation==='glyph'?s.glyphGrid:presentation==='tiles'?s.tileGrid:s.module}>{items.map(renderDestination)}</View>
        </View>;
      })}
    </View>
    {onOpenAdminQa?<View style={s.section}><Text style={s.sectionLabel}>{a("DEVELOPER")}</Text><Pressable accessibilityRole="button" accessibilityLabel={a("Open Admin QA Console")} onPress={onOpenAdminQa} style={({pressed})=>[s.devCard,pressed&&s.pressed]}><ThemedNavigationIcon destination="Character" size={32}/><View style={s.devCopy}><Text style={s.title}>{a("Admin QA Console")}</Text><Text style={s.description}>{a("Full-content, crafting and dungeon test profile")}</Text></View><UiIcon name="next" size={18}/></Pressable></View>:null}
    <RateAppCard language={language}/>
  </ScrollView>;
}

function AttentionDot({label}:{label:string}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <View accessible={false} accessibilityLabel={label} style={s.attentionDot}/>}
function AttentionCount({count,label}:{count:number;label:string}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <View accessible={false} accessibilityLabel={`${count} ${label}`} style={s.attentionCount}><Text style={s.attentionCountText}>{count>99?'99+':count}</Text></View>}
function makeStyles(C:ThemeColors){return StyleSheet.create({
  profileCard:{flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:C.lineStrong,borderRadius:12,backgroundColor:C.panelRaised,padding:12},
  profileAvatar:{width:61,height:64,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.selectionLine,borderRadius:9,backgroundColor:C.stage},
  avatarArt:{height:54,width:54},profileCopy:{flex:1,minWidth:0,gap:3},
  profileName:{fontSize:19,lineHeight:24,fontWeight:'800',color:C.text},profileMeta:{fontSize:11,lineHeight:16,color:C.muted},
  profileStatus:{fontSize:10,fontWeight:'800',color:C.warning},profileLinked:{color:C.good},
  profileAction:{minHeight:48,minWidth:65,alignItems:'center',justifyContent:'center',backgroundColor:C.secondaryButton,borderWidth:1,borderColor:C.secondaryButtonBorder,borderRadius:9,paddingHorizontal:9},
  profileActionText:{fontSize:11,fontWeight:'800',color:C.secondaryButtonText},
  securityCard:{minHeight:68,flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:1,borderColor:C.warning,borderRadius:10,backgroundColor:C.warningSurface},
  securityIcon:{width:37,height:37,alignItems:'center',justifyContent:'center',borderRadius:9,borderWidth:1,borderColor:C.warning},
  securityIconText:{fontSize:23,color:C.warning},securityTitle:{fontSize:12,fontWeight:'800',color:C.text},securityDescription:{fontSize:10,lineHeight:15,color:C.muted,marginTop:3},securityArrow:{fontSize:23,color:C.warning},
  quickSection:{gap:8,paddingTop:7},
  sectionChevron:{color:C.accent,fontSize:20,fontWeight:'800',marginLeft:'auto'},
  modules:{gap:8},
  directGroup:{gap:4},
  directHeading:{fontSize:11,fontWeight:'900',letterSpacing:.35},
  glyphGrid:{flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,overflow:'hidden'},
  glyphCell:{flex:1,minWidth:0,minHeight:62,alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:3,paddingVertical:6},
  glyphDivider:{borderLeftWidth:StyleSheet.hairlineWidth,borderLeftColor:C.line},
  glyphTitle:{fontSize:11,fontWeight:'700',color:C.text,textAlign:'center',flexShrink:1},
  glyphBadge:{position:'absolute',top:3,right:3},
  tileGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  tileCell:{flexGrow:1,flexBasis:'46%',minWidth:0,minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:8,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
  fullTile:{flexBasis:'100%'},
  readyAction:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:C.selectionLine,backgroundColor:C.selection,borderRadius:radii.md,padding:8},
  readyText:{fontSize:12,fontWeight:'800',color:C.text,flex:1,minWidth:0},
  reveal:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,paddingLeft:10,borderWidth:1,borderColor:C.selectionLine,borderRadius:radii.md,backgroundColor:C.selection},
  revealAction:{flex:1,minWidth:0,minHeight:48,justifyContent:'center',paddingVertical:6},
  closeReveal:{minHeight:48,minWidth:48,alignItems:'center',justifyContent:'center'},

  module:{borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,overflow:'hidden'},
  moduleHeader:{minHeight:48,flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:10,paddingVertical:9,borderLeftWidth:3,backgroundColor:C.panel2},
  moduleIcon:{width:38,height:38,alignItems:'center',justifyContent:'center',borderWidth:StyleSheet.hairlineWidth,borderRadius:9,backgroundColor:C.panel},
  moduleTitle:{fontSize:14,fontWeight:'800'},
  moduleSummary:{fontSize:11,color:C.muted,marginTop:3},
  moduleCount:{fontSize:11,color:C.muted,fontWeight:'700',minWidth:18,textAlign:'center'},
  moduleChevron:{fontSize:20,color:C.muted,width:20,textAlign:'center',fontWeight:'700'},
  moduleBody:{backgroundColor:C.panel},
  moduleRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:13,paddingVertical:9,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
  moduleRowTitle:{flex:1,minWidth:0,fontSize:13,fontWeight:'700',color:C.text},
  modulePressed:{opacity:.72},

  root:{padding:spacing.md,gap:10,paddingBottom:spacing.xl},
  flex:{flex:1,minWidth:0},
  header:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingHorizontal:3},
  heading:{...typography.hero,color:C.text},
  headerAttention:{minWidth:28,height:28,alignItems:'center',justifyContent:'center',paddingHorizontal:7,borderWidth:1,borderColor:C.notification,borderRadius:14,backgroundColor:C.badSurface},
  headerAttentionValue:{fontSize:12,color:C.notification,fontWeight:'900'},
  releaseRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,borderRadius:radii.md,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,backgroundColor:C.panel},
  accountShortcutRow:{flexDirection:'row',flexWrap:'wrap',gap:6},
  utilityHalf:{flexBasis:'46%'},utilityLabel:{fontSize:12,fontWeight:'700',color:C.text,flex:1,minWidth:0},
  discordShortcut:{flex:1,paddingHorizontal:6},
  accountShortcut:{flex:1,minWidth:0,minHeight:48,flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:6,paddingVertical:6,borderRadius:radii.md,borderWidth:StyleSheet.hairlineWidth,borderColor:C.line,backgroundColor:C.panel},
  releaseTitle:{...typography.bodyStrong,color:C.text,flex:1},
  section:{gap:6,marginTop:4},
  sectionLabel:{...typography.caption,color:C.accentSoft,fontWeight:'900',letterSpacing:.7},
  guildClaimAction:{minHeight:55,flexDirection:'row',alignItems:'center',gap:9,padding:10,borderWidth:1,borderColor:C.selectionLine,borderRadius:10,backgroundColor:C.panel},
  guildClaimTitle:{fontSize:12,fontWeight:'800',color:C.text},
  guildClaimDetail:{fontSize:10,color:C.muted,marginTop:3},
  title:{...typography.bodyStrong,color:C.text,fontSize:12.5},
  pressed:{opacity:.72,transform:[{translateY:1}]},
  attentionDot:{width:10,height:10,borderRadius:5,backgroundColor:C.notification,borderWidth:1,borderColor:C.notificationText},
  attentionCount:{minWidth:22,height:22,paddingHorizontal:5,borderRadius:11,backgroundColor:C.notification,alignItems:'center',justifyContent:'center'},
  attentionCountText:{fontSize:9,lineHeight:11,color:C.notificationText,fontWeight:'900'},
  devCard:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,padding:10,borderWidth:StyleSheet.hairlineWidth,borderStyle:'dashed',borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
  devCopy:{flex:1,minWidth:0,gap:2},
  description:{...typography.caption,color:C.muted,fontSize:10,lineHeight:13},
});}
