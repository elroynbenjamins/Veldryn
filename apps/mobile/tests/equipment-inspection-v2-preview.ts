import {OUTPUT_BONUS_LABELS_V2,OUTPUT_BONUS_DESCRIPTIONS_V2} from '../src/core/equipment-crafting-v2-output-labels';
import assert from 'node:assert/strict';
import {FIXTURE_INSPECTION_V2 as p,inspectionPresentationV2} from '../src/core/equipment-crafting-v2-inspection-preview';
const a=inspectionPresentationV2(p,'fixture-a')!,b=inspectionPresentationV2(p,'fixture-b')!;
assert.equal(b.summary,'Trade-off');assert.equal(b.gains,4);assert.equal(b.losses,2);
assert.equal(a.gains,b.losses);assert.equal(a.losses,b.gains);
assert.equal(b.groups[0].rows[0].delta,'+9');assert.equal(a.groups[0].rows[0].delta,'-9');
assert.equal(b.groups[1].rows[0].delta,'+2 pp');assert.equal(b.groups[1].rows[2].delta,'+7%');
assert.equal(b.groups[2].rows[0].delta,'+3%');
assert.equal(inspectionPresentationV2(p,'unknown'),null);
assert.equal(inspectionPresentationV2({...p,items:[p.items[0],p.items[0]]},'fixture-b'),null);
assert.equal(inspectionPresentationV2({...p,items:[p.items[0]],comparison:null},'fixture-b')?.comparable,false);
console.log('PASS: compact exact item comparison, reverse direction, separate units and no false overall winner');

import {characterImpactPresentationV2,formatImpactRowV2,type CharacterImpactV2} from '../src/core/equipment-crafting-v2-impact-preview';
const impact:CharacterImpactV2={revision:1,selectedId:'fixture-b',status:'set_effects_pending',stats:[],effects:[],setImpact:{releaseEnabled:false,pending:['example:2'],sets:[{setId:'eq2_t1_oathplate',before:1,after:2,memberCount:4,thresholdsVerified:true,milestones:[{pieces:2,beforeReached:false,afterReached:true,change:'gained',kind:'STRUCTURAL_EFFECT_PENDING',original:{effect:'Effect not authored or approved'},reauthored:null,staticCandidate:null,appliedLive:false}]}]},combatPowerDelta:null,released:false};
assert.equal(characterImpactPresentationV2(impact,1,'fixture-b')?.sets[0].milestones[0].change,'gained');
assert.equal(characterImpactPresentationV2(impact,2,'fixture-b'),null);
assert.equal(characterImpactPresentationV2(impact,1,'fixture-a'),null);
assert.equal(characterImpactPresentationV2({...impact,stats:[{stat:'defense',before:100,after:103,delta:3}]},1,'fixture-b'),null);
assert.equal(formatImpactRowV2({stat:'critChance',before:.03,after:.05,delta:.02}).delta,'+2 pp');

const focused:CharacterImpactV2={...impact,status:'base_and_affix_projection',setImpact:{sets:[],pending:[],releaseEnabled:false},focus:{classId:'BASTION',className:'Bastion',role:'tank',specializationId:'v2:spec:bastion:fortress',specializationName:'Fortress',priorityStats:['defense','maxHp'],scope:'display_priority_only'},stats:[{stat:'attackPower',before:100,after:90,delta:-10},{stat:'defense',before:100,after:103,delta:3},{stat:'maxHp',before:1000,after:990,delta:-10}],effects:[]};
const ordered=characterImpactPresentationV2(focused,1,'fixture-b')!.ordered;
assert.deepEqual(ordered.map(r=>r.stat),['defense','maxHp','attackPower']);
assert.deepEqual(ordered.filter(r=>r.direction==='loss').map(r=>r.stat),['maxHp','attackPower']);
assert.equal(ordered[0].priority,true);assert.equal(ordered[2].priority,false);


