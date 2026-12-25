/**
 * Party Events finale — the authored kit of each family's Day 8 boss.
 *
 * This is the kit the hidden, tester-gated Party Event finale fights with
 * (weekly-party-boss-v2.ts). It holds the kits and nothing else: the unreleased
 * trait/equipment review path stays in weekly-party-boss-traits-v90.ts and may
 * not reach a public function. The V90 ids are frozen into recorded replays.
 */
import type {AbilityDefinition,BossPhaseDefinition,CombatantDefinition} from '../combat/types';
import {PARTY_EVENT_BOSS_NAMES,type WeeklyPartyFamily} from './weekly-party-events-v2';

const bossNames=PARTY_EVENT_BOSS_NAMES;
export const PARTY_EVENT_BOSS_KIT_MARKER='party-event:boss-traits:v90';
const familyKey=(family:WeeklyPartyFamily)=>
  'party-event:boss-family:'+family;
const damage=(coeff:number,damageType:'physical'|'shadow'|'arcane')=>
 ({kind:'damage' as const,coeff,damageType});
const dot=(coeff:number,damageType:'physical'|'shadow')=>
 ({kind:'dot' as const,coeff,damageType,tag:damageType==='physical'?'bleed':'dissonance',
   durationMs:6000,tickMs:2000,removable:true});
const shield=(hp:number,pct:number)=>
 ({kind:'shield' as const,flat:Math.round(hp*pct)});

function authoredKit(family:WeeklyPartyFamily,tier:number,hp:number):{
 abilities:AbilityDefinition[];phases:BossPhaseDefinition[];
}{
 const phaseName=(id:string,hpPct:number,target:BossPhaseDefinition['target'],
  effects:BossPhaseDefinition['effects']):BossPhaseDefinition=>({
   id,name:id.replaceAll('_',' '),hpPct,target,effects,
  });
 const cast=(id:string,name:string,cooldownMs:number,castTimeMs:number,
  target:AbilityDefinition['target'],effects:AbilityDefinition['effects'],
  priority=84):AbilityDefinition=>({
   id,name,cooldownMs,castTimeMs,target,priority,interruptible:true,effects,
  });
 // Growth in existing V4 base HP/ATK/DEF remains unchanged; avoid multiplying
 // traits by a second tier growth factor. Higher tier modifies only phase
 // enrage + very slightly, capped at 10% for all difficulties.
 const enrage=Math.min(.10,.055+.004*tier);
 if(family==='broken_caravan')return {
  abilities:[
   cast('PE_V90_RALLY_CLEAVE','Rallying Cleave',14200,1400,'all_enemies',[
    damage(.32,'physical'),
    {kind:'debuff',tag:'damage_taken',value:.04,durationMs:4800,removable:true},
   ]),
   cast('PE_V90_REINFORCED_SWING','Reinforced Swing',11200,850,
    'current_target',[damage(.96,'physical')],75),
  ],
  phases:[
   phaseName('PE_V90_CARAVAN_FORMATION',.70,'self',[
    shield(hp,.028),
   ]),
   phaseName('PE_V90_CARAVAN_LAST_STAND',.35,'self',[
    {kind:'buff',tag:'damage_done',value:enrage,durationMs:16000},
   ]),
  ],
 };
 if(family==='nightfall_hunt')return {
  abilities:[
   cast('PE_V90_RENDING_HOWL','Rending Howl',15500,1500,'all_enemies',[
    damage(.22,'physical'),dot(.045,'physical'),
   ]),
   cast('PE_V90_HUNTER_LUNGE','Hunter Lunge',12000,1050,
    'current_target',[{
     ...damage(.90,'physical'),executeBelowHpPct:.30,executeBonus:.12,
    }],78),
  ],
  phases:[
   phaseName('PE_V90_NIGHTFALL_SHROUD',.70,'all_enemies',[
    {kind:'dot',coeff:.025,damageType:'physical',tag:'bleed',durationMs:4000,
     tickMs:2000,removable:true},
   ]),
   phaseName('PE_V90_NIGHTFALL_LAST_HUNT',.35,'self',[
    {kind:'buff',tag:'damage_done',value:enrage,durationMs:15000},
   ]),
  ],
 };
 if(family==='broken_wards')return {
  abilities:[
   cast('PE_V90_RUNE_STORM','Rune Storm',17500,1750,'all_enemies',[
    damage(.35,'arcane'),
    {kind:'debuff',tag:'damage_done',value:-.05,durationMs:5500,removable:true},
   ]),
   cast('PE_V90_STONE_HEART','Stone Heart',20000,1000,
    'self',[shield(hp,.025)],77),
  ],
  phases:[
   phaseName('PE_V90_WARD_IGNITION',.70,'self',[shield(hp,.035)]),
   phaseName('PE_V90_WARD_FRACTURE',.35,'self',[
    {kind:'debuff',tag:'damage_taken',value:.07,durationMs:6500},
   ]),
  ],
 };
 if(family==='lost_reliquary')return {
  abilities:[
   cast('PE_V90_SHADOW_ECHO','Shadow Echo',18000,1650,'all_enemies',[
    damage(.29,'shadow'),dot(.035,'shadow'),
   ]),
   cast('PE_V90_MIRROR_VEIL','Mirror Veil',23500,1250,
    'self',[shield(hp,.035)],72),
  ],
  phases:[
   phaseName('PE_V90_RELIQUARY_REFLECTION',.70,'self',[shield(hp,.035)]),
   phaseName('PE_V90_RELIQUARY_FRACTURED_MIRROR',.35,'self',[
    {kind:'buff',tag:'damage_done',value:.05,durationMs:11000},
    {kind:'debuff',tag:'damage_taken',value:.08,durationMs:6500},
   ]),
  ],
 };
 throw Error('party_event_v90_unknown_family');
}

