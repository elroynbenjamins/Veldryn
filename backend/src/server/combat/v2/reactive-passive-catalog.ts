/** Shared authored passive identities, independent of encounter state and execution. */
export const REACTIVE_PASSIVES_V2:Readonly<Record<string,readonly string[]>>={
 IRONWARDEN:['Steady Guard','Last Bastion','Stand Together','Vengeful Rhythm'],
 BASTION:['Immovability','Last Refuge','Seismic Guard','Unbroken Line'],
 DREADGUARD:['Pain Dividend','Scar Pact','Oppressive Gaze','Predator','Unbroken Will'],
 WAYFINDER:['Relentless Arrows','Trail Sense','Second Wind'],
 RAVAGER:['Adrenaline','Relentless','Unchained','Kill Sustain'],
 HEXWEAVER:['Thread Focus','Void Memory','Calm Mind'],
 KNIFE_DANCER:['Endless Dance','Critical Tempo','Countercraft','Exit Wound'],
 DAWNKEEPER:['Last Light','Grace'],
 STONECALLER:['Echo Flow','Harmonic Circle'],
};
export const REACTIVE_PASSIVE_COUNT_V2=Object.values(REACTIVE_PASSIVES_V2).reduce((n,x)=>n+x.length,0);