const healingChange={stat:'forge_healing_power_pct',before:3,after:5,delta:2,unit:'relative_percent'};
const withHealing={...p,comparison:{...p.comparison!,comparable:true as const,innate:[healingChange],baseStats:[],affixes:[],handConfigurationChanged:false,setChanged:false,combatPowerDelta:null,effectiveStatsCalculated:false as const}};
assert.deepEqual(inspectionPresentationV2(withHealing,'fixture-b')?.groups[2].rows[0],{label:OUTPUT_BONUS_LABELS_V2.healingAndShielding,before:'3%',after:'5%',delta:'+2%',direction:'gain'});
assert.equal(inspectionPresentationV2(withHealing,'fixture-a')?.groups[2].rows[0].direction,'loss');
assert.equal(formatImpactRowV2({stat:'forgeHealingPowerPct',before:.03,after:.05,delta:.02}).label,OUTPUT_BONUS_LABELS_V2.healingAndShielding);
assert.equal(formatImpactRowV2({stat:'abilityDamagePct',before:.03,after:.05,delta:.02}).label,OUTPUT_BONUS_LABELS_V2.abilityDamage);
const retired={stat:'shieldStrengthPct',before:0,after:.02,delta:.02};
assert.equal(characterImpactPresentationV2({...focused,stats:[retired]},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...focused,effects:[retired]},1,'fixture-b'),null);
const zero={...retired,after:0,delta:0};
const clean=characterImpactPresentationV2({...focused,stats:[...focused.stats,zero],effects:[zero]},1,'fixture-b');
assert.deepEqual(clean?.ordered.map(v=>v.stat),ordered.map(v=>v.stat));
assert.equal(clean?.effects.length,0);
console.log('PASS: unified output labels and retired channel isolation');
const healingItem={...p.items[0],affixes:[{id:'forge_healing_power_pct',unit:'relative_percent',percent:5,grade:80}]};
const single=inspectionPresentationV2({...p,items:[healingItem],comparison:null},healingItem.instanceId)!;
assert.equal(single.groups.find(g=>g.title==='Random affixes')!.rows[0].label,'Healing & Shielding');
assert.equal(formatImpactRowV2({stat:'forgeHealingPowerPct',before:.02,after:.05,delta:.03}).label,OUTPUT_BONUS_LABELS_V2.healingAndShielding);
assert.equal(formatImpactRowV2({stat:'healingPower',before:100,after:110,delta:10}).label,'Healing power');
assert.equal(formatImpactRowV2({stat:'abilityDamagePct',before:0,after:.05,delta:.05}).label,OUTPUT_BONUS_LABELS_V2.abilityDamage);
assert(OUTPUT_BONUS_DESCRIPTIONS_V2.healingAndShielding.includes('shields'));
assert(OUTPUT_BONUS_DESCRIPTIONS_V2.abilityDamage.includes('damage over time'));

const simpleItem={...p.items[0],affixes:[{id:'speed_pp',unit:'percentage_points',percent:5,grade:80},{id:'ability_power_pct',unit:'relative_percent',percent:6,grade:80}]};
const simple=inspectionPresentationV2({...p,items:[simpleItem],comparison:null},simpleItem.instanceId)!;
assert.deepEqual(simple.groups.find(g=>g.title==='Random affixes')!.rows.map(r=>[r.label,r.after]),[['Speed','5%'],['Ability Power','6%']]);
assert.equal(single.groups.find(g=>g.title==='Random affixes')!.rows[0].label,'Healing & Shielding','Do not reinterpret historical split affixes');

const canonicalRow=(stat:string,before:number,after:number)=>({stat,before,after,delta:after-before});
const canonical:CharacterImpactV2={...focused,statPolicy:'eq2-core-roll-candidate-v2',
 stats:[canonicalRow('maxHp',1000,1100),canonicalRow('attackPower',100,95),canonicalRow('defense',90,100),canonicalRow('critChance',.05,.05),canonicalRow('critMultiplier',1.5,1.5)],
 effects:[canonicalRow('accuracyPp',.02,.03),canonicalRow('wardPp',.04,.05),canonicalRow('penetrationPp',.02,.02),canonicalRow('speed',.18,.22),canonicalRow('abilityPower',.05,.07)]};
