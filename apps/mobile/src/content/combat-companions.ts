import type {CombatCompanionRarity,CompanionAbilityDefinition,CompanionDefinition,CompanionEffectDefinition,CompanionSanctuaryUpgrade} from '../core/combat-companion-types';
import {EVENT_COMPANIONS} from './event-companions-v2';
import {GUILD_COMBAT_COMPANIONS} from './guild-companions-v1';
import {PARTY_EVENT_COMBAT_COMPANIONS,PARTY_EVENT_COMPANION_IDS} from './party-event-companions-v1';
import {RELEASED_EVENT_COMPANIONS,FROSTFALL_COMPANION_IDS} from './event-companions-active';
import {frostfallRewardVisible,type FrostfallVisibilityAccount} from '../core/frostfall-reward-visibility';
import {EVENTS_RELEASED} from '../core/release-flags';

/**
 * Rarity is a TOTAL companion power budget, never a second stat multiplier.
 * 1.09 means a fully invested Rare companion targets ~109% of a comparable Standard.
 */
export const COMPANION_RARITY_CONFIG:Record<CombatCompanionRarity,{
  maxLevel:number;targetPowerMultiplier:number;levelCostMultiplier:number;xpRequiredMultiplier:number;label:string;
}>={
  standard:{maxLevel:20,targetPowerMultiplier:1,levelCostMultiplier:1,xpRequiredMultiplier:1,label:'Standard'},
  rare:{maxLevel:25,targetPowerMultiplier:1.09,levelCostMultiplier:1.18,xpRequiredMultiplier:1.08,label:'Rare'},
  elite:{maxLevel:30,targetPowerMultiplier:1.12,levelCostMultiplier:1.38,xpRequiredMultiplier:1.16,label:'Elite'},
  prestige:{maxLevel:35,targetPowerMultiplier:1.155,levelCostMultiplier:1.62,xpRequiredMultiplier:1.25,label:'Prestige'},
};

/** Current level cap by completed Ascension tier. */
export const COMPANION_STAGE_CAPS:Record<CombatCompanionRarity,readonly [number,number,number,number]>={
  standard:[10,20,20,20],
  rare:[10,20,25,25],
  elite:[10,20,25,30],
  prestige:[10,20,25,35],
};

export const COMPANION_LEVEL_CURVE={baseXp:65,xpGrowth:1.16,goldBase:38,goldGrowth:1.21,essenceBase:4,essenceGrowth:1.16} as const;
/** Claimable Bond milestone rewards. Bond 10 unlocks the companion's combat trait instead. */
export const COMPANION_BOND_ESSENCE_REWARDS={2:20,4:35,6:55,8:80} as const;

export const COMPANION_BOND_CONFIG={
  maxLevel:10,
  curveVersion:2,
  // Cumulative XP. Tripled versus the original Bond curve, preserving its shape.
  xpThresholds:[0,270,630,1110,1740,2520,3480,4620,5970,7560] as const,
  rewards:{2:'20 Essence',4:'35 Essence',6:'55 Essence',8:'80 Essence',10:'Bond Trait'} as Record<number,string>,
  sourceXp:{battle:4,boss:60,dungeon:32,companion_objective:45,future_activity:12} as const,
} as const;

export const COMPANION_ASCENSION_BASE_COST={
  1:{gold:650,companionEssence:90,bondstones:1,materialQuantity:4},
  2:{gold:1900,companionEssence:240,bondstones:2,materialQuantity:9},
  3:{gold:4800,companionEssence:560,bondstones:4,materialQuantity:16},
  mastery:{gold:9000,companionEssence:950,bondstones:8,materialQuantity:24},
} as const;

