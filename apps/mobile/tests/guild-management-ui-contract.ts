import {GUILD_UNLOCK_LEVEL,GUILD_JOIN_LEVEL} from '../src/core/feature-unlocks';
import {guildAccessError,guildJoinRequirementText,guildLevelsRemaining,requiredGuildJoinLevel} from '../src/core/guild-join-eligibility';
import {guildDiscoveryText,germanGuildDiscoveryMessage,germanGuildDiscoveryRows} from '../src/i18n/guild-discovery-de';
export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const app=read('App.tsx');
const screen=read('src/screens/GuildScreen.tsx');
const navigation=read('src/components/GuildNavigation.tsx');
const management=read('src/components/OnlineGuildManagement.tsx');
const customization=read('src/components/OnlineGuildCustomizationPanel.tsx');
const identity=read('src/components/GuildIdentitySummary.tsx');
const homeActions=read('src/components/GuildHomeActions.tsx');
const hall=read('src/components/OnlineGuildHallPanel.tsx');
const discovery=read('src/components/GuildDiscoveryFlow.tsx');
const onlineSocial=read('src/online/social.ts');

// German display coverage: source keys, interpolation, immutable identifiers and runtime eligibility messages.
const placeholders=(source:string)=>(source.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g)??[]).sort().join('|');
for(const [source,translated] of Object.entries(germanGuildDiscoveryRows)){
 ok(translated.trim().length>0&&placeholders(source)===placeholders(translated),'German discovery placeholder parity: '+source);
 ok(guildDiscoveryText('en',source)===source,'English discovery source: '+source);
 for(const language of ['es','nl','it','fr','ru','tr','id','pt','zh'] as const)ok(placeholders(guildDiscoveryText(language,source))===placeholders(source),'Discovery placeholder parity: '+language+' '+source);
}
ok(guildDiscoveryText('de','Find a Guild')==='Gilde finden','German welcome copy');
ok(guildDiscoveryText('de','View {name} Guild details',{name:'{count} [ABC]'})==='Gildendetails zu {count} [ABC] ansehen','Guild identity must be interpolated literally');
ok(germanGuildDiscoveryMessage('de',guildJoinRequirementText(6)).includes('Noch 1 Stufe'),'Singular remaining level in German');
ok(germanGuildDiscoveryMessage('de',guildJoinRequirementText(10,15)).includes('Noch 5 Stufen'),'Guild-specific level requirement');
ok(germanGuildDiscoveryMessage('de',guildAccessError(new Error('MINIMUM_LEVEL_15'))).includes('Stufe 15'),'German server level rejection');
ok(germanGuildDiscoveryMessage('de','ABC is available')==='ABC ist verfügbar','Tag value unchanged');
ok(germanGuildDiscoveryMessage('de','unrecognized backend text {name}')==='unrecognized backend text {name}','Unknown error text preserved');
ok(germanGuildDiscoveryMessage('en',guildJoinRequirementText(6))===guildJoinRequirementText(6),'Non-German level explanation preserved');
ok(discovery.includes('{selected.motto||tr(')&&discovery.includes('{guild.motto}')&&discovery.includes('{invite.guildName}'),'Guild names and motto remain player-authored');

ok(GUILD_UNLOCK_LEVEL===7&&GUILD_JOIN_LEVEL===7,'Guild browsing, joining, and creation must all unlock at Level 7');
ok(requiredGuildJoinLevel(1)===7&&requiredGuildJoinLevel(15)===15,'Guild-specific minimum may exceed Level 7, but not lower it');
ok(guildLevelsRemaining(6,1)===1&&guildLevelsRemaining(7,1)===0&&guildLevelsRemaining(9,1)===0,'Level 6 stays locked and Levels 7–9 are eligible');
ok(guildLevelsRemaining(10,15)===5&&guildLevelsRemaining(null,1)===null,'Guild-specific and unknown-level states must remain distinct');
ok(guildJoinRequirementText(6).includes('1 level to go'),'Level 6 should receive a clear progress explanation');
ok(guildAccessError(new Error('GUILD_LEVEL_7_REQUIRED')).includes('Reach Level 7'),'Backend level rejection must be human readable');
ok(guildAccessError(new Error('MINIMUM_LEVEL_15')).includes('Level 15'),'Per-Guild minimum level rejection must be human readable');
ok(guildAccessError(new Error('guild_full')).includes('full'),'Other Guild rejection types must stay actionable');
ok(guildAccessError({message:'LINK_ACCOUNT_REQUIRED',code:'P0001',details:null,hint:null}).includes('Link your guest account'),'PostgREST structured errors must preserve link-account guidance');
ok(guildAccessError({message:'GUILD_TAG_TAKEN',code:'P0001'}).includes('no longer available'),'Concurrent tag reservations must be actionable');
ok(guildAccessError({})==='Guild service unavailable. Please retry.','Unknown objects must not render as object Object');
ok(onlineSocial.includes("from('characters').select('level').eq('account_id',session.user.id)"),'Membership eligibility must use the highest level among this account\'s characters');
ok(discovery.includes("disabled={busy||levelLoading||levelLocked(selected.minimum_level)"),'Join/apply buttons must block accounts below Level 7');
ok(discovery.includes("disabled={busy||levelLoading||levelLocked()"),'Guild creation must block accounts below Level 7');
ok(discovery.includes("levelLocked(invite.minimumLevel)"),'Guild invitation acceptance must respect global and Guild-specific requirements');

