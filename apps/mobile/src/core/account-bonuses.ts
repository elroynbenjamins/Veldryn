import type {GameState} from './types';
import {characterPermanentMultipliers} from './permanent-boosts';
import {collectionBonusBreakdown} from './collectibles';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {BUYABLE_PERMANENT_BOOSTS} from '../content/permanent-boosts';
import {selectedFaithBlessings} from './faith';
import {faithBlessingEffectLabel} from '../content/faith';
import {dailySupplyBoostLabel,dailySupplyActiveLabels} from './daily-supplies';
import {eventCandyStatus} from './live-events';
import {CANDY_NAMES} from './candy-pouch';
import {activeMealBonus} from './meal-buffs';
import {activeDungeonCandyBonus} from './dungeon-candy';
import {frostfallRedeemFactor,winterHearthBonusesAt} from './winter-hearth-bonus-windows';
import {WINTER_HEARTH_GUILD_RELEASED} from './release-flags';
import {equipmentCraftSlotBreakdown} from './equipment-crafting-queue';
import {accountEntitlementBenefits} from './account-entitlements';

export interface AccountBonusModifierRow{
 id:string;
 label:string;
 percent:number;
 direction:'increase'|'reduction';
}
export interface AccountBonusSourceRow{
 id:string;
 label:string;
 detail:string;
 scope:'account'|'character'|'temporary';
}
export interface TemporaryBonusRow {id:string;label:string;source:string;remainingSeconds:number;clock:'activity'|'real';queuedSeconds?:number;effects:{label:string;percent:number}[];}
export interface AccountBonusOverview{
 modifiers:AccountBonusModifierRow[];
 sources:AccountBonusSourceRow[];
 temporary?:{label:string;percent:number;remainingSeconds:number}; // legacy summary
 temporaries:TemporaryBonusRow[];
 combinedTemporary:{label:string;percent:number}[];
}

const multiplierLabels:ReadonlyArray<[keyof ReturnType<typeof characterPermanentMultipliers>,string,'increase'|'reduction']>=[
 ['combatPowerMultiplier','Combat power','increase'],
 ['combatSpeedMultiplier','Combat speed','increase'],
 ['incomingDamageMultiplier','Damage taken','reduction'],
 ['gatheringSpeedMultiplier','Gathering speed','increase'],
 ['gatheringYieldMultiplier','Gathering yield','increase'],
 ['fishingSpeedMultiplier','Fishing speed','increase'],
 ['herbalismSpeedMultiplier','Herbalism speed','increase'],
 ['cookingSpeedMultiplier','Cooking speed','increase'],
 ['craftingSpeedMultiplier','Crafting speed','increase'],
 ['materialPreservationMultiplier','Material preservation','increase'],
 ['healingEffectivenessMultiplier','Healing effectiveness','increase'],
 ['dungeonRewardMultiplier','Dungeon rewards','increase'],
 ['guildContributionMultiplier','Guild contribution','increase'],
 ['skillXpMultiplier','Skill XP','increase'],
 ['characterXpMultiplier','Combat XP','increase'],
 ['goldMultiplier','Gold','increase'],
 ['dropChanceMultiplier','Drop chance','increase'],
];

function percentFor(value:number,direction:'increase'|'reduction'){
 const raw=direction==='reduction'?(1-value)*100:(value-1)*100;
 return Math.abs(raw)<0.005?0:Math.max(0,raw);
}
const pct=(bps:number)=>Number((bps/100).toFixed(2))+'%';