export const COMPANION_SANCTUARY_CONFIG:Record<CompanionSanctuaryUpgrade,{
  maxLevel:number;goldCosts:number[];essenceCosts:number[];materialId?:string;materialCosts?:number[];description:string;
}>={
  trainingGround:{maxLevel:3,goldCosts:[3600,10400,24000],essenceCosts:[120,320,720],materialId:'ASTER_IRON_INGOT',materialCosts:[8,16,28],description:'Provides passive Companion XP on long-timer claims.'},
  essenceBasin:{maxLevel:3,goldCosts:[4400,13000,29000],essenceCosts:[80,220,520],materialId:'ECHO_QUARTZ',materialCosts:[5,10,18],description:'Generates a small weekly Companion Essence claim.'},
  bondHall:{maxLevel:3,goldCosts:[5000,14400,32000],essenceCosts:[160,420,900],materialId:'OATHGLASS_SHARD',materialCosts:[6,12,20],description:'Increases earned Bond XP by +5%, +10%, then +15%.'},
  expeditionPens:{maxLevel:3,goldCosts:[17000,32000,56000],essenceCosts:[350,1150,1900],materialId:'RUNEBOUND_CORE',materialCosts:[6,12,20],description:'Unlocks 1, 2, then 3 simultaneous Sanctuary Companion Expeditions.'},
  masteryChamber:{maxLevel:1,goldCosts:[36000],essenceCosts:[1400],materialId:'OATHGLASS_FRAGMENT',materialCosts:[18],description:'Required for Prestige Mastery and highest companion progression.'},
};
export const COMPANION_SANCTUARY_BOND_BONUS=[0,.05,.10,.15] as const;
export const COMPANION_SANCTUARY_TRAINING_XP_PER_DAY=[0,100,150,200] as const;
export const COMPANION_SANCTUARY_WEEKLY_ESSENCE=[0,20,48,80] as const;

const ability=(id:string,name:string,description:string,cooldownSeconds:number,target:string,kind:CompanionEffectDefinition['kind'],baseValue:number,perLevel:number,extra:Partial<CompanionEffectDefinition>={}):CompanionAbilityDefinition=>({
  id,name,description,cooldownSeconds,target,
  effect:{kind,value:baseValue,description,...extra},
  scaling:{baseValue,perLevel,maxValue:kind==='damage'?baseValue+.28:undefined},
});
const passive=(kind:CompanionEffectDefinition['kind'],value:number,description:string,condition?:string):CompanionEffectDefinition=>({kind,value,description,condition});
const req=(type:CompanionDefinition['unlockRequirements'][number]['type'],description:string,target?:string,amount?:number)=>({type,description,target,amount});
const origin=(id:string,name:string,type:CompanionDefinition['origin']['type']='region')=>({id,name,type});
const trait=(id:string,name:string,kind:CompanionEffectDefinition['kind'],value:number,description:string,condition?:string)=>({id,name,description,effect:passive(kind,value,description,condition)});

/** Fishing 1 and Fishing 8: the early Silverbrook pools for a second starter role. */
export const SILVERBROOK_STARTER_FISHING_NODES=['SILVERBROOK_SHOAL','RIVER_EEL_POOL'] as const;
const ASTER=origin('REG_001','Asterfall');
const SUNSCAR=origin('REG_SUNSCAR','Sunscar');
const FROST=origin('REG_FROSTMARCH','Frostmarch');
const ASH=origin('REG_ASHLANDS','Ashlands');

/**
 * Asterfall units come directly from the Combat Units design family.
 * Old Utility/Flexible role tags are deliberately collapsed into Support because
 * the active system now permits exactly Damage/Tank/Support.
 */
