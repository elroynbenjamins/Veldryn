export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const types=read('src/core/types.ts');
const enhancement=read('src/core/equipment-enhancement.ts');
const modal=read('src/components/EquipmentEnhancementModal.tsx');
const slots=read('src/components/EquipmentSlot.tsx');
const character=read('src/screens/CharacterScreen.tsx');
const sockets=read('src/components/GemSocketRows.tsx');
const inspect=read('src/components/ItemQuickInspect.tsx');
const items=read('src/content/items.ts');
const monsters=read('src/content/monsters.ts');
const save=read('src/core/save-normalization.ts');
const commands=read('src/core/game-commands.ts');
const game=read('src/core/game.ts');

ok(types.includes("GemSocketKind='stat'|'effect'"),'Equipment must use named Stat/Effect socket kinds');
ok(types.includes("statGemId?:string; effectGemId?:string"),'Enhancement save shape must expose named sockets');
ok(enhancement.includes('EQUIPMENT_GEM_SOCKET_COUNT=2'),'Every gear piece must have exactly two logical gem sockets');
ok(enhancement.includes("kind==='stat'&&enhancement.statGemId"),'Second Stat Gem must be rejected');
ok(enhancement.includes("kind==='effect'&&enhancement.effectGemId"),'Second Effect Gem must be rejected');
ok(enhancement.includes('result.combat_speed=Math.min(.10'),'Effect Gem stacking must be capped');
ok(enhancement.includes('result.boss_power=Math.min(.15'),'Boss Effect Gem stacking must be capped');
ok(enhancement.includes('result.damage_reduction=Math.min(.10'),'Damage-reduction Effect Gem stacking must be capped');

ok(modal.includes('one Stat Gem and one Effect Gem'),'Enhancement UI must explain the two named slots');
ok(modal.includes("activeSocketKind==='stat'?statGems:effectGems")&&modal.includes('candidates.slice(0,4)')&&modal.includes('onSocket(selectedGem.id)'),'Stat candidates must appear in a filtered picker and retain a socket action');
ok(modal.includes('activeSocketKind')&&modal.includes('effectGems')&&modal.includes('selectedBlocked')&&modal.includes('effectFamilyCopiesV1'),'Effect picker must respect family limits and role recommendations');
ok(modal.includes('compactStatGrid')&&modal.includes('compactCostGrid')&&modal.includes('compactChance'),'Enhancement must reveal gains, owned materials and chance without opening details');
ok(modal.includes('gemPickerOpen')&&modal.includes('compactSocket')&&modal.includes('compactCandidateSelected'),'Gem management must show sockets before opening the filtered compare picker');
ok(slots.includes('statGemFilled')&&slots.includes('effectGemFilled'),'Equipment tiles must show separate Stat/Effect pips');
ok(character.includes("selectedDecision.sockets.capacity>0")&&character.includes("selectedEnhancement?.statGemId")&&character.includes("selectedEnhancement?.effectGemId")&&character.includes("selectedDecision.sockets.filled")&&character.includes("openEnhancement('gems')"),'Character item card must show both named sockets and occupancy, with management access');
// Both rows are built here and rendered by the shared GemSocketRows, which is also what
// the inspect sheet draws, so a socket cannot look like two different things.
ok(character.includes("(['stat','effect'] as const).map")
  &&character.includes("profileT(language,kind==='stat'?'Stat Gem':'Effect Gem')")
  &&character.includes("onPress={()=>openEnhancement('gems')}")
  &&sockets.includes('accessibilityRole="button"')&&sockets.includes("accessibilityLabel={row.accessibilityLabel??row.name+': '+row.label}")&&character.includes("accessibilityLabel:name+': '+equippedGemLabel(id,kind)")
  &&sockets.includes('disabled={disabled} onPress={onPress}'),
  'Both named gem socket rows must be directly actionable');
// Read-only callers get the same row without a fake affordance.
ok(sockets.includes('if(!onPress)return <View')&&sockets.includes('{onPress?<Text style={s.gemActionMark}>'),
  'Without an action the socket row must drop the chevron and the button role');
ok(!character.includes("<GameButton compact title={profileText(language,'Manage gems')}"),'Gem tool should not repeat a redundant Manage Gems action beneath clickable sockets');
ok(inspect.includes("1 Stat + 1 Effect"),'Quick inspect must describe named socket structure');

for(const id of ['SWIFT_SIGIL','BOSSBANE_SIGIL','BULWARK_SIGIL'])ok(items.includes("id:'"+id+"'"),'Missing launch Effect Gem '+id);
ok(monsters.includes("itemId:'SWIFT_SIGIL',chance:.003"),'Swift Sigil needs a legitimate rare combat source');
ok(monsters.includes("itemId:'BOSSBANE_SIGIL',chance:.0025"),'Bossbane Sigil needs a legitimate rare combat source');
ok(monsters.includes("itemId:'BULWARK_SIGIL',chance:.003"),'Bulwark Sigil needs a legitimate rare combat source');
ok(!monsters.includes("itemId:'RENEWAL_SIGIL'"),'Retired passive recovery sigils must never drop');

ok(save.includes('displacedLegacyGemIds'),'Save normalization must identify displaced old sockets');
ok(save.includes('addRefundsToStacks'),'Displaced legacy gems must be refunded instead of deleted');
ok(commands.includes("integer(a,'index',0,1)"),'Online/local command validation must accept only Stat/Effect socket indexes');
ok(game.includes('equippedEffectGemBonuses(state)'),'Combat simulation must consume Effect Gem bonuses');
ok(game.includes('(1+effectGems.combat_speed)'),'Combat-speed Effect Gems must affect trusted combat simulation');
ok(game.includes('(1-effectGems.damage_reduction)'),'Damage-reduction Effect Gems must affect incoming damage');
ok(!game.includes('effectGems.recovery')&&!enhancement.includes('result.recovery'),'Passive recovery must not depend on equipment gems');
ok(items.includes('RETIRED_PASSIVE_RECOVERY_GEM_ID')&&items.includes('Retired. Sell for Gold.'),'Historical sigils remain sellable but are not active equipment');

console.log('PASS: two-slot Stat/Effect gem system is distinct, migration-safe, sourced and runtime-functional');
