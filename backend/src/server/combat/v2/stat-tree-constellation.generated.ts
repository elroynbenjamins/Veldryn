// Generated mirror of apps/mobile/src/core/stat-tree-concept-v2.ts; do not hand-edit.
/** Stat tree concept for the 2.0 combat build screen.
 *
 * Three class paths. Each path is a trunk with four side branches; every
 * branch forks into two Major nodes and the trunk ends in a Keystone, so going
 * deep into one path pays more than spreading thin. Bridges join the outer
 * edges of neighbouring paths, so hybrid builds have their own route.
 *
 * Node sizes:
 * - Minor (small): one stat, small amount.
 * - Major (notable): a named node with a main stat and a second stat.
 * - Keystone: authored static reward plus a future mastery mechanic, one per path.
 *
 * Authored node definitions shared by the tree UI and server validation.
 * This is a gameplay source of truth: gameplay-tree-authority-v2 and the choice
 * edge bundles compile saved builds from these amounts, so a change here has to
 * be mirrored and redeployed.
 */
import type {ClassIdV2 as ClassId} from './build-contract';

export const CONSTELLATION_POLICY_VERSION_V2='stat-constellation-v2-20261209';
export type StatTreeKindV2='small'|'notable'|'keystone';
export type StatTreeEffectV2={stat:string;amount:number};
export type StatTreeNodeV2={
 id:string;path:number;kind:StatTreeKindV2;
 /** Main stat and amount; the full list, trade-offs included, is in effects. */
 stat:string;amount:number;effects:readonly StatTreeEffectV2[];name:string;
 /** True for nodes on a bridge between two paths. */
 bridge:boolean;
 /** Position inside its own path: x across, y outward from the origin. */
 x:number;y:number;
 /** Position on the whole constellation. */
 mapX:number;mapY:number;
 neighbors:string[];root:boolean;
};
export type StatTreeV2={classId:ClassId;name:string;paths:readonly string[];nodes:readonly StatTreeNodeV2[];byId:ReadonlyMap<string,StatTreeNodeV2>};

/** Six distinct raw stat lanes per path; flat and percentage forms may
 * deliberately share a display label in an HP/Armor/Ability Power specialty.
 * Candidate Ward redistribution: fewer overlapping Ward rewards, preserve
 * dedicated Guardian/Sunward/Spellguard identity under the existing cap. */
