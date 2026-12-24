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
 'English','Nederlands','Deutsch','Français','Español','Italiano','Русский','Türkçe','Bahasa Indonesia','Português (Brasil)','Português',// a language names itself
 'Frostfall 2026','FROSTFALL','BLOOMWARDENS','SUPPORTER',// names: this year's event, the offline guild, the membership
 'Brann','Elowen','Mira','Sera','Tovan',// people
 'ABC','FROST','Aa','you@example.com','[TAG]',// example input
 'FEATURE HUB QA · DEVELOPER ONLY','PROPOSED KEYSTONE REPLACEMENT','2.0.5 TALENT PREVIEW','· Preview','Preview','Staging test: request VIP refund','Private 2.0 formation review',// testers only
]);
/** Proper names the project keeps in English on purpose (docs, LOCALIZATION): read from the content, so new ones need no edit here. */
export function keptEnglishNames(src){
 const names=new Set(),add=(...values)=>values.flat(3).forEach(value=>{if(typeof value==='string'&&value){names.add(value);names.add(value.toUpperCase());}});
 const lists=(module,field='name')=>Object.values(src(module)).filter(Array.isArray).flat().forEach(row=>add(row?.[field]));
 for(const item of src('content/items.ts').ITEMS)if(item.type==='gear')add(item.name);
 for(const monster of src('content/monsters.ts').MONSTERS)add(monster.name,monster.zone);
 for(const module of ['content/world-map.ts','content/combat-companions.ts','content/event-companions-v2.ts','content/classes.ts','content/core-pets.ts','content/guild-pets-v1.ts','content/guild-companions-v1.ts','content/cosmetic-set-store.ts','content/profile-cosmetic-store.ts','content/equipment-sets.ts','content/equipment-v2-sets.ts','content/novice-sets.ts','core/profile-cosmetic-icons.ts','core/profile-effects.ts','core/profile-unlocks.ts','core/ultra-luxe-prestige.ts'])lists(module);
 for(const region of ['sunscar-region-v20','frostmarch-region-v21'])for(const table of Object.values(src(`../../../backend/src/server/content/${region}.ts`)))if(table&&typeof table==='object')for(const row of Array.isArray(table)?table:Object.values(table).filter(Array.isArray).flat())add(row?.name);
 for(const row of src('../../../backend/src/server/companions/content.ts').COMPANION_SERVER_DEFINITIONS??[])add(row.name);
 for(const row of src('content/collectibles.ts').COLLECTIBLES)add(row.name);
 for(const [id,[name]] of Object.entries(src('i18n/dungeon-shop.ts').germanDungeonShopOfferNames))if(/_(icon|border|background|pet)$/.test(id))add(name);
 return names;
}
