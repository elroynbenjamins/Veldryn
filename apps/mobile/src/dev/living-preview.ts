import {createCharacter,newGame,startCombat,soloHuntEffectiveStats} from '../core/game';
import {characterTotalXpAtLevel} from '../core/progression';
import type {CompactSkillProfileV2} from '../core/compact-skill-runtime-v2';

// Offline preview fixture. Generated from completeUnlockedSkillSlotsV2 and
// compileGameplayCompactSkillsV2 for the default level 10 Wayfinder selection.
const compactSkills:CompactSkillProfileV2={
  "version": "compact-direct-skills-v2-20261211",
  "classId": "WAYFINDER",
  "direct": [
    {
      "id": "WF_QUARRY:v2:0",
      "name": "Perfect Quarry",
      "cooldownMs": 9500,
      "priority": 90,
      "damage": [
        {
          "coeff": 2.28165,
          "channel": "physical"
        }
      ],
      "resourceSpend": {
        "spend": 3,
        "bonusPerStack": 0.055
      }
    },
    {
      "id": "WF_SHOT:v2:0",
      "name": "Windshot",
      "cooldownMs": 3600,
      "priority": 70,
      "damage": [
        {
          "coeff": 1.0494,
          "channel": "nature"
        }
      ],
      "resourceSpend": {
        "spend": 1,
        "bonusPerStack": 0.055
      }
    },
    {
      "id": "SK2_HUNTER_MARK:v2:0",
      "name": "Hunter Mark",
      "cooldownMs": 10000,
      "priority": 89,
      "damage": [
        {
          "coeff": 0.371,
          "channel": "physical"
        }
      ],
      "modifiers": [
        {
          "subject": "enemy",
          "tag": "damage_taken",
          "value": 0.04,
          "durationMs": 6000
        },
        {
          "subject": "enemy",
          "tag": "crit_taken",
          "value": 0.03,
          "durationMs": 6000
        }
      ]
    }
  ],
  "statBonus": {
    "hp": 0,
    "attack": 0,
    "defense": 0,
    "healing": 0,
    "accuracy": 0,
    "speed": 0,
    "critChance": 0.04000000000000001,
    "critMultiplier": 0
  },
  "resource": "focus",
  "passiveRanks": {},
  "selectedIds": [
    "WF_QUARRY:v2:0",
    "WF_SHOT:v2:0",
    "SK2_HUNTER_MARK:v2:0"
  ],
  "unresolved": []
};

export function livingPreview(now:number){
 const fresh=createCharacter(newGame(now),'WAYFINDER','Rowan');
 const accountId='living-local';
 const state={...fresh,currentRegionId:'IRONWOOD',account:{...fresh.account,longTermAccountScopeId:accountId},
  character:{...fresh.character!,level:10,xp:characterTotalXpAtLevel(10)}};
 const hunt=startCombat(state,'IRONWOOD_WOLF',now,'balanced','open',{activeFromMs:now,projection:{
  accountId,characterId:state.character.id,gameRevision:1,buildRevision:1,effects:{},compactSkills,
 }});
 return {...hunt,character:{...hunt.character!,currentHp:soloHuntEffectiveStats(hunt).hp}};
}