type Theme=readonly [string,string,string,string,string,string];
type PathDef={name:string;theme:Theme};
const P=(name:string,theme:Theme):PathDef=>({name,theme});
const TREES:Readonly<Record<ClassId,{name:string;paths:readonly [PathDef,PathDef,PathDef]}>>={
 IRONWARDEN:{name:'Iron Bastion',paths:[
  P('Fortification',['defenseFlat','maxHpFlat','damageReductionBps','wardBps','arcaneResistanceBps','healingPowerBps']),
  P('Retaliation',['retaliationBps','defenseFlat','maxHpBps','attackFlat','critDamageBps','damageReductionBps']),
  P('Shieldbreaker',['penetrationBps','physicalDamageBps','attackFlat','accuracyBps','critChanceBps','critDamageBps'])]},
 BASTION:{name:'Citadel',paths:[
  P('Bulwark',['defenseFlat','healingPowerBps','damageReductionBps','defenseBps','maxHpBps','retaliationBps']),
  P('Vitality',['maxHpBps','healingPowerFlat','damageReductionBps','defenseFlat','maxHpFlat','hasteBps']),
  P('Guardian',['wardBps','healingPowerBps','maxHpFlat','arcaneResistanceBps','defenseBps','retaliationBps'])]},
 DREADGUARD:{name:'Bloodbound Web',paths:[
  P('Bloodguard',['maxHpFlat','healingPowerFlat','defenseFlat','wardBps','damageReductionBps','retaliationBps']),
  P('Dread',['shadowDamageBps','penetrationBps','attackFlat','critDamageBps','hasteBps','accuracyBps']),
  P('Reprisal',['retaliationBps','damageReductionBps','attackFlat','defenseFlat','shadowDamageBps','maxHpBps'])]},
 WAYFINDER:{name:"Hunter's Web",paths:[
  P('Marksman',['accuracyBps','critChanceBps','critDamageBps','physicalDamageBps','penetrationBps','attackFlat']),
  P('Skirmisher',['hasteBps','maxHpFlat','damageReductionBps','accuracyBps','attackFlat','defenseFlat']),
  P('Wild Arrow',['natureDamageBps','penetrationBps','healingPowerFlat','attackFlat','hasteBps','critDamageBps'])]},
 RAVAGER:{name:'Warpath',paths:[
  P('Crushing Force',['physicalDamageBps','penetrationBps','attackFlat','critDamageBps','accuracyBps','maxHpFlat']),
  P('Fury',['hasteBps','critChanceBps','attackFlat','critDamageBps','fireDamageBps','physicalDamageBps']),
  P('Survivor',['maxHpFlat','defenseFlat','damageReductionBps','wardBps','healingPowerFlat','retaliationBps'])]},
 HEXWEAVER:{name:'Runic Constellation',paths:[
  P('Arcane Force',['arcaneDamageBps','critDamageBps','penetrationBps','attackFlat','critChanceBps','accuracyBps']),
  P('Hexes',['shadowDamageBps','hasteBps','penetrationBps','healingPowerFlat','accuracyBps','arcaneDamageBps']),
  P('Spellguard',['wardBps','maxHpFlat','defenseFlat','healingPowerBps','damageReductionBps','hasteBps'])]},
 KNIFE_DANCER:{name:'Blade Spiral',paths:[
  P('Precision',['critChanceBps','critDamageBps','accuracyBps','penetrationBps','physicalDamageBps','attackFlat']),
  P('Tempo',['hasteBps','attackFlat','accuracyBps','physicalDamageBps','critDamageBps','damageReductionBps']),
  P('Shadowstep',['shadowDamageBps','maxHpFlat','damageReductionBps','defenseFlat','hasteBps','penetrationBps'])]},
 DAWNKEEPER:{name:'Solar Halo',paths:[
  P('Radiance',['fireDamageBps','penetrationBps','attackFlat','critDamageBps','hasteBps','healingPowerFlat']),
  P('Renewal',['healingPowerFlat','maxHpFlat','hasteBps','healingPowerBps','damageReductionBps','defenseFlat']),
  P('Sunward',['wardBps','healingPowerBps','defenseFlat','maxHpBps','damageReductionBps','hasteBps'])]},
 STONECALLER:{name:'Rooted Constellation',paths:[
  P('Earthguard',['defenseFlat','healingPowerBps','maxHpFlat','damageReductionBps','wardBps','natureDamageBps']),
  P('Restoration',['healingPowerFlat','hasteBps','maxHpBps','healingPowerBps','defenseFlat','damageReductionBps']),
  P('Stormcraft',['natureDamageBps','penetrationBps','attackFlat','critDamageBps','accuracyBps','hasteBps'])]},
};

const STAT_LABELS:Readonly<Record<string,string>>={
 // Equipment 2.0 retired the Haste and Evasion names: both feed Speed, as the combat engine's
 // own projection does (speed = hasteBps/10000 + evasionBps/10000). Two sources of one stat
 // share a label here, the same way maxHpFlat and maxHpBps both read "Max HP".
 critDamageBps:'Critical Damage',penetrationBps:'Penetration',defenseBps:'Armor',attackFlat:'Attack',defenseFlat:'Armor',maxHpFlat:'Max HP',healingPowerFlat:'Ability Power',accuracyBps:'Accuracy',evasionBps:'Speed',
 hasteBps:'Speed',critChanceBps:'Crit Rate',damageReductionBps:'Damage Reduction',retaliationBps:'Damage Retaliation',wardBps:'Elemental Ward',
 shieldStrengthBps:'Shield Strength',maxHpBps:'Max HP',healingPowerBps:'Ability Power',physicalDamageBps:'Physical Damage',fireDamageBps:'Fire Damage',
 shadowDamageBps:'Shadow Damage',arcaneDamageBps:'Arcane Damage',natureDamageBps:'Nature Damage',arcaneResistanceBps:'Arcane Resistance',
};
/** Authored branch identities, ordered b0n,b0m,...,b3n,b3m. Static rewards only;
 * conditional mechanics are a disabled candidate in the server talent catalogue.
 */
