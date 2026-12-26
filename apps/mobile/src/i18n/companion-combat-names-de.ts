import {wardlingCopyV1} from './wardling-copy-v1';
import {gapText} from './gap-fill';
import {idText,indonesianText} from './indonesian';
import type {Language} from './languages';
import {russianCompanionCombatNames,russianCompanionTechniqueNames,russianCompanionTrialAbilities,russianCompanionCombatDescriptions} from './companion-combat-names-ru';

/** Authoritative combat ability and bond trait names are display-only.
 * Verify BOTH immutable companion ID and exact English source before localizing.
 * Player, unknown server, and renamed content must never be rewritten.
 */
export const germanCompanionCombatNames:Readonly<Record<string,{
 active:readonly [string,string];
 bond:readonly [string,string];
}>>={
 UNIT_001:{active:['Hamstring Pounce','Sehnenbeißer-Sprung'],bond:['Relentless Chase','Unermüdliche Jagd']},
 UNIT_002:{active:['Rune Brace','Runenschutz'],bond:['Carved Shelter','Gemeißelter Schutz']},
 UNIT_003:{active:['Silver Current','Silberstrom'],bond:['Deep Current','Tiefenströmung']},
 UNIT_004:{active:['Briar Charge','Dornenansturm'],bond:['Rootbreaker','Wurzelbrecher']},
 UNIT_005:{active:['Lantern Snuff','Laternenlöscher'],bond:['Afterglow','Nachglühen']},
 UNIT_006:{active:["Page's Vow",'Schwur des Knappen'],bond:['Renewed Vow','Erneuerter Schwur']},
 UNIT_007:{active:['Gloamstep','Dämmertritt'],bond:['Final Shadow','Letzter Schatten']},
 UNIT_008:{active:['Dawn Pinion','Morgenschwinge'],bond:['Second Dawn','Zweite Morgenröte']},
 UNIT_009:{active:['Echo Rend','Echoriss'],bond:['Resonant Hunt','Resonanzjagd']},
 UNIT_010:{active:['Siege Bolt','Belagerungsbolzen'],bond:['Perfect Calibration','Perfekte Kalibrierung']},
 UNIT_011:{active:['Memory Command','Erinnerungsbefehl'],bond:['Perfect Recall','Vollkommene Erinnerung']},
 UNIT_012:{active:['Oathglass Reflection','Eidglasspiegelung'],bond:['True Reflection','Wahre Spiegelung']},
 UNIT_013:{active:['Venom Pounce','Giftsprung'],bond:['Perfect Ambush','Perfekter Hinterhalt']},
 UNIT_014:{active:['Mirage Spring','Trugbildquelle'],bond:['Deep Oasis','Tiefe Oase']},
 UNIT_015:{active:['Solar Carapace','Sonnenpanzer'],bond:['Sun Mirror','Sonnenspiegel']},
 UNIT_016:{active:['Crownward','Kronenschutz'],bond:['Unbroken Crown','Ungebrochene Krone']},
 UNIT_017:{active:['Rimefang Rush','Reifzahn-Ansturm'],bond:['Shatterfang','Splitterzahn']},
 UNIT_018:{active:['Resonant Chime','Resonanzklang'],bond:['Grand Resonance','Große Resonanz']},
 UNIT_019:{active:['Choir Ward','Chorschutz'],bond:['Fortified Hymn','Verstärkter Hymnus']},
 UNIT_020:{active:["Wyrm's Verdict",'Urteil des Wyrms'],bond:['Ancient Verdict','Uraltes Urteil']},
 UNIT_021:{active:['Obsidian Rend','Obsidianschnitt'],bond:['Molten Pursuit','Glühende Verfolgung']},
 UNIT_022:{active:['Forge Barrier','Schmiedebarriere'],bond:['Overheat Guard','Überhitzungsschutz']},
 UNIT_023:{active:['Primal Arc','Urzeitblitz'],bond:['Chain Surge','Kettenentladung']},
 UNIT_024:{active:["Regent's Decree",'Erlass des Regenten'],bond:['Royal Veil','Königlicher Schleier']},
 GUILD_UNIT_001:{active:['Stormwatch Aegis','Sturmwacht-Ägis'],bond:['Unbroken Fellowship','Ungebrochene Kameradschaft']},
 GUILD_UNIT_002:{active:['Oathstrike','Eidschlag'],bond:['Seeker Resolve','Entschlossenheit des Suchers']},
 GUILD_UNIT_003:{active:['Dawncall','Morgenruf'],bond:['Fellowship Hymn','Hymne der Gemeinschaft']},
 EVT_UNIT_001:{active:['First Dawn','Erste Morgenröte'],bond:['Dawn Renewed','Erneuerte Morgenröte']},
 EVT_UNIT_002:{active:['Vow Link','Schwurbund'],bond:['Unbroken Promise','Ungebrochenes Versprechen']},
 EVT_UNIT_003:{active:['Living Bastion','Lebendes Bollwerk'],bond:['Deep Roots','Tiefe Wurzeln']},
 EVT_UNIT_004:{active:['Solar Momentum','Sonnenschwung'],bond:['Final Radiance','Letzter Lichtglanz']},
 EVT_UNIT_005:{active:['Starfall Mark','Sternenfallmal'],bond:['Falling Star','Fallender Stern']},
 EVT_UNIT_006:{active:['Harvest Bulwark','Erntebollwerk'],bond:['Autumn Reserve','Herbstreserve']},
 EVT_UNIT_007:{active:['Veil Rend','Schleierschnitt'],bond:['Deep Gloom','Tiefe Finsternis']},
 EVT_UNIT_008:{active:['Hollow Ward','Hohlrüstungsschutz'],bond:['Unbroken Ward','Ungebrochener Schutz']},
 EVT_UNIT_011:{active:['Lantern Grace','Laternengnade'],bond:['Last Lantern','Letzte Laterne']},
 EVT_UNIT_009:{active:['Frostbell Cycle','Frostglockenklang'],bond:['Grand Bell','Große Glocke']},
 EVT_UNIT_010:{active:['Caravan Formation','Karawanenformation'],bond:['Long Road','Langer Weg']},
 EVT_UNIT_012:{active:['Rimeshard Mark','Reifsplitter-Mal'],bond:['Shattering Trail','Splitterspur']},
 EVT_UNIT_013:{active:['Hearthguard Aegis','Herdwacht-Ägis'],bond:['Hearthbound Vow','Schwur des Herdfeuers']},
 PARTY_COMPANION_WARDLING:{active:['Wardlight Pulse','Schutzlichtpuls'],bond:['Unbroken Seal','Ungebrochenes Siegel']},
};