const ASTERFALL_COMPANIONS:CompanionDefinition[]=[
  {id:'UNIT_001',name:'Ironwood Hound',description:'Fast finisher for farming.',archetype:'Striker',role:'damage',rarity:'standard',origin:ASTER,unlockRequirements:[req('quest','Complete Ironwood introduction','QST_005',1)],baseStats:{hp:180,power:22,defense:12,attackSpeed:2},activeAbility:ability('UABL_001','Hamstring Pounce','A finishing strike that also reduces enemy damage briefly.',20,'Priority target','damage',1,.006,{secondaryValue:.025,durationSeconds:4}),passiveAbility:passive('execute',.05,'Pack Instinct: Hamstring Pounce deals more damage below 30% target HP.','target_hp_below_30'),bondTrait:trait('BOND_001','Relentless Chase','execute',.04,'Bond 10 increases finishing damage and shortens the Pounce cooldown.'),ascensionMaterialId:'IRONWOOD_FANG'},
  {id:'UNIT_002',name:'Runebound Sentry',description:'Smooths solo and boss damage spikes.',archetype:'Guardian',role:'tank',rarity:'standard',origin:ASTER,unlockRequirements:[req('achievement','Defeat 100 Old Mines enemies','OLD_MINES_KILLS',100)],baseStats:{hp:260,power:14,defense:24,attackSpeed:2.6},activeAbility:ability('UABL_002','Rune Brace','Shields the owner and briefly reduces damage taken; part of the shield reflects hits.',24,'Owner','shield',.06,.001),passiveAbility:passive('damage_reduction',.02,'Runic Guard: Rune Brace adds short-duration damage protection.'),bondTrait:trait('BOND_002','Carved Shelter','shield',.04,'Bond 10 strengthens Rune Brace and its shield reflection.'),ascensionMaterialId:'RUNEBOUND_CORE'},
  {id:'UNIT_003',name:'Silverbrook Sprite',description:'Small restorative and tempo support.',archetype:'Support',role:'support',rarity:'standard',origin:ASTER,unlockRequirements:[req('skill_level','Reach Fishing 8','fishing',8),req('collection','Fish at both early Silverbrook pools','SILVERBROOK_NODES',2)],baseStats:{hp:150,power:12,defense:10,attackSpeed:2.2},activeAbility:ability('UABL_003','Silver Current','Restores the weakest ally and adds a short regeneration effect.',24,'Lowest-HP ally','heal',.04,.001),passiveAbility:passive('heal',.005,'Flowing Current: healing continues briefly after the initial pulse.'),bondTrait:trait('BOND_003','Deep Current','heal',.05,'Bond 10 strengthens Silver Current healing.'),ascensionMaterialId:'WISP_DUST'},
  {id:'UNIT_004',name:'Briarhorn Cub',description:'Durable-target pressure through mild defense shred.',archetype:'Bruiser',role:'damage',rarity:'rare',origin:ASTER,unlockRequirements:[req('monster_mastery','Reach Forest Troll Mastery 20','FOREST_TROLL',20)],baseStats:{hp:230,power:25,defense:18,attackSpeed:2.4},activeAbility:ability('UABL_004','Briar Charge','Strikes and briefly exposes the enemy to additional incoming damage.',20,'Priority target','damage',1.2,.006,{secondaryValue:.035,durationSeconds:5}),passiveAbility:passive('defense_shred',.035,'Barkbreaker: Briar Charge makes a struck enemy more vulnerable for 5 seconds.'),bondTrait:trait('BOND_004','Rootbreaker','damage',.04,'Bond 10 further increases Briar Charge damage.'),ascensionMaterialId:'THORN_SAP'},
  {id:'UNIT_005',name:'Lantern Wisp',description:'Interrupt-focused co-op helper.',archetype:'Disruptor',role:'support',rarity:'rare',origin:ASTER,unlockRequirements:[req('monster_mastery','Reach Lantern Wretch Mastery 20','LANTERN_WRETCH',20)],baseStats:{hp:145,power:18,defense:11,attackSpeed:2},activeAbility:ability('UABL_005','Lantern Snuff','Interrupts an interruptible enemy cast; deals damage in companion-only combat.',24,'Casting enemy','interrupt',.55,.004),passiveAbility:passive('haste',.015,'Flicker Sense: a small owner Speed bonus remains useful even when enemies cannot be interrupted.'),bondTrait:trait('BOND_005','Afterglow','cooldown_reduction',.06,'Bond 10 shortens the Lantern Snuff cooldown.'),ascensionMaterialId:'LANTERNSTEEL_SHARD'},
  {id:'UNIT_006',name:'Oathbound Page',description:'Boss-progression defensive companion.',archetype:'Guardian',role:'tank',rarity:'rare',origin:ASTER,unlockRequirements:[req('boss_kills','Defeat The Fallen Knight once','FALLEN_KNIGHT',1)],baseStats:{hp:290,power:16,defense:25,attackSpeed:2.8},activeAbility:ability('UABL_006',"Page's Vow",'Creates a protective barrier and briefly reduces incoming damage.',24,'Owner','shield',.05,.001),passiveAbility:passive('damage_reduction',.03,'Oathkeeper: the active vow briefly reinforces the owner after shielding.'),bondTrait:trait('BOND_006','Renewed Vow','shield',.05,'Bond 10 improves the strength of every Vow shield.'),ascensionMaterialId:'OATHGLASS_SHARD'},
  {id:'UNIT_007',name:'Gloamknife Shade',description:'Fast rare-target cleanup and execute pressure.',archetype:'Assassin',role:'damage',rarity:'elite',origin:ASTER,unlockRequirements:[req('monster_mastery','Reach Gloam Mite Mastery 20','GLOAM_MITE',20)],baseStats:{hp:155,power:29,defense:10,attackSpeed:1.7},activeAbility:ability('UABL_007','Gloamstep','A decisive strike with bonus damage below 30% enemy HP.',20,'Priority target','damage',1.45,.005,{secondaryValue:.10}),passiveAbility:passive('execute',.10,'Veiled Edge: Gloamstep is particularly effective against wounded targets.','target_hp_below_30'),bondTrait:trait('BOND_007','Final Shadow','execute',.05,'Bond 10 adds another finishing bonus to Gloamstep.'),ascensionMaterialId:'GLOAM_DUST'},
  {id:'UNIT_008',name:'Dawnwing',description:'Long-form group sustain.',archetype:'Support',role:'support',rarity:'elite',origin:ASTER,unlockRequirements:[req('skill_level','Reach Faith 30','faith',30)],baseStats:{hp:180,power:14,defense:14,attackSpeed:2.3},activeAbility:ability('UABL_008','Dawn Pinion','Protects a low-HP ally and removes damaging periodic effects.',24,'Lowest-HP ally','shield',.04,.001),passiveAbility:passive('cleanse',1,'Warm Light: Dawn Pinion can remove damage-over-time effects from its protected ally.'),bondTrait:trait('BOND_008','Second Dawn','shield',.06,'Bond 10 strengthens Dawn Pinion shielding.'),ascensionMaterialId:'OATHGLASS_FRAGMENT'},
  {id:'UNIT_009',name:'Echo Stalker',description:'Coordinated damage companion that rewards debuffs.',archetype:'Hunter',role:'damage',rarity:'elite',origin:ASTER,unlockRequirements:[req('monster_mastery','Reach Echo Bat Mastery 20','ECHO_BAT',20)],baseStats:{hp:175,power:27,defense:13,attackSpeed:1.9},activeAbility:ability('UABL_009','Echo Rend','Hits a priority enemy and deals extra damage if it is already debuffed; briefly exposes the target.',20,'Priority target','damage',1.25,.006,{secondaryValue:.03,durationSeconds:5}),passiveAbility:passive('damage',.03,'Echo Hunter: Echo Rend exposes its target to a short burst window.'),bondTrait:trait('BOND_009','Resonant Hunt','damage',.035,'Bond 10 further strengthens Echo Rend.'),ascensionMaterialId:'ECHO_QUARTZ'},
  {id:'UNIT_010',name:'Forge Automaton',description:'Slow armor-pressure artillery companion.',archetype:'Artillery',role:'damage',rarity:'rare',origin:ASTER,unlockRequirements:[req('achievement','Craft 500 equipment pieces','EQUIPMENT_CRAFTS',500),req('skill_level','Reach Smithing 30','smithing',30)],baseStats:{hp:205,power:26,defense:20,attackSpeed:2.9},activeAbility:ability('UABL_010','Siege Bolt','A powerful, deliberate hit that exposes its target for 7 seconds.',20,'Priority target','damage',1.35,.005,{secondaryValue:.035,durationSeconds:7}),passiveAbility:passive('damage',.035,'Calibrated Shot: Siege Bolt creates a longer enemy vulnerability window.'),bondTrait:trait('BOND_010','Perfect Calibration','damage',.05,'Bond 10 increases Siege Bolt damage.'),ascensionMaterialId:'FALLEN_RIVET'},
  {id:'UNIT_011',name:"Veyren's Memory",description:'Tactical utility that rewards active targeting.',archetype:'Tactician',role:'support',rarity:'elite',origin:ASTER,unlockRequirements:[req('boss_kills','Defeat the Fallen Knight 3 times','FALLEN_KNIGHT',3)],baseStats:{hp:190,power:21,defense:16,attackSpeed:2.4},activeAbility:ability('UABL_011','Memory Command','A tactical strike that marks one enemy for 6 seconds, improving critical-hit chances for allied attacks.',24,'Priority target','damage',.85,.004,{secondaryValue:.025,durationSeconds:6}),passiveAbility:passive('damage',.025,'Remembered Route: the mark makes critical hits against its target more likely.'),bondTrait:trait('BOND_011','Perfect Recall','cooldown_reduction',.04,'Bond 10 shortens the Memory Command cooldown.'),ascensionMaterialId:'TORN_OATHCLOTH'},
  {id:'UNIT_012',name:'Oathglass Knightling',description:'Prestige tactical companion with balanced utility.',archetype:'Champion',role:'support',rarity:'prestige',origin:ASTER,unlockRequirements:[req('event_challenge','Complete the Oathglass Reflection Trial','CHALLENGE_OATHGLASS_KNIGHTLING',1)],baseStats:{hp:220,power:23,defense:21,attackSpeed:2.2},activeAbility:ability('UABL_012','Oathglass Reflection','Temporarily boosts the damage of the assisted character or ally.',22,'Owner or ally','utility',.05,.002,{durationSeconds:6}),passiveAbility:passive('utility',.05,'Reflected Oath: Oathglass Reflection supplies an offensive support window.'),bondTrait:trait('BOND_012','True Reflection','utility',.04,'Bond 10 strengthens the Reflection damage boost.'),ascensionMaterialId:'OATHGLASS_FRAGMENT'},
];

