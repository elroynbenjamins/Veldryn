/** Effect-bearing keystones. A keystone grants its path's Gems 2.0 effect
 * family, so a committed path pays an effect as well as stats. The grant is
 * delivered as an effect copy, which is how it inherits the whole existing
 * effect implementation instead of introducing a second one. */
import {createCharacter,newGame} from '../src/core/game';
import {statTreeV2,KEYSTONE_EFFECT_GRADE_V2} from '../src/core/stat-tree-concept-v2';
import {keystoneEffectGemCopiesV2,projectWornEffectGemCopiesV2,appendKeystoneEffectCopiesV2} from '../src/core/native-effect-worn-set-v2';
import {soloHuntKeystoneEffectsV2,confirmedTreeKeystoneEffectsV2,KEYSTONE_EFFECT_LIMIT_V2} from '../src/core/stat-tree-stat-projection-v2';
import {projectNativeSoloOffenseV2,createNativeSoloOffenseV2} from '../src/core/native-solo-offense-v2';
import {gemRolledValueV2} from '../src/content/gems-v2';
import type {GameState} from '../src/core/types';

const ok=(v:unknown,m:string)=>{if(!v)throw new Error(m)};

// Every class gives its three paths three different effects. Sharing a family
// across classes is intended; sharing one inside a class is not, because then
// two of that class's keystones would read as the same payoff.
const CLASSES=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'] as const;
const used=new Set<string>();
for(const classId of CLASSES){
 const keystones=statTreeV2(classId).nodes.filter(node=>node.kind==='keystone');
 ok(keystones.length===3,classId+' has three keystones');
 ok(keystones.every(node=>typeof node.effect==='string'&&/^effect2_[a-z_]+$/.test(node.effect)),classId+' keystones all carry an effect family');
 ok(new Set(keystones.map(node=>node.effect)).size===3,classId+' keystone effects are distinct inside the class');
 ok(keystones.length<=KEYSTONE_EFFECT_LIMIT_V2,classId+' cannot exceed the keystone ceiling');
 for(const node of keystones)used.add(node.effect!);
 // Only keystones carry an effect: a minor or major node granting one would
 // make the payoff of committing a whole path meaningless.
 ok(statTreeV2(classId).nodes.filter(node=>node.kind!=='keystone').every(node=>node.effect===undefined),classId+' grants effects on keystones only');
}
ok(used.size===14,'all fourteen effect families are used across the nine classes, got '+used.size);

// A frozen build's keystones become effect copies the combat runtime reads.
const base=():GameState=>{
 const s=newGame(1);
 const withChar=createCharacter(s,'WAYFINDER','Probe');
 return {...withChar,account:{...withChar.account,longTermAccountScopeId:'ACC_KEYSTONE'}};
};
const hunting=(effectFamilies:readonly string[],characterId?:string):GameState=>{
 const s=base();
 return {...s,activity:{kind:'combat',targetId:'M_GLOAM_MITE',startedAtMs:1,soloHuntTreeV2:{
  accountId:'ACC_KEYSTONE',characterId:characterId??s.character!.id,buildRevision:1,effects:{},effectFamilies}}} as GameState;
};

const live=hunting(['effect2_momentum']);
ok(soloHuntKeystoneEffectsV2(live).length===1,'the active hunt reports its keystone family');
const copies=keystoneEffectGemCopiesV2(live);
ok(copies.length===1&&copies[0].gemId==='gem:effect2_momentum:g'+KEYSTONE_EFFECT_GRADE_V2,'the keystone becomes one copy at the shipped grade');
ok(copies[0].rollPercent===100,'a keystone copy is not rolled');
ok(projectWornEffectGemCopiesV2(live).some(c=>c.gemId===copies[0].gemId),'the worn set includes the keystone copy');