const MAJOR_PATHS:Readonly<Record<string,{names:readonly string[];bridge:string}>>={
 "Fortification":{names:["Tempered Carapace","Shelter of Steel","Brace the Line","Runic Rampart","Iron Bastille","Spellward Plate","Oathbound Vitality","Unshaken Wall"],bridge:"Iron Covenant"},
 "Retaliation":{names:["Barbed Cuirass","Riposte Guard","Punishing Edge","Anvil Strike","Vengeful Steel","Hammerfall","Counterweight","Reckoner's Resolve"],bridge:"Warforged Counter"},
 "Shieldbreaker":{names:["Shatterplate","Piercing Oath","Riven Armor","Unerring Hammer","Sundering Blow","Perfect Breach","Warlord's Edge","Crushing Verdict"],bridge:"Shield of Conquest"},
 "Bulwark":{names:["Foundation Stones","Layered Aegis","Stand the Siege","Wardstone","Fortress Heart","Iron Pallisade","Last Rampart","Bastion's Thorns"],bridge:"Living Citadel"},
 "Vitality":{names:["Deep Foundations","Restorative Heart","Stalwart Pulse","Life Anchor","Enduring Shell","Vital Ward","Sheltered Breath","Renewed Stand"],bridge:"Shared Lifeblood"},
 "Guardian":{names:["Watchful Sigil","Oath of Shelter","Life Watch","Shared Ward","Guardian's Frame","Interposing Grace","Companion Wall","Sentinel's Reply"],bridge:"Fortress Covenant"},
 "Bloodguard":{names:["Crimson Reserve","Bloodforged Hide","Grim Mending","Vein Ward","Sanguine Bastion","Marrow Shield","Bloodied Resolve","Grave Thorns"],bridge:"Crimson Dominion"},
 "Dread":{names:["Shadow Brand","Harrowing Point","Night's Edge","Ruinous Intent","Dreadful Aim","Blackened Blade","Grave Tempo","Terror's Mark"],bridge:"Terror's Requital"},
 "Reprisal":{names:["Grave Rebuff","Painforged Guard","Rage of the Fallen","Bloodied Blade","Revenant Plate","Umbral Revenge","Death's Answer","Crimson Reserves"],bridge:"Marrow Covenant"},
 "Marksman":{names:["Eagle Sight","Pinpoint Release","Piercing Shot","Falcon's Talon","Serrated Arrow","Hunter's Verdict","Longbow Discipline","Trueflight"],bridge:"Moving Target"},
 "Skirmisher":{names:["Fleetstep","Trailborn Vigor","Mobile Cover","Quickdraw Aim","Escaping Volley","Trailblazer's Edge","Windswept Guard","Hunter's Shelter"],bridge:"Windwoven Arrow"},
 "Wild Arrow":{names:["Thorn Flight","Briar Piercer","Verdant Infusion","Wildwood Shot","Greenwind","Rooted Quiver","Thornstorm","Wildheart Aim"],bridge:"Thornpiercer"},
 "Crushing Force":{names:["Stone Splitter","Sundered Steel","Titan's Grip","Rending Maul","Bonecrush","Colossal Edge","Unerring Cleave","Giant's Constitution"],bridge:"Violent Momentum"},
 "Fury":{names:["War Drums","Frenzied Edge","Bloodrush","Raging Tempo","Infernal Cleave","Burning Fury","Red Howl","Relentless Force"],bridge:"Rage Against Ruin"},
 "Survivor":{names:["Scarred Flesh","Iron Endurance","Stubborn Heart","Ashen Shelter","Hard-Won Life","Warden of Scars","Bloodied Recovery","Defiant Reply"],bridge:"Scarred Titan"},
 "Arcane Force":{names:["Astral Lance","Spell Pierce","Prismatic Rupture","Runic Detonation","Aether Surge","Starfall Edge","Focused Glyph","Unerring Script"],bridge:"Cursed Comet"},
 "Hexes":{names:["Black Stitch","Cursed Passage","Fraying Thread","Blighted Script","Lingering Malice","Forbidden Weave","Wicked Glyph","Voidbrand"],bridge:"Warded Malice"},
 "Spellguard":{names:["Glyph of Shelter","Aether Vessel","Inscribed Plate","Mending Sigil","Null Veil","Spellbound Skin","Ritual of Refuge","Quiet Mind"],bridge:"Arcane Shelter"},
 "Precision":{names:["Keen Edge","Deep Cuts","Needlepoint","Weak Point","Serrated Intent","Executioner's Step","Measured Cut","Final Puncture"],bridge:"Killing Rhythm"},
 "Tempo":{names:["Dancing Steel","Swift Incision","Flowing Steps","Whirling Blades","Scarlet Rhythm","Unbroken Tempo","Perfect Flourish","Guarded Pirouette"],bridge:"Veiled Dance"},
 "Shadowstep":{names:["Veiled Edge","Hidden Vitality","Night Guard","Silent Armor","Duskrunner","Ghoststep","Black Passage","Shadow Pierce"],bridge:"Night's Precision"},
 "Radiance":{names:["Sunfire Glyph","Dawn Pierce","Solar Spear","Blazing Halo","Daybreak Focus","Searing Prayer","Golden Rhythm","Merciful Flame"],bridge:"Merciful Sun"},
 "Renewal":{names:["Gentle Dawn","Life's Blessing","Quickened Prayer","Sanctified Ward","Restoring Light","Warm Sanctuary","Sheltered Soul","Enduring Grace"],bridge:"Living Halo"},
 "Sunward":{names:["Halo Ward","Golden Refuge","Sanctuary Plate","Lightborn Vessel","Dawn's Protection","Sacred Resilience","Steadfast Beacon","Radiant Pace"],bridge:"Solar Sanctuary"},
 "Earthguard":{names:["Granite Skin","Resonant Shelter","Deep Roots","Stoneheart","Mountain Ward","Rootwoven Plate","Ancient Bulwark","Thorn Bastion"],bridge:"Root and River"},
 "Restoration":{names:["River's Mercy","Flowing Rune","Ancient Wellspring","Springwater Ward","Life Root","Stonewell","Sheltered Grove","Elder's Endurance"],bridge:"Raincaller"},
 "Stormcraft":{names:["Thunderstone","Lightning Pierce","Tempest Call","Storm's Verdict","Wild Resonance","Rumbling Sky","Stormseeker","Quickening Gale"],bridge:"Mountain Thunder"},
};
// Slot 0 and 5 reserve part of their static budget for future conditional effects.
// Other choices vary between specialization, balanced utility and secondary-stat emphasis.
const MAJOR_WEIGHTS:readonly (readonly [number,number])[]=[[2,1],[2,2],[4,1],[3,2],[2,3],[2,1],[3,1],[2,2]];
/** Defense takes the same step as attack. It used to take four, which made one
 * minor node worth a third of a new character's whole armour and about 35% of a
 * level-65 one's across the tree, against roughly 3% for attack and 4% for HP.
 * Defense is also flat subtraction from incoming damage (×.58, no diminishing
 * returns, floor of 1), so a point of it already buys more than a point of
 * attack; four of them made every other node on the board a mistake. */
