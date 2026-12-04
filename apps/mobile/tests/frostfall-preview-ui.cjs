const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const mobile = path.resolve(__dirname, '..');
const previewFile = path.join(mobile, 'src/components/FrostfallPreview.tsx');
const preview = fs.readFileSync(previewFile, 'utf8');
const calendar = fs.readFileSync(path.join(mobile, 'src/components/AnnualEventCalendarPanel.tsx'), 'utf8');
const released = fs.readFileSync(path.join(mobile, 'src/content/live-events.ts'), 'utf8');
const eventScreen = fs.readFileSync(path.join(mobile, 'src/screens/EventScreen.tsx'), 'utf8');

assert.match(calendar, /fetchPublicEventCalendar\(/, 'calendar must use the published server schedule');
assert.match(calendar, /frostfallPreviewPhase\(item\.startsAtMs,previewNow\)/, 'preview must be gated by schedule and clock');
assert.match(preview, /frostfallPreviewPhase\(startsAtMs, nowMs\)/, 'standalone preview must also enforce gating');
assert.match(preview, /t\('previewOnly'\)/, 'teaser must clearly identify itself as read-only in all languages');
assert.doesNotMatch(preview, /event_(reward|daily|purchase|cache|weekly)|claimEvent|purchaseEventOffer|onCommand/, 'teaser cannot perform live-event commands');
assert.match(released, /import \{FROSTFALL_EVENT\} from '\.\/annual-events-v2'/, 'Frostfall gameplay must be registered before its server-controlled launch');
assert.match(released, /LIVE_EVENT_CATALOG:LiveEventDef\[\]=\[VEILBREAK_EVENT,FROSTFALL_EVENT\]/, 'only scheduled Frostfall joins Veilbreak in the released definition catalog');
const runtime = fs.readFileSync(path.join(mobile, 'src/online/live-events.ts'), 'utf8');
assert.match(runtime, /supabase\.rpc\('visible_live_events'\)/, 'the server must still exclusively decide which event is active');
assert.match(preview, /disabled=\{!tile\.unlocked\}/, 'unrevealed teaser cards must not be interactive');
assert.match(preview, /frostfallSecondRevealCountdown\(startsAtMs, nowMs\)/, 'use a changing second-reveal countdown');
assert.match(preview, /GameThemeScope colors=\{winterColors\}/, 'Frostfall preview has a winter-scoped theme');
assert.match(preview, /frostfallPreviewText\(language,key,params\)/, 'localized Frostfall copy is used');
assert.match(preview, /stacked && s\.tileStack/, 'teaser cards must adapt for small screens and large text');
assert.match(preview, /hero: \{[^}\n]*\bminHeight:\s*184\b/, 'hero must grow for accessibility font scaling');
assert.doesNotMatch(calendar, /setInterval\(/, 'calendar must reuse the Event Hub clock rather than polling twice');
assert.match(eventScreen, /AnnualEventCalendarPanel state=\{state\} nowMs=\{now\}/, 'Event Hub must pass its shared clock');
assert.match(eventScreen, /showFrostfallPreview=\{!frostfallTeaser\}/, 'upcoming Frostfall must show one teaser, not duplicate cards');
assert.match(calendar, /const distinctFeatured=featured\?\.row&&\(!frostfallWindow\|\|annualEventSeriesId/, 'selecting Frostfall must not duplicate the hero');
assert.doesNotMatch(preview, /currency_frostbell_token\.png/, 'do not reintroduce an Android-incompatible tiny currency asset');

const arts = [...preview.matchAll(/require\(['"]([^'"]+\/assets\/[^'"]+)['"]\)/g)].map(match => match[1]);
assert.ok(arts.length >= 3, 'real Frostfall background, badge and collectible artwork must be wired');
for (const asset of arts) {
  assert.ok(fs.existsSync(path.resolve(path.dirname(previewFile), asset)), 'missing preview artwork: ' + asset);
}
const shop = fs.readFileSync(path.join(mobile, 'src/components/EventShopCatalogue.tsx'), 'utf8');
assert.match(shop, /\[\.\.\.FROSTFALL_PETS,\.\.\.FROSTFALL_PROFILE_COLLECTIBLES,\.\.\.EVENT_PET_COLLECTIBLES,\.\.\.COLLECTIBLES\]\.find\(row=>row\.kind===offer\.reward\.kind&&row\.id===offer\.reward\.id\)/, 'shop must resolve authored pet and profile cosmetic bonuses even before the runtime catalogue is released');
assert.match(shop, /COLLECTIBLE_TARGET_LABELS\[collectible\.target\]/, 'show the actual affected stat');
assert.match(shop, /pct\(collectible\.ownedBps\)/, 'show the authored ownership bonus');
assert.match(shop, /pct\(collectible\.activeBps\)/, 'show the authored active bonus');
assert.ok(shop.indexOf('pct(collectible.activeBps)') < shop.indexOf("{previewOnly?<GameButton"), 'bonus details must render before the preview or purchase action');
assert.match(shop, /offer\.reward\.kind==='background'\|\|offer\.reward\.kind==='border'/, 'backgrounds and borders must disclose cosmetic-only status when no bonus is configured');
assert.match(shop, /Cosmetic only · No gameplay bonus/, 'do not promise nonexistent cosmetic bonuses');
console.log('PASS: Frostfall teaser assets, schedule gate and read-only release protection');
