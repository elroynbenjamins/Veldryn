const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=function(mod,filename){
 const out=ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
 }).outputText;
 mod._compile(out,filename);
};
const {
 germanDungeonShopCopy,germanDungeonShopOfferNames,dungeonShopText,
 dungeonShopOfferName,dungeonShopOfferSummary,dungeonShopOfferBonusDetails,dungeonShopBonusLabel,dungeonShopLockReason,
}=require('../src/i18n/dungeon-shop.ts');
const app=path.resolve(__dirname,'..');
const backend=fs.readFileSync(path.join(app,'../../backend/src/server/expeditions/dungeon-shop-catalog-v1.ts'),'utf8');
const offers=[...backend.matchAll(/\{id:'(dshop_[^']+)',name:(?:"([^"]+)"|'([^']+)')/g)]
 .map(match=>({id:match[1],name:match[2]??match[3]}));
assert.equal(offers.length,19,'Expected all 19 canonical Expedition Shop offers: twelve collectibles, three regional chests, one native effect gem chest and three candies');
for(const offer of offers)assert.ok(Object.prototype.hasOwnProperty.call(germanDungeonShopOfferNames,offer.id),'German offer names must cover every canonical offer ID: '+offer.id);
const approvedDungeonAvatarDisplayNames={
 dshop_asterfall_icon:'Thornwarden',
 dshop_sunscar_icon:'Dune Sovereign',
 dshop_frostmarch_icon:'Rimebound',
};
for(const {id,name} of offers){
 assert.equal(germanDungeonShopOfferNames[id]?.[0],approvedDungeonAvatarDisplayNames[id]??name,'German source guard drifted for '+id);
 assert.notEqual(dungeonShopOfferName('de',id,name),name,'German offer name missing: '+id);
 assert.equal(dungeonShopOfferName('en',id,name),approvedDungeonAvatarDisplayNames[id]??name,'English offer name display drifted: '+id);
 assert.equal(dungeonShopOfferName('de',id,'Renamed server item'), 'Renamed server item','Changed server source should remain unchanged: '+id);
}
const approvedPortraitMasters=[
 ['dshop_asterfall_icon','dungeon:asterfall:wardens-lantern','dungeon-asterfall-wardens-lantern.webp','38bf9b345e69c1cf9e7c854f264276a2fea3f4e15b61aa74d61fea5947318d6d'],
 ['dshop_sunscar_icon','dungeon:sunscar:solar-vault-key','dungeon-sunscar-solar-vault-key.webp','83eee0fc96fedf6a31dbbba2891c4f133629bebe35f580063a31f931e411a83f'],
 ['dshop_frostmarch_icon','dungeon:frostmarch:resonant-bell','dungeon-frostmarch-resonant-bell.webp','a8f07c5df842cd801fd58507a3a9e199e3b92cdd93f9ca77f143b8560db7e8b0'],
];
const crypto=require('node:crypto');
const profileEditor=fs.readFileSync(path.join(app,'src/components/ProfileEditor.tsx'),'utf8');
const preview=fs.readFileSync(path.join(app,'src/components/coop/DungeonMarksShopView.tsx'),'utf8');
const iconRegistry=fs.readFileSync(path.join(app,'src/theme/profile-icon-assets.ts'),'utf8');
const cosmeticRegistry=fs.readFileSync(path.join(app,'src/theme/dungeon-shop-cosmetic-art.ts'),'utf8');
const petRegistry=fs.readFileSync(path.join(app,'src/theme/dungeon-shop-pet-art.ts'),'utf8');
assert(profileEditor.includes('dungeonShopOfferName(language,DUNGEON_PORTRAIT_SKUS[row.id]'),'profile gallery must label regional portraits');
assert(preview.includes('dungeonShopPetOfferArt(item.id)??dungeonShopCosmeticOfferArt(item.id)'),'shop card must show actual cosmetics and pet artwork');
for(const [sku,rewardId,filename,hash] of approvedPortraitMasters){
 assert(profileEditor.includes("'"+rewardId+"':'"+sku+"'"),'portrait SKU must retain stable account reward '+sku);
 assert(cosmeticRegistry.includes(sku+':'),'shop cosmetics must resolve '+sku);
 assert(iconRegistry.includes(filename),'profile avatar artwork registry missing '+filename);
 const image=fs.readFileSync(path.join(app,'assets/profile-icons-v1',filename));
 assert.equal(crypto.createHash('sha256').update(image).digest('hex'),hash,'approved regional portrait changed: '+filename);
}
for(const [sku,file] of [
 ['dshop_asterfall_pet','DUNGEON_PET_ASTERFALL_001_Oathroot_Seedling.webp'],
 ['dshop_sunscar_pet','DUNGEON_PET_SUNSCAR_001_Vaultscarab.webp'],
 ['dshop_frostmarch_pet','DUNGEON_PET_FROSTMARCH_001_Choirbell_Sprite.webp']
]){
 assert(petRegistry.includes(sku+':'),'pet offer artwork mapping missing: '+sku);
 const asset=fs.readFileSync(path.join(app,'assets/dungeon-shop/pets',file));
 assert.equal(asset.toString('ascii',0,4),'RIFF','pet must be a WebP: '+file);
 assert.equal(asset.toString('ascii',8,12),'WEBP','pet must be a WebP: '+file);
}
for(const [dir,files] of [
 ['profile-borders',['dungeon-asterfall-briarbound-frame.webp','dungeon-sunscar-amberglass-loop.webp','dungeon-frostmarch-frostbound-chime.webp']],
 ['profile-backgrounds',['dungeon-asterfall-rootbound-sanctuary.webp','dungeon-sunscar-buried-observatory.webp','dungeon-frostmarch-shiverlake-reflections.webp']]
]){for(const filename of files){
 const asset=fs.readFileSync(path.join(app,'assets',dir,filename));
 assert.equal(asset.toString('ascii',0,4),'RIFF','profile artwork must be WebP: '+filename);
 assert.equal(asset.toString('ascii',8,12),'WEBP','profile artwork must be WebP: '+filename);
}}
const expectedCopy=[
 'Expedition Marks','Permanent account currency','Shop not available yet','Refresh',
 'Weekly supplies reset Monday 00:00 UTC. Permanent collectibles do not rotate.',
 'Supplies','Collections','Owned','Unable to refresh the Dungeon Shop. Please retry.',
 'Companion Materials','Cosmetics','Pets','Resources & Materials',
 'Purchase confirmed. Refresh to view your balance and reward.','Already owned. No Marks spent.',
 'Purchase confirmed, but refresh failed. Reopen the shop to synchronize your account.',
 'Unable to confirm purchase. Refresh before retrying.',
 'The server has not supplied a verified Dungeon Shop catalogue.',
 'Dungeon Shop is being prepared. Purchases are unavailable.',
 'Processing purchase','Not available yet','Available','Preview only','Need more Marks',
 'Region locked','Weekly limit reached','Coming soon','Owned permanently',
 '{count} purchases left this UTC week','Processing…','Confirm purchase · {marks} Marks',
 'Not enough Expedition Marks.','No offers in this category yet.',
 '{name}, {marks} Expedition Marks, {status}',
 'Shop preview only — no purchases are available.',
 'Not yet released — no Marks can be spent on this offer.',
 'The Expedition Shop is temporarily unavailable.',
 'Purchase confirmed. Reopen your inventory to refresh rewards.',
 '‹ Back to Dungeons','Loading Expedition Shop…',
 'Rare','Epic','supply','material','companion','icon','border','background','pet',
 'Equipment crafting materials · 100 per bundle',
 'Choose a tier and resource. Purchases go directly to your shared Bank.',
 'Profile icon · visual only',
 // Regional chests, Dungeon Candy and readable purchase rejections.
 "{count} chest ready to open",
 "{count} chests ready to open",
 "Your first 3 dungeon clears per region each week earn a chest.",
 "Open",
 "View",
 "Open {count}",
 "Chest opened",
 "{count} chests opened",
 "Asterfall Chest",
 "Sunscar Chest",
 "Frostmarch Chest",
 "Grade I Effect Gem Chest",
 "Shop {bought}/3 this week · 1 guaranteed gem",
 "Effect Gem Chests are shop-only and give one Grade I Effect Gem. All 14 families have equal odds.",
 "1 guaranteed Grade I Effect Gem · 14 equally likely families (7.14% each)",
 "One guaranteed gem. Each family has the same chance.",
 "Added to your account",
 "Done",
 "Each regional chest gives 2 rewards. Earn one from each of your first 3 dungeon clears per region every week, or buy up to 3 per region in the shop. Resets Monday 00:00 UTC.",
 "Dungeon clears {earned}/3 · Shop {bought}/3 this week",
 "Possible rewards",
 "Hide rewards",
 "Companion Essence",
 "Bondstones",
 "Your inventory and Bank are full. Free a slot, then open the chest again.",
 "Opened {opened} of {requested}. Free inventory or Bank space to open the rest.",
 "Rewards granted. Reopen your inventory to see them.",
 "Another Dungeon Candy is still active. Wait until it runs out.",
 "Weekly limit reached. Resets Monday 00:00 UTC.",
 "Clear a dungeon in this region first.",
 "This offer is not available right now.",
 "No chest of this region left to open.",
 "Regional Chests are not available right now.",
 "Unable to load your chests. Try again.",
 "Unable to open the chest. Try again.",
 "Regional Chests",
 "Regional Chest · 2 reward rolls",
 "chest",
 "candy",
 "Dungeon Candy",
 "Buy 1 · {marks}",
 "Buy All ({count}) · {marks}",
 "Buy {count} · {marks}",
 "{count} purchases confirmed. Refresh to view your balance and rewards.",
];
const placeholders=source=>[...source.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
assert.deepEqual(Object.keys(germanDungeonShopCopy).sort(),expectedCopy.sort(),'German shop UI keys changed without review');
for(const source of expectedCopy){
 const german=germanDungeonShopCopy[source];
 assert.ok(german?.trim(),'Missing German shop text: '+source);
 assert.deepEqual(placeholders(german),placeholders(source),'Placeholder mismatch: '+source);
 assert.equal(dungeonShopText('de',source),german,'German row ignored: '+source);
 assert.equal(dungeonShopText('en',source),source,'English source should remain unchanged: '+source);
}
assert.equal(dungeonShopText('de','Confirm purchase · {marks} Marks',{marks:'1.500'}),'Kauf bestätigen · 1.500 Marken');
assert.equal(dungeonShopText('de','{name}, {marks} Expedition Marks, {status}',{name:'Spieler $&',marks:120,status:'Verfügbar'}),'Spieler $&, 120 Expeditionsmarken, Verfügbar');
assert.equal(dungeonShopText('de','Unknown player input $&'),'Unknown player input $&');
assert.equal(dungeonShopOfferSummary('de','10 × TEMPERING DUST'),'10 × Härtungsstaub');
assert.equal(dungeonShopOfferSummary('de','8 × GEM DUST'),'8 × Edelsteinstaub');
assert.equal(dungeonShopOfferSummary('de','2 × TEMPERING CORE'),'2 × Härtekern');
assert.equal(dungeonShopOfferSummary('de','100 Companion Essence'),'100 Begleiteressenz');
assert.equal(dungeonShopOfferSummary('de','1 Bondstones'),'1 Bindungsstein');
assert.equal(dungeonShopOfferSummary('de','2 Bondstones'),'2 Bindungssteine');
assert.equal(dungeonShopOfferSummary('de','Profile icon · visual only'),'Profilsymbol · nur optisch');
assert.equal(dungeonShopOfferSummary('de','100 × MOSS FIBER · Shared Bank'),'100 × Moosfaser · Gemeinsame Bank');
assert.equal(dungeonShopOfferSummary('de','100 × WOLF PELT · Shared Bank'),'100 × Wolfspelz · Gemeinsame Bank');
assert.equal(dungeonShopOfferSummary('de','100 × SUNSTONE INGOT · Shared Bank'),'100 × Sonnensteinbarren · Gemeinsame Bank');
for(const target of ['craftingSpeed','skillXp','dropChance','gatheringYield','hp','healingEffectiveness','fishingSpeed','defense','actionSpeed']){
 const source='+ 2.00% '+target+' equipped; +0.50% owned';
 const result=dungeonShopOfferSummary('de',source);
 assert.notEqual(result,source,'Untranslated live bonus stat: '+target);
 assert.match(result,/\+2,00% /,'German bonus should use comma decimals');
 assert.match(result,/\+0,50% \(im Besitz\)/,'Owned bonus must remain distinct from the equipped bonus');
 assert.ok(!result.includes(target),'Raw server bonus keys must not appear in German UI: '+target);
 const english=dungeonShopOfferSummary('en',source);
 assert.match(english,/\+2\.00% /,'English bonus keeps decimal precision');
 assert.match(english,/\+2\.00% [^\n]+ \(when equipped\)/,'English bonus explains when the equipped benefit applies');
 assert.match(english,/\+0\.50% \(while owned\)/,'English bonus explains the ownership benefit');
 assert.ok(!english.includes(target),'English UI must use the readable stat label: '+target);
}
for(const language of ['en','de','es','nl','it','fr','ru','tr']){
 const result=dungeonShopOfferBonusDetails(language,'+ 2.00% gatheringYield equipped; +0.50% owned');
 assert.ok(result?.stat&&!result.stat.includes('gatheringYield'),'Benefit tile must use player-readable '+language+' stat');
 assert.equal(result.equipped,'+2%','Equipped amount must be compact');
 assert.equal(result.owned,language==='en'?'+0.5%':'+0,5%','Owned amount must follow locale decimal separator');
 for(const kind of ['equipped','owned','preview'])assert.ok(dungeonShopBonusLabel(language,kind).trim(),'Missing translated '+language+' '+kind+' label');
}
assert.equal(dungeonShopOfferBonusDetails('en','unknown effect'),null);
assert.equal(dungeonShopOfferBonusDetails('en','+ 2.00% unknownServerKey equipped; +0.50% owned'),null);
assert.equal(dungeonShopOfferSummary('de','Unknown effect {whatever}'),'Unknown effect {whatever}');
for(const region of ['Asterfall','Sunscar','Frostmarch'])
 assert.equal(dungeonShopLockReason('de','Clear a '+region+' dungeon first.'),'Schließe zuerst einen Dungeon in '+region+' ab.');
assert.equal(dungeonShopLockReason('de','A player named Clear a Something dungeon first.'),'A player named Clear a Something dungeon first.');
assert.equal(dungeonShopLockReason('en','Clear a Sunscar dungeon first.'),'Clear a Sunscar dungeon first.');

const components=path.join(app,'src/components');
const shop=fs.readFileSync(path.join(components,'coop/DungeonMarksShopView.tsx'),'utf8');
const shell=fs.readFileSync(path.join(components,'ExpeditionShopPanel.tsx'),'utf8');
for(const marker of [
 'dungeonShopOfferName(language,item.id,item.name)',
 'dungeonShopOfferSummary(language,item.summary)',
 'dungeonShopOfferBonusDetails(language,item.summary)',
 "dungeonShopBonusLabel(language,'equipped')",
 "dungeonShopBonusLabel(language,'owned')",
 "t('Not yet released — no Marks can be spent on this offer.')",
 'dungeonShopLockReason(language,item.lockReason)',
 "t('{name}, {marks} Expedition Marks, {status}'",
 'formatLocalizedNumber(language,item.marks)',
 "t('{count} purchases left this UTC week'",
 "title={pending===item.id?t('Processing…')",
])assert.ok(shop.includes(marker),'Shop display translation missing: '+marker);
for(const marker of [
 "title={t('‹ Back to Dungeons')}",
 "t('Loading Expedition Shop…')",
 "t('Purchase confirmed. Reopen your inventory to refresh rewards.')",
])assert.ok(shell.includes(marker),'Expedition shell translation missing: '+marker);
console.log('PASS: '+offers.length+' guarded German Expedition Shop offers, '+expectedCopy.length+' UI keys, eight-language readable benefit tiles, safe previews and a11y wiring');
