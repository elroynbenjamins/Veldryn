'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

const pager=read('src/components/OptionPager.tsx');
assert.ok(pager.includes('live.current.options.length>1'),'A one-option pager must not steal scroll gestures');
assert.ok(pager.includes('dotTarget:{width:30,height:30'),'Category dots need a usable touch surface');
assert.ok(pager.includes('hitSlop={6}'),'Category dots should have a wider hit area');
assert.ok(pager.includes('railWidth>=options.length*30'),'Nine tier dots must change to a counter rather than overflow a narrow panel');
assert.ok(pager.includes('if(reduceMotion){drag.setValue(0);return;}'),'Reduced motion must settle instantly instead of springing');

const wardrobe=read('src/components/profile/ProfileWardrobeChips.tsx');
assert.ok(wardrobe.includes('accessibilityState={{selected:row.available&&row.key===chip,disabled:!row.available}}')&&wardrobe.includes("count:category?category.owned+'/'+category.total:''")&&wardrobe.includes('{row.count?<Text accessible={false} style={s.count}>{row.count}</Text>')&&wardrobe.includes('accessibilityLabel={[row.label,row.meta,row.count].filter(Boolean)')&&wardrobe.includes('disabled={!row.available} onPress={()=>onChange(row.key)}'),'Wardrobe direct category menu announces selection and retains completion counts');

const profile=read('src/screens/ProfileCustomizeScreen.tsx');
assert.ok(profile.includes('<TabsV2 domain="social"'),'Compact profile tabs must adapt to large font settings');
assert.ok(profile.includes('<Text numberOfLines={2} style={s.toastText}'),'Equipped cosmetic names must not be clipped to one line');

const showcase=read('src/components/profile/ProfileShowcasePanel.tsx');
assert.ok(showcase.includes('const pickerEmpty='),'Showcase pickers should show a helpful empty state');
assert.ok(showcase.includes('selected={selected} disabled={pickerMaxed&&!selected}'),'Multi-picker choices must announce selected and disabled states');
assert.ok(showcase.includes('selected={value.favoriteCompanionId===row.id}'),'Companion picker should announce the selected favorite');
const optionGrid=read('src/components/profile/ProfileOptionGrid.tsx');
assert.ok(optionGrid.includes('accessibilityState={{selected:!!selected,disabled:!!disabled}}'),'Picker tiles must announce selected and disabled states');
assert.ok(optionGrid.includes("flexBasis:'30%'")&&optionGrid.includes("maxWidth:'31.5%'"),'Picker tiles must lay out three to a row');
assert.ok(showcase.includes('tone={tone?.color}'),'Collectible picker tiles must carry their rarity line');
const profileCopy=read('src/i18n/profile.ts');
assert.ok(profileCopy.includes('"No entries unlocked for this showcase yet."'),'Empty showcase copy must be translated');

assert.ok(profile.includes('previewAction:{minHeight:48,minWidth:48'),'Profile stage controls need minimum 48-point touch targets');

const audience=read('src/components/ProfileAudiencePreviewModal.tsx');
assert.ok(audience.includes('reduceMotion={state.settings.reduceMotion}'),'Audience preview modal must respect reduced motion');
assert.ok(audience.includes('stackLayout=width<400||fontScale>=1.2'),'Audience tabs must stack before they collide on narrower phones');
assert.ok(audience.includes('numberOfLines={stack?6:3}'),'Long profile highlights must not be cut off after only two lines');
assert.ok(audience.includes('profileText(language,"No featured achievements")'),'Preview empty labels must respect the active language');

const badges=read('src/components/PlayerBadgeSettings.tsx');
assert.ok(badges.includes("slot==='profile'&&full"),'Full profile showcases need guidance to free a slot');
assert.ok(badges.includes('accessibilityValue={{text:status}}'),'Badge rows should announce their equipped/profile status');

