import type {AbilityDefinition,BossPhaseDefinition,CombatantDefinition} from '../types';
import {ENEMY_V2_RULESET} from '../enemy-v2-prototype';
import type {WeeklyPartyFamily} from '../../party/weekly-party-events-v2';

/**
 * Party Event Boss Combat V2 counterplay profiles.
 * Bridges the existing V90 party event boss trait system into the V2
 * counterplay contract so party event bosses can run through the
 * deterministic V2 engine with tells, counters and phases.
 *
 * Each family boss gets:
 *  - 1–2 authored v2 abilities with cast times and counterplay
 *  - 2 phases at 70% and 35% HP
 *  - 1 boss trait tag
 *
 * This does NOT replace the existing V90 trait kit factory. It is a
 * parallel V2-counterplay path for encounters compiled under the V2
 * ruleset. The active party boss still uses its old kit until the
 * server encounter compiler selects V2.
 */
const V2_TAG='enemy-v2:boss-profile:party-event-2';

const cast=(
  id:string,name:string,cooldownMs:number,castTimeMs:number,priority:number,
  target:AbilityDefinition['target'],effects:AbilityDefinition['effects'],
  interruptible=true,
):AbilityDefinition=>({id,name,cooldownMs,castTimeMs,priority,target,effects,interruptible});

function ward(boss:CombatantDefinition,pct:number){return Math.round(boss.stats.maxHp*pct);}

const v2Phase=(
  id:string,name:string,hpPct:number,target:BossPhaseDefinition['target'],
  effects:BossPhaseDefinition['effects'],
):BossPhaseDefinition=>({id,name,hpPct,target,effects});

interface AuthoredPartyBoss {
  abilities:AbilityDefinition[];
  phases:BossPhaseDefinition[];
  traitTag:string;
}

function authored(boss:CombatantDefinition,family:WeeklyPartyFamily):AuthoredPartyBoss|undefined{
  switch(family){
    case 'broken_caravan':return {
      abilities:[
        cast('PE_V2_RALLY_CLEAVE','Rallying Cleave',14500,1400,88,'all_enemies',[
          {kind:'damage',coeff:.34,damageType:'physical'},
          {kind:'debuff',tag:'damage_taken',value:.04,durationMs:4800,removable:true},
        ]),
        cast('PE_V2_IRON_BARRICADE','Iron Barricade',22000,1100,74,'self',[
          {kind:'shield',flat:ward(boss,.03)},
        ]),
      ],
      phases:[
        v2Phase('PE_V2_CARAVAN_FORMATION','Caravan Formation',.70,'self',[
          {kind:'shield',flat:ward(boss,.03)},
        ]),
        v2Phase('PE_V2_CARAVAN_LAST_STAND','Last Stand',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.08,durationMs:16000},
          {kind:'debuff',tag:'damage_taken',value:.10,durationMs:4500},
        ]),
      ],
      traitTag:'roadbreaker_rally',
    };
    case 'nightfall_hunt':return {
      abilities:[
        cast('PE_V2_RENDING_HOWL','Rending Howl',15500,1500,89,'all_enemies',[
          {kind:'damage',coeff:.24,damageType:'physical'},
          {kind:'dot',coeff:.05,damageType:'physical',tag:'bleed',
           durationMs:4000,tickMs:2000,removable:true},
        ]),
        cast('PE_V2_HUNTER_LUNGE','Hunter Lunge',12000,1200,80,'current_target',[
          {kind:'damage',coeff:.88,damageType:'physical',
           executeBelowHpPct:.30,executeBonus:.12},
        ]),
      ],
      phases:[
        v2Phase('PE_V2_NIGHTFALL_SHROUD','Nightfall Shroud',.70,'all_enemies',[
          {kind:'dot',coeff:.03,damageType:'physical',tag:'bleed',
           durationMs:4000,tickMs:2000,removable:true},
        ]),
        v2Phase('PE_V2_NIGHTFALL_LAST_HUNT','Last Hunt',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.09,durationMs:16000},
          {kind:'debuff',tag:'damage_taken',value:.10,durationMs:4500},
        ]),
      ],
      traitTag:'nightfall_rend',
    };
    case 'broken_wards':return {
      abilities:[
        cast('PE_V2_RUNE_STORM','Rune Storm',17500,1750,90,'all_enemies',[
          {kind:'damage',coeff:.38,damageType:'arcane'},
          {kind:'debuff',tag:'damage_done',value:-.05,durationMs:5500,removable:true},
        ]),
        cast('PE_V2_STONE_HEART','Stone Heart',21000,1050,76,'self',[
          {kind:'shield',flat:ward(boss,.03)},
        ]),
      ],
      phases:[
        v2Phase('PE_V2_WARD_IGNITION','Ward Ignition',.70,'self',[
          {kind:'shield',flat:ward(boss,.035)},
        ]),
        v2Phase('PE_V2_WARD_FRACTURE','Ward Fracture',.35,'self',[
          {kind:'debuff',tag:'damage_taken',value:.08,durationMs:6500},
        ]),
      ],
      traitTag:'runebound_ward',
    };
    case 'lost_reliquary':return {
      abilities:[
        cast('PE_V2_SHADOW_ECHO','Shadow Echo',18000,1650,89,'all_enemies',[
          {kind:'damage',coeff:.32,damageType:'shadow'},
          {kind:'dot',coeff:.04,damageType:'shadow',tag:'dissonance',
           durationMs:4000,tickMs:2000,removable:true},
        ]),
        cast('PE_V2_MIRROR_VEIL','Mirror Veil',23500,1250,73,'self',[
          {kind:'shield',flat:ward(boss,.035)},
        ]),
      ],
      phases:[
        v2Phase('PE_V2_RELIQUARY_REFLECTION','Reliquary Reflection',.70,'self',[
          {kind:'shield',flat:ward(boss,.035)},
        ]),
        v2Phase('PE_V2_RELIQUARY_SHATTER','Fractured Mirror',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.06,durationMs:12000},
          {kind:'debuff',tag:'damage_taken',value:.10,durationMs:5000},
        ]),
      ],
      traitTag:'reliquary_mirror',
    };
    default:return undefined;
  }
}

const PARTY_BOSS_ID='PARTY_EVENT_BOSS';

export function preparePartyEventBossCounterplayV2(
  boss:CombatantDefinition,
  family:WeeklyPartyFamily,
  ruleset?:typeof ENEMY_V2_RULESET,
):CombatantDefinition{
  if(ruleset!==ENEMY_V2_RULESET||boss.team!=='enemies'||!boss.boss||
     boss.id!==PARTY_BOSS_ID||
     (boss.tags??[]).some(tag=>tag.startsWith('enemy-v2:boss-profile:')))return boss;
  const profile=authored(boss,family);
  if(!profile)return boss;
  return {
    ...boss,
    abilities:profile.abilities,
    phases:profile.phases,
    tags:[...(boss.tags??[]),V2_TAG,
      'enemy-v2:boss-family:'+family,
      'enemy-v2:boss-trait:'+profile.traitTag],
  };
}
