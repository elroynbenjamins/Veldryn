import {memo} from 'react';
import {Animated,Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import type {ClassId,GameState,ActivityEnvironmentSnapshot} from '../core/types';
import {currentRegionId} from '../core/combat-region';
import {gatheringSceneBiome} from '../core/gathering-scene';
import {companionArtSource} from '../theme/companion-art';
import {petArtSource} from '../theme/pet-art';
import {SceneWeather} from './SceneWeather';
import {useLoopProgress,useMotionEnabled,track} from './anim/motion';

const fields={
 asterfall:require('../../assets/living/asterfall.jpg'),
 sunscar:require('../../assets/living/sunscar.jpg'),
 frostmarch:require('../../assets/living/frostmarch.jpg'),
 ashlands:require('../../assets/pixel-scenes-v1/bg-meadow-ashlands.png'),
};
const cells:Record<ClassId,number>={IRONWARDEN:0,BASTION:1,DREADGUARD:2,DAWNKEEPER:3,WAYFINDER:4,RAVAGER:5,HEXWEAVER:6,KNIFE_DANCER:7,STONECALLER:8};
const anchors={armor:[.5,.55],helmet:[.56,.23],weapon:[.72,.59],shield:[.38,.57]} as const;
type Costume=Partial<Record<keyof typeof anchors|'override',ImageSourcePropType>>;

export function HeroSprite({classId,size,costume}:{classId:ClassId;size:number;costume?:Costume}){
 const cell=cells[classId];
 return <View style={{width:size,height:size,overflow:'hidden'}} accessible accessibilityLabel={classId.replace('_',' ')}>
  {costume?.override?<Image source={costume.override} style={{width:size,height:size}}/>:
   <Image fadeDuration={0} source={require('../../assets/living/heroes.png')} resizeMode="stretch"
    style={{width:size*3,height:size*3,left:-(cell%3)*size,top:-Math.floor(cell/3)*size}}/>}
  {(Object.keys(anchors) as (keyof typeof anchors)[]).map(slot=>{
   const source=costume?.[slot], [x,y]=anchors[slot];
   return source?<Image key={slot} source={source} resizeMode="contain" style={{position:'absolute',left:(x-.25)*size,top:(y-.25)*size,width:size*.5,height:size*.5}}/>:null;
  })}
 </View>;
}

export const Landscape=memo(function Landscape({regionId,enabled=false,environment,muted=false}:{regionId:string;enabled?:boolean;environment?:ActivityEnvironmentSnapshot;muted?:boolean}){
 const biome=gatheringSceneBiome(regionId),weather=environment?.weatherId;
 const rain=weather==='rain'||weather==='storm';
 const pulse=useLoopProgress(5300,enabled);
 const source=regionId==='OLD_MINES'?require('../../assets/pixel-scenes-v1/bg-cave-asterfall.png'):fields[biome];
 const tint=muted?'#09111d66':rain?'#08163166':weather==='mist'?'#d4ebff44':environment?.seasonId==='winter'?'#94cfff20':environment?.seasonId==='autumn'?'#ff8b2824':'#050c181f';
 return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}>
  <Image source={source} fadeDuration={0} resizeMode="cover" style={{width:'100%',height:'100%'}}/>
  <View style={[StyleSheet.absoluteFill,{backgroundColor:tint}]}/>
  {enabled&&regionId!=='OLD_MINES'?<>
   <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:biome==='sunscar'?'#ffb74b':'#d6ffff',opacity:track(pulse,{inputRange:[0,.5,1],outputRange:[0,.08,0]})}]}/>
   {biome==='asterfall'&&!rain?[24,41,52,68].map((left,i)=><Animated.View key={left} style={{position:'absolute',top:(58+i%3*3)+'%' as `${number}%`,left:left+'%' as `${number}%`,width:12+i*3,height:2,backgroundColor:'#dbffff',opacity:track(pulse,{inputRange:[0,.5,1],outputRange:[0,.72,0]}),transform:[{translateX:track(pulse,{inputRange:[0,1],outputRange:[0,32]})}]}}/>):null}
   <SceneWeather biome={weather==='snow'?'frostmarch':biome} rain={rain} enabled/>
  </>:null}
 </View>;
});

export function Familiar({id,pet=false,size=44}:{id?:string;pet?:boolean;size?:number}){
 const source=id&&(pet?petArtSource(id):companionArtSource(id));
 return source?<Image source={source} accessibilityLabel={id} resizeMode="contain" style={{width:size,height:size}}/>:null;
}

export function HeroVista({state,visible=true}:{state:GameState;visible?:boolean}){
 const enabled=useMotionEnabled(state.settings.reduceMotion,visible);
 const idle=useLoopProgress(2400,enabled),hero=state.character!;
 return <View style={{height:174,overflow:'hidden',borderRadius:14,flexDirection:'row',alignItems:'flex-end',justifyContent:'center',paddingBottom:16,gap:12}}>
  <Landscape regionId={currentRegionId(state)} enabled={enabled} environment={state.activity?.environment}/>
  <Familiar id={hero.selectedCosmeticPetId} pet size={54}/>
  <Animated.View style={{transform:[{translateY:track(idle,{inputRange:[0,.5,1],outputRange:[0,-3,0]})}]}}>
   <HeroSprite classId={hero.classId} size={122}/>
  </Animated.View>
  <Familiar id={hero.equippedCombatCompanionId} size={64}/>
 </View>;
}
