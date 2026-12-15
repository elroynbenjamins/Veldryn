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
function fixture(cls:ClassIdV2,kind:MasteryBuildFixtureDraft['kind'],paths:readonly number[],selected:readonly string[],levelOverride?:number):MasteryBuildFixtureDraft{
 const level=levelOverride??(kind.startsWith('endgame_')?60:kind==='three_path'?37:31),tree=statTreeV2(cls),budget=level-1;
 if(selected.length!==budget||new Set(selected).size!==budget||
    statTreeSanitizeV2(tree,selected,level,true).length!==budget)throw Error('mastery_build_fixture_invalid_'+cls+'_'+kind);
 const staticStats=compileConstellationV2(cls,level,selected);
 const staticCapLoss=Object.freeze(statTreeTotalsV2(tree,selected).flatMap(({stat,amount:raw})=>{
  const effective=staticStats[stat];
  if(!Number.isSafeInteger(effective)||effective>raw)throw Error('mastery_build_fixture_cap_'+stat);
  return raw>effective?[Object.freeze({stat,raw,effective,lost:raw-effective})]:[];
 }).sort((a,b)=>order(a.stat,b.stat)));
 const id=cls+':'+kind+':'+paths.join('-')+(levelOverride===undefined?'':':L'+level);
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

/** Full available point budget at the actual encounter level, not a level-60
 * allocation applied to a lower-level actor. Deterministic, no gear/skill or
 * enemy-dependent selection. L1 has no point and no distinct treatment.
 * Below L13 keystones are intentionally unreachable; two paths become
 * eligible at L25 and three at L37. L60 uses the reviewed full layouts. */
export function masteryProgressionBuildFixturesDraft(cls:ClassIdV2,level:number):readonly MasteryBuildFixtureDraft[]{
 if(!Object.hasOwn(CLASS_ROLES_V2,cls)||!Number.isSafeInteger(level)||level<1||level>60)
  throw Error('mastery_progression_fixture_scope');
 if(level===1)return Object.freeze([]);
 if(level===60)return Object.freeze(endgameMasteryLayoutsDraft(cls).map(l=>fixture(cls,l.kind,l.paths,l.selectedNodeIds)));
 const tree=statTreeV2(cls),budget=level-1,results:MasteryBuildFixtureDraft[]=[];
 const build=(kind:MasteryBuildFixtureDraft['kind'],paths:readonly number[],seed:readonly string[],balanced:boolean)=>{
  const selected=[...seed];
  if(selected.length>budget||statTreeSanitizeV2(tree,selected,level,true).length!==selected.length)
   throw Error('mastery_progression_seed_'+cls+'_'+kind);
  const candidates=tree.nodes.filter(n=>!n.bridge&&paths.includes(n.path));
  // Keep the 12-point legal Keystone core ahead of ordinary minor nodes.
  // Never rely on node array order for a connected route.
  const preferred=paths.flatMap(p=>ids(cls,p,basicMastery));
  const orderFor=(id:string)=>{const i=preferred.indexOf(id);return i<0?preferred.length:i;};
  while(selected.length<budget){
   const taken=new Set(selected),spent=paths.map(p=>selected.filter(id=>tree.byId.get(id)?.path===p&&!tree.byId.get(id)?.bridge).length);
   const options=candidates.filter(n=>!taken.has(n.id)).sort((a,b)=>{
    const pa=paths.indexOf(a.path),pb=paths.indexOf(b.path);
    return (balanced?spent[pa]-spent[pb]:pa-pb)||orderFor(a.id)-orderFor(b.id)||pa-pb||order(a.id,b.id);
   });
   const next=options.find(n=>statTreeSanitizeV2(tree,[...selected,n.id],level,true).length===selected.length+1);
   if(!next)throw Error('mastery_progression_no_connected_node_'+cls+'_'+kind+'_'+level);
   selected.push(next.id);
  }
  results.push(fixture(cls,kind,paths,selected,level));
 };
 for(let p=0;p<3;p++){
  const q=(p+1)%3,r=(p+2)%3;
  const core=budget>=12?ids(cls,p,basicMastery):[];
  // A single path holds 31 ordinary nodes. After that, a focused layout
  // extends into the next path; no fake excess points or overbudget tree.
  build(budget<=31?'specialized':'endgame_focused',budget<=31?[p]:[p,q],core,false);
  if(budget>=24){
   // The reviewed 30-point hybrid has an actual bridge. At 24-29 use
   // two independently legal Keystones; at 30+ retain the bridge core.
   const pair=budget>=30?[...ids(cls,p,bridgeMastery),...ids(cls,q,basicMastery),...ids(cls,p,['x0','x1','x2'])]:
    [...ids(cls,p,basicMastery),...ids(cls,q,basicMastery)];
   build(budget<=30?'hybrid':'endgame_hybrid',[p,q],pair,true);
  }
  if(budget>=36)build('endgame_three_path',[p,q,r],[p,q,r].flatMap(x=>ids(cls,x,basicMastery)),true);
 }
 return Object.freeze(results);
}
