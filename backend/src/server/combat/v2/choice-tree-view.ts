/** Player-facing stat labels and units for the Stat Tree. No client authority
 * or public route. The node projection itself is stat-tree-constellation-view. */
const labels:Readonly<Record<string,string>>={
 // The 2.0 vocabulary: Defense and Tenacity read Armor, Haste and Evasion read
 // Speed, Potency and Healing Power read Ability Power. The Bps spellings of
 // accuracy and evasion are what the constellation authors; the Flat ones stay
 // labelled because the cap table still lists them.
 attackFlat:'Attack',defenseFlat:'Armor',maxHpFlat:'Max HP',healingPowerFlat:'Ability Power',
 accuracyFlat:'Accuracy',accuracyBps:'Accuracy',evasionFlat:'Speed',evasionBps:'Speed',
 hasteBps:'Speed',critChanceBps:'Crit Rate',critDamageBps:'Crit Damage',penetrationBps:'Penetration',
 damageReductionBps:'Damage Reduction',retaliationBps:'Damage Retaliation',wardBps:'Elemental Ward',
 shieldStrengthBps:'Shield Strength',maxHpBps:'Max HP',defenseBps:'Armor',healingPowerBps:'Ability Power',
 physicalDamageBps:'Physical Damage',fireDamageBps:'Fire Damage',iceDamageBps:'Ice Damage',
 shadowDamageBps:'Shadow Damage',arcaneDamageBps:'Arcane Damage',natureDamageBps:'Nature Damage',
 fireResistanceBps:'Fire Resistance',iceResistanceBps:'Ice Resistance',shadowResistanceBps:'Shadow Resistance',
 arcaneResistanceBps:'Arcane Resistance',natureResistanceBps:'Nature Resistance',
};
export function choiceStatLabelV2(stat:string,amount:number){
 if(!Object.hasOwn(labels,stat)||!Number.isFinite(amount))throw Error('choice_view_unknown_stat');
 return {label:labels[stat],value:stat.endsWith('Bps')?amount/100:amount,unit:stat==='critChanceBps'||stat==='wardBps'||stat==='penetrationBps'?'percentage_points' as const:stat.endsWith('Bps')?'percent' as const:'flat' as const};
}