const REGIONAL_ASCENSION_MATERIALS:Record<string,NonNullable<CompanionDefinition['ascensionMaterialCosts']>>={
 UNIT_013:[{tier:1,itemId:'AMBERGLASS',quantity:4},{tier:2,itemId:'SUNSTONE_ORE',quantity:9}],
 UNIT_014:[{tier:1,itemId:'AMBERGLASS',quantity:4},{tier:2,itemId:'ASTRAL_SCRIPT',quantity:9},{tier:3,itemId:'SUNSTONE_ORE',quantity:16}],
 UNIT_015:[{tier:1,itemId:'SUNSTONE_ORE',quantity:4},{tier:2,itemId:'AMBERGLASS',quantity:9},{tier:3,itemId:'ASTRAL_SCRIPT',quantity:16}],
 UNIT_016:[{tier:1,itemId:'AMBERGLASS',quantity:4},{tier:2,itemId:'SUNSTONE_ORE',quantity:9},{tier:3,itemId:'ASTRAL_SCRIPT',quantity:16},{tier:'mastery',itemId:'TRIAL_SANCTUARY_MATERIAL',quantity:8}],
 UNIT_017:[{tier:1,itemId:'RIMEGLASS',quantity:4},{tier:2,itemId:'FROSTIRON',quantity:9}],
 UNIT_018:[{tier:1,itemId:'CHOIR_BLOOM',quantity:4},{tier:2,itemId:'RIMEGLASS',quantity:9},{tier:3,itemId:'FROSTIRON',quantity:16}],
 UNIT_019:[{tier:1,itemId:'FROSTIRON',quantity:4},{tier:2,itemId:'RIMEGLASS',quantity:9},{tier:3,itemId:'CHOIR_BLOOM',quantity:16}],
 UNIT_020:[{tier:1,itemId:'RIMEGLASS',quantity:4},{tier:2,itemId:'FROSTIRON',quantity:9},{tier:3,itemId:'CHOIR_BLOOM',quantity:16},{tier:'mastery',itemId:'TRIAL_SANCTUARY_MATERIAL',quantity:8}],
 UNIT_021:[{tier:1,itemId:'BANNER_ASH',quantity:4},{tier:2,itemId:'BLACKGLASS_CORE',quantity:9}],
 UNIT_022:[{tier:1,itemId:'BLACKGLASS_CORE',quantity:4},{tier:2,itemId:'CINDER_HEART',quantity:9},{tier:3,itemId:'BANNER_ASH',quantity:16}],
 UNIT_023:[{tier:1,itemId:'BANNER_ASH',quantity:4},{tier:2,itemId:'CINDER_HEART',quantity:9},{tier:3,itemId:'BLACKGLASS_CORE',quantity:16}],
 UNIT_024:[{tier:1,itemId:'BANNER_ASH',quantity:4},{tier:2,itemId:'BLACKGLASS_CORE',quantity:9},{tier:3,itemId:'CINDER_HEART',quantity:12},{tier:'mastery',itemId:'REGENT_SIGIL',quantity:6}],
};
type RegionalIdentityCopy={activeName:string;activeDescription:string;activeKind:CompanionEffectDefinition['kind'];activeValue:number;passiveKind:CompanionEffectDefinition['kind'];passiveValue:number;passiveDescription:string;bondName:string;bondKind:CompanionEffectDefinition['kind'];bondValue:number;bondDescription:string};
const REGIONAL_IDENTITY_COPY:Record<string,RegionalIdentityCopy>={
 UNIT_013:{activeName:'Venom Pounce',activeDescription:'A fast strike that gains extra finishing pressure against enemies below 30% HP.',activeKind:'damage',activeValue:1.10,passiveKind:'execute',passiveValue:.05,passiveDescription:'Sand Predator: basic attacks are more dangerous against weakened prey.',bondName:'Perfect Ambush',bondKind:'execute',bondValue:.03,bondDescription:'Bond 10 further strengthens Dune Stalker finishers.'},
 UNIT_014:{activeName:'Mirage Spring',activeDescription:'Restores the lowest-HP ally and cycles slightly faster than a normal support active.',activeKind:'heal',activeValue:.05,passiveKind:'haste',passiveValue:.02,passiveDescription:'Oasis Rhythm: slightly improves support tempo.',bondName:'Deep Oasis',bondKind:'haste',bondValue:.02,bondDescription:'Bond 10 improves the Djinnling’s restorative tempo.'},
 UNIT_015:{activeName:'Solar Carapace',activeDescription:'Creates a stronger shield that reflects a small share of absorbed damage.',activeKind:'shield',activeValue:.058,passiveKind:'damage_reduction',passiveValue:.02,passiveDescription:'Sunplate: slightly improves personal durability.',bondName:'Sun Mirror',bondKind:'damage_reduction',bondValue:.02,bondDescription:'Bond 10 strengthens the Scarab’s reflective defense.'},
 UNIT_016:{activeName:'Crownward',activeDescription:'Creates a heavy royal barrier and reinforces the companion’s defensive stance.',activeKind:'shield',activeValue:.067,passiveKind:'damage_reduction',passiveValue:.04,passiveDescription:'Tyrant Guard: increased defensive stability.',bondName:'Unbroken Crown',bondKind:'shield',bondValue:.04,bondDescription:'Bond 10 strengthens Crownward and the Heir’s defensive identity.'},
 UNIT_017:{activeName:'Rimefang Rush',activeDescription:'A cold finishing strike with extra pressure against wounded enemies.',activeKind:'damage',activeValue:1.10,passiveKind:'haste',passiveValue:.02,passiveDescription:'Winter Hunt: slightly faster combat tempo.',bondName:'Shatterfang',bondKind:'execute',bondValue:.03,bondDescription:'Bond 10 sharpens the Rime Wolf’s finishing pressure.'},
 UNIT_018:{activeName:'Resonant Chime',activeDescription:'Restores the weakest ally and returns faster than most support actives.',activeKind:'heal',activeValue:.05,passiveKind:'cooldown_reduction',passiveValue:.10,passiveDescription:'Bell Rhythm: support cycles recover more quickly.',bondName:'Grand Resonance',bondKind:'haste',bondValue:.02,bondDescription:'Bond 10 adds a small tempo bonus to the Bell Sprite.'},
 UNIT_019:{activeName:'Choir Ward',activeDescription:'Raises a reinforced ward while the Golem’s resonant plating improves durability.',activeKind:'shield',activeValue:.055,passiveKind:'damage_reduction',passiveValue:.05,passiveDescription:'Resonant Plating: increased defense in companion combat.',bondName:'Fortified Hymn',bondKind:'shield',bondValue:.04,bondDescription:'Bond 10 further strengthens Choir Ward.'},
 UNIT_020:{activeName:"Wyrm's Verdict",activeDescription:'A powerful strike that becomes especially dangerous as the target nears defeat.',activeKind:'damage',activeValue:1.18,passiveKind:'execute',passiveValue:.07,passiveDescription:'Predatory Echo: stronger finishing pressure.',bondName:'Ancient Verdict',bondKind:'cooldown_reduction',bondValue:.04,bondDescription:'Bond 10 lets Wyrm’s Verdict cycle slightly faster.'},
 UNIT_021:{activeName:'Obsidian Rend',activeDescription:'A hard-hitting attack built to keep pressure on armored enemies.',activeKind:'damage',activeValue:1.10,passiveKind:'damage',passiveValue:.04,passiveDescription:'Obsidian Fang: slightly stronger basic attacks.',bondName:'Molten Pursuit',bondKind:'execute',bondValue:.04,bondDescription:'Bond 10 adds finishing pressure to the Drakelet.'},
 UNIT_022:{activeName:'Forge Barrier',activeDescription:'Creates a reinforced barrier that reflects a portion of absorbed pressure.',activeKind:'shield',activeValue:.057,passiveKind:'damage_reduction',passiveValue:.04,passiveDescription:'Custodian Plating: increased defensive stability.',bondName:'Overheat Guard',bondKind:'shield',bondValue:.04,bondDescription:'Bond 10 strengthens the Forge Custodian’s reactive guard.'},
 UNIT_023:{activeName:'Primal Arc',activeDescription:'An aggressive arc of energy with strong damage and fast combat tempo.',activeKind:'damage',activeValue:1.14,passiveKind:'haste',passiveValue:.03,passiveDescription:'Living Current: naturally faster attack tempo.',bondName:'Chain Surge',bondKind:'damage',bondValue:.03,bondDescription:'Bond 10 increases Primal Spark’s damage output.'},
 UNIT_024:{activeName:"Regent's Decree",activeDescription:'Restores the weakest ally while maintaining a faster tactical support cycle.',activeKind:'heal',activeValue:.06,passiveKind:'haste',passiveValue:.02,passiveDescription:'Shade Command: slightly faster support tempo.',bondName:'Royal Veil',bondKind:'damage_reduction',bondValue:.02,bondDescription:'Bond 10 adds a small defensive edge to Regent Shade support.'},
};

