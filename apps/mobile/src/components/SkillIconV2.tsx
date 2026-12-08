/** Procedurally drawn 2.0 skill icon.
 *
 * Draws the mark described by content/skill-icon-glyphs-v2 from plain Views —
 * this app ships no SVG runtime — so every active skill and capstone gets its
 * own icon at any size without 72 raster files. Decorative only: it renders no
 * cooldown, cost or availability, and never claims an ability was used.
 */
import type {ReactNode} from 'react';
import {Image,StyleSheet,View} from 'react-native';
import type {ClassId} from '../core/types';
import {skillIconGlyphV2,skillNameForAbilityIdV2,type GlyphMotifV2,type SkillIconGlyphV2} from '../content/skill-icon-glyphs-v2';
import {skillIconArtSource} from '../theme/skill-icon-art.generated';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';

const clamp=(n:number)=>Math.max(0,Math.min(255,Math.round(n)));
const parse=(hex:string)=>/^#[0-9a-fA-F]{6}$/.test(hex)
 ?[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)] as const
 :undefined;
/** Blend towards a target colour. Keeps pastel class colours legible on the
 * light theme, where a soft tint on near-white would disappear. */
function mix(hex:string,towards:string,amount:number){
 const a=parse(hex),b=parse(towards);
 if(!a||!b)return hex;
 const c=a.map((v,i)=>clamp(v+(b[i]-v)*amount));
 return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
}
const alpha=(hex:string,aa:string)=>/^#[0-9a-fA-F]{6}$/.test(hex)?hex+aa:hex;

/** Emissive finish: a dark plate lit from within by the class colour, with the
 * mark struck bright on top. The plate stays dark in both themes on purpose —
 * it reads as one badge against either canvas, and a glow needs a dark field. */
const PLATE_EDGE='#080B10';

/** Ink, plate fill and plate edge for a glyph under the active theme. */
function palette(glyph:SkillIconGlyphV2,C:ThemeColors,locked:boolean){
 if(locked)return {ink:C.disabled,accent:C.disabled,glow:glyph.color,edge:C.line,lit:false};
 // Lift the mark towards white so it reads as the light source, not the plate.
 return {ink:mix(glyph.color,'#FFFFFF',.45),accent:glyph.accentColor,glow:glyph.color,edge:alpha(glyph.color,'70'),lit:true};
}

function frameRadius(glyph:SkillIconGlyphV2,size:number){
 if(glyph.frame==='disc')return {borderRadius:size/2};
 if(glyph.frame==='tablet')return {borderRadius:Math.max(3,size*.18)};
 if(glyph.frame==='shield')return {
  borderTopLeftRadius:Math.max(2,size*.18),borderTopRightRadius:Math.max(2,size*.18),
  borderBottomLeftRadius:Math.max(4,size*.5),borderBottomRightRadius:Math.max(4,size*.5),
 };
 return {borderRadius:Math.max(2,size*.14)};
}

/** Repeat offsets so a 2- or 3-part motif stays centred inside the plate. */
const spread=(count:number,step:number)=>Array.from({length:count},(_,i)=>(i-(count-1)/2)*step);

