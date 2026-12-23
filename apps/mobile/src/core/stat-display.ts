/**
 * Cosmetic multiplier for displayed character/gear stat magnitudes.
 * Combat math, save data, and server-side projection use raw values; this
 * is applied only at UI leaf nodes that render stat numbers to the player.
 * Percentage stats (crit chance, haste, evasion) are not affected because
 * they already display as percent and have semantic meaning.
 */
export const DISPLAY_STAT_MULTIPLIER=10;

/** Scale a raw stat for display and round to a whole number. */
export function displayStat(value:number):number{
  if(!Number.isFinite(value))return 0;
  return Math.round(value*DISPLAY_STAT_MULTIPLIER);
}

/** Scale a raw stat for display, keeping one decimal if the input was fractional. */
export function displayStatPrecise(value:number):string{
  if(!Number.isFinite(value))return '0';
  const scaled=value*DISPLAY_STAT_MULTIPLIER;
  if(Number.isInteger(value*DISPLAY_STAT_MULTIPLIER))return String(Math.round(scaled));
  return scaled.toFixed(1);
}

/** Format percentage-based character stats without losing sub-1% bonuses. */
export function displayPercent(fraction:number):string{
  if(!Number.isFinite(fraction))return '0%';
  return String(Number((fraction*100).toFixed(3)))+'%';
}

const SET_TEXT_TERMS:Readonly<Record<string,string>>={Haste:'Speed',Evasion:'Dodge chance',Potency:'Ability Power',Tenacity:'Armor'};
/** Older catalogue sets still author the retired stat names, and the combat parser reads
 * those strings, so they are only reworded here. Their Evasion grants dodge alone. */
export function displaySetBonusText(text:string):string{
 return text.replace(/\b(Haste|Evasion|Potency|Tenacity)\b/g,term=>SET_TEXT_TERMS[term]);
}
/** The same for a set's English build focus ("Evasion / haste tempo" → "Speed tempo"). */
export function displaySetFocus(text:string):string{
 return text.replace(/\bevasion \/ haste\b/gi,'Speed').replace(/\bHaste\b/g,'Speed').replace(/\bhaste\b/g,'speed');
}

/** Ability Power is one modifier applied in parallel to damage and recovery.
 * Equal channel values are the same bonus, not two additive sources.
 * Unequal historical/scoped values must remain visibly distinct. */
export function displayAbilityPowerV2(stats:{abilityDamage?:number;healingPower?:number},label:(key:string)=>string=key=>key){
 const damage=stats.abilityDamage??0,healing=stats.healingPower??0;
 if(Math.abs(damage-healing)<1e-9)return displayPercent(damage);
 return displayPercent(damage)+' '+label('damage')+' · '+displayPercent(healing)+' '+label('healing & shields');
}