// The payoff: the existing offense projection resolves it with no new code.
const offense=projectNativeSoloOffenseV2(live);
ok(!!offense?.momentum,'the offense projection picks the keystone effect up');
ok(offense!.momentum!.rank===1,'one keystone is one copy, so rank one');
ok(Math.abs(offense!.momentum!.value-gemRolledValueV2('effect2_momentum',KEYSTONE_EFFECT_GRADE_V2,100))<1e-12,'the keystone grants exactly its grade value');

// Scope: a snapshot belonging to another character grants nothing at all.
ok(soloHuntKeystoneEffectsV2(hunting(['effect2_momentum'],'SOMEONE_ELSE')).length===0,'a foreign snapshot grants no effect');
ok(keystoneEffectGemCopiesV2(base()).length===0,'no hunt means no keystone effect');
// Only an ordinary solo hunt carries a tree, so only it carries keystones. The
// freeze path excludes bosses and co-op never writes the snapshot at all, which
// is why bosses and dungeons needed no retuning for this change.
const gathering={...base(),activity:{kind:'mining',targetId:'NODE',startedAtMs:1,lastClaimAtMs:1,soloHuntTreeV2:{accountId:'ACC_KEYSTONE',characterId:base().character!.id,buildRevision:1,effects:{},effectFamilies:['effect2_momentum']}}} as GameState;
ok(keystoneEffectGemCopiesV2(gathering).length===0,'a gathering activity grants no keystone effect');

// A malformed or oversized read grants nothing rather than part of a grant.
ok(confirmedTreeKeystoneEffectsV2({effectFamilies:['effect2_momentum']}).length===1,'a well-formed family list is accepted');
ok(confirmedTreeKeystoneEffectsV2({effectFamilies:['gem:effect2_momentum:g3']}).length===0,'a gem id is not a family id');
ok(confirmedTreeKeystoneEffectsV2({effectFamilies:['effect2_momentum',1]}).length===0,'a non-string entry voids the whole list');
ok(confirmedTreeKeystoneEffectsV2({effectFamilies:Array(KEYSTONE_EFFECT_LIMIT_V2+1).fill('effect2_momentum')}).length===0,'more families than a class has keystones is refused');
ok(confirmedTreeKeystoneEffectsV2({}).length===0,'a projection without families grants none');
ok(confirmedTreeKeystoneEffectsV2(null).length===0,'a missing projection grants none');

ok(confirmedTreeKeystoneEffectsV2({effectFamilies:['effect2_nonexistent']}).length===0,'unknown effect family is refused');
ok(confirmedTreeKeystoneEffectsV2({effectFamilies:['effect2_momentum','effect2_momentum']}).length===0,'duplicate family list is refused atomically');
const physical=Array.from({length:3},(_,i)=>({instanceId:'worn-'+i,gemId:'gem:effect2_momentum:g5',rollPercent:120}));
const fourth=appendKeystoneEffectCopiesV2(physical,copies);
ok(fourth.length===3&&fourth.every((row,i)=>row===physical[i]),'three socketed copies take priority; no rank IV');
const third=appendKeystoneEffectCopiesV2(physical.slice(0,2),copies);
ok(third.length===3&&third[2].instanceId==='keystone:effect2_momentum','matching Keystone raises rank II to III');
const legacyPhysical=physical.map(row=>({...row,gemId:'gem:effect_momentum:g5'}));
ok(appendKeystoneEffectCopiesV2(legacyPhysical,copies).length===3,'existing legacy successor copies also retain priority');
ok(appendKeystoneEffectCopiesV2([], [...copies,...copies]).length===1,'duplicate virtual copy cannot increase rank');
ok(appendKeystoneEffectCopiesV2([], [{...copies[0],rollPercent:120}]).length===0,'virtual grade/roll cannot be increased');
ok(appendKeystoneEffectCopiesV2([], [{...copies[0],instanceId:'fake'}]).length===0,'virtual copy identity is fixed');
const projected=projectNativeSoloOffenseV2(live);
ok(!!createNativeSoloOffenseV2(projected,0,'normal'),'valid frozen virtual copy enters runtime');
console.log('PASS effect-bearing keystones: 27 paths carry 14 families and reach combat as effect copies');
