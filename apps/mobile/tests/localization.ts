import {companionContent,companionLabel} from '../src/i18n/companions';
import {CORE_PET_COLLECTIBLES} from '../src/content/core-pets';
import {GUILD_PET_COLLECTIBLES} from '../src/content/guild-pets-v1';
import {DUNGEON_SHOP_COLLECTIBLES_V1} from '../src/content/dungeon-shop-collectibles-v1';
import {EVENT_PET_COLLECTIBLES,FROSTFALL_PETS} from '../src/content/event-collectible-content-active';
import {newGame} from '../src/core/game';
import {normalizeSave} from '../src/core/save-normalization';
import {LANGUAGE_NAMES,MESSAGE_COUNT,OPERATIONAL_MESSAGE_COUNT,SUPPORTED_LANGUAGES,ot,t,translatedMessageCount} from '../src/i18n';
import {GATHERING} from '../src/content/skills';
import {GATHERING_TOOLS} from '../src/content/gathering-tools';
import {itemDef} from '../src/content/items';
import {HERB_NODES} from '../src/content/herbalism';
import {activityProgressFeedback} from '../src/core/balance-projection';
import {gameplayTranslate,localizeGameplay} from '../src/i18n/gameplay';
import {localizedItemName} from '../src/i18n/starter-item-names';

function ok(value:boolean,message:string){if(!value)throw new Error(message)}

ok(SUPPORTED_LANGUAGES.join(',')==='en,de,es,nl,it,fr,ru,tr,id,pt,zh','Release languages are missing or out of order');
ok(new Set(SUPPORTED_LANGUAGES.map(language=>LANGUAGE_NAMES[language])).size===11,'Language names must be unique');
for(const language of SUPPORTED_LANGUAGES){
  ok(translatedMessageCount(language)===MESSAGE_COUNT,`${language} shared catalog is incomplete`);
  const saved={...newGame(1_000),settings:{...newGame(1_000).settings,language}};
  ok(normalizeSave(saved).settings.language===language,`${language} was not preserved by save normalization`);
}
ok(t('ru','nav.home')==='Главная','Russian navigation starter translation unavailable');
ok(t('tr','settings.language')==='Dil','Turkish settings starter translation unavailable');
ok(ot('tr','save.retry')==='Yüklemeyi yeniden dene','Turkish recovery starter translation unavailable');
ok(t('es','nav.home')==='Inicio','Spanish navigation translation is unavailable');
ok(t('fr','common.back')==='Retour','French back translation is unavailable');
ok(ot('es','save.retry')==='Reintentar carga','Spanish recovery translation is unavailable');
ok(ot('de','overflow.move',{count:3})==='3 Gegenstände zur Bank verschieben','Operational interpolation failed');
ok(OPERATIONAL_MESSAGE_COUNT>=30,'Operational localization coverage unexpectedly shrank');
ok(normalizeSave({...newGame(1_000),settings:{...newGame(1_000).settings,language:'unknown'}}).settings.language==='en','Unknown languages must fall back to English');