const memberIdentity=read('src/components/GuildMemberIdentity.tsx');
const pve=read('src/components/OnlineGuildPve.tsx')+read('src/components/GuildRaidEncounter.tsx')+read('src/components/GuildRaidTheater.tsx');

for(const [name,source] of [['GuildScreen',screen],['OnlineGuildManagement',management],['OnlineGuildCustomizationPanel',customization],['GuildIdentitySummary',identity],['OnlineGuildHallPanel',hall],['OnlineGuildPve',pve]] as const){
 ok(source.includes('useGameTheme'),name+' must use the active UI theme');
 ok((source.includes('ThemeColors')||source.includes('C=useGameTheme()')),name+' must build theme-aware styling');
 ok(!source.includes("import {C,")&&!source.includes("import {C}"),name+' must not regress to the static Veldryn palette');
}

ok(app.includes("import {OnlineGuildHallPanel}"),'App must wire the server-backed Guild Hall');
ok(app.includes("import {OnlineGuildCustomizationPanel}"),'App must wire server-backed Guild customization');
ok(app.includes('onlineHall={<OnlineGuildHallPanel/>}'),'Guild screen must receive Guild Hall content');
ok(app.includes('onlineCustomize={<OnlineGuildCustomizationPanel/>}'),'Guild screen must receive Guild customization content');

for(const label of ['Home','PvE','Roster','Activities','Hall','Chat','Manage'])ok(screen.includes("'"+label+"'"),'Consolidated online Guild tabs must include '+label);
ok(screen.includes("onlineSection==='Roster'?")&&screen.includes('cloneElement(onlineManagement'),'Roster tab must render authoritative Guild management');
ok(screen.includes("onlineSection==='Hall'?<View")&&screen.includes('cloneElement(onlineHall')&&hall.includes("['Overview','Construction','Bank','Shop','Legacy']")&&hall.includes("section==='Shop'")&&!hall.includes("section==='Skills'?"),'Guild Hall must expose Shop directly without duplicating the Skills screen');
ok(screen.includes('<OnlineGuildMusterPanel onOpenRaid={')&&screen.includes("onlineSection==='PvE'?(isValidElement")&&screen.includes('cloneElement(onlinePve,{headerHelp:headerGuide,raidScope:JSON.stringify('),"Guild navigation must preserve Muster and a dedicated PvE destination");
ok(screen.includes("onlineSection==='Manage'?<View")&&screen.includes('cloneElement(onlineCustomize,{onDirtyChange:setAppearanceDirty,onAppearanceSaved:refreshAppearance,onSavingChange:setAppearanceSaving}'),'Manage must preserve member Guild appearance customization');
ok(!screen.includes('{onlineDirectory}')&&!screen.includes('Directory & Creation'),'Joined members must not be offered guild creation inside Guild management');
ok(screen.includes('title={st("Guild Appearance")}'),'Manage must keep a clear identity hierarchy');
ok(screen.includes("guildMembership==='none'")&&screen.includes('<GuildDiscoveryFlow onJoined=')&&screen.includes('setGuildTourJustJoined(true)')&&screen.includes('reloadGuildMembership()'),'Nonmembers must only see the dedicated recruitment flow');
ok(screen.includes('myGuild()')&&screen.includes("guildMembership==='loading'"),'Guild membership must be checked before mounting member-only screens');
ok(discovery.includes("searchOnlineGuilds(search,filter)")&&discovery.includes('Search Guild name or TAG'),'Discovery must search server-side by name or TAG');
ok(discovery.includes('Create Guild')&&discovery.includes('guildTagAvailability')&&discovery.includes('requestGuildMembership'),'Discovery must support live guild creation and recruitment');
ok(discovery.includes('respondGuildInvitation')&&discovery.includes('Application sent'),'Invitations and pending applications must have clear states');
ok(screen.includes('<GuildNavigation value={onlineSection}')&&navigation.includes("GuildPrimarySection='Home'|'Hall'|'Activities'|'PvE'|'Roster'")&&navigation.includes('destinations.map(item=>'),'Member navigation must expose five focused destinations in GuildNavigation');
ok(screen.includes("root:{padding:spacing.md,gap:10"),'Online Guild shell must remain compact');
ok(discovery.includes('<GuildBoardHero title={tr("Find your people")}')&&discovery.includes('<GuildBoardHero title={tr("Found a new Guild")}')&&!discovery.includes('<GuildBoardHero title={selected.name}'),
 'Guild onboarding, previews and creation must use the existing Guild Plaza artwork rather than unrelated placeholder images');