/** Regional content definitions. Ability/effect numbers are conservative foundations and remain data-only for later balance passes. */
const regional=(id:string,name:string,rarity:CombatCompanionRarity,role:CompanionDefinition['role'],unlockRequirements:CompanionDefinition['unlockRequirements'],identity:string,region:CompanionDefinition['origin'],materialId:string,effect:CompanionEffectDefinition['kind']):CompanionDefinition=>{
  const copy=REGIONAL_IDENTITY_COPY[id];
  return {id,name,description:identity,archetype:identity.split('/')[0].trim(),role,rarity,origin:region,unlockRequirements,
  baseStats:{hp:rarity==='prestige'?225:rarity==='elite'?205:190,power:role==='damage'?27:18,defense:role==='tank'?25:15,attackSpeed:2.2},
  activeAbility:ability(`${id}_ACTIVE`,copy?.activeName??`${name} Signature`,copy?.activeDescription??identity,rarity==='prestige'?24:20,role==='support'?'Lowest-HP ally':role==='tank'?'Owner':'Priority target',copy?.activeKind??effect,copy?.activeValue??(effect==='damage'?1.1:.04),effect==='damage'?.005:.001),
  passiveAbility:passive(copy?.passiveKind??effect,copy?.passiveValue??(effect==='damage'?.035:.025),copy?.passiveDescription??`${name} passive reinforces its ${identity.toLowerCase()} identity.`),
  bondTrait:trait(`${id}_BOND`,copy?.bondName??`${name} Bond Trait`,copy?.bondKind??effect,copy?.bondValue??(effect==='damage'?.05:.03),copy?.bondDescription??`Bond 10 strengthens ${name}'s defining combat interaction.`),
  ascensionMaterialId:materialId,ascensionMaterialCosts:REGIONAL_ASCENSION_MATERIALS[id],visual:{pixelSize:'96x96'}};
};
const REGIONAL_COMPANIONS:CompanionDefinition[]=[
  regional('UNIT_013','Dune Stalker','rare','damage',[req('monster_mastery','Reach Sunscar Scorpion Mastery 20','SUNSCAR_SCORPION',20)],'Assassin / poison pressure',SUNSCAR,'AMBERGLASS','damage'),
  regional('UNIT_014','Oasis Djinnling','elite','support',[req('achievement','Complete 4 Sunscar scouting assignments','COMPANION_MISSIONS:REG_SUNSCAR',4)],'Support / resource utility',SUNSCAR,'ASTRAL_SCRIPT','resource_restore'),
  regional('UNIT_015','Solar Scarab','elite','tank',[{...req('monster_mastery','Reach Sandplate Juggernaut Mastery 20 or earn S grade on 2 Sunscar scouting assignments','SANDPLATE_JUGGERNAUT',20),alternativeScouting:{target:'COMPANION_S_GRADE:REG_SUNSCAR',amount:2}}],'Guardian / reflect timing',SUNSCAR,'SUNSTONE_ORE','damage_reduction'),
  regional('UNIT_016',"Tyrant's Heir",'prestige','tank',[req('event_challenge',"Defeat the Tyrant's Heir companion challenge",'CHALLENGE_TYRANTS_HEIR',1)],'Champion / defensive sidegrade',SUNSCAR,'ASTRAL_SCRIPT','shield'),
  regional('UNIT_017','Rime Wolf Pup','rare','damage',[req('monster_mastery','Reach Frostwolf Mastery 20','FROSTWOLF',20)],'Striker / chill setup',FROST,'RIMEGLASS','damage'),
  regional('UNIT_018','Bell Sprite','elite','support',[req('meta','Raise Rime Wolf Pup to Bond 5','COMPANION_BOND:UNIT_017',5)],'Support / cooldown rhythm',FROST,'CHOIR_BLOOM','cooldown_reduction'),
  regional('UNIT_019','Choir Golem','elite','tank',[req('achievement','Complete 5 Frostmarch scouting assignments','COMPANION_MISSIONS:REG_FROSTMARCH',5)],'Guardian / armour break',FROST,'FROSTIRON','damage_reduction'),
  regional('UNIT_020','Wyrm Echo','prestige','damage',[req('event_challenge','Defeat the Wyrm Echo companion challenge','CHALLENGE_WYRM_ECHO',1)],'Champion / telegraph reward',FROST,'RIMEGLASS','damage'),
  regional('UNIT_021','Obsidian Drakelet','rare','damage',[req('monster_mastery','Reach Blackglass Mireling Mastery 20','BLACKGLASS_MIRELING',20)],'Hunter / armour pierce',ASH,'BANNER_ASH','armor_pierce'),
  regional('UNIT_022','Forge Custodian','elite','tank',[req('meta','Raise Obsidian Drakelet to Bond 6','COMPANION_BOND:UNIT_021',6)],'Guardian / barrier',ASH,'BANNER_ASH','shield'),
  regional('UNIT_023','Primal Spark','elite','damage',[{...req('monster_mastery','Reach Cinder Titan Mastery 20 or earn S grade on 2 Ashlands scouting assignments','CINDER_TITAN',20),alternativeScouting:{target:'COMPANION_S_GRADE:REG_ASHLANDS',amount:2}}],'Artillery / chain hits',ASH,'BANNER_ASH','chain_damage'),
  regional('UNIT_024','Regent Shade','prestige','support',[req('event_challenge','Defeat the Regent Shade companion challenge','CHALLENGE_REGENT_SHADE',1)],'Champion / tactical utility',ASH,'BANNER_ASH','utility'),
];

