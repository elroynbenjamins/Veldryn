const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const screen=read('src/screens/MarketGearScreen.tsx');
const client=read('src/online/market.ts');

test('gear is bought as a copy, never collapsed into a depth row',()=>{
 // The material screen's whole shape is wrong here: twenty listings of one
 // ore are one row, but two copies of one chestpiece are two different
 // things. A row keyed on the OFFER is what guarantees that.
 assert.match(screen,/displayedPage\.entries\.map\(listing=><Pressable key=\{listing\.offerId\}/);
 for(const banned of ['market_depth_v19','loadMarketDepth','ladder','cheapest-first',
  'units for sale']){
  assert.ok(!screen.includes(banned),'gear must not borrow the material model: '+banned);
 }
});

test('it shows the rolled bonuses, which are what no corridor prices',()=>{
 // A corridor bounds price by item, rarity, quality and rank. What actually
 // separates two copies of the same piece is its rolled affixes, so those are
 // the headline -- weapons roll one list and armour the other, and a board
 // that carried only the weapon list showed nothing at all on armour.
 for(const field of ['weaponBonuses','equipmentBonuses','gems']){
  assert.ok(screen.includes(field),'the listing must show '+field);
  assert.ok(client.includes(field),'the client type must carry '+field);
 }
 assert.match(screen,/\[\.\.\.\(listing\.weaponBonuses\?\?\[\]\),\.\.\.\(listing\.equipmentBonuses\?\?\[\]\)\]/);
 // Stat names come from the game's own label map, so the Market never invents
 // a second name for a stat, and read as a percentage like everywhere else.
 assert.match(screen,/weaponBonusStatText\(language,bonus\.stat\)/);
 assert.match(screen,/\(basisPoints\/100\)\.toFixed\(1\)/);

 // Base stats are rarity times quality, read from the function the item sheet
 // uses. statRoll scales no stat anywhere, so grading it told a buyer that a
 // copy was stronger or weaker when it was not.
 assert.match(screen,/rollOutcomeMultiplier\(listing\.itemId,listing\.rarity,quality\)/);
 assert.match(screen,/base\.range\[0\]/);
 assert.ok(!/listing\.statRoll|detail\.statRoll|craftedInstanceStatVarianceMultiplier/.test(screen),
  'a roll that changes no stat must not be shown as base stats');
 assert.match(screen,/label=\{a\('Base stats'\)\}/);
 assert.ok(!/Stat roll/.test(screen),
  'the raw stat roll must not be shown: it is a multiplier, not a stat');

 assert.match(screen,/Rolled bonuses and gems are not priced by the Market/);
 assert.match(screen,/Forge quality/);
});

test('every judged number is a meter, graded on one scale',()=>{
 // A number on its own says nothing: +2.9% is a poor roll on one stat and a
 // strong one on another. Each meter shows where the value landed in the
 // range it was actually minted from, so the bar carries the judgement.
 assert.match(screen,/function Meter\(/);
 for(const label of ['Forge quality','Base stats'])
  assert.ok(screen.includes("label={a('"+label+"')}"),label+' must be a meter');
 assert.match(screen,/bonusRollQualityRarity/);

 // The grade and its colour come from the game's own helper, the one the
 // Forge preview uses, so a Legendary roll is the same colour in both places
 // and the Market never invents a second scale.
 assert.match(screen,/import \{bonusRollQualityRarity\} from '\.\.\/core\/bonus-roll-quality'/);
 assert.match(screen,/rarityMeta\(grade\)\.color/);
 assert.ok(!/#[0-9a-fA-F]{3,8}/.test(screen),'meter colours must come from the theme');

 // A range needs the version the roll was minted under. Without one the roll
 // is listed plainly rather than graded against a range that is not its own.
 for(const field of ['weaponBonusRollVersion','equipmentBonusRollVersion']){
  assert.ok(screen.includes(field),'the range must be resolved with '+field);
  assert.ok(client.includes(field),'the client type must carry '+field);
 }
 assert.match(screen,/if\(typeof version!=='number'\)return undefined;/);
 assert.match(screen,/weaponBonusRange\(cfg\.tier,bonus\.stat,/);
 assert.match(screen,/equipmentBonusRange\(cfg\.tier,bonus\.stat,cfg\.slot,/);
});

test('the screen is not flush against the edge of the phone',()=>{
 // Values sit at the right of their row, so with no horizontal padding they
 // ran into the bezel and read as cut off.
 assert.match(screen,/root:\{gap:spacing\.md,paddingHorizontal:spacing\.lg/);
});

test('filters are a server query, not a sieve on the device',()=>{
 assert.match(screen,/slotItemIds\(tradableGearIds,slot,classId,tier\)/);
 // status returns TWO id arrays and the resource one silently makes every
 // slot filter match nothing, so the prop is named for what it must be.
 assert.match(screen,/MarketGearScreen\(\{state,online,tradableGearIds,onRefresh,onBack,preview,tradeTaxVersion\}/);
 assert.ok(!/\btradableItemIds\b(?![^\n]*\*\/)/.test(
   screen.split('\n').filter(line=>!line.trim().startsWith('*')).join('\n')),
  'the gear screen must read the GEAR id list, not the resource one');
 assert.match(screen,/loadMarketGear\(\{itemIds:restricted\?filterIds:null/);
 assert.match(client,/p_item_ids:input\.itemIds\?\[\.\.\.input\.itemIds\]:null/);
});

test('empty filters do not fetch everything, and paging preserves the selected query',()=>{
 assert.match(screen,/if\(filterIsEmpty\)\{pageRef.current=EMPTY_PAGE/);
 assert.match(client,/!input.itemIds.length\)return \{entries:\[\],total:0/);
 assert.match(screen,/token!==browseGeneration.current\|\|mine!==currentQuery.current/);
 assert.match(screen,/current.entries.length:0/);
 assert.match(screen,/offset\}/);
 assert.match(screen,/next.total!==current.total\|\|next.entries.some/);
 assert.equal((screen.match(/\{id:'(?:slot|tier|class|sort)',title:a\(/g)??[]).length,4);
 assert.match(screen,/classEmblemIconArtwork\[row.id\]/);
 assert.match(screen,/GameModalSurface visible=\{filterOpen!==null\}/);
});

test('the sell list offers only copies the server would accept',()=>{
 // Listing a locked or equipped copy is refused by the escrow lane. Showing
 // it and then failing would teach the player the Market is broken.
 assert.match(screen,/if\(!instance\|\|instance\.locked\|\|equipped\.has\(instanceId\)\)return;/);
 assert.match(screen,/protectedIds\.has\(stack\.itemId\)/);
 assert.match(screen,/if\(!instanceId\|\|stack\.quantity!==1\)return;/);
});

test('the sell form quotes THIS copy and the equipment fee',()=>{
 assert.match(screen,/loadGearPriceGuide\(copy\.itemId/);
 assert.match(screen,/This range is for this copy, scaled by its rarity, quality and enhancement/);
 assert.match(screen,/Sellers pay a \{percent\}% fee when it sells/);
 // The fee comes from the server's own rate for the category, never a constant.
 assert.match(screen,/feeBp=Number\(guide\?\.feeBasisPoints\?\?1000\)/);
});

test('a bought copy is not pretended to be in hand',()=>{
 assert.match(screen,/Bought\. Collect it from Deliveries\./);
 assert.match(screen,/Listing cancelled\. The piece returns to Deliveries\./);
});

test('it is 2.0 primitives and compact rows, like the material screen',()=>{
 assert.match(screen,/TabsV2<GearTab>/);
 assert.match(screen,/ScreenTitleV2 domain="social"/);
 assert.match(screen,/filterControls.map\(control=><Pressable/);
 assert.match(screen,/row:\{flexDirection:'row',alignItems:'center'/);
 assert.match(screen,/minHeight:touchTargetMin/);
 for(const banned of ['Chart','Sparkline','Graph','VictoryLine']){
  assert.ok(!screen.includes(banned),'gear stays graph-free too: '+banned);
 }
});

test('every gear error code the lane can raise has plain copy',()=>{
 for(const code of ['market_equipment_disabled','market_equipment_socket_unverified',
  'market_equipment_legacy_enhancement','market_equipment_saved_loadout',
  'market_equipment_identity_ambiguous','market_equipment_protected',
  'market_equipment_reserved','market_equipment_enhancement_unverified']){
  assert.ok(client.includes(code+':'),'no player-facing copy for '+code);
 }
 // No raw server identifier may reach a player.
 assert.ok(!/market_equipment_[a-z_]+'\s*:\s*'market_/.test(client),
  'an error code was mapped to another error code');
});

test('four centered selectors, five server sorts and exactly three visual class rows',()=>{
 assert.equal([...screen.matchAll(/\{id:'(?:slot|tier|class|sort)',title:a\(/g)].length,4);
 assert.match(screen,/GameModalSurface visible=\{filterOpen!==null\} presentation="dialog"/);
 assert.match(screen,/ScrollView style=\{s.filterScroll\}/);
 assert.match(screen,/style=\{\[s.filterOption,s.allClasses/);
 assert.match(screen,/CLASSES.slice\(0,3\),CLASSES.slice\(3,6\),CLASSES.slice\(6,9\)/);
 assert.match(screen,/classOption:\{flex:1,minWidth:0,flexBasis:0,minHeight:72/);
 assert.match(screen,/accessibilityLabel=\{contentText\(language,row.name\)\}/);
 for(const id of ['price_asc','price_desc','rarity_desc','newest','oldest'])assert.ok(screen.includes("id:'"+id+"'"));
 assert.ok(!screen.includes('sortControl'));
});

test('stable Slot, Tier, Class and Sort labels and full accessible selected values',()=>{
 for(const [id,title] of [['slot','Slot'],['tier','Tier'],['class','Class'],['sort','Sort']])assert.ok(screen.includes("{id:'"+id+"',title:a('"+title+"')"));
 assert.match(screen,/accessibilityLabel=\{control.title\+': '\+control.value\}/);
 assert.match(screen,/accessibilityState=\{\{selected:control.active,expanded:filterOpen===control.id\}\}/);
 assert.match(screen,/filterControl:\{minHeight:48,minWidth:48/);
 assert.match(screen,/filterControlFour:\{flex:1,flexBasis:0\}/);
 assert.match(screen,/numberOfLines=\{filterColumns===4\?1:undefined\}/);
 assert.match(screen,/Math.max\(fontScale,state.settings.textScale\?\?1\)/);
 assert.ok(!screen.includes('allowFontScaling={false}'));
});
test('layout keeps 4 equal controls at standard phone widths and reflows narrow or enlarged text',()=>{
 const ts=require('typescript'),module={exports:{}};
 new Function('module','exports',ts.transpileModule(read('src/screens/market-filter-layout.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(module,module.exports);
 const columns=module.exports.equipmentMarketFilterColumns,titles=['Slot','Tier','Class','Sort'];
 assert.equal(columns(360-32,1,titles),4);assert.equal(columns(390-32,1,titles),4);
 assert.equal(columns(320-32,1,titles),2);assert.equal(columns(360-32,1.3,titles),2);
 assert.equal(columns(390-32,1,['Слот','Уровень','Класс','Сортировка']),2);
 assert.equal(columns(390-32,1.8,titles),1);assert.equal(columns(200,1,titles),1);
});

test('paging remains visible and visibly busy until the read resolves',()=>{
 assert.match(screen,/\{moreGear\?<\>/);
 assert.match(screen,/label=\{a\('Load more'\)\} busy=\{loading\} disabled=\{busy\|\|loading\|\|!!preview\} onPress=\{\(\)=>load\(true\)\}/);
 assert.match(screen,/if\(append&&browseBusy\.current\)return/);
});