ok(discovery.includes("pendingGuildApplications()")&&discovery.includes("guildDetails(row.guild_id)"),'Guild applicants must see their real pending Guild names when re-opening the screen');
ok(discovery.includes("setRequested(rows.map(row=>row.guild_id))")&&discovery.includes('Application pending'),
 'Pending Guild applications must survive screen remounts and prevent accidental duplicate applications');
ok(discovery.includes('accessibilityLabel={tr("Search Guild name or TAG")}')&&discovery.includes("const filters:readonly")&&discovery.includes("setTimeout("),
 'Guild discovery must be searchable, filterable, and debounced');
ok(discovery.includes('GuildCrest size={56}')&&discovery.includes('<GuildIdentitySummary name={selected.name}')&&discovery.includes('<GuildProfileFrame frameId={guild.profile_frame_id} backgroundId={guild.background_id}')&&discovery.includes('GuildCrest size={68}'),
 'Directory, details and Guild creation must have appropriately sized real banners');
ok(discovery.includes('PolicyStatus')&&discovery.includes("gameplayAccentV2(C,'social')")&&discovery.includes('C.inputBg'),
 'Guild discovery statuses, selection and input surfaces must use semantic theme colors');
ok(!/#[0-9a-fA-F]{3,8}/.test(discovery),'Guild discovery must not hardcode dark-only or light-only colors');
ok(memberIdentity.includes('myGuild,guildDetails,ownGuildMemberCount')&&memberIdentity.includes('GuildCrest size={52}'),
 'Member home must show real Guild identity, membership count and crest');
ok(memberIdentity.includes('useGameTheme')&&memberIdentity.includes('C.panelRaised')&&memberIdentity.includes('C.accentSurface')===false,
 'Member identity must use shared theme surfaces and color tokens');
ok(screen.includes('<GuildIdentityHeader guildId=')&&screen.includes('<GuildHomeActions summary=')&&screen.includes('onRoster={()=>confirmAppearanceLeave(()=>goMembers())}')&&homeActions.includes("title:st('Token Shop'),action:onShop"),
 'Guild Home must prioritize the real Guild identity, preserve Roster access and move Shop to secondary actions');
ok(read('src/components/GuildWeekBoard.tsx').includes("goalGrid:{flexDirection:'row',flexWrap:'wrap',gap:8}")&&read('src/components/GuildWeekBoard.tsx').includes("goal:{flexGrow:1,flexBasis:'45%',minWidth:140"),
 'Guild weekly cards must remain a readable, responsive two-column mobile layout');


ok(discovery.includes("guildPolicy(selected)==='FULL'")&&discovery.includes('selected.member_count'), 'Full Guilds must be labeled correctly and cannot accept new joins');
ok(onlineSocial.includes("guild_directory_v1")&&onlineSocial.includes("PGRST202"),'Guild directory must use the private-roster-safe projection and retain rollout fallback');
const capacityMigration=read('../../backend/supabase/migrations/20261128085900_guild_effective_details_projection.sql');
const guildBrowser=read('src/components/OnlineGuildBrowser.tsx');
ok(capacityMigration.includes("'member_cap',public.guild_member_cap_effective_server_v1(g.id)")&&capacityMigration.includes("'member_count',(select count(*)::integer"),'Guild details must return effective capacity and aggregate occupancy from the same server snapshot');
ok(capacityMigration.includes('auth.uid() is not null and g.id=p_guild_id')&&capacityMigration.includes('from public, anon, authenticated')&&capacityMigration.includes('to authenticated;'),'Exact Guild detail reads must be signed-in only and never return private roster rows');
ok(onlineSocial.includes("rpc('guild_details_v2',{p_guild_id:guildId})")&&!onlineSocial.includes('readGuildProjection('),'Own Guild details must not read raw guilds.member_cap');
ok(onlineSocial.includes("browseGuilds(){return searchOnlineGuilds('','all',25);}")&&onlineSocial.includes('p_limit:limit'),'Legacy browser must use the effective directory capacity with the existing result limit');
ok(memberIdentity.includes('details.member_count??await ownGuildMemberCount'),'Home occupancy must use the same server snapshot as effective capacity');
ok(discovery.includes('invite.memberCount>=invite.memberCap')&&discovery.includes("guildPolicy(selected)==='FULL'"),'Full Guild invitations and joins must not offer an active accept action');
ok(management.includes('accept&&members.length>=guild.member_cap')&&management.includes('disabled={busy||members.length>=guild.member_cap}'),'Full Guilds must reject application approval in both the handler and UI');
ok(guildBrowser.includes('disabled={busy||full||')&&guildBrowser.includes('guild.member_count>=guild.member_cap'),'Legacy directory must block joining full Guilds');
ok(screen.includes("onlineSection==='Home'?<GuildOnlineHome")&&screen.includes("onlineSection==='Roster'?"),'Hub and Roster remain separate scoped destinations while the guild identity stays persistent');
ok(management.includes('Search Guild members')&&management.includes('members.filter(member=>')&&management.includes('<GameTextInput'),
 'Guild roster search must use the shared theme-aware input and filter the authoritative roster');
ok(management.includes("view==='Safety'&&leadership")&&management.includes("Number(leadership.inactiveDays??0)>=7"),'Succession safety must stay in the explicit Membership view and emphasize only threshold warnings');

ok(customization.includes('function AppearanceEditor(')&&customization.includes('accessibilityState={{expanded}}')&&customization.includes("const [editor,setEditor]"),'Appearance keeps a single focused editor behind the preview');
ok(customization.includes('setGuild({...guild,tag:result.tag})')&&customization.includes('setTag(pendingTag)'),'Saving one edit must not erase the other unsaved draft');
ok(pve.indexOf("st('Milestone rewards')")<pve.indexOf('<ContributionScores row={row}'),'Claimable Raid rewards precede score details');
ok(customization.includes('appearanceDirty='),'Guild customization must track unsaved appearance changes');
ok(customization.includes('(appearanceDirty||tagDirty)?st("UNSAVED"):st("SAVED")'),'Guild customization must surface localized saved/unsaved state');
ok(customization.includes("disabled={busy||!appearanceDirty||!constructionArtReady}"),'Guild appearance save must only enable when something changed');
ok(customization.includes('guildBannerSourceByKey.has(entry.assetKey)')&&customization.includes('guildBorderSourceByKey.has(entry.assetKey)'),
 'Constructed Guild cosmetics must require registered artwork before player selection');
ok(customization.includes('!constructionArtReady'),
 'Missing Guild construction artwork must disable appearance saves');
const constructedCore=read('src/core/guild-customization.ts');
const customizationAssets=read('src/theme/guild-customization-assets.ts');
ok(constructedCore.includes("'guild_banner_stormwatch'")&&constructedCore.includes("'guild_frame_verdant'"),
 'Constructed banner and frame must have canonical Guild Appearance IDs');
ok(customizationAssets.includes("'banner_halloween_pumpkin_lantern'")&&customizationAssets.includes("'banner_halloween_bat_moon'"),
 'Both Veilbreak event banners must retain registered Guild Appearance artwork');
ok(constructedCore.includes("case'construction':return (s.constructionUnlockIds?.includes"),
 'Constructed Guild cosmetics must require ownership and server release flags');

ok(onlineSocial.includes("guild_construction_appearance_rewards_v1")&&onlineSocial.includes("update_guild_appearance_with_construction_v1"),
 'Guild customizer must retrieve verified construction ownership and route changes to guarded SQL');
ok(customization.includes('tagDirty='),'Guild tag changes must have a separate dirty state');
ok(customization.includes('backgroundColor:C.warningSurface'),'Permanent tag warning must be theme-safe');
ok(customization.includes('backgroundColor:C.selection'),'Selected Guild cosmetics must be theme-safe');

ok(identity.includes('plainTag')&&identity.includes('color:artBacked?nameColor.color:readableAccent(C,nameColor.color)')&&identity.includes('color:C.text'),"Guild identity must retain plain names with selected name color and theme text");
ok(hall.includes('const renderHallProgress=')&&hall.includes('levelStripes')&&hall.includes('OnlineGuildBankPanel')&&hall.includes('OnlineGuildConstructionPanel')&&hall.includes('OnlineGuildTokenShopPanel')&&screen.includes('GuildProgressPanel'),'Guild Hall must preserve automatic progression and bank/construction/shop flows while Skills remain in Progress');
ok(hall.includes('Launch Hall level cap reached.')&&hall.includes('Lv {level}')&&hall.includes('/ 10'),'Guild Hall UI must expose the current 10-level launch cap');
ok(hall.includes('backgroundColor:C.panel2')&&hall.includes('borderColor:C.lineStrong'),'Guild Hall level badge must use theme-aware surfaces and borders');
ok(pve.includes("'Event boss':'Weekly boss'")&&pve.includes("st('Milestone rewards')"),"Guild PvE must distinguish weekly and event bosses and milestone rewards");
ok(pve.includes('accessibilityRole="alert" style={{color:C.bad}}')&&pve.includes('backgroundColor:C.panel2'),"Guild PvE must use semantic error and progress colors");
ok(pve.includes('guildRaidEncountersForTab(rows,encounterKind,clockNow)')&&pve.includes('selected=encounterKind===kind')&&pve.includes('accessibilityState={{selected}}')&&pve.includes('onPress={()=>setEncounterKind(kind)}'),'Raid Gate must present weekly and event encounters as selectable destinations');
ok(pve.includes('<ImageBackground')&&pve.includes("hero:{minHeight:0,justifyContent:'space-between',overflow:'hidden'}")&&pve.includes("backdrop:{opacity:.75,width:'100%',height:'100%'}"),'Boss scenes must bound their artwork to the stage instead of overflowing over the action area');
ok(pve.includes("accessibilityLabel={st('Boss health')}")&&pve.includes('const hpLeft=Math.max(0,100-view.percent)')&&pve.includes('now:Math.round(hpLeft)')&&pve.includes('index<hpStripes'),'Boss HP label, accessible value and remaining-health fill must agree');
ok(pve.includes('state?.character?.equippedCombatCompanionId')&&pve.includes('classIconArtwork[state.character.classId]')&&pve.includes('companionArtSource(companionId)'),'Raid party must show the actual current class and equipped companion artwork');
ok(pve.includes('disabled={busy||characterLocked||!view.canContribute||!onAttempt}')&&pve.includes("st('Begin 3-minute attempt')"),'The primary attempt action must respect server-derived eligibility and pending requests');
ok(pve.includes('function RaidCountdown')&&pve.includes('setInterval(tick,1000)')&&pve.includes('clearInterval(timer);sub.remove()')&&pve.includes("st('Resolving attempt…')"),'Pending attempt countdown must clean up its timer and never invent a resolved reward at zero');
ok(pve.includes('accessibilityState={{expanded:detailsOpen}}')&&pve.indexOf('<GameButton title={actionLabel}')<pve.indexOf('accessibilityState={{expanded:detailsOpen}}'),'Encounter mechanics must stay available below the primary action through an accessible disclosure');
ok(pve.includes('lastAttemptCharacterDamage')&&pve.includes('lastAttemptCompanionDamage')&&pve.includes('lastAttemptCompanionId'),'Attempt summary must preserve authoritative player and companion damage breakdowns');

ok(management.includes('Guild roster and member requests')&&management.includes('<GuildMemberActionSheet'),'Guild roster must expose management context through its compact member sheet');
ok(management.includes("roleLabel(role)"),'Guild management must surface the viewer role');
ok(management.includes('?st("WATCH"):st("ACTIVE")'),'Leadership safety must expose localized compact watch/active state');
ok(management.includes('DANGER ZONE'),'Leave/disband controls must stay separated from ordinary management');
ok(management.includes('title={busy?st("Refreshing…"):st("Refresh")}'),'Roster refresh must stay localized and compact in the roster header');
ok(management.includes('guildMemberManagement(role,member.role'),'Guild management permissions must remain authoritative');

console.log('PASS: online Guild management, Hall, PvE and customization stay compact, wired and theme-aware');
