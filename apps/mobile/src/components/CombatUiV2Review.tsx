import {useCombatEffectQualityV2,setCombatEffectQualityV2} from '../storage/combat-effect-preferences-v2';
import {useMemo,useState} from 'react';
import {TutorialCueV2} from './TutorialCueV2';
import {SkillEffectPreviewV2} from './SkillEffectPreviewV2';
import {CombatReplayCueLayerV2,type ReplayVisualActorV2} from './CombatReplayCueLayerV2';
import {partyVisualAnchorsV2} from '../content/party-visual-anchors-v2';
import type {CombatCardStateV2} from '../content/combat-card-state-v2';
import {coopPortraitActorsV2} from '../content/combat-portrait-policy-v2';
import {REACTIVE_VISUAL_NAMES_V2} from '../content/replay-cue-visuals-v2';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import type {VisualReplayEventV2} from '../content/combat-replay-cues-v2';
import {PersistentCombatVisualsV2} from './PersistentCombatVisualsV2';
import type {StatusSnapshotV2} from '../content/persistent-combat-visuals-v2';
import {SERVER_BASE_VISUAL_IDS_V2,resolveServerVisualIdentityV2} from '../content/server-skill-visual-identity-v2';
import {BossCastTellV2} from './ElementPixelEffectV2';
import {ELEMENT_VISUAL_LABELS_V2,type ElementVisualIdV2} from '../content/elemental-effects-v2';
import {type StatusVisualIdV2} from '../content/skill-effects-v2';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {CombatCastSlotV2,CombatEffectsSlotV2,type CombatHudEffectV2} from './CombatHudStableV2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {GameButton} from './GameButton';
import {CombatGlyph} from './CombatGlyph';
import {SectionV2,DisclosureV2,StatStripV2,TabsV2} from './GameUiV2';
import {CLASS_RESOURCE_REFERENCE_V2,COMBAT_TRAIT_REFERENCE_V2,BOSS_CAST_REFERENCE_V2} from '../content/combat-ui-reference-v2';
import {BOSS_V2_PRESENTATION_IDS} from '../content/boss-v2-replay-preview';
import {bossV2LocalizedCast} from '../content/boss-v2-preview-locales';
type Tab='encounter'|'traits'|'bosses';
const QA_EFFECT_ANCHORS=partyVisualAnchorsV2(['qa-player'],['qa-enemy'])!;
const PARTY_ACTORS:readonly ReplayVisualActorV2[]=[
 ...coopPortraitActorsV2([
  {memberId:'qa-tank',classId:'IRONWARDEN',role:'tank',name:'Sentinel',echo:false,profileIconId:'starter:armored-sentinel'},
  {memberId:'qa-damage-a',classId:'WAYFINDER',role:'damage',name:'Ranger',echo:false,profileIconId:'starter:hooded-ranger'},
  {memberId:'qa-damage-b',classId:'HEXWEAVER',role:'damage',name:'Hex',echo:false,profileIconId:'starter:masked-spellcaster'},
  {memberId:'qa-support',classId:'DAWNKEEPER',role:'support',name:'Dawn',echo:true,profileIconId:'starter:dawn-priestess'},
 ],['qa-damage-a','qa-support'],['qa-damage-b','qa-support'])!,
 {id:'qa-boss',identity:{kind:'enemy',name:'The Frozen Cantor'}},
];
const PARTY_ANCHORS=partyVisualAnchorsV2(PARTY_ACTORS.slice(0,4).map(a=>a.id),['qa-boss'])!;
const GUILD_ACTORS:readonly ReplayVisualActorV2[]=[
 {id:'guild-tank',classId:'IRONWARDEN',role:'tank',identity:{kind:'player',name:'Your tank',profileIconId:'starter:armored-sentinel'}},
 {id:'guild-damage',classId:'RAVAGER',role:'damage',identity:{kind:'player',name:'Your damage',profileIconId:'starter:gilded-duelist'}},
 {id:'guild-support',classId:'DAWNKEEPER',role:'support',identity:{kind:'player',name:'Your support',profileIconId:'starter:dawn-priestess'}},
 {id:'guild-boss',identity:{kind:'enemy',name:'Frostbell Herald'}},
];
const GUILD_ANCHORS=partyVisualAnchorsV2(GUILD_ACTORS.slice(0,3).map(a=>a.id),['guild-boss'])!;
const GUILD_EVENTS:readonly VisualReplayEventV2[]=[
 {atMs:900,type:'damage',actorId:'guild-boss',targetId:'guild-tank',amount:260,damageType:'ice'},
 {atMs:920,type:'damage',actorId:'guild-damage',targetId:'guild-boss',amount:420},
 {atMs:950,type:'shield',actorId:'guild-support',targetId:'guild-tank',amount:180},
 {atMs:1900,type:'heal',actorId:'guild-support',targetId:'guild-tank',amount:120},
 {atMs:1920,type:'damage',actorId:'guild-damage',targetId:'guild-boss',amount:520,critical:true},
 {atMs:1950,type:'damage',actorId:'guild-boss',targetId:'guild-damage',amount:180,damageType:'ice'},
];
/** Synthetic explicit frame values, never derived from truncated visual cues. */
function fixtureCardStates(actors:readonly ReplayVisualActorV2[],encounterId:string,revision:string,frame:number):readonly CombatCardStateV2[]{
 return actors.map((a,i)=>{
  const enemy=a.identity?.kind==='enemy',maxHp=enemy?10000:1000;
  const guild=encounterId==='qa-guild-fixture';
  const hp=enemy?maxHp-(guild?[0,420,940]:[0,37,79])[frame]:guild?(i===0?[1000,740,860][frame]:i===1?[1000,1000,820][frame]:1000):(i===0?[1000,974,974][frame]:i===2?[1000,1000,994][frame]:1000);
  const shield=!enemy&&i===0&&frame>0?(guild?180:25):0;
  return {encounterId,revision,actorId:a.id,atMs:frame*1000,hp,maxHp,shield,buffs:shield>0?['Barrier']:[],debuffs:[],downed:false};
 });
}
const PARTY_EVENTS:readonly VisualReplayEventV2[]=[
 {atMs:900,type:'damage',actorId:'qa-boss',targetId:'qa-tank',amount:40,damageType:'physical'},
 {atMs:910,type:'shield',actorId:'qa-support',targetId:'qa-tank',amount:25},
 {atMs:920,type:'damage',actorId:'qa-damage-a',targetId:'qa-boss',abilityId:'WF_SHOT:v2:0',amount:10},
 {atMs:930,type:'damage',actorId:'qa-damage-b',targetId:'qa-boss',amount:12,damageType:'shadow'},
 {atMs:940,type:'heal',actorId:'qa-support',targetId:'qa-tank',amount:14},
 {atMs:950,type:'damage',actorId:'qa-damage-a',targetId:'qa-boss',amount:15},
 {atMs:1900,type:'damage',actorId:'qa-boss',targetId:'qa-damage-b',amount:24,damageType:'fire'},
 {atMs:1910,type:'heal',actorId:'qa-support',targetId:'qa-damage-b',amount:18},
 {atMs:1920,type:'damage',actorId:'qa-damage-b',targetId:'qa-boss',amount:20,damageType:'shadow'},
 {atMs:1930,type:'damage',actorId:'qa-tank',targetId:'qa-boss',amount:12},
 {atMs:1940,type:'damage',actorId:'qa-damage-a',targetId:'qa-boss',amount:10},
];
const statusSamples:Readonly<Record<StatusVisualIdV2,string>>={burn:'Burning',poison:'Poison',frost:'Frost',bleed:'Bleeding',barrier:'Barrier',healing:'Healing',ward:'Elemental Ward',stun:'Stun',hex:'Hex',haste:'Haste',cleanse:'Cleanse'};
const names:Record<string,string>={IRONWARDEN:'Ironwarden',BASTION:'Bastion',DREADGUARD:'Dreadguard',WAYFINDER:'Wayfinder',RAVAGER:'Ravager',HEXWEAVER:'Hexweaver',KNIFE_DANCER:'Knife Dancer',DAWNKEEPER:'Dawnkeeper',STONECALLER:'Stonecaller'};
const bosses:Record<string,string>={BOSS_EXP_ROOT:'Rootbound Heart',BOSS_EXP_BELL:'Bell-Warden',BOSS_EXP_SOLAR:'The Buried Heliarch',BOSS_EXP_SPHINX:'The Veiled Sphinx',BOSS_EXP_BELLBEAST:'The Bellbeast of Shiverlake',BOSS_EXP_CANTOR:'The Frozen Cantor'};
const traitHelp:Record<string,string>={savage:'Higher attack power. Prioritize survival.',swift:'Faster attacks. Prepare for sustained pressure.',keen:'Higher critical chance. Maintain a health buffer.',stonehide:'Higher defense. Consider penetration or an appropriate damage type.',fortified:'An initial shield. Wear it down before committing burst.',regenerating:'Can recover health when weakened. Maintain damage pressure.',venomous:'Poison over time. Cleanse when available or sustain through it.',rending:'Physical bleed. Cleanse or recover; elemental ward is not a bleed immunity.',hexing:'Shadow hit and reduced outgoing damage. Ward the hit and wait out the weakness.'};
const poison:CombatHudEffectV2={id:'poison',label:'Poison',kind:'harmful'},barrier:CombatHudEffectV2={id:'barrier',label:'Barrier',kind:'beneficial'};
const frames:readonly {label:string;hp:number;enemy:number;resource:number;effects:readonly CombatHudEffectV2[];cast:boolean}[]=[
 {label:'Opening',hp:1000,enemy:1800,resource:0,effects:[],cast:false},
 {label:'Pressure',hp:740,enemy:1240,resource:2,effects:[poison,barrier],cast:true},
 {label:'Recovery',hp:860,enemy:620,resource:1,effects:[barrier],cast:false},
 {label:'Overflow',hp:620,enemy:540,resource:3,effects:[poison,barrier,{id:'bleed',label:'Bleed',kind:'harmful'},{id:'hex',label:'Weakening Hex',kind:'harmful'},{id:'ward',label:'Elemental Ward',kind:'beneficial'}],cast:true}
];
function Meter({label,value,max,color}:{label:string;value:number;max:number;color:string}){
 const C=useGameTheme(),{fontScale}=useWindowDimensions(),percent=Math.round(100*Math.max(0,Math.min(value,max))/Math.max(1,max));
 return <View style={s.details}><View style={{height:Math.ceil(24*Math.max(1,fontScale))}}><Text numberOfLines={1} style={[typography.bodyStrong,{color:C.text}]}>{label}</Text></View><View style={{height:Math.ceil(22*Math.max(1,fontScale))}}><Text numberOfLines={1} accessibilityLabel={label+', '+value+' of '+max+', '+percent+'%'} style={[typography.caption,{color:C.text,fontVariant:['tabular-nums']}]}>{value.toLocaleString('en-US')} / {max.toLocaleString('en-US')} · {percent}%</Text></View><View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max,now:Math.max(0,Math.min(value,max))}} style={[s.track,{backgroundColor:C.panelRaised}]}><View style={{width:percent+'%' as `${number}%`,height:'100%',backgroundColor:color}}/></View></View>;
}
/** Explicitly synthetic HUD frames, not a stored replay or client combat engine. */
export function CombatUiV2Review({onClose,guided=false}:{onClose:()=>void;guided?:boolean}){
 const C=useGameTheme(),[tab,setTab]=useState<Tab>('encounter'),[frame,setFrame]=useState(0),[classIndex,setClassIndex]=useState(0),[bossId,setBossId]=useState('BOSS_EXP_ROOT'),[expanded,setExpanded]=useState<string|null>(null),[showUnavailable,setShowUnavailable]=useState(false);
 const [statusSample,setStatusSample]=useState<StatusVisualIdV2>('burn');
 const [elementSample,setElementSample]=useState<ElementVisualIdV2>('fire');
 const cueQuality=useCombatEffectQualityV2();
 const [partyFrame,setPartyFrame]=useState(0),[partyFocus,setPartyFocus]=useState('qa-tank');
 const [inspectedActor,setInspectedActor]=useState<string|null>(null);
 const [guildFrame,setGuildFrame]=useState(0),[guildFocus,setGuildFocus]=useState('guild-tank');
 const inspectedParty=PARTY_ACTORS.find(a=>a.id===inspectedActor);
 const f=frames[frame],resource=CLASS_RESOURCE_REFERENCE_V2[classIndex],accent=gameplayAccentV2(C,'combat');
 const scope={encounterId:'qa-fixture',actorId:'qa-player',serverCursorMs:frame*1000};
 const snapshot:StatusSnapshotV2={...scope,atMs:scope.serverCursorMs,alive:true,downed:false,shield:f.effects.some(e=>e.id==='barrier')?100:0,periodic:f.effects.filter(e=>e.id==='poison'||e.id==='bleed').map(e=>({kind:'dot' as const,tag:e.id,expiresAt:5000})),modifiers:f.effects.filter(e=>e.id==='hex'||e.id==='ward').map(e=>({kind:e.kind==='beneficial'?'buff' as const:'debuff' as const,tag:e.id==='ward'?'elemental_ward':e.id,expiresAt:5000}))};
 const firstBaseId=Object.keys(SERVER_BASE_VISUAL_IDS_V2[resource.id])[0];
 const identity=resolveServerVisualIdentityV2(resource.id,firstBaseId+':v2:0');
 const cueActors=useMemo<readonly ReplayVisualActorV2[]>(()=>[{id:'qa-player',classId:resource.id,identity:{kind:'player',name:'You'}},{id:'qa-enemy',identity:{kind:'enemy',name:'Moss Rat'}}],[resource.id]);
 const cueEvents=useMemo<readonly VisualReplayEventV2[]>(()=>{
  const abilityId=firstBaseId+':v2:0',capstone=skillsV2PreviewFor(resource.id).specializations[0].capstone.toLowerCase().replace(/[^a-z0-9]+/g,'_');
  return [
   {atMs:900,type:'damage',actorId:'qa-player',targetId:'qa-enemy',abilityId,amount:20},
   {atMs:950,type:'miss',actorId:'qa-enemy',targetId:'qa-player'},
   {atMs:975,type:'damage',actorId:'qa-enemy',targetId:'qa-player',amount:8,damageType:'fire'},
   {atMs:1900,type:'passive_trigger',actorId:'qa-player',abilityId:'V2_PASSIVE:'+REACTIVE_VISUAL_NAMES_V2[resource.id][0]},
   {atMs:1950,type:'heal',actorId:'qa-player',targetId:'qa-player',amount:10},
   {atMs:2900,type:'capstone_trigger',actorId:'qa-player',abilityId:'v2:capstone:'+resource.id.toLowerCase()+':'+capstone},
   {atMs:2950,type:'shield',actorId:'qa-player',targetId:'qa-player',amount:10},
  ];
 },[resource.id,firstBaseId]);
 const chip=(title:string,active:boolean,onPress:()=>void)=><Pressable key={title} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,{borderColor:active?accent:C.line,backgroundColor:active?C.selection:C.panel}]}><Text style={[typography.body,{color:active?accent:C.text}]}>{title}</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:accent}]}>Combat 2.0</Text><GameButton compact tone="secondary" title="Back" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>Private design review · synthetic HUD frames and pinned upstream mechanics. No encounter, damage, timers or rewards are simulated.</Text>
  <TabsV2<Tab> domain="combat" active={tab} onChange={v=>{setTab(v);setExpanded(null)}} options={[{id:'encounter',label:'Encounter'},{id:'traits',label:'Enemy traits'},{id:'bosses',label:'Boss mechanics',domain:'dungeons'}]}/>
  {tab==='encounter'?<>
   <SectionV2 title="Combat stage" domain="combat" summary="HUD review">{guided?<TutorialCueV2 label="Inspect health and the combat preview"/>:null}
    <View style={[s.stage,{backgroundColor:C.stage,borderColor:C.line}]}>
     <View style={[s.actor,{borderLeftColor:C.good}]}><Text style={[typography.title,{color:C.text}]}>{names[resource.id]}</Text><Meter label="Player health" value={f.hp} max={1000} color={C.good}/><PersistentCombatVisualsV2 snapshot={snapshot} scope={scope}/><Meter label={resource.resource} value={f.resource} max={resource.cap} color={gameplayAccentV2(C,'magic')}/></View>
     <View style={[s.actor,{borderLeftColor:accent}]}><Text style={[typography.title,{color:accent}]}>Example enemy</Text><Meter label="Enemy health" value={f.enemy} max={1800} color={accent}/></View>
    </View>
    <CombatCastSlotV2 active={f.cast} title={f.cast?'Example incoming cast':'No incoming cast'} timing={f.cast?'Interruptible · fixture':'Waiting for enemy action'} detail={f.cast?'Interrupt if available. Otherwise guard and recover.':'No cast warning in this frame.'} fallback="Illustrative warning · no live cast timer or action."/>
    <Text style={[typography.caption,{color:C.muted}]}>Recorded-outcome cue fixture · advance adjacent frames to preview</Text>
    <CombatReplayCueLayerV2 encounterId="qa-fixture" revision={resource.id} actors={cueActors} focusActorId="qa-player" anchors={QA_EFFECT_ANCHORS} events={cueEvents} serverCursorMs={frame*1000} quality={cueQuality}/>
    <View style={s.wrap}>{(['off','minimal','standard','enhanced'] as const).map(q=>chip('Effects '+q,cueQuality===q,()=>void setCombatEffectQualityV2(q)))}</View>
    <Text style={[typography.caption,{color:C.muted}]}>QA frames (not live combat)</Text><View style={s.wrap}>{frames.map((x,i)=>chip(x.label,frame===i,()=>setFrame(i)))}</View>
   </SectionV2>
   <SectionV2 title="Party effects review" domain="combat">
    <Text style={[typography.caption,{color:C.muted}]}>Four-player fixture · choose a viewpoint, then advance a frame. No real party or combat session. Profile icons and relationships are illustrative.</Text>
    <View style={s.wrap}>{PARTY_ACTORS.slice(0,4).map(a=>chip(a.classId?names[a.classId]:a.id,partyFocus===a.id,()=>{setPartyFocus(a.id);setPartyFrame(0);}))}</View>
    <CombatReplayCueLayerV2 encounterId="qa-party-fixture" revision="party-fixture-1" actors={PARTY_ACTORS} focusActorId={partyFocus} anchors={PARTY_ANCHORS} events={PARTY_EVENTS} serverCursorMs={partyFrame*1000} quality={cueQuality} actorStates={fixtureCardStates(PARTY_ACTORS,"qa-party-fixture","party-fixture-1",partyFrame)} showBossWarning bossWarning={partyFrame===1?{encounterId:'qa-party-fixture',revision:'party-fixture-1',atMs:1000,actorId:'qa-boss',abilityId:'CANTOR_V2_DISSONANCE',label:'Dissonance (sample)',durationMs:1500,remainingMs:1000,interruptible:true}:undefined} onActorPress={setInspectedActor}/>
    {inspectedParty?<View style={[s.actor,{borderLeftColor:accent}]}><Text style={[typography.bodyStrong,{color:C.text}]}>{inspectedParty.identity?.name??inspectedParty.id}</Text><Text style={[typography.caption,{color:C.muted}]}>{[inspectedParty.classId?names[inspectedParty.classId]:'Enemy',inspectedParty.identity?.kind==='echo'?'Echo':null,inspectedParty.identity?.friend?'Friend':null,inspectedParty.identity?.guildMember?'Guild member':null].filter(Boolean).join(' · ')}</Text><GameButton compact tone="secondary" title="Close details" onPress={()=>setInspectedActor(null)}/></View>:null}
    <View style={s.wrap}>{[0,1,2].map(n=>chip('Frame '+n,partyFrame===n,()=>setPartyFrame(n)))}</View>
   </SectionV2>
   <SectionV2 title="Guild boss · three owned characters" domain="combat">
    <Text style={[typography.caption,{color:C.muted}]}>Guild Boss 2.0 preview · existing Frostfall art and synthetic combat. Front pair and centered rear support. Selecting a character changes only visual focus. Guild-wide 5×5 Raid is a separate later system.</Text>
    <View style={s.wrap}>{GUILD_ACTORS.slice(0,3).map(a=>chip(a.identity?.name??a.id,guildFocus===a.id,()=>setGuildFocus(a.id)))}</View>
    <CombatReplayCueLayerV2 encounterId="qa-guild-fixture" revision="guild-fixture-1" guildBossArenaKey="frostfall" actors={GUILD_ACTORS} focusActorId={guildFocus} anchors={GUILD_ANCHORS} events={GUILD_EVENTS} serverCursorMs={guildFrame*1000} quality={cueQuality} actorStates={fixtureCardStates(GUILD_ACTORS,"qa-guild-fixture","guild-fixture-1",guildFrame)} showBossWarning bossWarning={guildFrame===1?{encounterId:'qa-guild-fixture',revision:'guild-fixture-1',atMs:1000,actorId:'guild-boss',label:'Example frost cast',durationMs:1500}:undefined} onActorPress={id=>{if(id!=='guild-boss')setGuildFocus(id);}}/>
    <View style={s.wrap}>{[0,1,2].map(n=>chip('Guild frame '+n,guildFrame===n,()=>setGuildFrame(n)))}</View>
   </SectionV2>
   <SectionV2 title="Status effects" domain="magic"><CombatEffectsSlotV2 effects={f.effects}/><Text style={[typography.caption,{color:C.muted}]}>Illustrative effect samples, not active encounter statuses.</Text><View style={s.wrap}>{(Object.keys(statusSamples) as StatusVisualIdV2[]).map(id=>chip(statusSamples[id],statusSample===id,()=>setStatusSample(id)))}</View><SkillEffectPreviewV2 classId={resource.id} name={statusSamples[statusSample]} status={statusSample}/></SectionV2>
   <SectionV2 title="Elemental effects" domain="magic"><Text style={[typography.caption,{color:C.muted}]}>Art samples only, not ability damage types.</Text><View style={s.wrap}>{(Object.keys(ELEMENT_VISUAL_LABELS_V2) as ElementVisualIdV2[]).map(id=>chip(ELEMENT_VISUAL_LABELS_V2[id],elementSample===id,()=>setElementSample(id)))}</View><SkillEffectPreviewV2 classId={resource.id} name={ELEMENT_VISUAL_LABELS_V2[elementSample]} element={elementSample}/></SectionV2>
   <SectionV2 title="Class resource reference" domain="magic"><View style={s.wrap}>{CLASS_RESOURCE_REFERENCE_V2.map((c,i)=>chip(names[c.id],i===classIndex,()=>setClassIndex(i)))}</View><StatStripV2 domain="magic" items={[{label:'Resource',value:resource.resource},{label:'Upstream draft cap',value:String(resource.cap)}]}/><Text style={[typography.caption,{color:C.muted}]}>Ability availability and cooldowns require the actual authenticated combat projection. No invented ability buttons or readiness values.</Text>{identity?.kind==='skill'?<SkillEffectPreviewV2 key={resource.id+firstBaseId} classId={resource.id} name={identity.name} variant={identity.variant}/>:null}<Text style={[typography.caption,{color:C.muted}]}>Example server identity mapping · not an executed skill.</Text></SectionV2>
  </>:tab==='traits'?<>
   <StatStripV2 domain="combat" items={[{label:'Draft trait catalogue',value:String(COMBAT_TRAIT_REFERENCE_V2.length)},{label:'Implemented upstream',value:String(COMBAT_TRAIT_REFERENCE_V2.filter(t=>t.implemented).length)}]}/>
   {(['offense','defense','control'] as const).map(group=><SectionV2 key={group} title={group==='offense'?'Offensive traits':group==='defense'?'Defensive traits':'Control traits'} domain={group==='offense'?'combat':group==='defense'?'inventory':'magic'}>{COMBAT_TRAIT_REFERENCE_V2.filter(t=>t.group===group&&t.implemented).map(t=><DisclosureV2 key={t.id} title={t.label} expanded={expanded===t.id} onToggle={()=>setExpanded(old=>old===t.id?null:t.id)}><Text style={[typography.body,{color:C.text}]}>{traitHelp[t.id]}</Text><Text style={[typography.caption,{color:C.muted}]}>Draft engine capability, not an actual rolled trait.</Text></DisclosureV2>)}</SectionV2>)}
   <DisclosureV2 title="Not implemented in pinned prototype" summary="Design reference only" expanded={showUnavailable} onToggle={()=>setShowUnavailable(v=>!v)}>{COMBAT_TRAIT_REFERENCE_V2.filter(t=>!t.implemented).map(t=><Text key={t.id} style={[typography.caption,{color:C.muted}]}>{t.label} · unavailable</Text>)}</DisclosureV2>
  </>:<SectionV2 title="Regional boss mechanics" domain="dungeons">
   <View style={s.wrap}>{Object.keys(bosses).map(id=>chip(bosses[id],id===bossId,()=>{setBossId(id);setExpanded(null)}))}</View>
   <Text style={[typography.title,{color:gameplayAccentV2(C,'dungeons')}]}>{bosses[bossId]}</Text>
   {BOSS_V2_PRESENTATION_IDS[bossId].casts.map(id=>{const words=bossV2LocalizedCast(id,'en'),cast=BOSS_CAST_REFERENCE_V2.find(c=>c.id===id);if(!words||!cast)return null;return <DisclosureV2 key={id} title={words.name} summary={(cast.interruptible?'Interruptible':'Cannot interrupt')+' · '+cast.durationMs/1000+'s draft cast'} expanded={expanded===id} onToggle={()=>setExpanded(old=>old===id?null:id)}><BossCastTellV2 sampleId={id}/><Text style={[typography.body,{color:C.text}]}>{words.tell}</Text><Text style={[typography.bodyStrong,{color:C.warning}]}>{words.counter}</Text><Text style={[typography.caption,{color:C.muted}]}>{words.fallback}</Text></DisclosureV2>})}
   <StatStripV2 domain="dungeons" items={[{label:'First phase threshold',value:'70% HP'},{label:'Second phase threshold',value:'35% HP'}]}/>
   <Text style={[typography.caption,{color:C.muted}]}>Authored private replay contract, not verified live boss balance. Existing attacks and phases still apply.</Text>
  </SectionV2>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.sm},glyphMeta:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.xs},flex:{flex:1,minWidth:0},details:{gap:spacing.xs},track:{height:10,borderRadius:6,overflow:'hidden'},stage:{padding:spacing.md,borderWidth:1,borderRadius:8,gap:spacing.md},actor:{borderLeftWidth:3,paddingLeft:spacing.sm,gap:spacing.sm},alert:{borderLeftWidth:3,padding:spacing.md,gap:spacing.xs},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},chip:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'},effect:{minHeight:touchTargetMin,justifyContent:'center',paddingLeft:spacing.sm,borderLeftWidth:3}});
