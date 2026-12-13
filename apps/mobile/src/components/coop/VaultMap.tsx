import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {useState} from 'react';
import {coopUiAssets} from '../../theme/coop-ui-assets';
import {dungeonRoomPresentation} from './dungeon-room-presentation';

export const vaultArt=require('../../../assets/living/vault.jpg');
const colors:Record<string,string>={camp:'#79e2bc',elite:'#ff976a',shrine:'#cca8ff',treasure:'#ffd076',boss:'#ff7959',battle:'#e7d6a5'};
export type MapRoom={id:string;kind:string;x:number;row:number;next:string[];label?:string};
export function Sigil({kind,size=38}:{kind:string;size?:number}){
 return <Image fadeDuration={0} source={coopUiAssets[dungeonRoomPresentation(kind)?.art??'node_event']} style={{height:size,width:size,borderRadius:size/2}}/>;
}

function Trail({x,y,dx,dy,lit}:{x:number;y:number;dx:number;dy:number;lit:boolean}){
 const length=Math.hypot(dx,dy);
 return <View pointerEvents="none" style={{position:'absolute',left:x+(dx-length)/2,top:y+dy/2-1,width:length,height:3,transform:[{rotate:Math.atan2(dy,dx)+'rad'}],flexDirection:'row',justifyContent:'space-between'}}>
  {Array.from({length:Math.max(3,Math.round(length/9))},(_,i)=><View key={i} style={{width:5,height:lit?3:2,borderRadius:2,backgroundColor:lit?'#ffe09a':'#a7c7b49e'}}/>)}
 </View>;
}

export function VaultMap({nodes,path,choices,selected,inspect,height=480}:{nodes:MapRoom[];path:string[];choices:string[];selected?:string;inspect:(id:string)=>void;height?:number}){
 const [width,setWidth]=useState(0);
 const last=Math.max(...nodes.map(n=>n.row),1);
 const x=(n:MapRoom)=>n.x*width,y=(n:MapRoom)=>height-51-(height-119)*n.row/last;
 return <View style={{height,overflow:'hidden'}} onLayout={e=>setWidth(Math.round(e.nativeEvent.layout.width))}>
  <Image source={vaultArt} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
  <View style={[StyleSheet.absoluteFill,{backgroundColor:'#010d1260'}]}/>
  {width>0&&nodes.map(n=>n.next.map(id=>{
    const to=nodes.find(node=>node.id===id);
    if(!to)return null;
    const visited=path.includes(n.id)&&path.includes(id);
    return <Trail key={n.id+id} x={x(n)} y={y(n)} dx={x(to)-x(n)} dy={y(to)-y(n)} lit={visited||path[path.length-1]===n.id&&choices.includes(id)}/>;
  }))}
  {width>0&&nodes.map(n=>{
   const focus=selected===n.id,ready=choices.includes(n.id),done=path.includes(n.id),passed=!done&&n.row<path.length;
   const color=colors[n.kind]??'#a9d8da',boss=n.kind==='boss',size=boss?58:ready?50:40;
   return <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={n.label??n.kind} accessibilityState={{selected:focus,disabled:passed||done}} disabled={passed||done}
    onPress={()=>inspect(n.id)} style={({pressed})=>({position:'absolute',top:y(n)-28,left:x(n)-33,width:66,height:56,alignItems:'center',justifyContent:'center',opacity:passed?.21:pressed?.72:ready||done||boss?1:.84})}>
    <View style={{width:size,height:size,alignItems:'center',justifyContent:'center',borderRadius:size/2,borderWidth:focus?3:1.5,borderColor:focus?'#fff2bb':done?'#71dcb6':color,backgroundColor:'#0a1720',boxShadow:focus?'0 0 16px #ffcd64':'0 2px 6px #030909'}}>
     <Sigil kind={n.kind} size={size-9}/>
     {done?<View style={[styles.tick,{backgroundColor:'#12352f'}]}><Text style={{color:'#a7ffde',fontWeight:'900'}}>✓</Text></View>:null}
    </View>
    {ready&&<Text numberOfLines={1} style={[styles.label,{color:focus?'#ffe7a7':color}]}>{n.label??n.kind}</Text>}
   </Pressable>;
  })}
 </View>;
}
const styles=StyleSheet.create({
 tick:{...StyleSheet.absoluteFill,borderRadius:28,alignItems:'center',justifyContent:'center'},
 label:{position:'absolute',top:54,fontSize:10,fontWeight:'800',textTransform:'uppercase',letterSpacing:.6,backgroundColor:'#07181cec',paddingHorizontal:6,paddingVertical:2,borderRadius:4},
});