export function accountBonusOverview(state:GameState,nowMs=Date.now()):AccountBonusOverview{
 const multipliers=characterPermanentMultipliers(state.character?{...state,character:{...state.character,activeMealBuff:undefined,activeDungeonCandy:undefined}}:state,nowMs);
 const modifiers=multiplierLabels.flatMap(([key,label,direction])=>{
  const percent=percentFor(Number(multipliers[key]),direction);
  return percent>0?[{id:String(key),label,percent,direction}]:[];
 });

 const sources:AccountBonusSourceRow[]=[];
 for(const row of collectionBonusBreakdown(state)){
  sources.push({
   id:'collection:'+row.target,
   label:'Collection · '+COLLECTIBLE_TARGET_LABELS[row.target],
   detail:pct(row.ownedAppliedBps)+' passive'+(row.activeAppliedBps?' · '+pct(row.activeAppliedBps)+' active':''),
   scope:'account',
  });
 }
 for(const blessing of selectedFaithBlessings(state))sources.push({
  id:'faith:'+blessing.id,
  label:'Faith · '+blessing.name,
  detail:faithBlessingEffectLabel(blessing),
  scope:'character',
 });
 for(const id of new Set(state.character?.ownedBoostIds??[])){
  const boost=BUYABLE_PERMANENT_BOOSTS[id];
  if(boost)sources.push({id:'boost:'+id,label:boost.name,detail:'Permanent character boost',scope:'character'});
 }

 const entitlements=accountEntitlementBenefits(state);
 if(entitlements.vip)sources.push({id:'entitlement:vip',label:'VIP',detail:'+2h AFK · +10 Inventory · +20 Bank · +1 saved loadout · +5% Gathering speed · +5% Combat XP',scope:'account'});
 if(entitlements.vipPlus)sources.push({id:'entitlement:vip_plus',label:'VIP+',detail:'+2h AFK extra · +10 Inventory · +30 Bank · +1 loadout · +1 action queue · +1 Forge · +5% drops · +10% Crafting speed · RGB names',scope:'account'});
 if(entitlements.supporter)sources.push({id:'entitlement:supporter',label:'Supporter',detail:'+2h AFK · +1 active Forge slot · advanced name styles',scope:'account'});

 const craftSlots=equipmentCraftSlotBreakdown(state);
 for(const row of craftSlots.sources.filter(source=>source.id!=='base'&&source.earned)){
  sources.push({id:'equipment-craft-slot:'+row.id,label:'Equipment Forge · '+row.label,detail:'+1 active crafting slot · '+craftSlots.capacity+'/'+craftSlots.max+' currently available',scope:'account'});
 }
 const active=dailySupplyActiveLabels(state);
 const temporary=active[0]?{label:dailySupplyBoostLabel(active[0].type),percent:active[0].bonus*100,remainingSeconds:active[0].remainingSeconds}:undefined;
 for(const entry of active)sources.push({id:'daily-supplies:'+entry.type+':'+Math.round(entry.bonus*100),label:'Supply Journey · '+entry.label,detail:'+'+Math.round(entry.bonus*100)+'% · '+Math.ceil(entry.remainingSeconds/60)+' minutes of matching activity',scope:'temporary'});

 const temporaries:TemporaryBonusRow[]=active.map(entry=>({id:'supply:'+entry.type+':'+Math.round(entry.bonus*100),label:entry.label,source:'Supply',clock:'activity',remainingSeconds:entry.remainingSeconds,effects:[{label:entry.label,percent:entry.bonus*100}]}));
 for(const kind of ['skill','combat','pet'] as const){
  const status=eventCandyStatus(state,nowMs,kind);
  if(!status.active||!status.candy)continue;
  const effects=kind==='skill'?[{label:'Gathering Speed',percent:10},{label:'Skill XP',percent:10}]:kind==='combat'?[{label:'Combat XP',percent:10},{label:'Regional PvE damage',percent:10}]:[{label:'Eligible pet drop chance',percent:100}];
  temporaries.push({id:'candy:'+kind,label:CANDY_NAMES[kind],source:'Candy',clock:'real',remainingSeconds:status.remainingSeconds,effects});
 }
 const dCandy=activeDungeonCandyBonus(state.character,nowMs);
 if(dCandy){
  const label=dCandy.buffTarget==='combat_xp'?'Combat XP':dCandy.buffTarget==='skill_xp'?'Skill XP':'Gathering Speed';
  temporaries.push({id:'dungeon-candy:'+dCandy.buffTarget,label:'Delver Candy',source:'Dungeon Shop',clock:'real',remainingSeconds:dCandy.remainingSeconds,effects:[{label,percent:dCandy.percent}]});
 }
 const meal=activeMealBonus(state.character);
 if(meal&&state.character?.activeMealBuff){
  const labels=meal.kind==='noncombat_speed'?['Gathering Speed','Crafting Speed']:meal.kind==='gathering_speed'?['Gathering Speed']:meal.kind==='crafting_speed'?['Crafting Speed']:['Combat XP'];
  temporaries.push({id:'meal',label:meal.label,source:'Meal',clock:'activity',remainingSeconds:state.character.activeMealBuff.remainingSeconds,effects:labels.map(label=>({label,percent:meal.percent}))});
 }
 if(state.frostfallRedeemWindow&&frostfallRedeemFactor(state.frostfallRedeemWindow,nowMs)>1)
  temporaries.push({id:'redeem:frostfall',label:'Frostfall 2026',source:'Redeem code',clock:'real',remainingSeconds:(Date.parse(state.frostfallRedeemWindow.endsAt)-nowMs)/1000,effects:[{label:'Gathering Speed',percent:10},{label:'Skill XP',percent:10}]});
 if(WINTER_HEARTH_GUILD_RELEASED){
  const windows=state.winterHearthBonusWindows??[],bonus=winterHearthBonusesAt(windows,nowMs);
  const window=windows.filter(w=>Date.parse(w.startsAt)<=nowMs&&nowMs<Date.parse(w.endsAt)).sort((a,b)=>b.percent-a.percent)[0];
  const effects=[{label:'Gathering Speed',percent:bonus.gatheringSpeedBps/100},{label:'Skill XP',percent:bonus.skillXpBps/100},{label:'Combat XP',percent:bonus.combatXpBps/100}].filter(e=>e.percent>0);
  if(window&&effects.length)temporaries.push({id:'guild:winter-hearth',label:'Winter Hearth',source:'Guild event',clock:'real',remainingSeconds:(Date.parse(window.endsAt)-nowMs)/1000,effects});
 }
 const additive=new Map<string,number>(),otherFactors=new Map<string,number>();
 for(const row of temporaries)for(const effect of row.effects){
  if(row.id.startsWith('supply:')||row.id.startsWith('candy:'))additive.set(effect.label,(additive.get(effect.label)??0)+effect.percent);
  else otherFactors.set(effect.label,(otherFactors.get(effect.label)??1)*(1+effect.percent/100));
 }
 const combinedTemporary=[...new Set([...additive.keys(),...otherFactors.keys()])].map(label=>({label,percent:Math.round(((1+(additive.get(label)??0)/100)*(otherFactors.get(label)??1)-1)*10000)/100}));
 return {modifiers,sources,temporaries,combinedTemporary,...(temporary?{temporary}:{})};
}
