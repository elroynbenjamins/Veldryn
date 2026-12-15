import {CANDIDATE_MASTERY_POLICY} from './stat-tree-mastery-migration-draft';
import {endgameMasteryLayoutsDraft,type EndgameMasteryKindDraft} from './stat-tree-mastery-endgame-layout-draft';
/** Deterministic equal-investment build fixtures for future matched combat
 * simulations. These are allocation fixtures, not a balance result or live
 * player builds. Gear, skills, encounters and RNG are supplied independently.
 */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {statTreeV2,statTreeSanitizeV2,statTreePathSpentV2,statTreeTotalsV2} from './stat-tree-constellation.generated';
import {compileConstellationV2} from './stat-tree-constellation-authority';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft} from './stat-tree-talent-authority-draft';

export type MasteryCapLossDraft=Readonly<{stat:string;raw:number;effective:number;lost:number}>;
export interface MasteryBuildFixtureDraft{
 readonly id:string;readonly classId:ClassIdV2;readonly level:number;
 readonly kind:'specialized'|'hybrid'|'three_path'|EndgameMasteryKindDraft;
 readonly paths:readonly number[];readonly selectedNodeIds:readonly string[];
 readonly staticStats:Readonly<Record<string,number>>;
 readonly staticCapLoss:readonly MasteryCapLossDraft[];
 readonly talentNodeIds:readonly string[];readonly pathSpent:readonly number[];
}
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
const trunk=['t1','t2','t3','t4','t5','t6'];
const basicMastery=[...trunk,'b0a','b0b','b0c','b0n','b0f','k'];
const bridgeMastery=[...trunk,'b0a','b0b','b0c','b0n','b2a','b2b','b2f','b2m','k'];
const ids=(cls:ClassIdV2,path:number,locals:readonly string[])=>locals.map(local=>cls+':'+path+':'+local);
function fixture(cls:ClassIdV2,kind:MasteryBuildFixtureDraft['kind'],paths:readonly number[],selected:readonly string[]):MasteryBuildFixtureDraft{
 const level=kind.startsWith('endgame_')?60:kind==='three_path'?37:31,tree=statTreeV2(cls),budget=level-1;
 if(selected.length!==budget||new Set(selected).size!==budget||
    statTreeSanitizeV2(tree,selected,level,true).length!==budget)throw Error('mastery_build_fixture_invalid_'+cls+'_'+kind);
 const staticStats=compileConstellationV2(cls,level,selected);
 const staticCapLoss=Object.freeze(statTreeTotalsV2(tree,selected).flatMap(({stat,amount:raw})=>{
  const effective=staticStats[stat];
  if(!Number.isSafeInteger(effective)||effective>raw)throw Error('mastery_build_fixture_cap_'+stat);
  return raw>effective?[Object.freeze({stat,raw,effective,lost:raw-effective})]:[];
 }).sort((a,b)=>order(a.stat,b.stat)));
 const id=cls+':'+kind+':'+paths.join('-');
 const token=issueTalentAuthorityDraft({encounterId:'qa:'+id,actorId:'hero',accountId:'qa-account',characterId:'qa-character',
  classId:cls,level,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:selected});
 const talentNodeIds=readTalentAuthorityDraft(token).talents.map(t=>t.nodeId).sort(order);
 return Object.freeze({id,classId:cls,kind,level,paths:Object.freeze([...paths]),selectedNodeIds:Object.freeze([...selected]),
  staticStats,staticCapLoss,talentNodeIds:Object.freeze(talentNodeIds),pathSpent:Object.freeze(statTreePathSpentV2(tree,selected))});
}
export function masteryBuildFixturesDraft():readonly MasteryBuildFixtureDraft[]{
 const fixtures:MasteryBuildFixtureDraft[]=[];
 for(const cls of Object.keys(CLASS_ROLES_V2).sort(order) as ClassIdV2[]){
  const tree=statTreeV2(cls);
  for(let path=0;path<3;path++){
   const next=(path+1)%3;
   // 30 of 31 path nodes: omit one terminal static Major, retaining
   // both conditional Majors and the Keystone. No bridge or other path.
   const pure=tree.nodes.filter(n=>!n.bridge&&n.path===path&&n.id!==cls+':'+path+':b3m').map(n=>n.id);
   fixtures.push(fixture(cls,'specialized',[path],pure));
   // 15 + 12 non-bridge points and 3 contiguous bridge nodes.
   // Both Keystones meet 12-point investment independently.
   const hybrid=[...ids(cls,path,bridgeMastery),...ids(cls,next,basicMastery),...ids(cls,path,['x0','x1','x2'])];
   fixtures.push(fixture(cls,'hybrid',[path,next],hybrid));
  }
  // Separate 36-point scenario to test all three masteries. Never compare
  // its raw power against the 30-point specialized/hybrid cohort.
  fixtures.push(fixture(cls,'three_path',[0,1,2],[0,1,2].flatMap(p=>ids(cls,p,basicMastery))));
 }
 return Object.freeze(fixtures);
}

/** Full-budget cohort kept separate from the existing 63 partial fixtures. */
export function masteryEndgameBuildFixturesDraft():readonly MasteryBuildFixtureDraft[]{
 const fixtures:MasteryBuildFixtureDraft[]=[];
 for(const cls of Object.keys(CLASS_ROLES_V2).sort(order) as ClassIdV2[]){
  for(const layout of endgameMasteryLayoutsDraft(cls))fixtures.push(fixture(cls,layout.kind,layout.paths,layout.selectedNodeIds));
 }
 return Object.freeze(fixtures);
}
