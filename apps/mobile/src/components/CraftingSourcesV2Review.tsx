import {useState} from 'react';
import {useReviewNestedBackV2} from './ReviewBackScopeV2';
import {TutorialCueV2} from './TutorialCueV2';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {CRAFTING_PLANS_V2} from '../content/crafting-plans-reference-v2';
import {GATHERING_CAREER_RESOURCES_V2} from '../content/gathering-career-reference-v2';
import {itemSourcesReviewV2,readableIdV2} from '../core/item-sources-review-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography} from '../theme/theme';
import {GameButton} from './GameButton';
import {ReviewMaterialArtworkV2} from './ReviewMaterialArtworkV2';
import {CraftingPlanDetailsV2,MaterialSourceInspectorV2} from './MaterialSourceInspectorV2';
import {SectionV2,TabsV2} from './GameUiV2';
type Mode='recipes'|'codex';
export function CraftingSourcesV2Review({initialMode='recipes',onClose,guided=false}:{initialMode?:Mode;onClose:()=>void;guided?:boolean}){
 const C=useGameTheme(),[mode,setMode]=useState<Mode>(initialMode),[profession,setProfession]=useState('all'),[tier,setTier]=useState(1),[query,setQuery]=useState(''),[selected,setSelected]=useState<string|null>(null),[inspect,setInspect]=useState<string|null>(null);
 useReviewNestedBackV2(!!inspect,10,()=>setInspect(null));
 const needle=query.trim().toLowerCase(),plans=CRAFTING_PLANS_V2.filter(p=>p.tier===tier&&(profession==='all'||p.profession===profession)&&[p.outputId,readableIdV2(p.outputId),p.profession,...p.inputs.map(i=>itemSourcesReviewV2(i.itemId).name)].join(' ').toLowerCase().includes(needle));
 const ids=[...new Set([...GATHERING_CAREER_RESOURCES_V2.filter(r=>r.tier===tier).map(r=>r.id),...CRAFTING_PLANS_V2.filter(p=>p.tier===tier).map(p=>p.outputId)])].filter(id=>[id,itemSourcesReviewV2(id).name].join(' ').toLowerCase().includes(needle));
 const chip=(label:string,active:boolean,onPress:()=>void)=><Pressable key={label} accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.chip,{borderColor:active?C.selectionLine:C.line,backgroundColor:active?C.selection:C.panel}]}><Text style={[typography.body,{color:C.text}]}>{label}</Text></Pressable>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled">
  {inspect?<MaterialSourceInspectorV2 key={inspect} itemId={inspect} onClose={()=>setInspect(null)}/>:<>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:gameplayAccentV2(C,'crafting')}]}>Crafting & sources</Text><GameButton compact tone="secondary" title="Back" onPress={onClose}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>Private review · 55 proposed component and profession recipes. Costs and sources are not final.</Text>
  <TabsV2<Mode> domain="crafting" active={mode} onChange={m=>{setMode(m);setSelected(null);setQuery('');if(m==='recipes'&&tier>5)setTier(1)}} options={[{id:'recipes',label:'Recipes'},{id:'codex',label:'Resource codex'}]}/>
  <View style={s.wrap}>{Array.from({length:mode==='recipes'?5:9},(_,i)=>i+1).map(n=>chip('T'+n,tier===n,()=>{setTier(n);setSelected(null)}))}</View>
  {guided&&mode==='recipes'?<TutorialCueV2 label="Choose a crafting profession"/>:null}{mode==='recipes'?<View style={s.wrap}>{['all',...new Set(CRAFTING_PLANS_V2.map(p=>p.profession))].map(p=>chip(p==='all'?'All professions':readableIdV2(p),p===profession,()=>{setProfession(p);setSelected(null)}))}</View>:null}
  <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Search recipes or materials" placeholder="Search recipes or materials…" placeholderTextColor={C.muted} style={[s.search,{color:C.text,borderColor:C.line,backgroundColor:C.panel}]}/>
  {mode==='recipes'?<SectionV2 title="Recipe results" domain="crafting" summary={plans.length+' matches'}>{plans.map(p=><View key={p.id} style={s.details}><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===p.id}} onPress={()=>setSelected(old=>old===p.id?null:p.id)} style={[s.entry,{borderColor:selected===p.id?gameplayAccentV2(C,'crafting'):C.line,borderLeftWidth:selected===p.id?3:0}]}><ReviewMaterialArtworkV2 itemId={p.outputId} size={36}/><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{itemSourcesReviewV2(p.outputId).name}</Text><Text style={[typography.caption,{color:C.muted}]}>{readableIdV2(p.profession)} · {p.optionalRare?'Optional rare':'Component / product'}</Text>{guided&&p===plans[0]?<TutorialCueV2 label="Open recipe to inspect ingredients"/>:null}</View><Text style={{color:C.text}}>{selected===p.id?'−':'+'}</Text></Pressable>{selected===p.id?<CraftingPlanDetailsV2 plan={p} onInspect={setInspect}/>:null}</View>)}{!plans.length?<Text style={{color:C.muted}}>No matching recipes.</Text>:null}</SectionV2>:<SectionV2 title="Resource catalogue" domain="gathering" summary={ids.length+' matches'}>{ids.map(id=><Pressable key={id} accessibilityRole="button" onPress={()=>setInspect(id)} style={[s.entry,{borderColor:C.line}]}><ReviewMaterialArtworkV2 itemId={id} size={36}/><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{itemSourcesReviewV2(id).name}</Text><Text style={{color:C.muted}}>›</Text></Pressable>)}{!ids.length?<Text style={{color:C.muted}}>No matching resources.</Text>:null}</SectionV2>}
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},chip:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,justifyContent:'center'},search:{minHeight:touchTargetMin,padding:spacing.sm,borderWidth:1,borderRadius:6,fontSize:14},entry:{minHeight:touchTargetMin,padding:spacing.sm,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm},details:{gap:spacing.sm}});
