import type {GuildBossArenaKeyV2} from '../theme/guild-boss-arena-art-v2';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {CombatReplayCueLayerV2} from './CombatReplayCueLayerV2';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {validateGroupVisualReviewV2,groupVisualAnchorsV2,groupVisualSampleV2,attachGroupPortraitsV2,type GroupPortraitBindingV2} from '../content/group-visual-review-v2';
import type {EffectQualityV2} from '../content/skill-effects-v2';
/** Private host adapter for a verified review output. No HTTP, rewards or
 * independently advancing replay clock. Holds the last recorded engine sample.
 */
export function GroupVisualReviewPanelV2({payload,expectedEncounterId,expectedRevision,serverCursorMs,quality,reduceMotion=false,portraitBinding,arenaBinding}:{
 payload:unknown;expectedEncounterId:string;expectedRevision:string;serverCursorMs:number;quality?:EffectQualityV2;reduceMotion?:boolean;portraitBinding?:GroupPortraitBindingV2;arenaBinding?:{encounterId:string;revision:string;key:GuildBossArenaKeyV2};
}){
 const replay=useMemo(()=>validateGroupVisualReviewV2(payload,{encounterId:expectedEncounterId,revision:expectedRevision}),[payload,expectedEncounterId,expectedRevision]);
 const actors=useMemo(()=>replay?attachGroupPortraitsV2(replay,portraitBinding):[],[replay,portraitBinding]);
 const anchors=useMemo(()=>replay?groupVisualAnchorsV2(replay):[],[replay]);
 const [inspected,setInspected]=useState<{revision:string;actorId:string}|null>(null);
 const [focus,setFocus]=useState<{revision:string;actorId:string}|null>(null);
 if(!replay||!Number.isSafeInteger(serverCursorMs)||serverCursorMs<0||serverCursorMs>replay.durationMs)return null;
 const sample=groupVisualSampleV2(replay,serverCursorMs),states=sample?.states;
 const focusActorId=focus?.revision===replay.revision&&actors.slice(0,-1).some(a=>a.id===focus.actorId)?focus.actorId:replay.focusActorId;
 const actor=inspected?.revision===replay.revision?actors.find(a=>a.id===inspected.actorId):undefined;
 const state=states?.find(s=>s.actorId===actor?.id);
 return <View style={s.root}>
  <Text style={s.note}>Private engine replay · no rewards</Text>
  <Text style={s.note}>{sample?.statusesKnown?'Recorded state · '+(sample.atMs/1000).toFixed(1)+'s':states?'Final recorded health and shields · statuses not provided':'State unavailable at this frame'}</Text>
  {replay.mode==='guild_owned'?<View style={s.focusRow}>{actors.slice(0,-1).map(a=><Pressable key={a.id} accessibilityRole="button" accessibilityState={{selected:focusActorId===a.id}} accessibilityLabel={'Focus '+(a.identity?.name??a.id)} onPress={()=>setFocus({revision:replay.revision,actorId:a.id})} style={[s.focusChip,focusActorId===a.id&&s.focusSelected]}><Text numberOfLines={1} style={s.text}>{a.identity?.name??a.role??'Character'}</Text></Pressable>)}</View>:null}
  <CombatReplayCueLayerV2 encounterId={replay.encounterId} revision={replay.revision} actors={actors} guildBossArenaKey={replay.mode==='guild_owned'&&arenaBinding?.encounterId===replay.encounterId&&arenaBinding.revision===replay.revision?arenaBinding.key:undefined} focusActorId={focusActorId} anchors={anchors} events={replay.events} serverCursorMs={serverCursorMs} actorStates={states} actorStateCursorMs={sample?.atMs} quality={quality} reduceMotionSetting={reduceMotion} onActorPress={actorId=>setInspected({revision:replay.revision,actorId})}/>
  <GameModalSurface visible={!!actor} onClose={()=>setInspected(null)} reduceMotion={reduceMotion}><GameModalHeader title={actor?.identity?.name??'Combatant'} onClose={()=>setInspected(null)}/>
   {actor?<View style={s.details}><Text style={s.text}>{actor.classId??'Enemy'}{actor.role?' · '+actor.role:''}</Text>
   <Text style={s.text}>{state?'Health: '+state.hp+' / '+state.maxHp:'Health unavailable at this frame'}</Text>
   <Text style={s.text}>{state?'Shield: '+state.shield:'Shield unavailable at this frame'}</Text>
   <Text style={s.note}>{sample?.statusesKnown?'Buffs: '+(state?.buffs.join(', ')||'None'):'Status snapshots unavailable'}</Text>{sample?.statusesKnown?<Text style={s.note}>Debuffs: {state?.debuffs.join(', ')||'None'}</Text>:null}</View>:null}
  </GameModalSurface>
 </View>;
}
const s=StyleSheet.create({focusRow:{flexDirection:'row',flexWrap:'wrap',gap:6},focusChip:{flexGrow:1,flexBasis:90,minHeight:44,borderWidth:1,borderColor:'#46596C',borderRadius:8,justifyContent:'center',paddingHorizontal:10},focusSelected:{borderColor:'#D9BF78',backgroundColor:'#263245'},root:{gap:6},details:{gap:8,padding:12},text:{color:'#D2DDE8',fontSize:13},note:{color:'#A8B6C7',fontSize:11}});