// German gathering resources must never silently fall back to raw English names.
for(const node of [...GATHERING,...HERB_NODES]){
 ok(localizeGameplay('de',node.name)!==node.name,`Missing German gathering-node translation: ${node.name}`);
}
for(const kind of ['combat','gathering','crafting','training','exploration','faith'] as const){
 for(const phaseProgress of [0,0.4,0.8,1]){
  const english=activityProgressFeedback(kind,phaseProgress);
  ok(localizeGameplay('de',english)!==english,`Missing German activity phase: ${english}`);
 }
}
ok(localizeGameplay('de','Ironwood Tree')==='Eisenholzbaum','Woodcutting node should be German');
ok(localizeGameplay('de','Rootstream Trout Pool')==='Wurzelbachforellen-Tümpel','Fishing node should be German');
ok(localizeGameplay('de','Ironbloom Thicket')==='Eisenblütendickicht','Herbalism node should be German');
ok(localizedItemName('de','ROOTSTREAM_TROUT')==='Wurzelbachforelle','Inventory resource name should be German');
ok(gameplayTranslate('de','Unlocks at {skill} level {level}',{skill:localizeGameplay('de','woodcutting'),level:15})==='Freigeschaltet ab Holzfällen-Stufe 15','German unlock requirement should use localized skill names');
ok(gameplayTranslate('de','Have: {count} {resource} · {seconds}s',{count:103,resource:localizedItemName('de','ROOTSTREAM_TROUT'),seconds:74})==='Im Besitz: 103 Wurzelbachforelle · 74 s','German owned count should use localized resource names');
for(const node of [...GATHERING,...HERB_NODES]){
 ok(localizedItemName('de',node.itemId)!==itemDef(node.itemId).name,`Missing German gathering-item name: ${node.itemId}`);
}
for(const tool of GATHERING_TOOLS){
 ok(localizedItemName('de',tool.id)!==tool.name,`Missing German gathering-tool name: ${tool.id}`);
 if(tool.blueprint)ok(localizedItemName('de',tool.blueprint.itemId)!==(tool.name+' Blueprint'),`Missing German tool blueprint: ${tool.blueprint.itemId}`);
}
ok(localizeGameplay('de','Companion Mastery')==='Gefährtenmeisterschaft','Companion Mastery header should be German');
ok(localizeGameplay('de','Claim Companion Training')==='Gefährtentraining abholen','Sanctuary action should be German');


// German system UI coverage: owned text is translated, player-authored text is never passed here.
for(const [english,german] of [
 ['Party events','Gruppenereignisse'],
 ['Party Chat','Gruppenchat'],
 ['Your Party is ready','Deine Gruppe ist bereit'],
 ['Find members','Mitglieder suchen'],
 ['Guild Roster','Gildenmitglieder'],
 ['Guild Bank','Gildenbank'],
 ['Daily donation cap','Tägliches Spendenlimit'],
 ['Events','Ereignisse'],
 ['Frostfall Festival','Frostfall-Fest'],
 ['Turning of the Age','Zeitenwende'],
 ['Veil Shards','Schleiersplitter'],
 ['Frostbell Tokens','Frostglocken-Marken'],
 ['The event has ended. Candy purchases and activation are closed; collectibles and other supplies remain available during the claim window.','Das Event ist beendet. Süßigkeiten können nicht mehr gekauft oder aktiviert werden. Sammlerstücke und andere Vorräte bleiben während der Abholfrist erhältlich.'],
] as const){
 ok(localizeGameplay('de',english)===german,`German UI text missing: ${english}`);
 ok(localizeGameplay('en',english)===english,`English UI fallback unexpectedly changed: ${english}`);
}
for(const summary of [
 'The boundary between Asterfall and the Gloam thins. Reinforce lantern wards, hunt escaped shades, and recover what crossed the veil.',
 'Winter bells ring across Asterfall. Gather provisions, light the roads, and earn gifts beneath the aurora.',
 'A new year begins under strange celestial signs. Chronicle the old age, gather time-touched relics, and welcome the first dawn.',
 'Bonds of friendship and loyalty are celebrated across Asterfall. Help travelers, craft gifts, and strengthen the ties between adventurers.',
 'Spring returns to Asterfall in a burst of living magic. Gather fresh growth, restore old groves, and drive back creatures feeding on the awakening bloom.',
 'Champions gather beneath bright summer banners. Compete, train, craft ceremonial gear, and prove your strength in the Suncrest Games.',
 'Meteor trails and strange lights cross the late-summer sky. Gather star-touched materials, study arcane traces, and keep Asterfall safe beneath the falling stars.',
 'Caravans crowd the roads and guild halls open their doors. Complete orders, protect trade routes, and contribute to shared guild efforts.'
]){
 ok(localizeGameplay('de',summary)!==summary,`German festival description missing: ${summary}`);
}


