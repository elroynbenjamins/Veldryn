// What validate-localization-coverage.mjs leaves out, each with its reason. Keep this short: a missing translation
// belongs in apps/mobile/src/i18n/gap-rows, not here.

/** Modules whose text no player of a release build can open. */
export const MODULES_NOT_SHOWN=[
 {pattern:/src\/dev\//,reason:'developer review pages'},
 {pattern:/(AdminQaScreen|DeveloperTools|FeaturePreviewScreen|SkillsV2PreviewScreen|CoopSharedRunGallery|CoopQModeTeamGallery|CoopUiGallery\w*|CharacterTemplatePreview|WorldBossSeasonPreview|ChoiceLoadoutV2Preview)\.tsx$/,reason:'developer and tester screens'},
 {pattern:/src\/screens\/(ArenaScreen|RankingsScreen)\.tsx$/,reason:'unreleased, no route in a release build'},
 {pattern:/src\/components\/GameShellV2\.tsx$/,reason:'shell behind a switched-off flag'},
];
/** Fields that hold ids, artwork names or notes for developers. */
export const CONTENT_FIELDS_NOT_SHOWN=[
 {pattern:/backend\/src\/server\/(content|combat\/v2\/stat-tree)/,reason:'server tables; the app shows its own copies in src/content and src/core'},
 {pattern:/packages\/guild-shop\//,reason:'server catalog; GuildTokenShopView names the offers itself'},
 {pattern:/core\/guild-(hall-guide|detailed-guides)\.ts$/,reason:'read below through their own localizers'},
 {pattern:/content\/equipment-v2-(catalog|dungeon-armour|shared-offhand-contract)\.ts$/,fields:/^name$/,reason:'parts of gear names'},
 {pattern:/content\/party-event-equipment\.ts$/,fields:/^name$/,reason:'parts of gear names'},
 {pattern:/core\/crash-capture\.ts$/,reason:'crash reports for developers'},
 {pattern:/content\/annual-event-calendar\.ts$/,fields:/^(note|notes)$/,reason:'planning notes'},
 {pattern:/content\/(items|skills|quests|equipment-sets)\.ts$/,fields:/^(name|title|description|story|resonance\d)$/,reason:'read from the loaded catalogs instead, through the localizer of their screen'},
 {pattern:/core\/story-chronicle\.ts$/,fields:/^text$/,reason:'each discovery carries its languages itself and is read from the loaded module'},
 {pattern:/core\/equipment-screen\.ts$/,fields:/^(title|detail|button)$/,reason:'equipmentScreenModel().next has no screen any more'},
 {pattern:/companions\/trial-season\.ts$/,fields:/^(title|notice)$/,reason:'the trial screen writes its own title'},
 {pattern:/core\/game\.ts$/,text:/^Fallen Knight (?:weekly clear|defeated in)/,reason:'the result window shows these as a reward list'},
];
/** Texts that are the same in every language. */
export const ALLOWED_TEXTS=new Set([
 'VELDRYN','Veldryn','Discord','Google Play','App Store','Google','Apple',// brands
 'English','Nederlands','Deutsch','Français','Español','Italiano','Русский','Türkçe','Bahasa Indonesia','Português (Brasil)','Português','简体中文',// a language names itself
 'SUPPORTER',// the membership
 'Brann','Elowen','Mira','Sera','Tovan',// people
 'ABC','FROST','Aa','you@example.com','[TAG]',// example input
 'FEATURE HUB QA · DEVELOPER ONLY','PROPOSED KEYSTONE REPLACEMENT','2.0.5 TALENT PREVIEW','· Preview','Preview','Staging test: request VIP refund','Private 2.0 formation review',// testers only
]);
/** Names that stay English in every language: zones and regions, the nine classes and people. Read from the content, so new ones need no edit
 * here. Everything else is translated: gear, equipment sets, monsters, events, cosmetics, pets, companions and titles. */
export function keptEnglishNames(src){
 const names=new Set(['Asterfall','Sunscar','Frostmarch','Ashlands','Veyren','Tovan']),add=(...values)=>values.flat(3).forEach(value=>{if(typeof value==='string'&&value){names.add(value);names.add(value.toUpperCase());}});
 for(const monster of src('content/monsters.ts').MONSTERS)add(monster.zone);
 add(src('content/world-map.ts').WORLD_ZONES.map(zone=>zone.name),src('content/classes.ts').CLASSES.map(row=>row.name));
 add(src('../../../backend/src/server/content/sunscar-region-v20.ts').SUNSCAR_ZONES_V20.map(zone=>zone.name),src('../../../backend/src/server/content/frostmarch-region-v21.ts').FROSTMARCH_ZONES_V21.map(zone=>zone.name));
 return names;
}
/** Themes of gear names, of more than one word, that a language may leave in English. */
export const KEPT_GEAR_THEMES=new Set([
 // A region and a class, which stay English in every language; Chinese puts nothing between them and the type.
 'Frostmarch Bastion','Frostmarch Dreadguard','Frostmarch Ironwarden','Frostmarch Knife Dancer',
]);
const COSMETIC_REWARDS={title:'title',border:'profile border',background:'profile background',pet:'pet',companion:'companion',emote:'cosmetic',profile_icon:'profile icon'};
/** Every name of the content that is translated, with its kind and where a player meets it. Gear names have tables of their own
 * (src/i18n/gear-names), all others are rows keyed by the English name (src/i18n/gap-rows/<language>-names.ts). */
export function contentNames(src){
 const kept=keptEnglishNames(src),rows=new Map();
 const add=(kind,where,name)=>{if(typeof name!=='string'||!name||kept.has(name))return;const row=rows.get(name)??{name,kinds:[],where:[]};if(!row.kinds.includes(kind))row.kinds.push(kind);if(!row.where.includes(where))row.where.push(where);rows.set(name,row);};
 const lists=(kind,where,module)=>Object.values(src(module)).filter(Array.isArray).flat().forEach(row=>add(kind,where,row?.name));
 for(const item of src('content/items.ts').ITEMS)if(item.type==='gear')add('gear','inventory, crafting, equipment, drops',item.name);
 for(const monster of src('content/monsters.ts').MONSTERS)add('monster','Hunting, Bestiary, combat, contracts',monster.name);
 for(const module of ['sunscar-region-v20','frostmarch-region-v21']){
  const region=src(`../../../backend/src/server/content/${module}.ts`);
  // Quest lines, relics and boss rewards of these tables are still server-side only; what the app shows of them is found where it shows it.
  for(const [table,value] of Object.entries(region)){
   const kind=/BOSS/.test(table)?'boss':/ENEM/.test(table)?'monster':/COLLECTIBLE/.test(table)?'pet or companion':/RESOURCE/.test(table)?'item':undefined;
   if(kind&&Array.isArray(value))for(const row of value)add(kind,'regions and dungeons: combat, Collections, items',row?.name);
  }
 }
 // Dungeon, trial and Guild enemies live on the server; the app shows the names of their encounters.
 const display=src('core/dungeon-enemy-display.ts'),server='../../../backend/src/server/';
 for(const module of ['combat/content/launch-combat','combat/content/sunscar-encounters','combat/content/regional-encounters','combat/content/event-encounters','expeditions/content/event-encounters'])
  for(const made of Object.values(src(server+module+'.ts')).flatMap(value=>typeof value==='function'?(/Boss$/.test(value.name)?[value]:[]):Object.values(value).filter(entry=>typeof entry==='function')))
   for(const enemy of [made()].flat()){
    if(enemy?.role!=='enemy'||/ Echo$/.test(enemy.name))continue;// "{name} Echo" is a template
    add(enemy.boss?'boss':'monster','dungeons: preview, combat, recap',display.dungeonEnemyDisplayName(enemy.name));
    for(const attack of enemy.abilities??[])add('enemy attack','dungeon combat log and cast bar',display.dungeonEnemyAbilityDisplayName(attack.name));
   }
 for(const name of Object.keys(src('theme/trial-enemy-portraits.ts').TRIAL_ENEMY_PORTRAITS))if(name!==name.toUpperCase())add('monster','Companion Trials',name);
 for(let floor=1;floor<=30;floor++)add('boss','Companion Trials',src(server+'companions/trials.ts').companionTrialEncounterTheme(floor).bossName);
 for(const [kind,eventId,name] of [['weekly','','Rootbound Colossus'],['event','EVT_ANNUAL_010',''],['event','EVT_ANNUAL_011',''],['event','EVT_ANNUAL_012','']])
  add('boss','Guild boss',src('core/guild-pve-encounters.ts').guildPvePresentation({kind,eventId,name}).bossName);
 for(const name of ['Fallen Oathbreaker','Granite Moss Troll','Veilbound Revenant'])add('boss','Guild boss',name);
 lists('equipment set','equipment sets, item details, loadouts','content/equipment-sets.ts');lists('equipment set','equipment sets, item details, loadouts','content/equipment-v2-sets.ts');
 for(const set of src('content/novice-sets.ts').NOVICE_SETS)add('equipment set','equipment sets, item details, loadouts',set.name);
 lists('companion','Companions, Sanctuary, Trials','content/combat-companions.ts');lists('companion','Companions, event rewards','content/event-companions-v2.ts');lists('companion','Companions, Guild shop','content/guild-companions-v1.ts');
 for(const row of src('../../../backend/src/server/companions/content.ts').COMPANION_SERVER_DEFINITIONS??[])add('companion','Companions, Sanctuary, Trials',row.name);
 lists('pet','Pets, Collections','content/core-pets.ts');lists('pet','Pets, Guild shop','content/guild-pets-v1.ts');
 for(const row of src('content/collectibles.ts').COLLECTIBLES)add(row.type==='pet'?'pet':row.type==='border'?'profile border':row.type==='background'?'profile background':'cosmetic','Collections, Profile look, reward windows',row.name);
 lists('cosmetic set','Shop, Profile look','content/cosmetic-set-store.ts');lists('cosmetic set','Shop, Profile look','content/profile-cosmetic-store.ts');
 lists('profile icon','Profile look','core/profile-cosmetic-icons.ts');lists('profile icon','Profile look','core/ultra-luxe-prestige.ts');lists('profile effect','Profile look','core/profile-effects.ts');
 const unlocks=src('core/profile-unlocks.ts');
 for(const [table,value] of Object.entries(unlocks))if(Array.isArray(value))for(const row of value)add(/TITLE/.test(table)?'title':/BACKGROUND/.test(table)?'profile background':'cosmetic','Profile look, player profiles',row?.name);
 for(const module of ['live-events','annual-events-v2','annual-events-v3','annual-events-v4'])for(const event of Object.values(src(`content/${module}.ts`)).flat()){
  if(!event?.id||!event.name||!event.milestones)continue;
  add('event','Events, calendar, event start window, alerts',event.name);
  for(const row of [...event.shop,...event.milestones('IRONWARDEN')])if(COSMETIC_REWARDS[row.reward?.kind])add(COSMETIC_REWARDS[row.reward.kind],'event rewards, Profile look, Collections',row.reward.name);
 }
 for(const [id,[name]] of Object.entries(src('i18n/dungeon-shop.ts').germanDungeonShopOfferNames))if(/_(icon|border|background|pet)$/.test(id))add(/pet$/.test(id)?'pet':'cosmetic','Dungeon Marks shop',name);
 return [...rows.values()];
}
