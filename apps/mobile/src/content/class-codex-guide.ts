import type {ClassId} from '../core/types';

/** Gear and build advice copied from website/guides/classes.html. Change both together.
 * The first build of each class is the recommended one. Advice only: nothing in
 * combat or saving reads this.
 */
export type ClassGuideBuild={name:string;setStats:readonly string[];bonusRolls:readonly string[];keystone:string;skills:readonly string[]};
export type ClassGuide={weapon:string;armor:string;builds:readonly ClassGuideBuild[]};

export const CLASS_CODEX_GUIDE:Readonly<Record<ClassId,ClassGuide>>={
 IRONWARDEN:{
  weapon:"Oathbound Sword (1H). Alt: Oathbound Greathammer.",
  armor:"Tank sets (plate) — Armor, HP and Ward.",
  builds:[
   {"name":"Fortification","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Armor","Max HP","Ward","Ability Power"],"keystone":"Bulwark","skills":["Oathwall","Iron Riposte","Shieldline"]},
   {"name":"Retaliation","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Armor","Ability Power","Max HP","Crit Rate"],"keystone":"Retaliation","skills":["Iron Riposte","Runic Judgment","Rune Bash"]},
   {"name":"Shieldbreaker","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Ability Power","Accuracy","Crit Rate","Speed"],"keystone":"Execution","skills":["Runic Judgment","Rune Bash","Rune Challenge"]},
  ],
 },
 BASTION:{
  weapon:"Citadel Shieldblade (1H). Alt: Citadel Warmaul.",
  armor:"Tank sets (plate) — maximum Armor and Shield Strength.",
  builds:[
   {"name":"Bulwark","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Armor","Max HP","Ward","Ability Power"],"keystone":"Aegis","skills":["Layered Fortress","Stone Brace","Bulwark Pulse"]},
   {"name":"Vitality","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Max HP","Armor","Ability Power","Ward"],"keystone":"Sustenance","skills":["Stone Brace","Bastion Challenge","Citadel Slam"]},
   {"name":"Guardian","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Ward","Max HP","Armor","Ability Power"],"keystone":"Guardian's Gift","skills":[]},
  ],
 },
 DREADGUARD:{
  weapon:"Chained Scourge (2H). Alt: Dread Falchion (1H).",
  armor:"Tank sets (plate) — balance Armor, HP and Ability Power.",
  builds:[
   {"name":"Bloodguard","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Max HP","Ability Power","Armor","Ward"],"keystone":"Last Stand","skills":["Grim Resolve","Soul Rend","Dark Mantle"]},
   {"name":"Dread","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Ability Power","Penetration","Crit Rate","Crit Damage"],"keystone":"Predator","skills":["Soul Rend","Harbinger Strike","Binding Chain"]},
   {"name":"Reprisal","setStats":["Armor","Max HP","Ward"],"bonusRolls":["Max HP","Armor","Penetration","Ability Power"],"keystone":"Ruin","skills":["Dark Mantle","Dread Challenge","Harbinger Strike"]},
  ],
 },
 WAYFINDER:{
  weapon:"Wayfinder Bow (2H). Alt: Wayfinder Shortbow (1H).",
  armor:"Damage sets (leather) — Accuracy, Ability Power and Crit.",
  builds:[
   {"name":"Marksman","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Accuracy","Crit Rate","Ability Power","Crit Damage"],"keystone":"Opportunist","skills":["Perfect Quarry","Twin Arrows","Heartseeker"]},
   {"name":"Skirmisher","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Speed","Ability Power","Max HP","Crit Rate"],"keystone":"Cadence","skills":["Windshot","Snare Shot","Twin Arrows"]},
   {"name":"Wild Arrow","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Ability Power","Speed","Accuracy","Crit Rate"],"keystone":"Momentum","skills":["Windshot","Snare Shot","Heartseeker"]},
  ],
 },
 RAVAGER:{
  weapon:"Ravager Greatblade (2H). Alt: Ravager War Cleaver (1H).",
  armor:"Damage sets (steel) — pure Ability Power and Crit.",
  builds:[
   {"name":"Crushing Force","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Ability Power","Crit Rate","Accuracy","Crit Damage"],"keystone":"Execution","skills":["Overpower","Crush Guard","Sunder Blow"]},
   {"name":"Fury","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Speed","Ability Power","Crit Rate","Crit Damage"],"keystone":"Momentum","skills":["Titan Swing","Bloodrush","War Cry"]},
   {"name":"Survivor","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Max HP","Armor","Ability Power","Speed"],"keystone":"Last Stand","skills":["War Cry","Crush Guard","Titan Swing"]},
  ],
 },
 HEXWEAVER:{
  weapon:"Hexweaver Wand (1H) + Hex Focus. Alt: Hexweaver Staff (2H).",
  armor:"Damage sets (cloth) — Ability Power and Penetration.",
  builds:[
   {"name":"Arcane Force","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Ability Power","Penetration","Crit Rate","Accuracy"],"keystone":"Ruin","skills":["Hex Detonation","Arcane Needle","Null Script"]},
   {"name":"Hexes","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Speed","Penetration","Ability Power","Crit Rate"],"keystone":"Predator","skills":["Black Thread","Curse of Frailty","Arcane Needle"]},
   {"name":"Spellguard","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ward","Max HP","Speed","Ability Power"],"keystone":"Aegis","skills":["Veil of Ash","Curse of Frailty","Null Script"]},
  ],
 },
 KNIFE_DANCER:{
  weapon:"Knife Dancer Blades (dual wield). Alt: Venom Blades.",
  armor:"Damage sets (leather) — Crit Rate and Speed.",
  builds:[
   {"name":"Precision","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Crit Rate","Crit Damage","Accuracy","Ability Power"],"keystone":"Opportunist","skills":["Twin Fang","Final Dance","Shadow Veil"]},
   {"name":"Tempo","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Speed","Crit Rate","Ability Power","Crit Damage"],"keystone":"Cadence","skills":["Scarlet Loop","Blade Flurry","Final Dance"]},
   {"name":"Shadowstep","setStats":["Accuracy","Ability Power","Crit Damage"],"bonusRolls":["Speed","Ability Power","Max HP","Crit Rate"],"keystone":"Predator","skills":["Shadow Veil","Feintstep","Final Dance"]},
  ],
 },
 DAWNKEEPER:{
  weapon:"Dawnkeeper Mace (1H) + Dawn Aegis. Alt: Dawnkeeper Crozier (2H).",
  armor:"Support sets — Ability Power and Max HP.",
  builds:[
   {"name":"Radiance","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ability Power","Speed","Crit Rate","Accuracy"],"keystone":"Momentum","skills":["Sun Smite","Solar Hymn","Dawn Mend"]},
   {"name":"Renewal","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ability Power","Speed","Max HP","Ward"],"keystone":"Mercy","skills":["Dawn Mend","Sunthread","Purifying Light"]},
   {"name":"Sunward","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ward","Max HP","Armor","Ability Power"],"keystone":"Guardian's Gift","skills":["Beacon of Hope","Dawn Mend","Solar Hymn"]},
  ],
 },
 STONECALLER:{
  weapon:"Stonecaller Staff (2H). Alt: Stonecaller Totem.",
  armor:"Support sets (cloth) — Ability Power and Max HP.",
  builds:[
   {"name":"Earthguard","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Armor","Max HP","Ward","Ability Power"],"keystone":"Bulwark","skills":["Resonant Armor","Seismic Shelter","Earthen Grasp"]},
   {"name":"Restoration","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ability Power","Max HP","Speed","Ward"],"keystone":"Benediction","skills":["River Stone","Resonance Burst","Seismic Shelter"]},
   {"name":"Stormcraft","setStats":["Ability Power","Max HP","Speed"],"bonusRolls":["Ability Power","Speed","Crit Rate","Accuracy"],"keystone":"Ruin","skills":["Thunder Totem","Earthen Grasp","Resonance Burst"]},
  ],
 },
};