// Keep localizable names and status labels in source UI; translated player UI
// must not alter canonical IDs, activity values, or free-form chat messages.
for(const english of [
 'Purchases, sales and returned listings are kept here. Items stay safe until claimed.',
 'No completed market activity yet.',
 'No market deliveries waiting.',
 'Loading market inbox…',
 'Gold credited',
 'Claim to Inventory',
 'Price history',
 'Completed sales · Gold per unit',
 'No verified daily price',
 'Only actual completed sales are shown; missing days have no price.',
]){
 ok(localizeGameplay('de',english)!==english,`Missing German market UI: ${english}`);
}
for(const [english,expected] of [
 ['3 AVAILABLE','3 VERFÜGBAR'],
 ['2 / 4 BOUGHT','2 / 4 GEKAUFT'],
 ['4 purchased · 1 remaining','4 gekauft · 1 verbleibend'],
 ['Level 15+ required','Stufe 15+ benötigt'],
 ['5 offers · affordable','5 Angebote · bezahlbar'],
] as const){
 ok(localizeGameplay('de',english)===expected,`Missing German dynamic market/shop status: ${english}`);
}
ok(gameplayTranslate('de','Events')==='Ereignisse','Shared Events category must display in German');

const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const questMode=fs.readFileSync('src/components/QuestModeSwitch.tsx','utf8');
const companionIndex=fs.readFileSync('src/components/CompanionIndex.tsx','utf8');
const marketInbox=fs.readFileSync('src/screens/MarketInboxPanel.tsx','utf8');
const marketChart=fs.readFileSync('src/components/MarketPriceHistoryChart.tsx','utf8');
ok(questMode.includes("accessibilityLabel={p(LABELS[id])+', '+meta}"),'Quest screen-reader labels must use the visible translated tab labels');
ok(companionIndex.includes('companionContent(language,status)'),'Companion availability must use the translated status');
ok(marketInbox.includes('localizedItemName(state.settings.language,row.itemId)'),'Market deliveries must display localized item names');
ok(marketChart.includes("formatLocalizedNumber(language,n)"),'Market chart must use the centralized locale-aware number formatter (including German grouping)');


// Annual calendar and Event reward surfaces must use translated authored
// descriptions without mutating the original event keys or reward identities.
for(const [english,german] of [
 ['Gloam Candy','Dämmersüßigkeit'],
 ['Gloam Candy · Battle','Dämmersüßigkeit · Kampf'],
 ['Chronicle Chew · Bond','Chronik-Kaubonbon · Bindung'],
 ['Frostmint · Pet Luck','Frostminze · Haustierglück'],
 ['EVENT CANDY','EREIGNISSÜSSIGKEITEN'],
 ['Festival boosts','Festboni'],
 ['Build the winter celebration together','Gestaltet gemeinsam das Winterfest'],
] as const){
 ok(localizeGameplay('de',english)===german,`Missing German Event text: ${english}`);
}

// The redesigned Event Hub, the Festival pouch and the comparison sheet must ship in every
// release language, not German alone. Words that are identical by design in some language
// ('per', 'Base', 'Festival') are covered by the catalogue but cannot be asserted this way.
for(const english of [
 'Festival pouch','Festival shop','Back to the festival','Charges held','No slots used','Between festivals','Using festival candy\u2026',
 'Shared by every character on this account. Festival candy takes no inventory or bank slots.',
 'Held candy waits here until its festival returns. Boosts already running keep their remaining time.',
 'How to earn','Rates include active event bonuses.','Rare discoveries','Selected focus','remaining','and one of each event candy.',
 'Revisit past festivals and celebrate your year.','COMPARISON','LOADOUT CHANGE','No bonus stats','Bonus range','COMBAT POWER',
] as const){
 for(const language of SUPPORTED_LANGUAGES){
  if(language==='en')continue;
  ok(localizeGameplay(language,english)!==english,`Missing ${language} text for the Event Hub, Festival pouch or comparison sheet: ${english}`);
 }
}
for(const [path,expected] of [
 ['src/components/AnnualEventCalendarPanel.tsx','gl(featured.row.definition.summary)'],
 ['src/components/AnnualEventCalendarPanel.tsx','gl(selected.name)'],
 ['src/components/EventCandyPanel.tsx','gl(candy.description)'],
 ['src/components/EventAdditionalRewards.tsx','gl(discovery.reward.name)'],
 ['src/components/EventRewardTrail.tsx','gl(row.reward.name)'],
] as const){
 ok(fs.readFileSync(path,'utf8').includes(expected),`German event rendering missing: ${path} ${expected}`);
}

