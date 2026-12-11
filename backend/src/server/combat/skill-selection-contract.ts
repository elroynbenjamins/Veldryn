/** ID-only saved skill selection parser. Structural validation only: callers
 * must independently verify the character, level, ownership and skill catalog.
 * No combat authority or private engine dependency is granted here. */
import type {BuildSelectionV2} from './v2/build-contract';
export type LoadoutSkillsV2=Omit<BuildSelectionV2,'equipment'>;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseLoadoutSkillsV2(v:unknown):LoadoutSkillsV2|null{
 if(!record(v)||!exact(v,['specializationId','activeSkills','talentRanks','signaturePassiveIds','capstoneId'])||!(v.specializationId===null||id(v.specializationId))||!(v.capstoneId===null||id(v.capstoneId))||!Array.isArray(v.activeSkills)||v.activeSkills.length>3||!record(v.talentRanks)||Object.keys(v.talentRanks).length>9||!Array.isArray(v.signaturePassiveIds)||v.signaturePassiveIds.length>2)return null;
 const activeSkills:{skillId:string;variantId:string}[]=[];
 for(const a of v.activeSkills){if(!record(a)||!exact(a,['skillId','variantId'])||!id(a.skillId)||!id(a.variantId))return null;activeSkills.push({skillId:a.skillId,variantId:a.variantId});}
 const talentRanks:Record<string,number>={};
 for(const [k,n] of Object.entries(v.talentRanks)){if(!id(k)||typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>3)return null;talentRanks[k]=n;}
 if(!v.signaturePassiveIds.every(id))return null;
 return {specializationId:v.specializationId,capstoneId:v.capstoneId,activeSkills,talentRanks,signaturePassiveIds:[...v.signaturePassiveIds]};
}
