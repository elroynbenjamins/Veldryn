/** Fixed, level-legal authored skill kits for matched mastery QA comparisons.
 * These are coverage-oriented fixtures, not a recommendation or live loadout policy. */
import {BUILD_RULES_V2,CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {SKILL_IDENTITIES_V2,SKILLS_V2} from './skill-catalog';

export function selectMasteryReviewSkillsDraft(cls:ClassIdV2,specIndex:number,level:number){
 if(!Object.hasOwn(CLASS_ROLES_V2,cls)||![0,1].includes(specIndex)||!Number.isSafeInteger(level)||level<1||level>60)
  throw Error('mastery_review_skill_scope');
 const skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===cls);
 if(skills.length!==6)throw Error('mastery_review_skill_catalog');
 const preferences:Partial<Record<ClassIdV2,readonly (readonly [string,number])[]>>={
  BASTION:[['Bastion Challenge',specIndex],['Layered Fortress',specIndex],['Citadel Slam',1]],
  DREADGUARD:[['Dread Challenge',specIndex],['Grim Resolve',specIndex],['Harbinger Strike',1]],
  WAYFINDER:[['Perfect Quarry',specIndex],['Windshot',0],['Heartseeker',1]],
  RAVAGER:[['Crush Guard',specIndex],['Titan Swing',specIndex],['Overpower',specIndex]],
  HEXWEAVER:[['Black Thread',specIndex===0?0:2],['Curse of Frailty',specIndex],['Hex Detonation',specIndex]],
  DAWNKEEPER:[['Dawn Mend',specIndex],['Sun Smite',specIndex],['Solar Hymn',specIndex]],
  STONECALLER:[['Resonant Armor',specIndex],['Thunder Totem',specIndex],['Resonance Burst',specIndex]],
 };
 const preferred=preferences[cls]??[[skills[0].name,specIndex],[skills[1].name,specIndex],[skills[5].name,specIndex]] as const;
 const slots=level>=BUILD_RULES_V2.specializationLevel?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots;
 const selected:{skillId:string;variantId:string}[]=[];
 const add=(name:string,variant:number)=>{
  const skill=skills.find(s=>s.name===name);
  if(!skill||!skill.variants[variant])throw Error('mastery_review_skill_identity');
  const rule=SKILLS_V2.find(s=>s.id===skill.id);
  if(!rule)throw Error('mastery_review_skill_identity');
  if(rule.unlockLevel>level||selected.length>=slots||selected.some(s=>s.skillId===skill.id))return;
  selected.push({skillId:skill.id,variantId:level>=BUILD_RULES_V2.variantLevel?skill.variants[variant].id:rule.defaultVariantId});
 };
 for(const [name,variant] of preferred)add(name,variant);
 for(const skill of skills)add(skill.name,specIndex);
 if(selected.length!==slots)throw Error('mastery_review_skill_slots');
 return selected;
}
