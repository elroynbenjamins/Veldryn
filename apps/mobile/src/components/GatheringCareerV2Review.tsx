import {useState} from 'react';
import {useReviewNestedBackV2} from './ReviewBackScopeV2';
import {TutorialCueV2} from './TutorialCueV2';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {GATHERING_CAREER_RESOURCES_V2} from '../content/gathering-career-reference-v2';
import {gatheringToolsFor} from '../content/gathering-tools';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {GatheringBonusReviewPanel} from './GatheringBonusReviewPanel';
import {MaterialSourceInspectorV2} from './MaterialSourceInspectorV2';
import {GameButton} from './GameButton';
import {DisclosureV2,SectionV2,StatStripV2,TabsV2} from './GameUiV2';
const PROFESSIONS=['mining','woodcutting','fishing','herbalism'] as const;
type Profession=typeof PROFESSIONS[number];
type Mode='resources'|'tools'|'progression';
const names={mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'};
const label=(s:string)=>s.replace(/_/g,' ');
const floors=[1,12,24,36,48];
export function GatheringCareerV2Review({initialMode='resources',onClose,guided=false}:{initialMode?:Mode;onClose:()=>void;guided?:boolean}){
 const C=useGameTheme(),[skill,setSkill]=useState<Profession>('mining'),[mode,setMode]=useState<Mode>(initialMode),[tier,setTier]=useState(1),[query,setQuery]=useState(''),[expanded,setExpanded]=useState<string|null>(null),[details,setDetails]=useState(false),[inspect,setInspect]=useState<string|null>(null);
 useReviewNestedBackV2(!!inspect,10,()=>setInspect(null));
 const tierRows=GATHERING_CAREER_RESOURCES_V2.filter(r=>r.skill===skill&&r.tier===tier);
 const rows=tierRows.filter(r=>[r.name,r.family,r.region,...r.uses].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const tools=skill==='herbalism'?[]:gatheringToolsFor(skill);
 const select=(next:Profession)=>{setSkill(next);setExpanded(null);setDetails(false);setQuery('');};
 const chip=(title:string,active:boolean,onPress:()=>void)=><Pressable key={title} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,{borderColor:active?C.selectionLine:C.line,backgroundColor:active?C.selection:C.panel}]}><Text style={[typography.body,{color:C.text,fontWeight:active?'700':'400'}]}>{title}</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
  {inspect?<MaterialSourceInspectorV2 key={inspect} itemId={inspect} onClose={()=>setInspect(null)}/>:<>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,'gathering')}]}>Gathering careers</Text><GameButton compact title="Back" tone="secondary" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>Private 2.0 review · independent profession routes require verified travel access. No activities or rewards can start here.</Text>
  {guided&&mode==='resources'?<TutorialCueV2 label="Choose a gathering profession"/>:null}<View style={s.wrap}>{PROFESSIONS.map(p=>chip(names[p],p===skill,()=>select(p)))}</View>
  <TabsV2<Mode> domain="gathering" active={mode} onChange={m=>{setMode(m);setExpanded(null);setDetails(false);}} options={[{id:'resources',label:'Resources'},{id:'tools',label:'Tools & gear'},{id:'progression',label:'Progression'}]}/>
  {mode==='resources'?<>
   <StatStripV2 domain="gathering" items={[{label:'Tier',value:'T'+tier},{label:'Targeted resources',value:String(tierRows.filter(r=>r.kind==='targeted_node').length)},{label:'Rare discoveries',value:String(tierRows.filter(r=>r.kind==='bonus_discovery').length)}]}/>
   <SectionV2 title="Resource tier" domain="gathering" summary={tierRows[0]?.region}>
    <View style={s.wrap}>{Array.from({length:9},(_,i)=>i+1).map(n=>chip('T'+n,tier===n,()=>{setTier(n);setExpanded(null);setQuery('');}))}</View>
    <Text style={[typography.caption,{color:C.muted}]}>{tier>5?'Future catalogue only · no approved sources, rates or access.':'T1–T5 candidate catalogue · grouping does not establish unlocks.'}</Text>
    <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Find resources in selected tier" placeholder="Find resources…" placeholderTextColor={C.muted} style={[s.search,{color:C.text,borderColor:C.line,backgroundColor:C.panel}]}/>
    {rows.filter(r=>r.kind==='targeted_node').map(r=><DisclosureV2 key={r.id} title={r.name} guideCue={guided&&tier===1&&r===rows.find(row=>row.kind==='targeted_node')?'Inspect this resource':undefined} summary={label(r.family)} expanded={expanded===r.id} onToggle={()=>setExpanded(old=>old===r.id?null:r.id)}>
     <Text style={[typography.body,{color:C.text}]}>{r.existing?'Existing node identity · migration review':'Candidate source · registration pending'}</Text>
     {r.sourceLevel!==null?<Text style={[typography.caption,{color:C.muted}]}>Authored/candidate node level {r.sourceLevel} · not a verified entitlement</Text>:null}
     {r.seconds!==null?<Text style={[typography.caption,{color:C.muted}]}>Candidate cycle: {r.seconds}s · {r.min}–{r.max} resources</Text>:null}
     {r.uses.length?<Text style={[typography.caption,{color:C.muted}]}>Uses: {r.uses.map(label).join(' · ')}</Text>:null}
     <GameButton compact tone="secondary" title="Inspect sources & uses" onPress={()=>setInspect(r.id)}/>
    </DisclosureV2>)}
   </SectionV2>
   <SectionV2 title="Rare discoveries" domain="magic">
    {rows.filter(r=>r.kind==='bonus_discovery').map(r=><DisclosureV2 key={r.id} title={r.name} summary="Bonus find · not a separate node" expanded={expanded===r.id} onToggle={()=>setExpanded(old=>old===r.id?null:r.id)}>
     <Text style={[typography.body,{color:C.text}]}>{r.chance===null?'Drop rate not authored':Number((r.chance*100).toFixed(2))+'% candidate chance per completed action'}</Text>
     {r.uses.length?<Text style={[typography.caption,{color:C.muted}]}>Uses: {r.uses.map(label).join(' · ')}</Text>:null}
     <GameButton compact tone="secondary" title="Inspect sources & uses" onPress={()=>setInspect(r.id)}/>
    </DisclosureV2>)}
    {!rows.length?<Text style={[typography.caption,{color:C.muted}]}>No matches in this profession and tier.</Text>:null}
   </SectionV2>
  </>:mode==='tools'?<>
   <SectionV2 title="Cumulative tools" domain="gathering">
    <Text style={[typography.caption,{color:C.muted}]}>Current authored tools; 2.0 eligibility and additional tiers still need reconciliation. No equipped copies assumed.</Text>
    {tools.map(t=><View key={t.id} style={[s.row,{borderBottomWidth:1,borderColor:C.line,paddingVertical:spacing.sm}]}><GatheringToolArtwork itemId={t.id} size={40}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>T{t.tier} · {t.name}</Text><Text style={[typography.caption,{color:C.muted}]}>{Math.round((1-t.actionTimeMultiplier)*100)}% base action-time reduction · current catalogue</Text></View></View>)}
    {!tools.length?<Text style={[typography.body,{color:C.text}]}>Herbalism tools and matching gear bonuses are not yet authored in this cumulative review.</Text>:null}
   </SectionV2>
   {skill!=='herbalism'?<><Text style={[typography.caption,{color:C.muted}]}>Illustrative equipment example · 4 matching pieces, no player inventory.</Text><GatheringBonusReviewPanel key={skill} input={{skill,matchingSetPieces:4,gearRatingBps:4000}}/></>:null}
  </>:<SectionV2 title="Independent profession progression" domain="gathering">
   <Text style={[typography.body,{color:C.text}]}>Profession level and safe profession route access are separate from Combat Level. A high profession level does not unlock combat zones.</Text>
   <Text style={[typography.caption,{color:C.muted}]}>Current career floor candidates, not final access rules.</Text>
   {floors.map((level,i)=><View key={i} style={[s.row,{borderBottomWidth:1,borderColor:C.line,paddingVertical:spacing.sm}]}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>Tier {i+1}</Text><Text style={[typography.body,{color:C.muted}]}>Lv {level} candidate</Text></View>)}
   <DisclosureV2 title="Access and mastery" expanded={details} onToggle={()=>setDetails(v=>!v)}><Text style={[typography.body,{color:C.text}]}>Existing node rights must be preserved through verified migration. Mastery and actual character progression require server-provided evidence. T6–T9 remain future catalogue only.</Text></DisclosureV2>
  </SectionV2>}
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:spacing.sm},flex:{flex:1,minWidth:0},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},chip:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'},search:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,fontSize:14}});
