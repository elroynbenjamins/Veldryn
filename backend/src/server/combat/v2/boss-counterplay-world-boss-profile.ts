import type {AbilityDefinition,BossPhaseDefinition,CombatantDefinition} from '../types';
import {ENEMY_V2_RULESET} from '../enemy-v2-prototype';
import type {WorldBossId} from '../world-boss-round-prototype';

/**
 * World Boss Combat V2 counterplay profiles.
 * Adds authored abilities, phases and traits to the three world bosses
 * (Hollowroot, Solbrand, Rimewarden) so they can run through the
 * deterministic V2 combat engine instead of the round-scripted prototype.
 *
 * Each boss gets:
 *  - 1–2 authored v2 abilities with explicit counterplay (cast times, tells)
 *  - 2 phases at 70% and 35% HP
 *  - 1 boss trait tag for the UI preview layer
 *
 * The round-scripted prototype is NOT changed: this is a parallel path for
 * V2-only encounters selected by the server encounter compiler.
 */
const V2_TAG='enemy-v2:boss-profile:world-boss-2';

const cast=(
  id:string,name:string,cooldownMs:number,castTimeMs:number,priority:number,
  target:AbilityDefinition['target'],effects:AbilityDefinition['effects'],
  interruptible=false,
):AbilityDefinition=>({id,name,cooldownMs,castTimeMs,priority,target,effects,interruptible});

function ward(boss:CombatantDefinition,pct:number){return Math.round(boss.stats.maxHp*pct);}

const v2Phase=(
  id:string,name:string,hpPct:number,target:BossPhaseDefinition['target'],
  effects:BossPhaseDefinition['effects'],
):BossPhaseDefinition=>({id,name,hpPct,target,effects});

interface AuthoredWorldBoss {
  abilities:AbilityDefinition[];
  phases:BossPhaseDefinition[];
  traitTag:string;
}

function authored(boss:CombatantDefinition,bossId:WorldBossId):AuthoredWorldBoss|undefined{
  switch(bossId){
    case 'hollowroot':return {
      abilities:[
        cast('WB_HOLLOWROOT_V2_ROOT_GRASP','Deep Root Grasp',20000,1800,91,'all_enemies',[
          {kind:'damage',coeff:.42,damageType:'nature'},
          {kind:'dot',coeff:.06,damageType:'nature',tag:'root_entangle',
           durationMs:4000,tickMs:2000,removable:true},
          {kind:'debuff',tag:'haste',value:-.06,durationMs:3500},
        ],true),
        cast('WB_HOLLOWROOT_V2_BARK_SHELL','Ironbark Shell',26000,1200,74,'self',[
          {kind:'shield',flat:ward(boss,.045),shieldReflectPct:.07},
        ]),
      ],
      phases:[
        v2Phase('WB_HOLLOWROOT_V2_PHASE_70','Rootbound Awakening',.70,'self',[
          {kind:'shield',flat:ward(boss,.04),shieldReflectPct:.05},
          {kind:'buff',tag:'damage_done',value:.05,durationMs:8000},
        ]),
        v2Phase('WB_HOLLOWROOT_V2_PHASE_35','Ancient Heart Exposed',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.10,durationMs:18000},
          {kind:'debuff',tag:'damage_taken',value:.12,durationMs:5000},
        ]),
      ],
      traitTag:'ancient_rootweave',
    };
    case 'sunscar':return {
      abilities:[
        cast('WB_SUNSCAR_V2_MOLTEN_ERUPTION','Molten Eruption',18000,1600,92,'all_enemies',[
          {kind:'damage',coeff:.52,damageType:'fire'},
          {kind:'dot',coeff:.07,damageType:'fire',tag:'molten_burn',
           durationMs:4000,tickMs:2000},
          {kind:'debuff',tag:'damage_taken',value:.05,durationMs:4000},
        ],true),
      ],
      phases:[
        v2Phase('WB_SUNSCAR_V2_PHASE_70','Sun-Forged Fury',.70,'self',[
          {kind:'shield',flat:ward(boss,.04)},
          {kind:'buff',tag:'damage_done',value:.06,durationMs:7000},
        ]),
        v2Phase('WB_SUNSCAR_V2_PHASE_35','Corona Collapse',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.10,durationMs:18000},
          {kind:'debuff',tag:'damage_taken',value:.14,durationMs:4500},
        ]),
      ],
      traitTag:'sunforged_carapace',
    };
    case 'frostmarch':return {
      abilities:[
        cast('WB_FROSTMARCH_V2_GLACIAL_HOWL','Glacial Howl',19000,1700,91,'all_enemies',[
          {kind:'damage',coeff:.48,damageType:'ice'},
          {kind:'dot',coeff:.065,damageType:'ice',tag:'deep_frost',
           durationMs:4000,tickMs:2000,removable:true},
          {kind:'debuff',tag:'haste',value:-.05,durationMs:4000},
        ],true),
        cast('WB_FROSTMARCH_V2_PERMAFROST','Permafrost Shell',24000,1100,73,'self',[
          {kind:'shield',flat:ward(boss,.04)},
        ]),
      ],
      phases:[
        v2Phase('WB_FROSTMARCH_V2_PHASE_70','Whiteout Surge',.70,'all_enemies',[
          {kind:'dot',coeff:.07,damageType:'ice',tag:'whiteout_chill',
           durationMs:5000,tickMs:2500},
          {kind:'debuff',tag:'haste',value:-.04,durationMs:4500},
        ]),
        v2Phase('WB_FROSTMARCH_V2_PHASE_35','Sentinel\'s Last Stand',.35,'self',[
          {kind:'buff',tag:'damage_done',value:.10,durationMs:18000},
          {kind:'debuff',tag:'damage_taken',value:.12,durationMs:5000},
        ]),
      ],
      traitTag:'permafrost_shell',
    };
    default:return undefined;
  }
}

const WORLD_BOSS_COMBATANT_IDS:Readonly<Record<WorldBossId,string>>={
  hollowroot:'BOSS_WB_HOLLOWROOT',
  sunscar:'BOSS_WB_SUNSCAR',
  frostmarch:'BOSS_WB_FROSTMARCH',
};

export function prepareWorldBossCounterplayV2(
  boss:CombatantDefinition,
  worldBossId:WorldBossId,
  ruleset?:typeof ENEMY_V2_RULESET,
):CombatantDefinition{
  if(ruleset!==ENEMY_V2_RULESET||boss.team!=='enemies'||!boss.boss||
     (boss.tags??[]).some(tag=>tag.startsWith('enemy-v2:boss-profile:')))return boss;
  const expectedId=WORLD_BOSS_COMBATANT_IDS[worldBossId];
  if(!expectedId||boss.id!==expectedId)return boss;
  const profile=authored(boss,worldBossId);
  if(!profile)return boss;
  return {
    ...boss,
    abilities:[...boss.abilities,...profile.abilities],
    phases:profile.phases,
    tags:[...(boss.tags??[]),V2_TAG,'enemy-v2:boss-trait:'+profile.traitTag],
  };
}