const SMALL:Readonly<Record<string,number>>={critDamageBps:150,penetrationBps:75,defenseBps:75,hasteBps:50,attackFlat:1,defenseFlat:1,maxHpFlat:5,healingPowerFlat:1,accuracyBps:50,evasionBps:50,critChanceBps:25,damageReductionBps:50,wardBps:50,arcaneResistanceBps:85};
const smallAmount=(stat:string)=>SMALL[stat]??100;
export function statTreeLabelV2(stat:string){return STAT_LABELS[stat]??stat;}
/** Use the same displayed flat-stat units as the Character screen. */
export function statTreeValueV2(stat:string,amount:number){
 const sign=amount>0?'+':amount<0?'−':'',size=Math.abs(amount);
 return stat.endsWith('Bps')?sign+String(Math.round(size)/100)+'%':sign+String(Math.round(size));
}
/** Player-facing size names. */
export const STAT_TREE_KIND_LABEL_V2:Readonly<Record<StatTreeKindV2,string>>={small:'Minor',notable:'Major',keystone:'Keystone'};

/** Trunk radius where each side branch leaves, which side it grows to, and how far it fans out. */
const BRANCHES:readonly {from:number;side:1|-1;fan:readonly [number,number,number]}[]=[
 {from:1,side:1,fan:[22,34,43]},{from:2,side:-1,fan:[15,25,33]},{from:4,side:1,fan:[9,16,22]},{from:5,side:-1,fan:[7,13,18]},
];
/** A bridge runs through the gap between path p and path p+1, in degrees from path p's axis. */
const BRIDGE:readonly {angle:number;radius:number}[]=[{angle:41,radius:6.9},{angle:50,radius:7},{angle:60,radius:7.1},{angle:70,radius:7},{angle:80,radius:6.9}];
const TRUNK=6;
// Candidate names are paired with future runtime talents; the current branch still grants static stat packages only.
/** Individual static rewards reserve the larger part of Keystone value for
 * conditional mechanics. Only three deliberately aggressive paths exchange
 * a small amount of protection. No blanket cost on defensive/support paths.
 * Draft branch values; coordinated version migration required before release.
 */