const canonicalView=characterImpactPresentationV2(canonical,1,'fixture-b')!;
assert.equal(canonicalView.simplified,true);assert.equal(canonicalView.ordered.length,10);
assert.equal(canonicalView.ordered.find(r=>r.stat==='attackPower')!.label,'Attack');
assert.equal(canonicalView.ordered.find(r=>r.stat==='speed')!.after,'22%');
assert.equal(canonicalView.ordered.find(r=>r.stat==='attackPower')!.direction,'loss');
assert.equal(characterImpactPresentationV2({...canonical,effects:[...canonical.effects,canonicalRow('evasionPp',0,0)]},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...canonical,effects:[...canonical.effects.slice(0,4),canonical.effects[0]]},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...canonical,stats:canonical.stats.slice(1)},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2(focused,1,'fixture-b')!.simplified,false);

import {simplifiedGemInspectionPresentationV2,type SimplifiedGemInspectionV2} from '../src/core/simplified-gem-inspection-v2';
const gemFixture:SimplifiedGemInspectionV2={version:'eq2-simplified-gem-inspection-v2',revision:1,instanceId:'fixture-b',releaseEnabled:false,
 stat:{gemId:'gem:stat_swift:g5',name:'Swift',label:'Speed',stat:'speed_pp',unit:'percentage_points',value:.016,description:'Act faster and gain evasion.'},
 effect:{gemId:'gem:effect_flow:g5',name:'Flow',description:'Different abilities build Speed.',value:.00375,copies:2,resonance:[{copies:2,text:'Maximum stacks becomes 4.'},{copies:3,text:'Stacks decay one at a time.'}],limitations:[]}};
const gems=simplifiedGemInspectionPresentationV2(gemFixture,1,'fixture-b')!;
assert.equal(gems.stat?.title,'Swift V');assert.equal(gems.stat?.bonus,'+1.6% Speed');
assert.deepEqual(gems.effect?.resonance.map(r=>r.active),[true,false]);
assert.equal(gems.effect?.bonus,'0.375% Speed per stack');
assert.equal(simplifiedGemInspectionPresentationV2({...gemFixture,effect:{...gemFixture.effect!,gemId:'gem:effect_unknown:g5'}},1,'fixture-b'),null);
assert.equal(simplifiedGemInspectionPresentationV2(gemFixture,2,'fixture-b'),null);
assert.equal(simplifiedGemInspectionPresentationV2(gemFixture,1,'fixture-a'),null);
assert.equal(simplifiedGemInspectionPresentationV2({...gemFixture,stat:{...gemFixture.stat!,gemId:'gem:stat_elusive:g5'}},1,'fixture-b'),null);
assert.equal(simplifiedGemInspectionPresentationV2({...gemFixture,stat:{...gemFixture.stat!,value:NaN}},1,'fixture-b'),null);
assert.equal(simplifiedGemInspectionPresentationV2({...gemFixture,effect:{...gemFixture.effect!,resonance:[{copies:2,text:'Two'}]}},1,'fixture-b'),null);
assert.deepEqual(simplifiedGemInspectionPresentationV2({...gemFixture,stat:null,effect:null},1,'fixture-b'),{stat:null,effect:null});
assert.equal(simplifiedGemInspectionPresentationV2(undefined,1,'fixture-b'),null);
console.log('PASS: versioned gem inspection, exact copy and revision binding, permanent stat units, resonance and explicit empty sockets');

