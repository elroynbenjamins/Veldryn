import {strict as assert} from 'node:assert';
import {frozenAlchemyPotionCombatant,preparedCoopCombatants} from '../coop-potion-modifiers';
import {DUNGEON_ROLE_TONIC_MODIFIERS} from '../../src/server/coop/potion-modifiers';
import {POTIONS} from '../../../apps/mobile/src/content/alchemy';
import {launchPlayer,rootboundHeartBoss} from '../../src/server/combat/content/launch-combat';
import {simulateCombat} from '../../src/server/combat/engine';
import {combatantFromVerifiedSnapshot} from '../../src/server/combat/snapshot-adapter';
import {launchSkillShareTuning} from '../../src/server/combat/content/launch-combat';

for(const potion of POTIONS.filter(item=>item.effect.kind==='preparation')){
 const effect=potion.effect;
 if(effect.kind!=='preparation')throw new Error('unexpected non-preparation');
 const id=potion.id as keyof typeof DUNGEON_ROLE_TONIC_MODIFIERS;
 const actual=DUNGEON_ROLE_TONIC_MODIFIERS[id];
 assert.ok(actual,'server catalog missing brewed potion '+id);
 assert.equal(actual.outgoing,1+effect.damageDealtFraction,id+' outgoing source parity');
 assert.equal(actual.incoming,1-effect.damageReductionFraction,id+' incoming source parity');
 assert.equal(actual.healing,1+effect.healingStrengthFraction,id+' healing source parity');
 assert.equal(actual.shielding,1+effect.shieldStrengthFraction,id+' shielding source parity');
 assert.equal(actual.ability,1+effect.abilityPowerFraction,id+' ability power source parity');
}
assert.equal(POTIONS.filter(item=>item.effect.kind==='preparation').length,Object.keys(DUNGEON_ROLE_TONIC_MODIFIERS).length,'no server-only tonics');
const base=launchPlayer('Ravager',25);
const vigor=frozenAlchemyPotionCombatant(base,'VIGOR_TONIC');
const greater=frozenAlchemyPotionCombatant(base,'GREATER_VIGOR_TONIC');
const oath=frozenAlchemyPotionCombatant(base,'OATH_VIGOR_TONIC');
assert.deepEqual([vigor.alchemyModifiers?.outgoing,greater.alchemyModifiers?.outgoing,oath.alchemyModifiers?.outgoing],[1.05,1.10,1.15]);
assert.deepEqual([frozenAlchemyPotionCombatant(base,'WARD_TONIC').alchemyModifiers?.incoming,
 frozenAlchemyPotionCombatant(base,'GREATER_WARD_TONIC').alchemyModifiers?.incoming,
 frozenAlchemyPotionCombatant(base,'OATH_WARD_TONIC').alchemyModifiers?.incoming],[.95,.90,.85]);
for(const [id,outgoing,ability] of [
 ['HARMONY_TONIC',1.02,1.10],
 ['GREATER_HARMONY_TONIC',1.04,1.20],
 ['OATH_HARMONY_TONIC',1.06,1.30],
] as const){
 const modifiers=frozenAlchemyPotionCombatant(launchPlayer('Dawnkeeper',25),id).alchemyModifiers!;
 assert.equal(modifiers.ability,ability,id+' ability power');
 assert.equal(modifiers.outgoing,outgoing,id+' damage');
 assert.equal(modifiers.healing,1,id+' adds no flat healing');
 assert.equal(modifiers.shielding,1,id+' adds no flat shielding');
 assert.equal(modifiers.incoming,1,id+' has no hidden Ward');
}
assert.equal(frozenAlchemyPotionCombatant(base,undefined),base,'no preparation keeps old runs unchanged');
assert.throws(()=>frozenAlchemyPotionCombatant(base,'DEWLEAF_DRAUGHT'),/invalid_alchemy_preparation/);
assert.throws(()=>frozenAlchemyPotionCombatant(base,'UNKNOWN_POTION'),/invalid_alchemy_preparation/);
assert.throws(()=>frozenAlchemyPotionCombatant(rootboundHeartBoss(),'WARD_TONIC'),/alchemy_potion_non_player/);

// The combat engine applies outgoing multipliers to real damage events,
// rather than merely changing the displayed Attack stat.
const players=['Ironwarden','Wayfinder','Ravager','Dawnkeeper'].map(name=>launchPlayer(name,25));
// Q-Mode and Live replay use the per-actor prepared ID from the server-side run
// snapshot, not a client-supplied multiplier or a global Party-wide buff.
const prepared=preparedCoopCombatants(players,{[players[2].id]:'OATH_VIGOR_TONIC',[players[3].id]:'GREATER_HARMONY_TONIC'});
assert.equal(prepared[2].alchemyModifiers?.outgoing,1.15,'damage tonic stays on its owner');
assert.equal(prepared[3].alchemyModifiers?.ability,1.20,'support tonic stays on its owner');
assert.equal(prepared[0],players[0],'unprepared Tank unchanged');
assert.equal(prepared[1],players[1],'unprepared Wayfinder unchanged');
assert.equal(players[2].alchemyModifiers,undefined,'frozen loadout snapshot not mutated');
assert.deepEqual(preparedCoopCombatants(players,undefined),players,'legacy dungeon run without prepared tonics unchanged');