/** Technique names from the fixed server-authored technique catalogue.
 * Call only for objects returned by companionTechniques(), not arbitrary copy.
 */
export const germanCompanionTechniqueNames:Readonly<Record<string,string>>={
 'Relentless Hunter':'Unermüdlicher Jäger',
 'Deeper Runes':'Tiefere Runen',
 'Deep Current':'Tiefenströmung',
 'Briar Breaker':'Dornenbrecher',
 'Flicker Sense':'Flimmergespür',
 'Oathkeeper':'Eidhüter',
 'Final Shadow':'Letzter Schatten',
 'Bright Ward':'Lichtschutz',
 'Resonant Rend':'Resonanzriss',
 'High-Caliber Bolt':'Schweres Geschoss',
 'Precise Command':'Präziser Befehl',
 'Clear Reflection':'Klare Spiegelung',
 'Venom Ambush':'Gifthinterhalt',
 'Deep Oasis':'Tiefe Oase',
 'Solar Shell':'Sonnenpanzer',
 'Tyrant Bulwark':'Tyrannenbollwerk',
 'Shatterfang':'Splitterzahn',
 'Grand Resonance':'Große Resonanz',
 'Resonant Plating':'Resonanzpanzerung',
 "Wyrm's Fury":'Zorn des Wyrms',
 'Obsidian Fang':'Obsidianfang',
 'Forge Barrier':'Schmiedebarriere',
 'Chain Surge':'Kettenentladung',
 "Regent's Ward":'Schutz des Regenten',
 'Aegis Bulwark':'Ägisbollwerk',
 'Oathstrike':'Eidschlag',
 'Dawncall':'Morgenruf',
 'Unbroken Seal':'Ungebrochenes Siegel',
 'First Light':'Erstes Licht',
 'Shared Vow':'Gemeinsamer Schwur',
 'Root Bastion':'Wurzelbastion',
 'Solar Momentum':'Sonnenschwung',
 'Starfall':'Sternenfall',
 'Stored Harvest':'Gespeicherte Ernte',
 'Veil Rend':'Schleierschnitt',
 'Gravebell Ward':'Grabglockenschutz',
 'Wardlight':'Schutzlicht',
 'Grand Bell':'Große Glocke',
 'Rimeshard Focus':'Fokus auf Reifsplitter',
 'Hearth Ward':'Herdfeuerschutz',
 'Caravan Ward':'Karawanenschutz',
 'Fortified Shell':'Verstärkter Panzer',
 'Reflective Shell':'Reflektierender Panzer',
 'Executioner':'Scharfrichter',
 'Relentless':'Unermüdlich',
 'Deep Restoration':'Tiefe Wiederherstellung',
 'Rapid Aid':'Schnelle Hilfe',
};

