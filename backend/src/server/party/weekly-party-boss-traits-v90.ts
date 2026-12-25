/**
 * Party Events V90 — review-only authored boss trait and phase kits.
 *
 * Source is V2's FROZEN, server-owned boss from tierBoss(), not an arbitrary
 * user-selected class, gem, trait roll, item, or encounter. This optional
 * compiler models proposed 2.0 mechanics with effects already understood by
 * the deterministic combat engine. No live Party, dungeon, World Boss or EQ2
 * encounter imports this file; the finale's released kits live in
 * weekly-party-boss-kits-v5.ts.
 *
 * The proposed 17 stat/28 signature trait catalogue and 5 implemented Combat
 * trait hooks are not yet integrated with the Party co-op boss loadout.
 * In particular, REFLECTION FROM BOSS CASTS AND PHASES IS FORBIDDEN until
 * the shared 0.1% boss HP/5s budget and source-tagged protection is available.
 */
import type {CombatantDefinition} from '../combat/types';
import {compilePartyEventFamilyBossKitV90,PARTY_EVENT_BOSS_KIT_MARKER} from './weekly-party-boss-kits-v5';
import {PARTY_EVENT_BOSS_NAMES,type WeeklyPartyFamily} from './weekly-party-events-v2';

export const PARTY_EVENT_BOSS_TRAITS_V90_RELEASED=false;
export const PARTY_EVENT_BOSS_TRAITS_V90_VERSION='party-event-boss-traits-v90' as const;
export type PartyBossTraitV90=
 'roadbreaker_rally'|'nightfall_rend'|'runebound_ward'|'reliquary_mirror';
export interface PartyBossTraitProfileV90 {
 readonly family:WeeklyPartyFamily;
 readonly trait:PartyBossTraitV90;
 readonly storyName:string;
 /** Normal equipment and support should be usable without mandatory traits. */
 readonly counterplay:readonly string[];
 /** This is a hidden balance intent, NOT measured production balance. */
 readonly intendedRolePressure:'physical'|'bleed'|'ward'|'sustain';
}
export const PARTY_EVENT_BOSS_TRAIT_PROFILES_V90:Readonly<
 Record<WeeklyPartyFamily,PartyBossTraitProfileV90>
>={
 broken_caravan:{
  family:'broken_caravan',trait:'roadbreaker_rally',
  storyName:'Roadbreaker Rally',
  counterplay:['physical_defense','shields','interrupts','healing'],
  intendedRolePressure:'physical',
 },
 nightfall_hunt:{
  family:'nightfall_hunt',trait:'nightfall_rend',
  storyName:'Nightfall Rend',
  counterplay:['physical_defense','eligible_cleanses','healing','tenacity_ordinary_only'],
  intendedRolePressure:'bleed',
 },
 broken_wards:{
  family:'broken_wards',trait:'runebound_ward',
  storyName:'Runebound Ward',
  counterplay:['elemental_ward','interrupts','direct_damage','shield_break'],
  intendedRolePressure:'ward',
 },
 lost_reliquary:{
  family:'lost_reliquary',trait:'reliquary_mirror',
  storyName:'Reliquary Mirror',
  counterplay:['elemental_ward','shields','healing','interrupts'],
  intendedRolePressure:'sustain',
 },
};
/**
 * Test-only opt-in. Does not change the original live/hidden boss factory.
 * Rejects a custom enemy attempting to impersonate a trusted Party boss.
 * Replaces the generic V2 kit instead of layering a second Enrage and
 * duplicate all-party damage. Never composes normal Enemy 2.0 random traits.
 */
export function preparePartyEventBossTraitKitV90(
 boss:CombatantDefinition,
 family:WeeklyPartyFamily,
 tier:number,
 qaEnabled=false,
):CombatantDefinition{
 if(!qaEnabled)return boss;
 if(PARTY_EVENT_BOSS_TRAITS_V90_RELEASED||
  process.env.NODE_ENV==='production')
  throw Error('party_event_v90_unreleased');
 if(!boss||boss.id!=='PARTY_EVENT_BOSS'||boss.team!=='enemies'||
  boss.role!=='enemy'||boss.boss!==true||
  !Object.prototype.hasOwnProperty.call(PARTY_EVENT_BOSS_NAMES,family)||
  boss.name!==PARTY_EVENT_BOSS_NAMES[family]||
  !Number.isSafeInteger(tier)||tier<1||tier>12||
  !Number.isFinite(boss.stats?.maxHp)||boss.stats.maxHp<1||
  boss.tags?.some(t=>t===PARTY_EVENT_BOSS_KIT_MARKER||t.startsWith('enemy-v2:'))||
  boss.abilities.length!==2||boss.phases?.length!==1||
  boss.abilities[0]?.id!=='PE_BOSS_SLAM'||
  boss.abilities[1]?.id!=='PE_BOSS_PULSE'||
  boss.phases?.[0]?.id!=='ENRAGE')
  throw Error('party_event_v90_untrusted_or_already_compiled_boss');
 return compilePartyEventFamilyBossKitV90(boss,family,tier);
}

/** Show the design only, never a user-facing player profile or live preview. */
export function previewPartyEventBossTraitKitV90(family:WeeklyPartyFamily):PartyBossTraitProfileV90{
 const profile=PARTY_EVENT_BOSS_TRAIT_PROFILES_V90[family];
 if(!profile)throw Error('party_event_v90_unknown_family');
 return profile;
}
