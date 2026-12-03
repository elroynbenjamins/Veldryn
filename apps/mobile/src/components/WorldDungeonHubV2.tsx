/** Private World tab content, never a dungeon entry command. */
import {useEffect,useState} from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {createCoopDungeonFixtureSource} from '../dev/coop-dungeon-fixtures';
import type {CoopDungeonProjection} from '../core/coop-dungeon-browsing';
import type {CoopEventExpeditionPreview} from '../core/coop-event-expeditions';
import {seasonalEventExpeditionInfo} from '../core/coop-event-expeditions';
import {SectionV2,TabsV2,DisclosureV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
type Mode='solo'|'group'|'endurance'|'seasonal';
export function WorldDungeonHubV2(){
 const C=useGameTheme(),[mode,setMode]=useState<Mode>('solo'),[expanded,setExpanded]=useState<string|null>(null),[catalog,setCatalog]=useState<{dungeons:CoopDungeonProjection[];eventExpeditions:CoopEventExpeditionPreview[]}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{let mounted=true;createCoopDungeonFixtureSource('en').load().then(data=>{if(mounted)setCatalog({dungeons:[...data.dungeons],eventExpeditions:[...data.eventExpeditions]})}).catch(()=>{if(mounted)setFailed(true)});return()=>{mounted=false};},[]);
 const frost=seasonalEventExpeditionInfo('EVT_ANNUAL_012_2026');
 return <View style={s.root}>
  <TabsV2<Mode> domain="dungeons" active={mode} onChange={v=>{setMode(v);setExpanded(null)}} options={[{id:'solo',label:'Solo'},{id:'group',label:'Group'},{id:'endurance',label:'Endurance'},{id:'seasonal',label:'Seasonal',domain:'events'}]}/>
  <Text style={[typography.caption,{color:C.muted}]}>Private catalogue review · access, party eligibility and rewards unverified. No dungeon start or matchmaking.</Text>
  {mode==='solo'||mode==='group'?<SectionV2 title={mode==='solo'?'Solo dungeons':'Group dungeons'} domain="dungeons">
   <Text style={[typography.body,{color:C.text}]}>{mode==='solo'?'Q-mode · NPC or Echo allies fill missing roles.':'Live · one tank, two damage dealers and one support. Matchmaking and ready check require the server.'}</Text>
   {catalog?.dungeons.map(d=><DisclosureV2 key={d.id} title={d.name} summary={(d.region??'Region')+' · Lv '+d.minLevel} expanded={expanded===d.id} onToggle={()=>setExpanded(old=>old===d.id?null:d.id)}><Text style={[typography.body,{color:C.text}]}>{d.description}</Text><Text style={[typography.caption,{color:C.muted}]}>Existing QA catalogue · not actual eligibility</Text>{d.difficulties?.map(t=><Text key={t} style={[typography.body,{color:C.text}]}>Tier {t} · Level {d.tierMinLevels?.[t]??d.minLevel} · {d.tierMinPower?.[t]||'—'} power reference</Text>)}</DisclosureV2>)}
   {!catalog?<Text style={[typography.caption,{color:C.muted}]}>{failed?'Catalogue fixture unavailable':'Loading local catalogue…'}</Text>:null}
  </SectionV2>:mode==='endurance'?<SectionV2 title="Endurance" domain="dungeons"><Text style={[typography.body,{color:C.text}]}>Continue through rooms and optional boss checkpoints. Cash-out, room depth, marks and available modes depend on the selected server expedition.</Text><Text style={[typography.caption,{color:C.muted}]}>No eligibility, route or reward amount inferred.</Text></SectionV2>:<SectionV2 title="Seasonal dungeons" domain="events">
   {frost?<DisclosureV2 title={frost.name} summary={frost.eventName} expanded={expanded===frost.expeditionId} onToggle={()=>setExpanded(old=>old===frost.expeditionId?null:frost.expeditionId)}><Text style={[typography.body,{color:C.text}]}>{frost.description}</Text><Text style={[typography.caption,{color:C.muted}]}>Authored reference · actual seasonal availability requires the authenticated event snapshot.</Text></DisclosureV2>:null}
   {catalog?.eventExpeditions.map(d=><DisclosureV2 key={d.id} title={d.name} summary={d.eventName+' · Preview'} expanded={expanded===d.id} onToggle={()=>setExpanded(old=>old===d.id?null:d.id)}><Text style={[typography.body,{color:C.text}]}>{d.description}</Text></DisclosureV2>)}
  </SectionV2>}
 </View>;
}
const s=StyleSheet.create({root:{gap:spacing.sm}});
