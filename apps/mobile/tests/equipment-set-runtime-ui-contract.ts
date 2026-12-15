export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const runtime=read('src/core/equipment-set-runtime.ts');
const game=read('src/core/game.ts');
const character=read('src/screens/CharacterScreen.tsx');
const inspect=read('src/components/ItemQuickInspect.tsx');
const setPanel=read('src/components/EquipmentSetProgressPanel.tsx');

ok(runtime.includes("if(pieces>=2)addStats"),'2pc static set bonus must activate by equipped-piece count');
ok(runtime.includes("if(pieces>=4)addStats"),'4pc static set bonus must activate by equipped-piece count');
ok(runtime.includes('if(pieces>=6&&isLiveSixPieceBonus(set))addStats'),'Early 6pc static set bonus must activate');
ok(runtime.includes("if(pieces>=8)addStats"),'8pc static set bonus must activate by equipped-piece count');
ok(runtime.includes("if(pieces>=10)addStats"),'10pc static set bonus must activate by equipped-piece count');
ok(runtime.includes("isLiveSixPieceBonus(set)?'active':'trigger-hook-pending'"),'Early 6pc stats must be live while later hooks remain pending');
ok(runtime.includes("'max hp':'maxHp'")&&runtime.includes("'crit damage':'critDamage'"),'Static parser must cover V33 stat language');
ok(runtime.includes('unsupportedStatic'),'Runtime must expose catalog parsing coverage');

// The 2.3 party-event review lane threads an opt-in flag through both calls, so
// match the wiring rather than a frozen argument list. The contract is unchanged:
// effectiveStats must still read set runtime and canonical Stat Gem bonuses.
ok(/const setStats=activeEquipmentBuildStats\(state[,)]/.test(game)&&/const sets=activeEquipmentSetRuntime\(state[,)]/.test(runtime)&&runtime.includes('equippedCanonicalStatGemBonusesV1(state)'), 'Effective stats must consume both equipped V33 set runtime and canonical Stat Gem bonuses');
ok(game.includes('hp=Math.ceil(hp*(1+setStats.maxHp)*(1+(native.max_hp_pct??0)))'),'Max HP set bonuses and native gems must multiply in the live stat lane');
ok(game.includes('defense*= (1+setStats.armor)*(1+(native.defense_pct??0));'),'Armor set bonuses and native gems must multiply in live defense');
ok(game.includes('basePower*(1+setStats.power)'),'Power set bonuses must affect live Power');
ok(game.includes('baseCritChance+setStats.critRate'),'Crit Rate set bonuses must affect live stats');
ok(game.includes('1.5+setStats.critDamage'),'Crit Damage set bonuses must affect live stats');
ok(game.includes('.84+setStats.accuracy'),'Accuracy set bonuses must affect live stats');
ok(game.includes('baseEvasion+setStats.evasion'),'Evasion set bonuses must affect live stats');
ok(game.includes('.05+setStats.haste'),'Haste set bonuses must affect live stats');
ok(game.includes('regionalSecondaryExchange(stats,m,baseCritChance)')&&game.includes('secondary.playerOutputMultiplier*penetrationMultiplier')&&game.includes('penetrationMultiplier=setCombat.penetrationMultiplier+treePenetration'),'Haste/Accuracy/Crit/Penetration set output must reach trusted regional combat simulation');
ok(game.includes('secondary.incomingPressureMultiplier')&&(game.includes('1-setCombat.stats.ward')||game.includes('1-stats.ward')&&game.includes('const baselineWard=confirmedTree?Math.max(0,Math.min(1,1-(1-setStats.ward)*(1-mastery.ward)+tree.ward)):1-(1-setStats.ward)*(1-mastery.ward)')&&game.includes('ward:addCappedNativeGemGainV2(baselineWard,native.ward_pp??0,1)')),'Ward/Evasion set mitigation must reach trusted regional combat simulation without double counting Evasion');
ok(!game.includes('setCombat.recoveryMultiplier')&&game.includes('OUT_OF_COMBAT_REGEN_FRACTION=.02'),'Passive recovery is fixed and independent of potency; combat stat math remains separate');

ok(character.includes('ACTIVE SET STATS'),'Character stats must surface live set-only combat stats');
ok(character.includes('helpId="speed" label={profileT(language,"Speed")}')&&character.includes('displayPercent(model.stats.haste??0)')&&character.includes('displayPercent(model.stats.evasion??0)'),'The simplified Speed display retains the actual haste and dodge values');
// Tenacity has no row of its own in the 2.0 vocabulary: equipment-v2-sets maps it
// to Armor, so the sheet folds it into the Armor row's percentage rather than
// dropping it. Assert the fold, so a set that rolls tenacity is still reported.
ok(character.includes('label={profileT(language,"Armor")}')&&character.includes('label={profileT(language,"Ward")}'),'Character stats must surface V33 defensive set stats');
ok(character.includes('(model.stats.tenacity??0)'),'Tenacity must still reach the sheet through the merged Armor row');

ok(inspect.includes("row.runtime==='live'?gt(\"LIVE\"):it('HOOK')"),'Item inspect must distinguish live thresholds from conditional hooks');
ok(inspect.includes('gearDecision.set.active.map')&&inspect.includes('gearDecision.set.next')&&inspect.includes('gearDecision.set.currentPieces'),'Item inspect shows set progress, active bonuses and the next threshold from the canonical decision');
ok(setPanel.includes('progress.thresholds.map')&&setPanel.includes('t.pieces===6&&t.active&&!earlySet?gt("PENDING")')&&setPanel.includes('t.active?gt("REACHED"):gt("LOCKED")'),'Set progress marks T1–T4 6pc reached and later hooks pending');

console.log('PASS: V33 set runtime and UI distinguish early live six-piece bonuses from later pending hooks');