/**
 * The Day 8 finale kit. Each family fights with its own two authored casts and
 * two phases instead of the shared placeholder kit, so the four events play
 * differently on the same stat curve. Every cast is interruptible and bounded
 * by the limits checked below; a kit that breaks them refuses to compile.
 */
export function compilePartyEventFamilyBossKitV90(
 boss:CombatantDefinition,family:WeeklyPartyFamily,tier:number,
):CombatantDefinition{
 if(!boss||boss.id!=='PARTY_EVENT_BOSS'||boss.team!=='enemies'||
  boss.role!=='enemy'||boss.boss!==true||
  !Object.prototype.hasOwnProperty.call(bossNames,family)||
  boss.name!==bossNames[family]||
  !Number.isSafeInteger(tier)||tier<1||tier>12||
  !Number.isFinite(boss.stats?.maxHp)||boss.stats.maxHp<1||
  boss.tags?.some(t=>t===PARTY_EVENT_BOSS_KIT_MARKER||t.startsWith('enemy-v2:')))
  throw Error('party_event_v90_untrusted_or_already_compiled_boss');
 const kit=authoredKit(family,tier,boss.stats.maxHp);
 assertBoundedKit(kit,boss.stats.maxHp);
 return {...boss,abilities:kit.abilities,phases:kit.phases,
  tags:[...(boss.tags??[]),PARTY_EVENT_BOSS_KIT_MARKER,familyKey(family)]};
}
function assertBoundedKit(kit:ReturnType<typeof authoredKit>,maxHp:number):void{
 if(new Set(kit.abilities.map(a=>a.id)).size!==2||new Set(kit.phases.map(p=>p.id)).size!==2||
  kit.abilities.some(a=>!a.interruptible||a.castTimeMs<800||
   a.effects.some(e=>e.kind==='damage'&&((e.coeff??0)>1.1||
    e.damageType==='true'))||
   a.effects.some(e=>e.kind==='shield'&&(e.shieldReflectPct??0)>0))||
  kit.phases.some(p=>p.effects.some(e=>
   e.kind==='shield'&&(e.flat??0)>Math.round(maxHp*.04))))
  throw Error('party_event_v90_unbounded_kit');
}