const forge=read('src/components/SmithingCollection.tsx');
assert.ok(forge.includes('width:viewportWidth,fontScale'),'Forge grid should size its first paint to the viewport');
assert.ok(forge.includes('effectiveScale=Math.max(fontScale,state.settings.textScale??1)'), 'Forge grid must honor both system and in-game text scaling');
assert.ok(forge.includes('tileColumns=width<295||effectiveScale>=1.6?3:width<345||effectiveScale>=1.3?4:5'),'Forge grid must use three columns for extra-large text or very narrow screens, four for moderately enlarged text or narrow screens, and five otherwise');

const shop=read('src/components/coop/DungeonMarksShopView.tsx');
assert.ok(shop.includes('const offerEligible='),'Purchase button visibility should be separate from purchase availability');
assert.ok(shop.includes("{offerEligible&&item.category==='chest'")&&shop.includes(':offerEligible?<GameButton'),'An eligible purchase must retain its button while saving');
assert.equal(shop.split('loading={pending===item.id} disabled={!canPurchase}').length-1,3,'Pending purchases must show loading and prevent duplicate submits');
assert.ok(shop.includes('disabled={busy||!!pending||refreshing}'),'Shop navigation must not hide active purchase feedback');
assert.ok(shop.includes('requestLock.current=true')&&shop.includes('requestLock.current=false'),'Shop refresh and purchase requests must share one immediate re-entrancy lock');
assert.ok(shop.includes('Processing purchase')&&shop.includes('Not available yet'),'Shop offers must display processing and offline states');

const expeditionShop=read('src/components/ExpeditionShopPanel.tsx');
assert.ok(shop.includes("item.status==='insufficient_marks'?'Need more Marks'")&&shop.includes("item.status==='eligible'"),'Expedition offers must distinguish affordable rewards from insufficient Marks');
assert.ok(shop.includes('requestLock.current')&&shop.includes("offerEligible?"),'Purchase review must retain its lock and eligibility state');
assert.ok(shop.includes('loading={pending===item.id} disabled={!canPurchase}'),'Purchase action should display an in-flight indicator');
assert.ok(expeditionShop.includes('disabled={loading||purchasing} onPress={onBack}')&&expeditionShop.includes('onRefresh={refresh} busy={loading||purchasing}'),'Back navigation and shop controls must not hide a pending purchase state');

const chapters=read('src/components/WorldChapterNavigator.tsx');
assert.ok(chapters.includes('<Text style={s.meta}>{p(current.name)}')&&!chapters.includes('<Text numberOfLines={2} style={s.meta}>'),'Current chapter progress metrics must wrap without a line cap');
assert.ok(chapters.includes('const here=region.id===current.id;')&&chapters.includes('if(here)return <View key={zone.id} style={s.zoneHereCard}>'),'Only the travelled-to region should be marked HERE; every other chapter region keeps its lock-aware compact row');
assert.ok(chapters.includes("<GameButton compact title={t('Combat')} onPress={()=>onOpenCombat()}/>")&&!chapters.includes('onOpenCombat(zone'),'Combat actions exist only on the current region card, never on locked or remote regions');
assert.ok(chapters.includes("title={p('Gathering')} onPress={()=>onOpenSkills()}/>")&&!chapters.includes('onOpenSkills(zone'),'Gathering actions exist only on the current region card, never on locked or remote regions');
assert.ok(shop.includes('minimumFontScale={0.85}'),'The Dungeon Shop balance should fit narrow wallet rows');
assert.ok(shop.includes('tab:{flex:1,minHeight:44'),'Shop tabs must meet the 44-point touch minimum');
assert.ok(shop.includes('disabled:busy||!!pending||refreshing'),'Shop tab and card actions must respect an externally busy state');
assert.ok(shop.includes("onPurchase?'Available':'Preview only'"),'A catalogue without purchase wiring must not advertise a buyable offer');

console.log('PASS changed-screen responsive layout, showcase picker accessibility, and single-flight shop feedback');
