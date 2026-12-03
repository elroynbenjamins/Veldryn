import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography} from '../theme/theme';
import {SectionV2,DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {itemSourcesReviewV2,pushMaterialReviewV2,readableIdV2} from '../core/item-sources-review-v2';
import type {CraftingPlanV2} from '../content/crafting-plans-reference-v2';
export function MaterialRowV2({itemId,quantity,onInspect}:{itemId:string;quantity:number;onInspect:(id:string)=>void}){
 const C=useGameTheme(),data=itemSourcesReviewV2(itemId);
 const source=data.resource?(data.resource.kind==='bonus_discovery'?'Rare discovery':readableIdV2(data.resource.skill)):data.recipes.length?data.recipes.map(p=>readableIdV2(p.profession)).filter((v,i,a)=>a.indexOf(v)===i).join(' / '):'Source review needed';
 return <Pressable accessibilityRole="button" accessibilityLabel={data.name+', '+quantity+' required, inspect sources'} onPress={()=>onInspect(itemId)} style={[s.row,{borderColor:C.line}]}>
  <View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{data.name}</Text><Text style={[typography.caption,{color:gameplayAccentV2(C,data.resource?'gathering':'crafting')}]}>{source}</Text></View><Text style={[typography.bodyStrong,{color:C.text}]}>× {quantity}</Text><Text style={[typography.body,{color:C.muted}]}>›</Text>
 </Pressable>;
}
export function CraftingPlanDetailsV2({plan,onInspect}:{plan:CraftingPlanV2;onInspect:(id:string)=>void}){
 const C=useGameTheme();
 return <View style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{readableIdV2(plan.profession)} · T{plan.tier} · {plan.quantity} output</Text><Text style={[typography.caption,{color:C.muted}]}>{plan.optionalRare?'Optional rare specialization':'Proposed component route'} · draft quantities</Text>{plan.inputs.map(i=><MaterialRowV2 key={i.itemId} {...i} onInspect={onInspect}/>)}</View>;
}
export function MaterialSourceInspectorV2({itemId,onClose}:{itemId:string;onClose:()=>void}){
 const C=useGameTheme(),[path,setPath]=useState<string[]>([itemId]),[uses,setUses]=useState(false),[notice,setNotice]=useState('');
 const current=path[path.length-1],data=itemSourcesReviewV2(current),resource=data.resource;
 const go=(id:string)=>{const next=pushMaterialReviewV2(path,id);if(next.length===path.length){setNotice('Already in this path, or depth limit reached.');return;}setNotice('');setUses(false);setPath(next);};
 const back=()=>{setNotice('');setUses(false);if(path.length>1)setPath(p=>p.slice(0,-1));else onClose();};
 return <View style={s.details}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.title,s.flex,{color:gameplayAccentV2(C,'crafting')}]}>{data.name}</Text><GameButton compact tone="secondary" title="Back" onPress={back}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>{path.map(id=>itemSourcesReviewV2(id).name).join(' › ')}</Text>
  <Text style={[typography.caption,{color:C.muted}]}>2.0 catalogue review · sources do not grant access or ownership.</Text>
  {notice?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.text}]}>{notice}</Text>:null}
  <SectionV2 title="Where to obtain" domain="gathering">
   {resource?<><Text style={[typography.bodyStrong,{color:C.text}]}>{resource.kind==='bonus_discovery'?'Rare gathering discovery':readableIdV2(resource.skill)+' resource'} · {resource.region}</Text><Text style={[typography.caption,{color:C.muted}]}>T{resource.tier} · {resource.kind==='bonus_discovery'?'Not a separately selectable node':resource.existing?'Existing node identity; access migration pending':'Candidate source; registration pending'}</Text>{resource.chance!==null?<Text style={[typography.body,{color:C.text}]}>{Number((resource.chance*100).toFixed(2))}% candidate chance per completed action</Text>:null}</>:null}
   {data.recipes.map(p=><View key={p.id} style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{readableIdV2(p.profession)} · candidate recipe</Text><CraftingPlanDetailsV2 plan={p} onInspect={go}/></View>)}
   {!resource&&!data.recipes.length?<Text style={[typography.body,{color:C.text}]}>No verified source in this 2.0 reference. Existing-game sources and the remaining equipment/component catalogues still need integration.</Text>:null}
  </SectionV2>
  {data.uses.length?<DisclosureV2 title="Used in" summary={data.uses.length+' candidate recipes'} expanded={uses} onToggle={()=>setUses(v=>!v)}>{data.uses.map(p=><MaterialRowV2 key={p.id} itemId={p.outputId} quantity={p.quantity} onInspect={go}/>)}</DisclosureV2>:null}
 </View>;
}
const s=StyleSheet.create({details:{gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,paddingVertical:spacing.sm,minHeight:touchTargetMin},flex:{flex:1,minWidth:0}});
