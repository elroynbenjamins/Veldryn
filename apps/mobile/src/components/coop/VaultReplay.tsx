import {useEffect,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import type {ClassId} from '../../core/types';
import {vaultClasses,type VaultRun} from '../../core/vault-practice';
import {dungeonEnemyPortraitSource} from '../../theme/dungeon-enemy-art';
import {HeroSprite} from '../LivingScene';
import {useAppActive,useMotionEnabled} from '../anim/motion';
import {PixelFx} from '../anim/SpriteFrames';
import {useGameTheme} from '../../theme/ThemeContext';
import {displayFont} from '../../theme/theme';

// Exclude pixels from neighboring cells in the two padded 256px portraits.
export function VaultEnemy({name,size}:{name:string;size:number}){
 const top=name==='Briar Hound'?41:31;
 const bottom=name==='Briar Hound'?225:221;
 return <View style={{width:size,height:size*(bottom-top)/256,overflow:'hidden'}}>
  <Image source={dungeonEnemyPortraitSource(name)} resizeMode="contain" style={{width:size,height:size,position:'absolute',top:-size*top/256}}/>
 </View>;
}

// The room is already settled. Sample real events for a short replay, never
// running the simulator again, including when leaving early or resuming.
export function VaultReplay({run,result,reduceMotion,onFinish}:{run:VaultRun;result:NonNullable<VaultRun['last']>;reduceMotion:boolean;onFinish:()=>void}){
 const theme=useGameTheme();
 const {width,height}=useWindowDimensions();
 const size=Math.min(105,width*.24,height*.16);
 const active=useAppActive(),moving=useMotionEnabled(reduceMotion);
 const [frame,setFrame]=useState(0);
 const steps=Math.min(18,result.events.length);
 useEffect(()=>{
  if(!active)return;
  if(!moving||frame>=steps){onFinish();return;}
  const timer=setTimeout(()=>setFrame(n=>n+1),310);
  return()=>clearTimeout(timer);
 },[active,moving,steps,frame,onFinish]);
 const event=result.events[Math.floor((frame+1)*result.events.length/steps)-1];
 if(!event)return null;
 const enemyTurn=event.actorId===result.enemy;
 const enemySize=Math.min(340,width*.82,Math.max(96,(height-size-305)*1.25));
 const ally=run.party.find(p=>p.id===(enemyTurn?event.targetId:event.actorId));
 const heal=event.type==='heal'||event.type==='hot_tick',ward=event.type==='shield';
 const color=!theme.dark?(ward?theme.info:heal?theme.good:theme.bad):ward?'#92dbff':heal?'#88ffc0':event.critical?'#ffcd68':'#ffb099';
 const value=event.amount?Math.round(event.amount).toLocaleString():event.type.toUpperCase();
 const impact=<PixelFx name={ward?'ward':heal?'heal':event.critical?'crit':'slash'} enabled={moving} color={color} durationMs={270} eventKey={frame}/>;
 return <View style={[s.root,{backgroundColor:theme.bg}]}>
  <Text style={[s.kicker,{color:theme.accent}]}>ROOM {run.path.length}    /    BATTLE REPLAY</Text>
  <Text style={[s.title,{color:theme.text}]}>{result.name}</Text>
  <View style={s.arena}>
   <View style={{flex:1,width:'100%',alignItems:'center',justifyContent:'center'}}>
    <View style={{transform:[{translateY:enemyTurn?14:0}]}}><VaultEnemy name={result.name} size={enemySize}/></View>
    {event.targetId===result.enemy&&<View style={s.impact}>{impact}</View>}
   </View>
   <View style={s.party}>
    {run.party.map(p=>{
     const id=(Object.keys(vaultClasses) as ClassId[]).find(k=>vaultClasses[k]===p.classId)!;
     const target=p.id===event.targetId;
     return <View key={p.id} style={{width:size,alignItems:'center',transform:[{translateY:p.id===event.actorId?-14:target?4:0}]}}>
      <HeroSprite classId={id} size={size}/>
      {target&&<View style={s.impact}>{impact}</View>}
     </View>;
    })}
   </View>
  </View>
  <View style={[s.log,{backgroundColor:theme.panel}]}>
   <Text style={[s.title,{color}]}>{value}</Text>
   <Text style={[s.copy,{color:theme.text}]}>{enemyTurn?result.name:ally?.name}   ·   {event.type.replace('_',' ')}   ·   {enemyTurn?ally?.name:heal||ward?run.party.find(p=>p.id===event.targetId)?.name:result.name}</Text>
   <View style={s.track}><View style={{width:Math.min(100,event.atMs/result.time*100)+'%' as `${number}%`,height:4,backgroundColor:'#77dbc1'}}/></View>
   <Pressable onPress={onFinish} accessibilityRole="button" style={s.skip}><Text style={[s.copy,{color:theme.text}]}>Skip replay   ›</Text></Pressable>
  </View>
 </View>;
}
const s=StyleSheet.create({
 root:{flex:1,alignItems:'center',backgroundColor:'#061515',paddingTop:30},
 arena:{width:'100%',flex:1,alignItems:'center',paddingBottom:26},
 party:{flexDirection:'row',justifyContent:'center'},
 title:{fontFamily:displayFont,fontSize:26,fontWeight:'700',color:'#ffe5ae',textAlign:'center'},
 kicker:{letterSpacing:2,color:'#fae3b2',fontSize:11,fontWeight:'700',marginBottom:8},
 impact:{...StyleSheet.absoluteFill,alignItems:'center',justifyContent:'center'},
 log:{padding:18,width:'100%',alignItems:'center',gap:12,backgroundColor:'#08191bee'},
 copy:{fontSize:14,color:'#daeee7',fontWeight:'600'},
 track:{height:4,width:'100%',backgroundColor:'#395153'},
 skip:{minHeight:44,justifyContent:'center',paddingHorizontal:24},
});
