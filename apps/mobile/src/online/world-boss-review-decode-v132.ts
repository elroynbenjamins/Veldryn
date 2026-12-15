/** Strict read boundaries for the unmounted raid and gathering views.
 * Reward authority remains entirely on the server. */
import type {WorldBossAttemptReceiptV108} from '../../../../backend/src/server/combat/v2/world-boss-season-v108';
import type {WorldBossBattleInput} from '../components/WorldBossBattleStage';
import type {WorldBossHeroOptionV128} from '../components/WorldBossHeroPickerV128';
import type {GatheringCollectionViewV130,GatheringMoveV130} from '../components/WorldBossGatheringCollectionPanelV130';
import {WORLD_BOSS_GATHERING_SLOTS,WORLD_BOSS_GATHERING_PIECES_V64} from '../content/world-boss-gathering-catalog-review';
import {WORLD_BOSS_GATHERING_RARITY_V65} from '../../../../backend/src/server/combat/world-boss-gathering-loot-v64';
import {WORLD_BOSS_CHEST_POLICY_V96,WORLD_BOSS_GATHERING_BONUS_RANGES_V96} from '../../../../backend/src/server/combat/world-boss-chest-policy-v96';
export const obj132=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export const int132=(x:unknown,min=0,max=Number.MAX_SAFE_INTEGER):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const number=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER;
export const invalid132=():never=>{throw Error('world_boss_invalid_response');};
const id=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=200;
const phase=(x:unknown)=>['armored','exposed','enraged'].includes(String(x));
const boss=(x:unknown)=>['hollowroot','sunscar','frostmarch'].includes(String(x));
const chestKind=(x:unknown)=>['donations_goal','three_attempts','community_damage_goal','personal_damage','shop_equipment'].includes(String(x));
export function attempt132(x:unknown,maxHp:number):WorldBossAttemptReceiptV108{
 if(!obj132(x)||!int132(x.ordinal,1,3)||!phase(x.phaseBefore)||!phase(x.phaseAfter)||x.fightPhase!==undefined&&!phase(x.fightPhase)||!int132(x.worldHpBefore,0,maxHp)||!int132(x.worldHpAfter,0,x.worldHpBefore)||!int132(x.worldHpDamage,0,x.worldHpBefore)||x.worldHpBefore-x.worldHpAfter!==x.worldHpDamage||!int132(x.creditedDamage,x.worldHpDamage)||!number(x.impact)||!number(x.impactTotal)||!int132(x.attemptsLeft,0,3)||x.attemptsLeft!==3-x.ordinal||!int132(x.sigilsTotal,0,100)||
  ['victory','survived','residualEcho','killingBlow'].some(k=>typeof x[k]!=='boolean')||!Array.isArray(x.sigilsEarned)||x.sigilsEarned.length>20||x.sigilsEarned.some(e=>!obj132(e)||!int132(e.sigils,0,100))||!Array.isArray(x.chestsEarned)||x.chestsEarned.length>6||!Array.isArray(x.damageRolls))return invalid132();
 return x as unknown as WorldBossAttemptReceiptV108;
}
export interface RaidViewV132{eventId:string;bossId:string;phase:'armored'|'exposed'|'enraged';worldMaxHp:number;worldRemainingHp:number;attemptsLeft:number;canAttack:boolean;pendingAttack:{requestId:string;characterIds:readonly string[]}|null;attempts:readonly WorldBossAttemptReceiptV108[];chests:readonly {sourceKey:string;kind:string;opened:boolean}[];heroes:readonly WorldBossHeroOptionV128[];}
export function raid132(x:unknown,eventId?:string):RaidViewV132{
 if(!obj132(x)||x.schema!=='world-boss-raid-screen-v132'||!id(x.eventId)||eventId&&x.eventId!==eventId||!boss(x.bossId)||!phase(x.phase)||!int132(x.worldMaxHp,1)||!int132(x.worldRemainingHp,0,x.worldMaxHp)||!int132(x.attemptsLeft,0,3)||typeof x.canAttack!=='boolean'||!Array.isArray(x.attempts)||x.attempts.length!==3-x.attemptsLeft||!Array.isArray(x.chests)||x.chests.length>7||!Array.isArray(x.heroes)||x.heroes.length>50)return invalid132();
 const maxHp=x.worldMaxHp;
 const attempts=x.attempts.map(a=>attempt132(a,maxHp));
 if(attempts.some((a,i)=>a.ordinal!==i+1)||x.chests.some(c=>!obj132(c)||!id(c.sourceKey)||!chestKind(c.kind)||typeof c.opened!=='boolean')||
 x.heroes.some(h=>!obj132(h)||!id(h.characterId)||!id(h.name)||!id(h.classId)||!['tank','damage','support'].includes(String(h.role))||!int132(h.level,1)||h.unavailableReason!==undefined&&typeof h.unavailableReason!=='string')||new Set(x.heroes.map(h=>h.characterId)).size!==x.heroes.length)return invalid132();
 const p=x.pendingAttack;
 if(p!==null&&(!obj132(p)||!id(p.requestId)||!Array.isArray(p.characterIds)||p.characterIds.length<1||p.characterIds.length>3||p.characterIds.some(c=>!id(c))||new Set(p.characterIds).size!==p.characterIds.length))return invalid132();
 return {...x,attempts} as unknown as RaidViewV132;
}
export function replay132(x:unknown,raid:RaidViewV132,receipt:WorldBossAttemptReceiptV108):WorldBossBattleInput{
 if(!obj132(x)||x.bossId!==raid.bossId||x.phase!==(receipt.fightPhase??receipt.phaseBefore)||x.tonicItemId!==null||!Array.isArray(x.party)||x.party.length<1||x.party.length>3||!Array.isArray(x.events)||x.events.length<1||x.events.length>20000||!Array.isArray(x.ledger)||x.ledger.length!==x.party.length)return invalid132();
 const ids=new Set(x.party.map(p=>obj132(p)?p.characterId:null));
 if(ids.size!==x.party.length||x.party.some(p=>!obj132(p)||!id(p.characterId)||!id(p.name)||!id(p.classId)||!number(p.maxHp)||p.maxHp<=0))return invalid132();
 let round=0;
 for(const e of x.events){if(!obj132(e)||!int132(e.round,1,100)||e.round<round||!id(e.type)||!id(e.abilityId)||['amount','absorbed','guardRemaining'].some(k=>e[k]!==undefined&&!number(e[k]))||['actorId','targetId','detail'].some(k=>e[k]!==undefined&&typeof e[k]!=='string'))return invalid132();round=e.round;}
 if(x.events[x.events.length-1].type!=='battle_end'||x.ledger.some(l=>!obj132(l)||!ids.has(l.characterId)||typeof l.survived!=='boolean'||['bossHpDamage','effectiveHealing','shieldConsumed','tankProtection','cleansePrevented','interrupts'].some(k=>!number(l[k]))))return invalid132();
 if(x.guard!==undefined&&(!obj132(x.guard)||!number(x.guard.max)||x.guard.max<=0||!number(x.guard.initial)||x.guard.initial>x.guard.max))return invalid132();
 const guardMax=obj132(x.guard)?x.guard.max:undefined;
 if(x.events.some(e=>obj132(e)&&e.guardRemaining!==undefined&&(!number(guardMax)||!number(e.guardRemaining)||e.guardRemaining>guardMax)))return invalid132();
 return {...x,world:{maxHp:raid.worldMaxHp,hpBefore:receipt.worldHpBefore,creditedHp:receipt.worldHpDamage}} as unknown as WorldBossBattleInput;
}
export interface ChestViewV132{sourceKey:string;resources:readonly {itemId:string;name:string;quantity:number}[];gearName:string|null;gearItemId?:string;gearRarity?:string;gearQuality?:number;}
export function chest132(x:unknown,key:string):ChestViewV132{
 if(!obj132(x)||!obj132(x.receipt))return invalid132();
 const r=x.receipt;
 if(r.sourceKey!==key||!boss(r.bossId)||!chestKind(r.kind)||!Array.isArray(r.resources)||r.resources.length>50||r.resources.some(i=>!obj132(i)||!id(i.itemId)||!id(i.name)||!int132(i.quantity,1)))return invalid132();
 if(r.gear!==null&&(!obj132(r.gear)||!id(r.gear.name)||!id(r.gear.instanceId)))return invalid132();
 const gear=r.gear;
 if(obj132(gear)){
  const skill=r.bossId==='hollowroot'?'woodcutting':r.bossId==='sunscar'?'mining':'fishing';
  const piece=WORLD_BOSS_GATHERING_PIECES_V64.find(p=>p.itemId===gear.itemId);
  if(!piece||piece.skill!==skill||gear.instanceId!=='wbgear:'+key.toLowerCase()||!id(gear.rarity)||!int132(gear.quality,0,100))return invalid132();
  // Reuse the collection's full roll validator; this is display-only, not a local grant.
  const {name,instanceId,...roll}=gear;
  collection132({characterId:'receipt',skill,slot:piece.slot,ownedSlots:{},canEquip:false,equipped:[],copies:[{instanceId,name,roll,holder:'inventory'}],nextCursor:null},{characterId:'receipt',skill,slot:piece.slot});
  return {sourceKey:key,resources:r.resources as ChestViewV132['resources'],gearName:String(name),gearItemId:piece.itemId,gearRarity:gear.rarity,gearQuality:gear.quality};
 }
 if(r.kind==='shop_equipment')return invalid132();
 return {sourceKey:key,resources:r.resources as ChestViewV132['resources'],gearName:null};
}
export function collection132(x:unknown,scope:Pick<GatheringMoveV130,'characterId'|'skill'|'slot'>):GatheringCollectionViewV130{
 if(!obj132(x)||x.characterId!==scope.characterId||x.skill!==scope.skill||x.slot!==scope.slot||!obj132(x.ownedSlots)||typeof x.canEquip!=='boolean'||!Array.isArray(x.equipped)||x.equipped.length>10||!Array.isArray(x.copies)||x.copies.length>50||x.nextCursor!==null&&!id(x.nextCursor))return invalid132();
 for(const [slot,n] of Object.entries(x.ownedSlots))if(!(WORLD_BOSS_GATHERING_SLOTS as readonly string[]).includes(slot)||!int132(n))return invalid132();
 for(const c of [...x.equipped,...x.copies]){
  if(!obj132(c)||!id(c.instanceId)||!id(c.name)||!['inventory','selected_character','other_character'].includes(String(c.holder))||!obj132(c.roll))return invalid132();
  const g=c.roll,p=WORLD_BOSS_GATHERING_PIECES_V64.find(p=>p.itemId===g.itemId),rarity=WORLD_BOSS_GATHERING_RARITY_V65.find(r=>r.rarity===g.rarity);
  if(!p||!rarity||p.skill!==scope.skill||g.skill!==p.skill||g.slot!==p.slot||g.setId!==p.setId||g.rollVersion!==96||g.source!=='world_boss_chest_only'||g.combatPowerBonus!==0||g.primaryStat!=='gathering_speed'||!int132(g.quality,0,100)||g.gatheringSpeedBasisPoints!==Math.round(WORLD_BOSS_CHEST_POLICY_V96.innateGatheringSpeedBaseBps*rarity.multiplier*(.75+g.quality*.005))||!Array.isArray(g.bonusStats)||g.bonusStats.length!==(['epic','legendary','mythic'].includes(String(g.rarity))?2:1))return invalid132();
  const seen=new Set<string>();
  for(const a of g.bonusStats){
   if(!obj132(a)||typeof a.stat!=='string'||seen.has(a.stat)||a.skill!==scope.skill||!Object.prototype.hasOwnProperty.call(WORLD_BOSS_GATHERING_BONUS_RANGES_V96,a.stat))return invalid132();
   const [low,high]=WORLD_BOSS_GATHERING_BONUS_RANGES_V96[a.stat as keyof typeof WORLD_BOSS_GATHERING_BONUS_RANGES_V96];
   if(!int132(a.bonusBasisPoints,Math.round(low*rarity.affixScale),Math.round(high*rarity.affixScale)))return invalid132();seen.add(a.stat);
  }
 }
 if(x.equipped.some(c=>c.holder!=='selected_character')||new Set(x.equipped.map(c=>c.roll.slot)).size!==x.equipped.length||x.copies.some(c=>c.roll.slot!==scope.slot)||new Set(x.copies.map(c=>c.instanceId)).size!==x.copies.length)return invalid132();
 return x as unknown as GatheringCollectionViewV130;
}
