import type {ImageSourcePropType} from 'react-native';
import type {ClassId} from '../core/types';

export const classSkillIcons={
 guardcraft:require('../../assets/class-skill-icons-v1/guardcraft.webp'),
 warding:require('../../assets/class-skill-icons-v1/warding.webp'),
 might:require('../../assets/class-skill-icons-v1/might.webp'),
 restoration:require('../../assets/class-skill-icons-v1/restoration.webp'),
 sanctity:require('../../assets/class-skill-icons-v1/sanctity.webp'),
 marksmanship:require('../../assets/class-skill-icons-v1/marksmanship.webp'),
 tracking:require('../../assets/class-skill-icons-v1/tracking.webp'),
 breaking:require('../../assets/class-skill-icons-v1/breaking.webp'),
 spellcraft:require('../../assets/class-skill-icons-v1/spellcraft.webp'),
 hexcraft:require('../../assets/class-skill-icons-v1/hexcraft.webp'),
 blade_rhythm:require('../../assets/class-skill-icons-v1/blade_rhythm.webp'),
 precision:require('../../assets/class-skill-icons-v1/precision.webp'),
 resonance:require('../../assets/class-skill-icons-v1/resonance.webp'),
 geomancy:require('../../assets/class-skill-icons-v1/geomancy.webp'),
} satisfies Record<string,ImageSourcePropType>;

const ironwardenRuneShield=require('../../assets/class-skill-icons-v2/ironwarden-rune-shield.png');
const bastionFortress=require('../../assets/class-skill-icons-v2/bastion-fortress.png');
const wayfinderArc=require('../../assets/class-skill-icons-v2/wayfinder-arc.png');
const dawnkeeperSunward=require('../../assets/class-skill-icons-v2/dawnkeeper-sunward.png');

const v2ClassSkillIcons:Record<ClassId,ImageSourcePropType>={
 IRONWARDEN:ironwardenRuneShield,
 BASTION:bastionFortress,
 DREADGUARD:classSkillIcons.breaking,
 WAYFINDER:wayfinderArc,
 RAVAGER:classSkillIcons.might,
 HEXWEAVER:classSkillIcons.hexcraft,
 KNIFE_DANCER:classSkillIcons.blade_rhythm,
 DAWNKEEPER:dawnkeeperSunward,
 STONECALLER:classSkillIcons.resonance,
};

const v2SkillOverrides:Record<string,ImageSourcePropType>={
 'IRONWARDEN:Rune Challenge':classSkillIcons.guardcraft,
 'IRONWARDEN:Oathwall':ironwardenRuneShield,
 'IRONWARDEN:Rune Bash':classSkillIcons.might,
};

export function classSkillIcon(skillId:string):ImageSourcePropType|undefined{
 return classSkillIcons[skillId as keyof typeof classSkillIcons];
}

export function classV2SkillIcon(classId:ClassId,name:string):ImageSourcePropType{
 return v2SkillOverrides[`${classId}:${name}`]??v2ClassSkillIcons[classId];
}

