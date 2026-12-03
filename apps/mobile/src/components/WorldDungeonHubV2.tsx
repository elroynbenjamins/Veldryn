/** Private World tab content, never a dungeon entry command. */
import {useEffect,useState} from 'react';
import {View,Text,StyleSheet} from 'react-native';
import {createCoopDungeonFixtureSource} from '../dev/coop-dungeon-fixtures';
import {presentCoopDungeon,type CoopDungeonProjection} from '../core/coop-dungeon-browsing';
import {coopUiAssets} from '../theme/coop-ui-assets';
import type {CoopEventExpeditionPreview} from '../core/coop-event-expeditions';
import {seasonalEventExpeditionInfo} from '../core/coop-event-expeditions';
import {SectionV2,TabsV2,DisclosureV2,StatStripV2} from './GameUiV2';
import {GameButton} from './GameButton';
import {DungeonHero,DungeonPartyRoles} from './coop/DungeonPreparation';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
type Mode='solo'|'group'|'endurance'|'seasonal';
export function WorldDungeonHubV2({initialMode='solo'}:{initialMode?:Mode}={}){
 const C=useGameTheme(),[mode,setMode]=useState<Mode>(initialMode),[expanded,setExpanded]=useState<string|null>(null),[catalog,setCatalog]=useState<{dungeons:CoopDungeonProjection[];eventExpeditions:CoopEventExpeditionPreview[]}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{let mounted=true;createCoopDungeonFixtureSource('en').load().then(data=>{if(mounted)setCatalog({dungeons:[...data.dungeons],eventExpeditions:[...(data.eventExpeditions??[])]})}).catch(()=>{if(mounted)setFailed(true)});return()=>{mounted=false};},[]);
 const [prepare,setPrepare]=useState<CoopDungeonProjection|null>(null),[tier,setTier]=useState<1|2|3|4|5>(1),[details,setDetails]=useState<'party'|'route'|'rewards'>('party');
 const frost=seasonalEventExpeditionInfo('EVT_ANNUAL_012_2026');
 if(prepare){
 const art=presentCoopDungeon(prepare).heroArtId;
 return <View style={s.root}>
  <DungeonHero compact title={prepare.name} label={(prepare.region??'Dungeon')+' · '+(mode==='group'?'Group · Live':'Solo · Q-mode')} source={art?coopUiAssets[art]:undefined} description="" onBack={()=>setPrepare(null)} backLabel="Back to dungeons"/>
  <TabsV2<string> domain="dungeons" active={String(tier)} onChange={v=>{const next=prepare.difficulties?.find(t=>String(t)===v);if(next)setTier(next)}} options={(prepare.difficulties??[]).map(t=>({id:String(t),label:'T'+t}))}/>
  <StatStripV2 domain="dungeons" items={[{label:'Level reference',value:String(prepare.tierMinLevels?.[tier]??prepare.minLevel)},{label:'Power reference',value:String(prepare.tierMinPower?.[tier]||'—')},{label:'Estimated run',value:prepare.estimatedMinutes?prepare.estimatedMinutes.min+'–'+prepare.estimatedMinutes.max+' min':'—'}]}/>
  <TabsV2<'party'|'route'|'rewards'> domain="dungeons" active={details} onChange={setDetails} options={[{id:'party',label:'Party'},{id:'route',label:'Route'},{id:'rewards',label:'Rewards'}]}/>
  {details==='party'?<SectionV2 title="Formation" domain="dungeons"><DungeonPartyRoles language="en" note={mode==='group'?'Live players · verified ready check required':'NPC or Echo allies fill missing roles'}/><Text style={[typography.body,{color:C.text}]}>Verified combat loadout, role and eligible companions must be supplied before entry.</Text></SectionV2>:details==='route'?<SectionV2 title="Room types" domain="dungeons"><Text style={[typography.body,{color:C.text}]}>{(prepare.enabledRoomTypes??[]).join(' - ')}</Text><Text style={[typography.caption,{color:C.muted}]}>{mode==='group'?'Vote on server-provided route choices.':'Choose an available route.'} No current room or vote inferred.</Text></SectionV2>:<SectionV2 title="Boss and loot reference" domain="dungeons">{(prepare.bossVariants??[]).map(b=><Text key={b.bossId} style={[typography.body,{color:C.text}]}>{b.name}</Text>)}<Text style={[typography.caption,{color:C.muted}]}>Final rewards, marks and weekly quest progress require settlement. No claim amount inferred.</Text></SectionV2>}
  <Text style={[typography.caption,{color:C.muted}]}>Catalogue fixture · not entry eligibility. No dungeon start, queue or reward action connected.</Text>
 </View>;}
 return <View style={s.root}>
  <TabsV2<Mode> domain="dungeons" active={mode} onChange={v=>{setMode(v);setExpanded(null)}} options={[{id:'solo',label:'Solo'},{id:'group',label:'Group'},{id:'endurance',label:'Endurance'},{id:'seasonal',label:'Seasonal',domain:'events'}]}/>
  <Text style={[typography.caption,{color:C.muted}]}>Private catalogue review · access, party eligibility and rewards unverified. No dungeon start or matchmaking.</Text>
  {mode==='solo'||mode==='group'?<SectionV2 title={mode==='solo'?'Solo dungeons':'Group dungeons'} domain="dungeons">
   <Text style={[typography.body,{color:C.text}]}>{mode==='solo'?'Q-mode · NPC or Echo allies fill missing roles.':'Live · one tank, two damage dealers and one support. Matchmaking and ready check require the server.'}</Text>
   {catalog?.dungeons.map(d=><DisclosureV2 key={d.id} title={d.name} summary={(d.region??'Region')+' · Lv '+d.minLevel} expanded={expanded===d.id} onToggle={()=>setExpanded(old=>old===d.id?null:d.id)}><Text style={[typography.body,{color:C.text}]}>{d.description}</Text><Text style={[typography.caption,{color:C.muted}]}>Existing QA catalogue · not actual eligibility</Text>{d.difficulties?.map(t=><Text key={t} style={[typography.body,{color:C.text}]}>Tier {t} · Level {d.tierMinLevels?.[t]??d.minLevel} · {d.tierMinPower?.[t]||'—'} power reference</Text>)}<GameButton tone="secondary" title="Inspect preparation" onPress={()=>{setPrepare(d);setTier(d.difficulties?.[0]??1);setDetails('party')}}/></DisclosureV2>)}
   {!catalog?<Text style={[typography.caption,{color:C.muted}]}>{failed?'Catalogue fixture unavailable':'Loading local catalogue…'}</Text>:null}
  </SectionV2>:mode==='endurance'?<SectionV2 title="Endurance" domain="dungeons"><Text style={[typography.body,{color:C.text}]}>Continue through rooms and optional boss checkpoints. Cash-out, room depth, marks and available modes depend on the selected server expedition.</Text><Text style={[typography.caption,{color:C.muted}]}>No eligibility, route or reward amount inferred.</Text></SectionV2>:<SectionV2 title="Seasonal dungeons" domain="events">
   {frost?<DisclosureV2 title={frost.name} summary={frost.eventName} expanded={expanded===frost.expeditionId} onToggle={()=>setExpanded(old=>old===frost.expeditionId?null:frost.expeditionId)}><Text style={[typography.body,{color:C.text}]}>{frost.description}</Text><Text style={[typography.caption,{color:C.muted}]}>Authored reference · actual seasonal availability requires the authenticated event snapshot.</Text></DisclosureV2>:null}
   {catalog?.eventExpeditions.map(d=><DisclosureV2 key={d.id} title={d.name} summary={d.eventName+' · Preview'} expanded={expanded===d.id} onToggle={()=>setExpanded(old=>old===d.id?null:d.id)}><Text style={[typography.body,{color:C.text}]}>{d.description}</Text></DisclosureV2>)}
  </SectionV2>}
 </View>;
}
const s=StyleSheet.create({root:{gap:spacing.sm}});