/** The first 12 server companions still use default Signature names in combat replays.
 * Preserve the proper companion name and localize only the generic ability type.
 */
export const germanCompanionLegacySignatures:Readonly<Record<string,string>>={
 UNIT_001:'Ironwood Hound',UNIT_002:'Runebound Sentry',UNIT_003:'Silverbrook Sprite',
 UNIT_004:'Briarhorn Cub',UNIT_005:'Lantern Wisp',UNIT_006:'Oathbound Page',
 UNIT_007:'Gloamknife Shade',UNIT_008:'Dawnwing',UNIT_009:'Echo Stalker',
 UNIT_010:'Forge Automaton',UNIT_011:"Veyren's Memory",UNIT_012:'Oathglass Knightling',
};

export function companionCombatAbilityName(language:Language,companionId:string,source:string):string{
 if(language==='id')return idText(source);
 if(language!=='de'&&language!=='ru')return gapText(language,source)??source;
 const names=language==='ru'?russianCompanionCombatNames:germanCompanionCombatNames;
 const entry=names[companionId]?.active;
 if(entry?.[0]===source)return entry[1];
 const signature=germanCompanionLegacySignatures[companionId];
 return signature&&source===signature+' Signature'?(language==='ru'?'Особый приём: ':'Spezialfähigkeit: ')+signature:gapText(language,source)??source;
}

export function companionCombatBondName(language:Language,companionId:string,source:string):string{
 if(language==='id')return idText(source);
 const entry=(language==='ru'?russianCompanionCombatNames:language==='de'?germanCompanionCombatNames:undefined)?.[companionId]?.bond;
 return entry?.[0]===source?entry[1]:gapText(language,source)??source;
}

export function companionTechniqueName(language:Language,techniqueId:string,source:string):string{
 if(techniqueId==='PARTY_COMPANION_WARDLING_UNBROKEN_SEAL'&&source==='Reinforced Rune')return wardlingCopyV1(language,source)??source;
 if(language==='id')return idText(source);
 // IDs are authored per companion and never accepted from player input.
 if((language!=='de'&&language!=='ru')||!/^(?:UNIT_\d{3}|GUILD_UNIT_\d{3}|EVT_UNIT_\d{3}|PARTY_COMPANION_[A-Z]+)_(?:FORTIFIED|REFLECTIVE|EXECUTIONER|RELENTLESS|DEEP_RESTORATION|RAPID_AID)$/.test(techniqueId))
  return gapText(language,source)??source;
 const names=language==='ru'?russianCompanionTechniqueNames:germanCompanionTechniqueNames;
 return Object.prototype.hasOwnProperty.call(names,source)?names[source]:gapText(language,source)??source;
}