function motifViews(motif:GlyphMotifV2,count:number,u:number,ink:string){
 const thin=Math.max(1.5,u*.13),key=(i:number)=>motif+i;
 switch(motif){
  case 'bar':return spread(count,u*.3).map((y,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:u,height:thin,borderRadius:thin/2,transform:[{translateY:y}]}]}/>);
  case 'wave':return spread(count,u*.3).map((y,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:u*(1-Math.abs(y)/u*.5),height:thin,borderRadius:thin,transform:[{translateY:y}]}]}/>);
  case 'blade':return spread(count,u*.28).map((x,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:thin*.85,height:u,borderRadius:thin,transform:[{translateX:x}]}]}/>);
  case 'slash':return spread(count,u*.3).map((x,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:thin,height:u*1.05,transform:[{translateX:x}]}]}/>);
  case 'spike':return spread(count,u*.3).map((x,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:thin*.9,height:u,borderTopLeftRadius:u,borderTopRightRadius:u,transform:[{translateX:x}]}]}/>);
  case 'arrow':return spread(count,u*.34).flatMap((y,i)=>[
   <View key={key(i)+'s'} style={[s.part,{backgroundColor:ink,width:u*.86,height:thin*.72,transform:[{translateY:y}]}]}/>,
   <View key={key(i)+'h'} style={[s.part,{width:0,height:0,borderTopWidth:u*.17,borderBottomWidth:u*.17,borderLeftWidth:u*.24,borderTopColor:'transparent',borderBottomColor:'transparent',borderLeftColor:ink,transform:[{translateX:u*.44},{translateY:y}]}]}/>,
  ]);
  case 'cross':return spread(count,u*.3).flatMap((d,i)=>[
   <View key={key(i)+'v'} style={[s.part,{backgroundColor:ink,width:thin,height:u*(1-Math.abs(d)/u*.6),borderRadius:thin/2}]}/>,
   <View key={key(i)+'h'} style={[s.part,{backgroundColor:ink,width:u*(1-Math.abs(d)/u*.6),height:thin,borderRadius:thin/2}]}/>,
  ]);
  case 'chevron':return spread(count,u*.32).flatMap((y,i)=>[
   <View key={key(i)+'a'} style={[s.part,{backgroundColor:ink,width:thin,height:u*.62,transform:[{translateY:y},{translateX:-u*.17},{rotate:'38deg'}]}]}/>,
   <View key={key(i)+'b'} style={[s.part,{backgroundColor:ink,width:thin,height:u*.62,transform:[{translateY:y},{translateX:u*.17},{rotate:'-38deg'}]}]}/>,
  ]);
  case 'ring':return Array.from({length:count},(_,i)=>{const d=u*(1-i*.3);return <View key={key(i)} style={[s.part,{width:d,height:d,borderRadius:d/2,borderWidth:thin*.62,borderColor:ink}]}/>;});
  case 'disc':return [<View key={key(0)} style={[s.part,{width:u*.72,height:u*.72,borderRadius:u,backgroundColor:ink}]}/>];
  case 'eye':return [
   <View key={key(0)} style={[s.part,{width:u,height:u*.64,borderRadius:u,borderWidth:thin*.6,borderColor:ink}]}/>,
   <View key={key(1)} style={[s.part,{width:u*.3,height:u*.3,borderRadius:u,backgroundColor:ink}]}/>,
  ];
  case 'drop':return spread(count,u*.32).map((x,i)=><View key={key(i)} style={[s.part,{width:u*.5,height:u*.5,backgroundColor:ink,borderTopLeftRadius:u,borderTopRightRadius:u,borderBottomLeftRadius:u,borderBottomRightRadius:0,transform:[{translateX:x}],...(count>1?{width:u*.34,height:u*.34}:null)}]}/>);
  case 'bolt':return spread(Math.max(2,count),u*.22).map((y,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:thin*.85,height:u*.52,transform:[{translateY:y},{translateX:i%2?u*.11:-u*.11},{rotate:i%2?'24deg':'-24deg'}]}]}/>);
  case 'chain':return spread(Math.max(2,count),u*.3).map((x,i)=><View key={key(i)} style={[s.part,{width:u*.46,height:u*.46,borderRadius:u,borderWidth:thin*.56,borderColor:ink,transform:[{translateX:x}]}]}/>);
  case 'star':return [0,60,120].map((deg,i)=><View key={key(i)} style={[s.part,{backgroundColor:ink,width:thin*.78,height:u*(count>1?1:.86),borderRadius:thin,transform:[{rotate:deg+'deg'}]}]}/>);
  case 'wedge':return spread(count,u*.34).map((x,i)=><View key={key(i)} style={[s.part,{width:0,height:0,borderLeftWidth:u*(count>1?.2:.4),borderRightWidth:u*(count>1?.2:.4),borderBottomWidth:u*(count>1?.4:.74),borderLeftColor:'transparent',borderRightColor:'transparent',borderBottomColor:ink,transform:[{translateX:x}]}]}/>);
 }
}

const PIP_POSITIONS={
 none:[] as readonly (readonly [number,number])[],
 top:[[0,-1]],triad:[[0,-1],[.87,.5],[-.87,.5]],corners:[[0,-1],[1,0],[0,1],[-1,0]],
} as const;

