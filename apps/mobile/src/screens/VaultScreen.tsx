import {useEffect,useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import type {GameState} from '../core/types';
import {availableRooms,createVault,enterRoom,gifts,takeGift,vaultMap,vaultRooms,type VaultRun} from '../core/vault-practice';
import {coopUiAssets} from '../theme/coop-ui-assets';
import {VaultEnemy,VaultReplay} from '../components/coop/VaultReplay';
import {Sigil,VaultMap} from '../components/coop/VaultMap';
import {useGameTheme} from '../theme/ThemeContext';
import {displayFont,type ThemeColors} from '../theme/theme';
import {dungeonEnemyPortraitSource} from '../theme/dungeon-enemy-art';

let suspended:{owner:string;run:VaultRun}|undefined;
export function VaultScreen({state,onClose}:{state:GameState;onClose:()=>void}){
 const theme=useGameTheme(),s=useMemo(()=>styles(theme),[theme]);
 const hero=state.character!,owner=hero.id+':'+hero.classId;
 const [run,setRun]=useState(()=>suspended?.owner===owner?suspended.run:createVault(hero.classId,Date.now()));
 const [replay,setReplay]=useState(false);
 const [focus,setFocus]=useState(''),[partyOpen,setPartyOpen]=useState(false),[reset,setReset]=useState(false);
 const {height}=useWindowDimensions();
 const nodes=useMemo(()=>vaultMap(run.seed),[run.seed]);
 const choices=availableRooms(run,nodes);
 const selected=nodes.find(n=>n.id===focus)??choices[0];
 const canEnter=choices.some(n=>n.id===selected?.id);
 const done=run.phase==='won'||run.phase==='lost';
 const hp=run.party.reduce((sum,p)=>sum+Math.max(0,run.actors[p.id].hp),0);
 const max=run.party.reduce((sum,p)=>sum+p.stats.maxHp,0);
 const art=selected&&dungeonEnemyPortraitSource(vaultRooms[selected.kind][0]);
 useEffect(()=>{suspended={owner,run}},[owner,run]);
 const update=(next:VaultRun)=>{setReplay(!!next.last&&next.last!==run.last);setRun(next);setFocus('');setReset(false);setPartyOpen(false)};
 if(replay&&run.last)return <VaultReplay run={run} result={run.last} reduceMotion={state.settings.reduceMotion} onFinish={()=>setReplay(false)}/>;
 return <ScrollView style={{flex:1,backgroundColor:theme.bg}} contentContainerStyle={{maxWidth:540,width:'100%',alignSelf:'center',paddingBottom:18}} showsVerticalScrollIndicator={false}>
  <View style={s.header}>
   <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Leave vault" style={s.back}><Text style={{color:theme.accent,fontSize:28}}>‹</Text></Pressable>
   <View style={{flex:1}}><Text style={s.kicker}>ASTERFALL   /   PRACTICE</Text><Text style={s.title}>Rootbound Vault</Text></View>
   <Pressable accessibilityRole="button" onPress={()=>setReset(!reset)} style={s.back}><Text style={s.copy}>{reset?'Cancel':'Restart'}</Text></Pressable>
  </View>
  {reset&&<Pressable style={s.action} onPress={()=>update(createVault(hero.classId,Date.now()))}><Text style={s.actionText}>Abandon this route and start over</Text></Pressable>}
  <Pressable onPress={()=>setPartyOpen(!partyOpen)} accessibilityRole="button" accessibilityState={{expanded:partyOpen}} style={s.strip}>
   <Text style={{color:theme.good,fontWeight:'700'}}>♥  {Math.ceil(hp/max*100)}%</Text>
   <Text style={s.copy}>Room {run.path.length} / 6</Text>
   <Text style={{color:theme.accent,fontWeight:'700'}}>✦  {run.gifts.length} {run.gifts.length===1?'gift':'gifts'}   {partyOpen?'⌃':'⌄'}</Text>
  </Pressable>
  {partyOpen&&<View style={s.panel}>
   <Text style={s.kicker}>PARTY   /   SYNCED TO LEVEL 25</Text>
   {run.party.map((p,i)=><View key={p.id} style={s.row}><Text style={[s.copy,{flex:1}]}>{i===0?hero.name+' · ':''}{p.name}</Text><Text style={s.copy}>{Math.round(run.actors[p.id].hp)} / {p.stats.maxHp}</Text></View>)}
   {gifts.map(g=>{const count=run.gifts.filter(id=>id===g.id).length;return count?<Text key={g.id} style={s.copy}>{count} × {g.name}   ·   {g.effect}</Text>:null})}
   <Text style={s.copy}>Practice gifts last for this expedition. No account rewards or entry costs.</Text>
  </View>}
  {run.phase==='route'&&selected?<View>
   <VaultMap height={Math.max(362,Math.min(565,height-310))} nodes={nodes} path={run.path} choices={choices.map(n=>n.id)} selected={selected.id} inspect={setFocus}/>
   <View style={s.panel}>
    <View style={s.row}>
     {art?<VaultEnemy name={vaultRooms[selected.kind][0]} size={60}/>:<Sigil kind={selected.kind} size={48}/>}
     <View style={{flex:1,gap:3}}><Text style={s.kicker}>{canEnter?'NEXT ROOM':'SCOUTING'}   /   {selected.kind.toUpperCase()}</Text>
      <Text style={s.title}>{vaultRooms[selected.kind][0]}</Text><Text style={s.copy}>{vaultRooms[selected.kind][1]}</Text></View>
    </View>
    <Pressable accessibilityRole="button" style={({pressed})=>[s.action,pressed&&{opacity:.75}]} onPress={()=>canEnter?update(enterRoom(run,selected.id)):setFocus('')}>
     <Text style={s.actionText}>{!canEnter?'Return to the fork':selected.kind==='boss'?'Challenge the Heart':selected.kind==='camp'?'Rest at camp':selected.kind==='shrine'?'Visit shrine':selected.kind==='treasure'?'Open reliquary':'Enter battle'}   ›</Text>
    </Pressable>
    {run.path.length>0&&<Text style={s.copy}>{run.last?run.last.name+' defeated':vaultRooms[nodes.find(n=>n.id===run.path[run.path.length-1])!.kind][0]+' visited'}</Text>}
   </View>
  </View>:<View>
   <View style={{padding:height<740?12:24,gap:9,alignItems:'center'}}>
    <Sigil kind={done?'boss':run.last?'battle':'shrine'} size={64}/>
    <Text style={s.kicker}>{done?(run.phase==='won'?'VICTORY   /   ROOTBOUND HEART':'DEFEAT   /   '+run.last?.name.toUpperCase()):run.last?'VICTORY   /   '+run.last.name.toUpperCase():'SHRINE OF ECHOES'}</Text>
    <Text style={s.title}>{done?(run.phase==='won'?'The vault falls silent':'The vault claims another'):'Choose a boon'}</Text>
    {run.last&&<Text style={s.copy}>{Math.ceil(run.last.time/1000)}s   ·   {run.last.damage.toLocaleString()} damage   ·   {run.last.healing.toLocaleString()} healing</Text>}
    {run.path.length&&nodes.find(n=>n.id===run.path[run.path.length-1])?.kind==='elite'&&run.last?.victory?<Text style={s.kicker}>RELIC FOUND   /   AMBER EYE</Text>:null}
   </View>
   <View style={{paddingHorizontal:16,gap:12}}>
    {done?<><Text style={s.copy}>{run.path.length} rooms explored   ·   {run.gifts.length} gifts collected</Text>
     <View style={[s.row,{justifyContent:'space-between',gap:2}]}>
      {run.path.map(id=><Sigil key={id} size={38} kind={nodes.find(n=>n.id===id)!.kind}/>)}
     </View>
     {gifts.map((g,index)=>{
      const count=run.gifts.filter(id=>id===g.id).length;
      return count?<View key={g.id} style={s.row}>
       <View style={{height:36,width:36,borderRadius:6,overflow:'hidden'}}>
        {index===3?<Image source={coopUiAssets[g.art]} style={{height:36,width:36}}/>:
         <Image source={require('../../assets/living/vault-gifts.jpg')} style={{height:108,width:108,top:-36*index}}/>}
       </View>
       <Text style={[s.copy,{flex:1}]}>{g.name} × {count}</Text>
       <Text style={s.copy}>{g.effect.replace(/\d+/,n=>String(Number(n)*count))}</Text>
      </View>:null;
     })}
     <Pressable style={s.action} onPress={()=>update(createVault(hero.classId,Date.now()))}><Text style={s.actionText}>Start a new expedition</Text></Pressable></>:
     gifts.slice(0,3).map((g,index)=><Pressable accessibilityRole="button" key={g.id} style={({pressed})=>[s.gift,pressed&&{opacity:.75,borderColor:theme.accent}]} onPress={()=>update(takeGift(run,g.id))}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
       <Image source={require('../../assets/living/vault-gifts.jpg')} style={{width:'100%',height:'300%',top:index===0?'0%':index===1?'-100%':'-200%'}} resizeMode="stretch"/>
      </View>
      <View style={{flex:1,gap:5}}><Text style={[s.title,{color:'#ffeaca'}]}>{g.name}</Text><Text style={[s.copy,{color:'#e4e6f4'}]}>{g.effect}</Text></View><Text style={{color:'#dfc798',fontSize:23}}>›</Text>
     </Pressable>)}
   </View>
  </View>}
 </ScrollView>;
}
const styles=(theme:ThemeColors)=>StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,paddingVertical:8},
 back:{minWidth:42,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
 title:{fontFamily:displayFont,fontSize:21,fontWeight:'700',color:theme.text},
 kicker:{color:theme.accent,letterSpacing:1.55,fontSize:10,fontWeight:'800'},
 strip:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',minHeight:44,paddingHorizontal:18,backgroundColor:theme.panel,borderBottomColor:theme.line,borderBottomWidth:1},
 panel:{padding:13,gap:10,backgroundColor:theme.panel,borderTopColor:theme.lineStrong,borderTopWidth:1},
 row:{flexDirection:'row',alignItems:'center',gap:12},
 copy:{fontSize:13,lineHeight:18,color:theme.muted},
 action:{minHeight:48,paddingHorizontal:14,justifyContent:'center',alignItems:'center',backgroundColor:theme.primaryButton,borderRadius:8,borderWidth:1,borderColor:theme.primaryButtonBorder},
 actionText:{fontSize:15,color:theme.primaryButtonText,fontWeight:'800'},
 gift:{flexDirection:'row',alignItems:'center',gap:4,paddingLeft:'39%',paddingRight:12,paddingVertical:10,aspectRatio:3,minHeight:94,overflow:'hidden',borderRadius:10,borderColor:theme.lineStrong,borderWidth:1,backgroundColor:'#03051b'},
});