/**
 * Remaining authored description gaps across the Event companion identities
 * and new custom combat techniques. The large shared companion catalog already
 * covers the other descriptions. Strict source lookup prevents translation of
 * player-entered or arbitrary server strings.
 */
export const germanCompanionCombatDescriptions:Readonly<Record<string,string>>={
 'Raises a heavy ward that reduces incoming pressure and protects the front line.':'Errichtet einen starken Schutzwall, der eingehenden Schaden verringert und die Front schützt.',
 'Hollow Armor: steadier mitigation during prolonged fights.':'Hohlrüstung: zuverlässigere Schadensminderung in längeren Kämpfen.',
 'Bond 10 strengthens Hollow Knightling mitigation.':'Bindung 10 verbessert die Schadensminderung des Hohlritters.',
 'Restores the weakest ally and briefly accelerates recovery cadence.':'Heilt den schwächsten Verbündeten und beschleunigt kurzzeitig weitere Heilungen.',
 'Wardlight: slightly faster support cadence.':'Schutzlicht: Unterstützungsfähigkeiten werden etwas häufiger eingesetzt.',
 'Bond 10 strengthens Lantern Keeper restorative support.':'Bindung 10 verstärkt die Heilunterstützung des Laternenhüters.',
 'Deepen the Sentinel’s sheltering ward.':'Verstärkt den Schutzwall des Wächters.',
 'Sharpen the Seeker’s decisive finishing blow.':'Verstärkt den entscheidenden letzten Schlag des Suchers.',
 'Carry a brighter restorative refrain through the party.':'Stärkt die heilende Melodie, die die Gruppe unterstützt.',
 'Reinforce the Knightling’s ward for prolonged frontline pressure.':'Verstärkt den Schutz des kleinen Ritters für lange Kämpfe an der Front.',
 'Strengthen Lanternwing’s restorative support pulse.':'Verstärkt den heilenden Unterstützungsimpuls des Laternenflügels.',
};

export function companionCombatDescriptionText(language:Language,source:string):string|undefined{
 if(language==='id')return indonesianText(source);
 const names=language==='de'?germanCompanionCombatDescriptions:language==='ru'?russianCompanionCombatDescriptions:undefined;
 return names&&Object.prototype.hasOwnProperty.call(names,source)?names[source]:undefined;
}


/** Authored Companion Trial enemy abilities and phase names.
 * Applied only inside Trial preview/replay UI, never to gameplay identifiers.
 */
export const germanCompanionTrialAbilities:Readonly<Record<string,string>>={
 'Guarded Ward':'Schutzbarriere',
 'Predatory Rush':'Raubtieransturm',
 'Arc Pulse':'Arkaner Impuls',
 'Runic Bastion':'Runenbollwerk',
 "Tyrant's Ascendance":'Aufstieg des Tyrannen',
 'Glass Fracture':'Glasbruch',
 'White Silence Toll':'Glockenschlag der weißen Stille',
 'Crucible Overheat':'Überhitzter Schmelztiegel',
 'Rift Unbound':'Entfesselter Riss',
 'Riftfire Frenzy':'Rissfeuer-Raserei',
 'Final Decree':'Letzter Erlass',
 'Echo Crown':'Echokrone',
 'Runic Shockwave':'Runenschockwelle',
 'Stone Brace':'Steinschutz',
 'Tyrant Glass Spear':'Glasspeer des Tyrannen',
 "Tyrant's Fury":'Zorn des Tyrannen',
 'Bell of White Silence':'Glocke der weißen Stille',
 'Crucible Hammer':'Schmelztiegelhammer',
 'Riftfire Sweep':'Rissfeuer-Schlag',
 'Riftfire Focus':'Rissfeuer-Fokus',
 'Regent Decree':'Erlass des Regenten',
 "Crown's Judgment":'Urteil der Krone',
};

export function companionTrialAbilityName(language:Language,source:string):string{
 if(language==='id')return idText(source);
 const names=language==='de'?germanCompanionTrialAbilities:language==='ru'?russianCompanionTrialAbilities:undefined;
 return names&&Object.prototype.hasOwnProperty.call(names,source)?names[source]:gapText(language,source)??source;
}