import {characterStatPresentationV2,type CharacterStatPreviewV2} from '../src/core/character-stat-preview-v2';
const charIdentity={characterId:'QA_CHAR',revision:2,classId:'HEXWEAVER',level:60};
const charPreview:CharacterStatPreviewV2={...charIdentity,version:'eq2-character-stat-preview-v2',coverage:'class_skills_exact_gear_static_sets_only',excluded:['choice_nodes','gems','conditional_effects','companions','temporary_effects','party_sync'],pending:[],combatPower:null,releaseEnabled:false,status:'partial_projection',values:{maxHp:1800,attack:250,defense:180,speed:.30,abilityPower:.12,critRate:.15,critDamage:1.6,accuracy:.05,penetration:.04,ward:.03},speedDetails:{effective:.30,evasionPp:.075}};
const profile=characterStatPresentationV2(charPreview,charIdentity)!;
assert.equal(profile.rows.length,10);
assert.equal(profile.rows.find(r=>r.key==='speed')!.value,'30%');
assert.equal(profile.rows.find(r=>r.key==='accuracy')!.value,'+5%');
assert.deepEqual(profile.speedDetails,{effective:'30%',evasion:'7.5 pp'});
assert.equal(characterStatPresentationV2(charPreview,{...charIdentity,revision:3}),null);
assert.equal(characterStatPresentationV2(charPreview,{...charIdentity,characterId:'QA_OTHER'}),null);
assert.equal(characterStatPresentationV2({...charPreview,values:{...charPreview.values!,speed:NaN}},charIdentity),null);
assert.equal(characterStatPresentationV2({...charPreview,excluded:[]},charIdentity),null);
assert.equal(characterStatPresentationV2({...charPreview,status:'set_effects_pending',values:null,speedDetails:null},charIdentity)?.rows.length,0);
console.log('PASS: canonical character stat preview, nominal/effective distinction and stale snapshot rejection');

const withSources:CharacterStatPreviewV2={...charPreview,supplemental:{choiceRevision:3,gemRevision:2},excluded:['conditional_effects','companions','temporary_effects','party_sync','choice_scoped_effects','effect_gem_triggers']};
const sourced=characterStatPresentationV2(withSources,charIdentity)!;
assert(sourced.included.includes('Choice-tree stats'));assert(sourced.included.includes('Stat gems'));
assert(sourced.missing.includes('Effect gem triggers'));assert(!sourced.missing.includes('Gems'));
assert.equal(characterStatPresentationV2({...withSources,supplemental:{choiceRevision:0,gemRevision:2}},charIdentity),null);
assert.equal(characterStatPresentationV2({...withSources,excluded:[...withSources.excluded,'gems']},charIdentity),null);
assert.equal(characterStatPresentationV2({...withSources,supplemental:{choiceRevision:null,gemRevision:2}},charIdentity),null);
console.log('PASS: independent source revisions and truthful included/excluded coverage');

const companionPreview:CharacterStatPreviewV2={...withSources,supplemental:{choiceRevision:3,gemRevision:2,companionRevision:4},
 excluded:withSources.excluded.map(k=>k==='companions'?'companion_active_assists':k),
 companionDetails:{companionId:'UNIT_005',speedDelta:.015,defenseDelta:0}};
const assistedProfile=characterStatPresentationV2(companionPreview,charIdentity)!;
assert.ok(assistedProfile.included.includes('Permanent companion bonuses'));
assert.ok(assistedProfile.missing.includes('Active companion abilities'));
assert.deepEqual(assistedProfile.companionDetails,{equipped:true,speed:'+1.5%',defense:'0'});
assert.equal(assistedProfile.rows.length,10);
assert.equal(characterStatPresentationV2({...companionPreview,companionDetails:null},charIdentity),null);
assert.equal(characterStatPresentationV2({...companionPreview,supplemental:{choiceRevision:3,gemRevision:2,companionRevision:0}},charIdentity),null);
assert.equal(characterStatPresentationV2({...companionPreview,companionDetails:{companionId:null,speedDelta:.015,defenseDelta:0}},charIdentity),null);
assert.deepEqual(characterStatPresentationV2({...companionPreview,companionDetails:{companionId:null,speedDelta:0,defenseDelta:0}},charIdentity)?.companionDetails,{equipped:false,speed:'0%',defense:'0'});
console.log('PASS: verified companion source coverage and permanent bonus attribution without an eleventh stat');