// Authored pet and cosmetic source copy must be localized on the collection presentation path,
// including staged event rows, without changing catalog IDs, names, or English output.
for(const row of [...CORE_PET_COLLECTIBLES,...GUILD_PET_COLLECTIBLES,...DUNGEON_SHOP_COLLECTIBLES_V1,...EVENT_PET_COLLECTIBLES,...FROSTFALL_PETS]){
 for(const source of [row.source,row.description]){
  if(!source)continue;
  ok(companionContent('de',source)!==source,`Missing German collectible copy: ${row.id} · ${source}`);
  ok(companionContent('en',source)===source,`English collectible copy changed: ${row.id} · ${source}`);
 }
}
ok(companionContent('de','0.025% drop from Oathglass Revenant')==='0,025 % Beutechance beim Eidglas-Wiedergänger','German pet drop chance must preserve its precision');
ok(companionContent('de','Cosmetics set · Account ownership')==='Kosmetikset · Kontobesitz','Account cosmetic source must be German');
ok(companionLabel('de','Guild')==='Gilde','Guild pet region label must be German');
ok(companionContent('de','Pebblemole')==='Kieselmaulwurf'&&companionContent('en','Pebblemole')==='Pebblemole','Pet names use the German name list and stay English in English');
ok(companionContent('de','Unknown pet source {player}')==='Unknown pet source {player}','Unknown free-form content must not be rewritten');

// German authored transaction warnings and Codex content must use the runtime path.
for(const [english,german] of [
 ['Sell this gathering tool?','Dieses Sammelwerkzeug verkaufen?'],
 ['Sell this copy','Dieses Exemplar verkaufen'],
 ['Salvage this copy','Dieses Exemplar zerlegen'],
 ['Updating equipment lock…','Ausrüstungssperre wird aktualisiert…'],
 ['LOOT GATHERED','GESAMMELTE BEUTE'],
 ['Show where this resource can be found','Anzeigen, wo diese Ressource zu finden ist'],
 ['View ingredients and crafting requirements','Zutaten und Herstellungsanforderungen anzeigen'],
 ['Equipment gem sockets and gem progression.','Edelsteinsockel der Ausrüstung und Edelsteinfortschritt.'],
] as const){
 ok(localizeGameplay('de',english)===german,'Missing German inventory/Codex text: '+english);
 ok(localizeGameplay('en',english)===english,'English fallback changed: '+english);
}
const resourceCodexUi=fs.readFileSync('src/screens/ResourceCodexScreen.tsx','utf8');
const recipeCodexUi=fs.readFileSync('src/screens/RecipeCodexPanel.tsx','utf8');
ok(resourceCodexUi.includes('localizedItemName(language,entry.id)')&&resourceCodexUi.includes('[entry.name,resourceName(language,entry)]'),'Resource Codex German display and search must share item names');
ok(recipeCodexUi.includes('localizedRecipeName(language,entry.recipe)')&&recipeCodexUi.includes('recipeMatchesLocalizedSearch(language,entry.recipe,needle)')&&recipeCodexUi.includes('localizedItemName(language,input.itemId)'),'Recipe Codex German search must include recipes, output names and ingredients');
ok(fs.readFileSync('src/screens/InventoryScreen.tsx','utf8').includes('title={gl("Sell this gathering tool?")}'),'Exact-copy destructive confirmation must use translated copy');
ok(fs.readFileSync('src/components/WelcomeBackSummary.tsx','utf8').includes("gl('LOOT GATHERED')"),'Offline reward heading must use localized display text');

console.log(`Localization tests passed (${SUPPORTED_LANGUAGES.length} languages, ${MESSAGE_COUNT} shared and ${OPERATIONAL_MESSAGE_COUNT} operational messages each).`);