/** @param locked draws the mark in the disabled colour without hiding it. */
export function SkillIconV2({classId,name,variant,capstone=false,size=40,locked=false}:{
 classId:ClassId;name:string;variant?:string;capstone?:boolean;size?:number;locked?:boolean;
}){
 const C=useGameTheme();
 const glyph=skillIconGlyphV2(classId,name,variant,capstone);
 if(!glyph)return null;
 // Painted art wins wherever it exists; the drawn mark covers the rest, so the
 // set can be replaced one file at a time without a screen ever losing an icon.
 const art=skillIconArtSource(name);
 if(art)return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
   style={[s.root,{width:size,height:size}]}>
  <Image accessible={false} source={art} resizeMode="contain"
    style={[{width:size,height:size},locked?s.lockedArt:null]}/>
 </View>;
 const {ink,accent,glow,edge,lit}=palette(glyph,C,locked);
 const u=size*.5;
 const ringWidth=glyph.ring==='thick'?Math.max(1.5,size*.055):Math.max(1,size*.03);
 const ringInset=size*.11;
 const pips=PIP_POSITIONS[glyph.pip],pipSize=Math.max(2,size*.085);
 const diamond=glyph.frame==='diamond';
 return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
   style={[s.root,{width:size,height:size},frameRadius(glyph,size),
     lit?{boxShadow:[{offsetX:0,offsetY:0,blurRadius:size*.18,color:alpha(glow,'3A')}]}:null]}>
  <View style={s.clip}>
   <View style={[s.plate,{width:size,height:size,borderColor:edge,borderWidth:Math.max(1,size*.03),
     backgroundColor:PLATE_EDGE,
     backgroundImage:lit?[{type:'radial-gradient' as const,shape:'circle' as const,size:'farthest-side' as const,
       position:{top:'50%',left:'50%'},colorStops:[
        {color:alpha(glow,'38'),positions:['0%']},
        {color:alpha(glow,'12'),positions:['55%']},
        {color:PLATE_EDGE,positions:['100%']}]}]:undefined},
     frameRadius(glyph,size),diamond?{transform:[{rotate:'45deg'}]}:null]}/>
  </View>
  {glyph.ring!=='none'?<View style={[s.plate,{
    top:ringInset,left:ringInset,width:size-ringInset*2,height:size-ringInset*2,
    borderRadius:(size-ringInset*2)/2,borderWidth:ringWidth,borderColor:lit?glow:C.line,
    borderStyle:glyph.ring==='dotted'?'dotted':'solid',
    ...(glyph.ring==='split'?{borderTopColor:'transparent',borderBottomColor:'transparent'}:null),
    opacity:glyph.ring==='thin'?.45:.75}]}/>:null}
  <View style={[s.motif,{transform:[{rotate:glyph.rotate+'deg'}]},
    lit?{filter:[{dropShadow:{offsetX:0,offsetY:0,standardDeviation:size*.07,color:glow}}]}:null]}>
   {motifViews(glyph.motif,glyph.count,u,ink)}
  </View>
  {pips.map(([x,y],i)=><View key={'pip'+i} style={[s.part,{width:pipSize,height:pipSize,
    borderRadius:glyph.capstone?0:pipSize,backgroundColor:accent,
    boxShadow:lit?[{offsetX:0,offsetY:0,blurRadius:size*.09,color:accent}]:undefined,
    transform:[{translateX:x*size*.37},{translateY:y*size*.37},...(glyph.capstone?[{rotate:'45deg'}]:[])]}]}/>)}
 </View>;
}

const s=StyleSheet.create({
 root:{alignItems:'center',justifyContent:'center',position:'relative',overflow:'hidden'},
 // Square clip, so a rotated diamond plate reads as a cut corner rather than spilling past the icon.
 clip:{position:'absolute',top:0,left:0,right:0,bottom:0,overflow:'hidden'},
 plate:{position:'absolute',top:0,left:0},
 motif:{position:'absolute',top:0,left:0,right:0,bottom:0,alignItems:'center',justifyContent:'center'},
 part:{position:'absolute'},
 // Painted art is dimmed and drained rather than recoloured, so a locked skill
 // reads the same way whether its icon is drawn or painted.
 lockedArt:{opacity:.4,filter:[{grayscale:.85}]},
});

/** Icon for an ability addressed by its server id (IW_TAUNT, SK2_SHIELDLINE, ...),
 * as the live screens do. Renders `fallback` for an id this vocabulary does not
 * cover, so a screen keeps its existing artwork instead of losing the icon. */
export function AbilityIconV2({classId,abilityId,variant,size=32,locked=false,fallback=null}:{
 classId:ClassId;abilityId:string;variant?:string;size?:number;locked?:boolean;fallback?:ReactNode;
}){
 const name=skillNameForAbilityIdV2(classId,abilityId);
 if(name===undefined)return <>{fallback}</>;
 return <SkillIconV2 classId={classId} name={name} variant={variant} size={size} locked={locked}/>;
}