const KEYSTONE_STATIC_REWARDS:Readonly<Record<string,readonly StatTreeEffectV2[]>>={
 "Fortification":[{"stat":"defenseFlat","amount":3},{"stat":"maxHpFlat","amount":10}],
 "Retaliation":[{"stat":"retaliationBps","amount":300},{"stat":"defenseFlat","amount":2}],
 "Shieldbreaker":[{"stat":"penetrationBps","amount":225},{"stat":"physicalDamageBps","amount":200},{"stat":"defenseFlat","amount":-1}],
 "Bulwark":[{"stat":"defenseFlat","amount":3},{"stat":"damageReductionBps","amount":100}],
 "Vitality":[{"stat":"maxHpBps","amount":300},{"stat":"healingPowerFlat","amount":2}],
 "Guardian":[{"stat":"wardBps","amount":100},{"stat":"healingPowerBps","amount":300}],
 "Bloodguard":[{"stat":"maxHpFlat","amount":15},{"stat":"defenseFlat","amount":2}],
 "Dread":[{"stat":"shadowDamageBps","amount":300},{"stat":"penetrationBps","amount":150},{"stat":"defenseFlat","amount":-1}],
 "Reprisal":[{"stat":"retaliationBps","amount":300},{"stat":"damageReductionBps","amount":100}],
 "Marksman":[{"stat":"accuracyBps","amount":150},{"stat":"critDamageBps","amount":300}],
 "Skirmisher":[{"stat":"hasteBps","amount":150},{"stat":"maxHpFlat","amount":10}],
 "Wild Arrow":[{"stat":"natureDamageBps","amount":300},{"stat":"penetrationBps","amount":150}],
 "Crushing Force":[{"stat":"physicalDamageBps","amount":300},{"stat":"penetrationBps","amount":150}],
 "Fury":[{"stat":"hasteBps","amount":100},{"stat":"critChanceBps","amount":75}],
 "Survivor":[{"stat":"maxHpFlat","amount":20},{"stat":"damageReductionBps","amount":100}],
 "Arcane Force":[{"stat":"arcaneDamageBps","amount":300},{"stat":"critDamageBps","amount":300}],
 "Hexes":[{"stat":"shadowDamageBps","amount":300},{"stat":"hasteBps","amount":100}],
 "Spellguard":[{"stat":"wardBps","amount":150},{"stat":"maxHpFlat","amount":10}],
 "Precision":[{"stat":"critChanceBps","amount":75},{"stat":"critDamageBps","amount":300},{"stat":"maxHpFlat","amount":-5}],
 "Tempo":[{"stat":"hasteBps","amount":150},{"stat":"attackFlat","amount":2}],
 "Shadowstep":[{"stat":"shadowDamageBps","amount":200},{"stat":"damageReductionBps","amount":150}],
 "Radiance":[{"stat":"fireDamageBps","amount":300},{"stat":"healingPowerFlat","amount":2}],
 "Renewal":[{"stat":"healingPowerFlat","amount":3},{"stat":"maxHpFlat","amount":10}],
 "Sunward":[{"stat":"wardBps","amount":100},{"stat":"healingPowerBps","amount":300}],
 "Earthguard":[{"stat":"defenseFlat","amount":3},{"stat":"healingPowerBps","amount":200}],
 "Restoration":[{"stat":"healingPowerFlat","amount":3},{"stat":"hasteBps","amount":100}],
 "Stormcraft":[{"stat":"natureDamageBps","amount":300},{"stat":"penetrationBps","amount":150}],
};
const KEYSTONE_NAMES:Readonly<Record<string,string>>={"Fortification":"Unbreakable Oath","Retaliation":"Iron Reckoning","Shieldbreaker":"Siegebreaker","Bulwark":"Living Fortress","Vitality":"Second Heart","Guardian":"Unyielding Protector","Bloodguard":"Blood Pact","Dread":"Aura of Terror","Reprisal":"Crimson Vengeance","Marksman":"Perfect Shot","Skirmisher":"Windrunner","Wild Arrow":"Nature's Pursuit","Crushing Force":"Colossal Impact","Fury":"Blood Frenzy","Survivor":"Death Defiant","Arcane Force":"Arcane Overload","Hexes":"Eternal Affliction","Spellguard":"Runic Sanctuary","Precision":"Fatal Precision","Tempo":"Endless Dance","Shadowstep":"Living Shadow","Radiance":"Solar Ascension","Renewal":"Overflowing Light","Sunward":"Divine Intervention","Earthguard":"Heart of the Mountain","Restoration":"Ancestral Echo","Stormcraft":"Storm Conduit"};
const rad=(deg:number)=>deg*Math.PI/180;
const round=(value:number)=>Math.round(value*1000)/1000;