const simulate=(enhanced:boolean)=>simulateCombat({seed:'VELDRYN_POTION_DAMAGE_PARITY_01',players:players.map((player,index)=>index===2&&enhanced?frozenAlchemyPotionCombatant(player,'OATH_VIGOR_TONIC'):player),enemies:[rootboundHeartBoss()],maxDurationMs:15_000});
const before=simulate(false),after=simulate(true),attacker=players[2].id;
const firstHit=(result:ReturnType<typeof simulateCombat>)=>result.events.find(e=>e.type==='damage'&&e.actorId===attacker&&typeof e.amount==='number'&&e.amount>0);
const hitBefore=firstHit(before),hitAfter=firstHit(after);
assert.ok(hitBefore&&hitAfter,'attacker has a real dungeon strike');
assert.ok((hitAfter.amount??0)>(hitBefore.amount??0),'Vigor raises resolved damage against the same enemy');
// Harmony scales the owner's own class abilities, never BASIC attacks.
const harmonize=(enhanced:boolean)=>simulateCombat({seed:'VELDRYN_POTION_DAMAGE_PARITY_01',players:players.map((player,index)=>index===2&&enhanced?frozenAlchemyPotionCombatant(player,'OATH_HARMONY_TONIC'):player),enemies:[rootboundHeartBoss()],maxDurationMs:15_000});
const plain=harmonize(false),harmonized=harmonize(true);
const firstOf=(result:ReturnType<typeof simulateCombat>,basic:boolean)=>result.events.find(e=>e.type==='damage'&&e.actorId===attacker&&(e.abilityId==='BASIC')===basic&&typeof e.amount==='number'&&e.amount>0);
const skillBefore=firstOf(plain,false),skillAfter=firstOf(harmonized,false);
assert.ok(skillBefore&&skillAfter&&skillBefore.abilityId===skillAfter.abilityId,'attacker casts a real class ability');
assert.ok((skillAfter.amount??0)>(skillBefore.amount??0),'Harmony raises resolved class ability damage');
const basicBefore=firstOf(plain,true),basicAfter=firstOf(harmonized,true);
if(basicBefore&&basicAfter&&basicBefore.atMs===basicAfter.atMs)assert.ok((basicAfter.amount??0)<=Math.ceil((basicBefore.amount??0)*1.06)+1,'BASIC attacks get only the plain damage part, never ability power');
console.log('Alchemy role potion combat contract passed');
// Equipment Ability Damage (2.0 rolls) reaches live co-op players through the
// verified snapshot, scales only class-ability damage, and is capped at +50%.
// The same adapter applies the class skill-share split (total damage kept).
{
 const verified={characterId:'AD_TEST',classId:'RAVAGER',role:'damage' as const,level:25,maxHp:4000,attackPower:650,healingPower:80,defense:900,accuracy:700,evasion:160,critChance:.12,haste:.05};
 const kit=launchPlayer('Ravager',25).abilities;
 const plainActor=combatantFromVerifiedSnapshot(verified,kit);
 const geared=combatantFromVerifiedSnapshot({...verified,abilityDamagePct:.3},kit);
 const overCap=combatantFromVerifiedSnapshot({...verified,abilityDamagePct:4},kit);
 const tuning=launchSkillShareTuning('RAVAGER')!;
 assert.ok(Math.abs(plainActor.basicAttackCoeff-.70*tuning.basic)<1e-9,'snapshot adapter applies the class skill-share basic coefficient');
 assert.ok(Math.abs((plainActor.abilities[0].effects[0].coeff??0)-(kit[0].effects[0].coeff??0)*tuning.skill)<1e-9,'snapshot adapter applies the class skill-share skill coefficient');
 assert.equal(plainActor.gearAbilityDamage,undefined,'no Ability Damage field without gear Ability Damage (hash-stable)');
 assert.equal(geared.gearAbilityDamage,.3);
 assert.equal(overCap.gearAbilityDamage,.5,'gear Ability Damage is capped at +50%');
 const fight=(actor:typeof plainActor)=>simulateCombat({seed:'VELDRYN_GEAR_ABILITY_DAMAGE_01',players:[actor],enemies:[rootboundHeartBoss()],maxDurationMs:15_000});
 const a=fight(plainActor),b=fight(geared);
 const first=(r:ReturnType<typeof simulateCombat>,basic:boolean)=>r.events.find(e=>e.type==='damage'&&e.actorId==='AD_TEST'&&(e.abilityId==='BASIC')===basic&&(e.amount??0)>0);
 const sa=first(a,false),sb=first(b,false),ba=first(a,true),bb=first(b,true);
 assert.ok(sa&&sb&&sa.atMs===sb.atMs&&(sb.amount??0)>(sa.amount??0),'gear Ability Damage raises resolved class ability damage');
 assert.ok((sb.amount??0)<=Math.ceil((sa.amount??0)*1.3)+1,'gear Ability Damage adds at most its own value to a skill hit');
 assert.ok(ba&&bb&&ba.atMs===bb.atMs&&ba.amount===bb.amount,'gear Ability Damage never touches BASIC attacks');
}
console.log('Gear Ability Damage co-op contract passed');