const conditionalKey='eq2_t5_nightglass:4';
const conditionalImpact:CharacterImpactV2={...canonical,status:'permanent_only_projection',setImpact:{releaseEnabled:false,pending:[conditionalKey],conditionalPending:[conditionalKey],blockingPending:[],
 sets:[{setId:'eq2_t5_nightglass',before:3,after:4,memberCount:4,thresholdsVerified:true,milestones:[
 {pieces:2,beforeReached:true,afterReached:true,change:'unchanged',kind:'SIMPLIFIED_STATIC_STAT_CANDIDATE',original:{effect:'+3% Ability Power'},reauthored:null,staticCandidate:[],simplifiedStaticCandidate:[{thresholdId:'eq2_t5_nightglass:2',stat:'abilityPower',value:.03}],appliedLive:false},
 {pieces:4,beforeReached:false,afterReached:true,change:'gained',kind:'REACTIVE_ENGINE_REQUIRED',original:{effect:'After a spell hit, gain +4% Speed for 6s'},reauthored:null,staticCandidate:null,conditionalOnly:true,appliedLive:false}]}]}};
assert.equal(characterImpactPresentationV2(conditionalImpact,1,'fixture-b')?.ordered.length,10);
assert.deepEqual(characterImpactPresentationV2(conditionalImpact,1,'fixture-b')?.conditionalPending,[conditionalKey]);
assert.equal(characterImpactPresentationV2({...conditionalImpact,setImpact:{...conditionalImpact.setImpact,blockingPending:['unknown:2']}},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...conditionalImpact,setImpact:{...conditionalImpact.setImpact,pending:[]}},1,'fixture-b'),null);
const conditionalCharacter:CharacterStatPreviewV2={...companionPreview,pending:[conditionalKey],conditionalPending:[conditionalKey]};
assert.equal(characterStatPresentationV2(conditionalCharacter,charIdentity)?.conditionalCount,1);
assert.equal(characterStatPresentationV2({...conditionalCharacter,pending:[conditionalKey,'unknown:2']},charIdentity),null);
assert.equal(characterStatPresentationV2({...conditionalCharacter,conditionalPending:[]},charIdentity),null);
console.log('PASS: permanent-only stat preview identifies all omitted conditional effects and rejects unknown pending effects');

const highSpeed:CharacterStatPreviewV2={...charPreview,values:{...charPreview.values!,speed:.75},speedDetails:{effective:.71875,evasionPp:.17969}};
assert.ok(characterStatPresentationV2(highSpeed,charIdentity));
assert.equal(characterStatPresentationV2({...highSpeed,speedDetails:{effective:.475,evasionPp:.11875}},charIdentity),null);
assert.equal(characterStatPresentationV2({...highSpeed,speedDetails:{effective:0,evasionPp:0}},charIdentity),null);
assert.equal(characterStatPresentationV2({...highSpeed,speedDetails:{effective:.75,evasionPp:.1875}},charIdentity),null);
assert.equal(characterImpactPresentationV2({...conditionalImpact,status:'static_set_candidate_projection'},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...conditionalImpact,status:'base_and_affix_projection'},1,'fixture-b'),null);
assert.equal(characterImpactPresentationV2({...canonical,setImpact:{...canonical.setImpact,pending:['unknown:2']}},1,'fixture-b'),null);
assert.ok(characterImpactPresentationV2(conditionalImpact,1,'fixture-b'));
assert.ok(characterImpactPresentationV2(canonical,1,'fixture-b'));
console.log('PASS: stale Speed formula and misleading full-projection status rejection');