function build(classId:ClassId):StatTreeV2{
 const def=TREES[classId],nodes:StatTreeNodeV2[]=[];
 const link=(a:StatTreeNodeV2,b:StatTreeNodeV2)=>{a.neighbors.push(b.id);b.neighbors.push(a.id);};
 const place=(path:number,local:string,kind:StatTreeKindV2,effects:StatTreeEffectV2[],name:string,radius:number,angle:number,bridge=false):StatTreeNodeV2=>{
  const axis=-90+path*120;
  const node:StatTreeNodeV2={id:classId+':'+path+':'+local,path,kind,stat:effects[0].stat,amount:effects[0].amount,effects,name,bridge,
   x:round(radius*Math.sin(rad(angle))),y:round(radius*Math.cos(rad(angle))),
   mapX:round(radius*Math.cos(rad(axis+angle))),mapY:round(radius*Math.sin(rad(axis+angle))),
   neighbors:[],root:false};
  nodes.push(node);return node;
 };
 const minor=(stat:string)=>[{stat,amount:smallAmount(stat)}];
 /** Authored branch reward budget; preserve primary stat identity. */
 const major=(stat:string,second:string,slot:number)=>{const [a,b]=MAJOR_WEIGHTS[slot];return [{stat,amount:smallAmount(stat)*a},{stat:second,amount:smallAmount(second)*b}];};
 const outerMajors:StatTreeNodeV2[][]=[];
 def.paths.forEach((pathDef,path)=>{
  const theme=pathDef.theme,ends:StatTreeNodeV2[]=[];
  const trunk:StatTreeNodeV2[]=[];
  for(let step=1;step<=TRUNK;step+=1){
   const stat=theme[step-1],node=place(path,'t'+step,'small',minor(stat),statTreeLabelV2(stat),step,0);
   if(step===1)node.root=true;else link(trunk[trunk.length-1],node);
   trunk.push(node);
  }
  // Each Keystone has its own static budget; the distinct combat mechanic is gated.
  link(trunk[TRUNK-1],place(path,'k','keystone',[...KEYSTONE_STATIC_REWARDS[pathDef.name]],KEYSTONE_NAMES[pathDef.name]??pathDef.name+' Keystone',TRUNK+1.1,0));
  BRANCHES.forEach((branch,index)=>{
   const stat=theme[index],other=theme[index+2],at=(step:number)=>branch.side*branch.fan[step];
   const a=place(path,'b'+index+'a','small',minor(stat),statTreeLabelV2(stat),branch.from+.55,at(0));
   const b=place(path,'b'+index+'b','small',minor(other),statTreeLabelV2(other),branch.from+1.1,at(1));
   const c=place(path,'b'+index+'c','small',minor(stat),statTreeLabelV2(stat),branch.from+1.65,at(2));
   const big=place(path,'b'+index+'n','notable',major(stat,other,index*2),MAJOR_PATHS[pathDef.name].names[index*2],branch.from+2.3,at(2)*1.04);
   const fork=place(path,'b'+index+'f','small',minor(other),statTreeLabelV2(other),branch.from+1.45,at(2)+branch.side*(branch.from<3?14:9));
   const side=place(path,'b'+index+'m','notable',major(other,stat,index*2+1),MAJOR_PATHS[pathDef.name].names[index*2+1],branch.from+2.05,at(2)+branch.side*(branch.from<3?19:12));
   link(trunk[branch.from-1],a);link(a,b);link(b,c);link(c,big);link(b,fork);link(fork,side);
   ends[index]=side;
  });
  outerMajors[path]=ends;
 });
 // Bridges: from path p's outer +side Major (branch 2) to path p+1's outer -side Major (branch 3).
 def.paths.forEach((pathDef,path)=>{
  const next=(path+1)%3,a=pathDef.theme[0],b=def.paths[next].theme.find(stat=>stat!==a)??def.paths[next].theme[0];
  const chain=BRIDGE.map((spot,i)=>i===2
   ?place(path,'x'+i,'notable',[{stat:a,amount:smallAmount(a)*2},{stat:b,amount:smallAmount(b)}],MAJOR_PATHS[pathDef.name].bridge,spot.radius,spot.angle,true)
   :place(path,'x'+i,'small',minor(i<2?a:b),statTreeLabelV2(i<2?a:b),spot.radius,spot.angle,true));
  link(outerMajors[path][2],chain[0]);
  for(let i=1;i<chain.length;i+=1)link(chain[i-1],chain[i]);
  link(chain[chain.length-1],outerMajors[next][3]);
 });
 return {classId,name:def.name,paths:def.paths.map(p=>p.name),nodes,byId:new Map(nodes.map(node=>[node.id,node]))};
}
const cache=new Map<ClassId,StatTreeV2>();
export function statTreeV2(classId:ClassId):StatTreeV2{
 let tree=cache.get(classId);
 if(!tree){tree=build(classId);cache.set(classId,tree);}
 return tree;
}
/** One point per level after the first. */
export function statTreePointsV2(level:number){return Math.max(0,Math.min(100,Math.floor(level))-1);}