/** Complete authored catalog for event-engine validation and admin QA. */
export const ALL_COMBAT_COMPANIONS:CompanionDefinition[]=[...ASTERFALL_COMPANIONS,...REGIONAL_COMPANIONS,...GUILD_COMBAT_COMPANIONS,...PARTY_EVENT_COMBAT_COMPANIONS,...EVENT_COMPANIONS];
/** Player-facing roster excludes event companions until live events are released. */
export const COMBAT_COMPANIONS:CompanionDefinition[]=EVENTS_RELEASED?[...ASTERFALL_COMPANIONS,...REGIONAL_COMPANIONS,...GUILD_COMBAT_COMPANIONS,...PARTY_EVENT_COMBAT_COMPANIONS,...RELEASED_EVENT_COMPANIONS]:[...ASTERFALL_COMPANIONS,...REGIONAL_COMPANIONS,...GUILD_COMBAT_COMPANIONS,...PARTY_EVENT_COMBAT_COMPANIONS];
export const combatCompanionDef=(id:string)=>ALL_COMBAT_COMPANIONS.find(entry=>entry.id===id);

/** Display policy only. While false, a Party Sigil Shop companion is listed only for an account that
 * owns it, so the roster does not advertise a shop players cannot open yet. Set to true when the
 * Sigil shop screen ships; ownership stays server-granted either way. */
export const PARTY_SIGIL_COMPANIONS_DISCOVERABLE:boolean=false;
/** Per-account roster. A seasonal window may reveal definitions; earned companions remain visible offline and after closure. */
export function visibleCombatCompanions(account:FrostfallVisibilityAccount,nowMs=Date.now()):CompanionDefinition[]{
 return ALL_COMBAT_COMPANIONS.filter(def=>FROSTFALL_COMPANION_IDS.has(def.id)?frostfallRewardVisible(account,def.id,'companion',nowMs)
  :PARTY_EVENT_COMPANION_IDS.has(def.id)?PARTY_SIGIL_COMPANIONS_DISCOVERABLE||!!account.unlockedCombatCompanionIds?.includes(def.id)
  :COMBAT_COMPANIONS.some(row=>row.id===def.id));
}
