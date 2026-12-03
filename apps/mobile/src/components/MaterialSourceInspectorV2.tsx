import {useState} from 'react';
import {useReviewNestedBackV2} from './ReviewBackScopeV2';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,touchTargetMin,typography} from '../theme/theme';
import {SectionV2,DisclosureV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {ItemIdentityV2} from './ItemIdentityV2';
import {ItemArtwork} from './ItemArtwork';
import {hasResourceArtwork} from '../theme/resource-assets';
import {hasGemArtworkV1,hasRawGemArtworkV1} from '../theme/gem-assets';
import {itemSourcesReviewV2,pushMaterialReviewV2,readableIdV2} from '../core/item-sources-review-v2';
import type {CraftingPlanV2} from '../content/crafting-plans-reference-v2';
import {launchMaterialV2} from '../core/equipment-launch-preview-v2';
const hasMaterialReviewArt=(id:string)=>hasResourceArtwork(id)||hasGemArtworkV1(id)||hasRawGemArtworkV1(id);
export function MaterialRowV2({itemId,quantity,onInspect,launchCandidate=false}:{itemId:string;quantity:number;onInspect:(id:string)=>void;launchCandidate?:boolean}){
 const C=useGameTheme(),data=itemSourcesReviewV2(itemId),launch=launchCandidate?launchMaterialV2(itemId):undefined;
 const name=launch?.[1]??data.name;
 const source=launch?launch[4]+' · '+launch[2]:data.resource?(data.resource.kind==='bonus_discovery'?'Rare discovery':readableIdV2(data.resource.skill)):data.recipes.length?data.recipes.map(p=>readableIdV2(p.profession)).filter((v,i,a)=>a.indexOf(v)===i).join(' / '):data.legacyRecipes.length?'Current recipe':data.legacyGathering.length?'Current gathering source':data.legacyMonsters.length?'Current enemy drop':data.legacyDungeons.length?'Current dungeon source':'Source review needed';
 return <Pressable accessibilityRole="button" accessibilityLabel={name+', '+quantity+' required, inspect sources'} onPress={()=>onInspect(itemId)} style={[s.row,{borderColor:C.line}]}>
  <ItemIdentityV2 name={name} artwork={<ItemArtwork itemId={itemId} size={32}/>} details={[source,...(launchCandidate&&!hasMaterialReviewArt(itemId)?['Artwork binding pending']:[])]} detailDomain={data.resource?'gathering':'crafting'}/><Text style={[typography.bodyStrong,{color:C.text}]}>× {quantity}</Text><Text style={[typography.body,{color:C.muted}]}>›</Text>
 </Pressable>;
}
export function CraftingPlanDetailsV2({plan,onInspect}:{plan:CraftingPlanV2;onInspect:(id:string)=>void}){
 const C=useGameTheme();
 return <View style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{readableIdV2(plan.profession)} · T{plan.tier} · {plan.quantity} output</Text><Text style={[typography.caption,{color:C.muted}]}>{plan.optionalRare?'Optional rare specialization':'Proposed component route'} · draft quantities</Text>{plan.inputs.map(i=><MaterialRowV2 key={i.itemId} {...i} onInspect={onInspect}/>)}</View>;
}
export function MaterialSourceInspectorV2({itemId,onClose,returnLabel='Back',launchCandidate=false}:{itemId:string;onClose:()=>void;returnLabel?:string;launchCandidate?:boolean}){
 const C=useGameTheme(),[path,setPath]=useState<string[]>([itemId]),[uses,setUses]=useState(false),[legacy,setLegacy]=useState(false),[notice,setNotice]=useState('');
 const current=path[path.length-1],data=itemSourcesReviewV2(current),resource=data.resource,launch=launchCandidate?launchMaterialV2(current):undefined;
 const go=(id:string)=>{const next=pushMaterialReviewV2(path,id);if(next.length===path.length){setNotice('Already in this path, or depth limit reached.');return;}setNotice('');setUses(false);setLegacy(false);setPath(next);};
 const back=()=>{setNotice('');setUses(false);setLegacy(false);if(path.length>1)setPath(p=>p.slice(0,-1));else onClose();};
 useReviewNestedBackV2(path.length>1,20,back);
 return <View style={s.details}>
  <View style={s.row}><Text accessibilityRole="header" style={[typography.title,s.flex,{color:gameplayAccentV2(C,'crafting')}]>{launch?.[1]??data.name}</Text><GameButton compact tone="secondary" title={path.length>1?'Back':returnLabel} onPress={back}/></View>
  <Text style={[typography.caption,{color:C.muted}]}>{path.map(id=>(launchCandidate?launchMaterialV2(id)?.[1]:undefined)??itemSourcesReviewV2(id).name).join(' › ')}</Text>
  <Text style={[typography.caption,{color:C.muted}]}>2.0 catalogue review · sources do not grant access or ownership.</Text>
  {launchCandidate&&!hasMaterialReviewArt(current)?<Text style={[typography.caption,{color:C.muted}]}>Artwork binding pending · neutral item marker.</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.text}]}>{notice}</Text>:null}
  {launch?<SectionV2 title="Proposed source" domain="gathering"><Text style={[typography.bodyStrong,{color:C.text}]}>{launch[2]} · T{launch[3]} · {readableIdV2(launch[4])}</Text>{launch[5].length?<Text style={[typography.body,{color:C.text}]}>{launch[5].map(readableIdV2).join(' · ')}</Text>:null}{launch[6]!==null?<Text style={[typography.caption,{color:C.muted}]}>Candidate source level {launch[6]}</Text>:null}{launch[8]?<><Text style={[typography.caption,{color:C.muted}]}>Proposed component bill · makes {launch[7]}</Text>{launch[8].map(([id,q])=><MaterialRowV2 key={id} itemId={id} quantity={q} launchCandidate onInspect={go}/>)}</>:null}<Text style={[typography.caption,{color:C.muted}]}>Source registration, access and settlement are not confirmed.</Text></SectionV2>:<SectionV2 title="Where to obtain" domain="gathering">
   {resource?<><Text style={[typography.bodyStrong,{color:C.text}]}>{resource.kind==='bonus_discovery'?'Rare gathering discovery':readableIdV2(resource.skill)+' resource'} · {resource.region}</Text><Text style={[typography.caption,{color:C.muted}]}>T{resource.tier} · {resource.kind==='bonus_discovery'?'Not a separately selectable node':resource.existing?'Existing node identity; access migration pending':'Candidate source; registration pending'}</Text>{resource.chance!==null?<Text style={[typography.body,{color:C.text}]}>{Number((resource.chance*100).toFixed(2))}% candidate chance per completed action</Text>:null}</>:null}
   {data.recipes.map(p=><View key={p.id} style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{readableIdV2(p.profession)} · candidate recipe</Text><CraftingPlanDetailsV2 plan={p} onInspect={go}/></View>)}
   {!resource&&!data.recipes.length?<Text style={[typography.body,{color:C.text}]}>No verified source in this 2.0 reference. Check existing-game sources below if available.</Text>:null}
  </SectionV2>}
  {data.legacyRecipes.length+data.legacyGathering.length+data.legacyMonsters.length+data.legacyDungeons.length>0?<DisclosureV2 title="Existing-game sources" summary="Separate from 2.0 draft" expanded={legacy} onToggle={()=>setLegacy(v=>!v)}>
   {data.legacyGathering.map(n=><Text key={n.id} style={[typography.body,{color:C.text}]}>{n.name} · {readableIdV2(n.skillId)} Lv {n.unlockLevel} · {data.legacyRegion(n.zoneId)}</Text>)}
   {data.legacyRecipes.map(r=><View key={r.id} style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{r.name} · {readableIdV2(r.skillId)} Lv {r.level} · makes {r.output.quantity}</Text>{r.inputs.map((i,index)=><MaterialRowV2 key={i.itemId+':'+index} itemId={i.itemId} quantity={i.quantity} onInspect={go}/>)}</View>)}
   {data.legacyMonsters.map(m=><Text key={m.id} style={[typography.body,{color:C.text}]}>{m.name} · {m.zone} · enemy drop</Text>)}
   {data.legacyDungeons.map((d,i)=><Text key={i} style={[typography.body,{color:C.text}]}>{d.dungeonName} · dungeon source</Text>)}
   <Text style={[typography.caption,{color:C.muted}]}>Existing catalogue only. Actual player access and 2.0 settlement remain unverified.</Text>
  </DisclosureV2>:null}
  {!launchCandidate&&data.uses.length?<DisclosureV2 title="Used in" summary={data.uses.length+' candidate recipes'} expanded={uses} onToggle={()=>setUses(v=>!v)}>{data.uses.map(p=><MaterialRowV2 key={p.id} itemId={p.outputId} quantity={p.quantity} onInspect={go}/>)}</DisclosureV2>:null}
 </View>;
}
const s=StyleSheet.create({details:{gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,borderBottomWidth:1,paddingVertical:spacing.sm,minHeight:touchTargetMin},flex:{flex:1,minWidth:0}});