function connected(tree:StatTreeV2,taken:ReadonlySet<string>){
 const seen=new Set<string>(),pending=tree.nodes.filter(node=>node.root&&taken.has(node.id)).map(node=>node.id);
 while(pending.length){const id=pending.pop()!;if(seen.has(id))continue;seen.add(id);for(const next of tree.byId.get(id)!.neighbors)if(taken.has(next)&&!seen.has(next))pending.push(next);}
 return seen.size===taken.size;
}
/** Candidate rule. Leave off until saved-build migration, policy version, and
 * the coordinated client/server release are ready. Tests exercise it explicitly.
 * Bridge allocations do not count toward the mastery of either path.
 */
export const STAT_TREE_MASTERY_INVESTMENT_ENABLED:boolean=false;
export const STAT_TREE_MASTERY_MIN_PATH_POINTS=12;
export function statTreeMasteryMissingV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string){
 const node=tree.byId.get(id);
 if(!node||node.kind!=='keystone')return 0;
 let count=taken.has(id)?0:1;
 for(const pick of taken){const n=tree.byId.get(pick);if(n&&!n.bridge&&n.path===node.path)count++;}
 return Math.max(0,STAT_TREE_MASTERY_MIN_PATH_POINTS-count);
}
export function statTreeMasteryInvestmentValidV2(tree:StatTreeV2,taken:ReadonlySet<string>){
 for(const id of taken)if(statTreeMasteryMissingV2(tree,taken,id)>0)return false;
 return true;
}
export type StatTreeNodeStateV2='taken'|'available'|'locked';
export function statTreeNodeStateV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string,enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED):StatTreeNodeStateV2{
 const node=tree.byId.get(id);
 if(!node)return 'locked';
 if(taken.has(id))return 'taken';
 if(enforce&&statTreeMasteryMissingV2(tree,taken,id)>0)return 'locked';
 return node.root||node.neighbors.some(next=>taken.has(next))?'available':'locked';
}
/** A taken node can be refunded when nothing further out depends on it. */
export function statTreeCanRefundV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string,enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED){
 if(!taken.has(id))return false;
 const rest=new Set(taken);rest.delete(id);
 return connected(tree,rest)&&(!enforce||statTreeMasteryInvestmentValidV2(tree,rest));
}
/** Returns the new allocation, or the same one when the move is not allowed. */
export function statTreeApplyV2(tree:StatTreeV2,taken:readonly string[],level:number,move:{kind:'take'|'refund';id:string}|{kind:'reset'},enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED):readonly string[]{
 if(move.kind==='reset')return taken.length?[]:taken;
 const set=new Set(taken);
 if(move.kind==='take'){
  if(set.size>=statTreePointsV2(level)||statTreeNodeStateV2(tree,set,move.id,enforce)!=='available')return taken;
  const next=[...taken,move.id];
  return !enforce||statTreeMasteryInvestmentValidV2(tree,new Set(next))?next:taken;
 }
 return statTreeCanRefundV2(tree,set,move.id,enforce)?taken.filter(id=>id!==move.id):taken;
}
/** Every effect of the taken nodes, summed per stat; trade-offs count as negatives. */
export function statTreeTotalsV2(tree:StatTreeV2,taken:readonly string[]){
 const totals=new Map<string,number>();
 for(const id of taken){const node=tree.byId.get(id);if(node)for(const effect of node.effects)totals.set(effect.stat,(totals.get(effect.stat)??0)+effect.amount);}
 return [...totals].filter(([,amount])=>amount!==0).map(([stat,amount])=>({stat,amount,label:statTreeLabelV2(stat),value:statTreeValueV2(stat,amount)})).sort((a,b)=>a.label.localeCompare(b.label));
}
/** Sum of one stat over a set of nodes. */
export function statTreeStatSumV2(tree:StatTreeV2,ids:Iterable<string>,stat:string){
 let sum=0;
 for(const id of ids){const node=tree.byId.get(id);if(node)for(const effect of node.effects)if(effect.stat===stat)sum+=effect.amount;}
 return sum;
}
export function statTreePathSpentV2(tree:StatTreeV2,taken:readonly string[]){
 const spent=[0,0,0];
 for(const id of taken){const node=tree.byId.get(id);if(node)spent[node.path]+=1;}
 return spent;
}
/** Drops picks that no longer fit, for example after the level was lowered. */
export function statTreeSanitizeV2(tree:StatTreeV2,taken:readonly string[],level:number,enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED):readonly string[]{
 const known=taken.filter(id=>tree.byId.has(id));
 const ids=new Set(known);
 return known.length<=statTreePointsV2(level)&&connected(tree,ids)&&(!enforce||statTreeMasteryInvestmentValidV2(tree,ids))?known:[];
}
/** Untaken nodes, nearest first, that lead from what is already taken (or the
 * path origin) to this node. Empty when the node is already taken. */
export function statTreeRouteV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string,enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED):readonly string[]{
 if(!tree.byId.has(id)||taken.has(id))return [];
 const parent=new Map<string,string|null>([[id,null]]),queue=[id];
 while(queue.length){
  const at=queue.shift()!,node=tree.byId.get(at)!;
  const anchored=node.root||node.neighbors.some(next=>taken.has(next));
  if(anchored){const route:string[]=[];for(let step:string|null=at;step;step=parent.get(step)??null)route.push(step);return !enforce||statTreeMasteryInvestmentValidV2(tree,new Set([...taken,...route]))?route:[];}
  for(const next of node.neighbors)if(!parent.has(next)&&!taken.has(next)){parent.set(next,at);queue.push(next);}
 }
 return [];
}
/** Takes every node on the route when the points allow it; otherwise changes nothing. */
export function statTreeTakeRouteV2(tree:StatTreeV2,taken:readonly string[],level:number,id:string,enforce:boolean=STAT_TREE_MASTERY_INVESTMENT_ENABLED):readonly string[]{
 const route=statTreeRouteV2(tree,new Set(taken),id,enforce);
 if(!route.length||taken.length+route.length>statTreePointsV2(level))return taken;
 return [...taken,...route];
}
