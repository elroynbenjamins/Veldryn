import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {ScoutingDispatchCommand,ScoutingSnapshotProjection,ScoutingExpeditionBoardProjection} from '../../../../backend/src/server/exploration/scouting-types';
import type {OwnedCompanionSnapshot} from '../../../../backend/src/server/companions/domain';
import {rotatingExpeditionDefinition} from '../../../../backend/src/server/exploration/rotating-expedition-definition';
import {recommendAdventureTeam,adventureDurationLabel} from '../core/scouting-adventure-setup';
import type {GameState} from '../core/types';
import {SCOUT_ROUTES} from '../core/exploration-scouting-review';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import type {Language} from '../i18n/languages';
import {scoutingAdventureText} from '../i18n/scouting-adventure-copy';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {useGameTheme} from '../theme/ThemeContext';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';
import {ResourceIcon} from './ResourceIcon';
import {LineworkIcon} from './LineworkIcon';
import {ScoutingCampActionsReview} from './ScoutingCampActionsReview';
type Copy={title:string;refreshIn:string;refreshing:string;started:string;mapFirst:string;easy:string;normal:string;advanced:string;elite:string;legendary:string};
const copy:Record<Language,Copy>={
 en:{title:'Companion expeditions',refreshIn:'New offers in',refreshing:'New offers available — refresh',started:'Dispatched',mapFirst:'Discover this route with this character',easy:'Easy',normal:'Normal',advanced:'Advanced',elite:'Elite',legendary:'Legendary'},
 nl:{title:'Metgezel-expedities',refreshIn:'Nieuwe missies over',refreshing:'Nieuwe missies beschikbaar — vernieuw',started:'Verstuurd',mapFirst:'Ontdek deze route met dit personage',easy:'Makkelijk',normal:'Normaal',advanced:'Gevorderd',elite:'Elite',legendary:'Legendarisch'},
 de:{title:'Begleiterexpeditionen',refreshIn:'Neue Aufträge in',refreshing:'Neue Aufträge verfügbar — aktualisieren',started:'Entsendet',mapFirst:'Entdecke diese Route mit diesem Charakter',easy:'Einfach',normal:'Normal',advanced:'Fortgeschritten',elite:'Elite',legendary:'Legendär'},
 es:{title:'Expediciones de compañeros',refreshIn:'Nuevas misiones en',refreshing:'Nuevas misiones — actualiza',started:'Enviada',mapFirst:'Descubre esta ruta con este personaje',easy:'Fácil',normal:'Normal',advanced:'Avanzada',elite:'Élite',legendary:'Legendaria'},
 it:{title:'Spedizioni dei compagni',refreshIn:'Nuove missioni tra',refreshing:'Nuove missioni — aggiorna',started:'Inviata',mapFirst:'Scopri questa rotta con questo personaggio',easy:'Facile',normal:'Normale',advanced:'Avanzata',elite:'Élite',legendary:'Leggendaria'},
 fr:{title:'Expéditions de compagnons',refreshIn:'Nouvelles missions dans',refreshing:'Nouvelles missions — actualiser',started:'Envoyée',mapFirst:'Découvre cette route avec ce personnage',easy:'Facile',normal:'Normale',advanced:'Avancée',elite:'Élite',legendary:'Légendaire'},
 ru:{title:'Экспедиции спутников',refreshIn:'Новые задания через',refreshing:'Новые задания — обновите список',started:'Отправлена',mapFirst:'Откройте маршрут этим персонажем',easy:'Лёгкая',normal:'Обычная',advanced:'Сложная',elite:'Элитная',legendary:'Легендарная'},
 tr:{title:'Yoldaş seferleri',refreshIn:'Yeni görevler için',refreshing:'Yeni görevler — yenile',started:'Gönderildi',mapFirst:'Bu rotayı bu karakterle keşfet',easy:'Kolay',normal:'Normal',advanced:'Gelişmiş',elite:'Elit',legendary:'Efsanevi'},
};
type Props={board:ScoutingExpeditionBoardProjection;snapshot:ScoutingSnapshotProjection;state:GameState;owned:Record<string,OwnedCompanionSnapshot>;available:string[];nowMs:number;busy:boolean;trainingBusy:boolean;onSend:(command:ScoutingDispatchCommand)=>void;onRefresh:()=>void;onReleaseCompanion?:()=>void};
export function RotatingExpeditionBoardReview({board,snapshot,state,owned,available,nowMs,busy,trainingBusy,onSend,onRefresh,onReleaseCompanion}:Props){
 const C=useGameTheme(),language=useGameLanguage(),labels=copy[language],t=(k:Parameters<typeof scoutingAdventureText>[1])=>scoutingAdventureText(language,k);
 const [selectedId,setSelectedId]=useState<string>();
 const expired=nowMs>=board.expiresAt,minutes=Math.max(0,Math.ceil((board.expiresAt-nowMs)/60000));
 const remaining=minutes>=60?Math.floor(minutes/60)+'h '+minutes%60+'m':minutes+'m';
 const availableKey=available.join('|');
 const readiness=useMemo(()=>new Map(board.offers.map(o=>[o.offerId,recommendAdventureTeam(o.template.id,false,availableKey.split('|').filter(Boolean),owned,snapshot.camp.level,rotatingExpeditionDefinition(o.template)).length>0])),[board.offers,availableKey,owned,snapshot.camp.level]);
 const equipped=state.character?.equippedCombatCompanionId;
 const releasable=!!equipped&&!!onReleaseCompanion&&board.offers.some(o=>!o.startedAssignmentId&&o.routeAvailableForCharacter&&!readiness.get(o.offerId)&&recommendAdventureTeam(o.template.id,false,[...available,equipped],owned,snapshot.camp.level,rotatingExpeditionDefinition(o.template)).length>0);
 const selected=expired?undefined:board.offers.find(o=>o.offerId===selectedId&&!o.startedAssignmentId&&o.routeAvailableForCharacter);
 if(selected)return <View style={s.root}>
  <Pressable accessibilityRole="button" disabled={busy} onPress={()=>setSelectedId(undefined)} style={s.back}><Text style={{color:C.info,fontWeight:'700'}}>‹ {t('back')}</Text></Pressable>
  <ScoutingCampActionsReview key={selected.offerId} offer={selected} nowMs={nowMs} state={state} snapshot={snapshot} available={available} trainingBusy={trainingBusy} busy={busy} onSend={onSend} onReleaseCompanion={onReleaseCompanion}/>
 </View>;
 const unstarted=board.offers.filter(o=>!o.startedAssignmentId).length;
 return <View style={s.root}>
  <View style={[s.header,{backgroundColor:C.panel,borderColor:C.line}]}>
   <View style={{flex:1,minWidth:0,gap:3}}>
    <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{labels.title} · {unstarted}/6</Text>
    <Text accessibilityLiveRegion={expired?'polite':'none'} style={[s.meta,{color:expired?C.warning:C.info}]}>{expired?labels.refreshing:labels.refreshIn+' '+remaining}</Text>
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel={SCOUT_ACTION_COPY[language].refresh} disabled={busy} onPress={onRefresh} style={s.refresh}><LineworkIcon name="calendar" size={20} tint={C.info}/><Text style={{color:C.info,fontSize:18}}>↻</Text></Pressable>
  </View>
  {!board.offers.length?<Text style={[s.meta,{color:C.muted}]}>{t('noAdventures')}</Text>:null}
  {board.offers.map(o=>{
   const m=o.template,route=SCOUT_ROUTES.find(r=>r.legacyId===m.routeId),ready=readiness.get(o.offerId)===true;
   const locked=expired||busy||!!o.startedAssignmentId||!o.routeAvailableForCharacter||!ready;
   // Five difficulties, five tints: elite and legendary shared one before, which
   // left the two longest, most expensive routes looking alike on the board.
   const tint=m.difficulty==='easy'?C.good:m.difficulty==='normal'?C.info:m.difficulty==='advanced'?C.special:m.difficulty==='elite'?C.warning:C.bad;
   const reason=o.startedAssignmentId?labels.started:!o.routeAvailableForCharacter?labels.mapFirst:!ready?t('noTeam'):undefined;
   return <Pressable key={o.offerId} accessibilityRole="button" accessibilityState={{disabled:locked}} disabled={locked} onPress={()=>setSelectedId(o.offerId)} style={[s.card,{borderColor:C.line,backgroundColor:C.panel,opacity:locked?.65:1}]}>
    {route?<View style={[s.art,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={route.zoneId}/></View>:null}
    <View style={{flex:1,minWidth:0,gap:3}}>
     {/* Difficulty reads as a tinted pill beside the name rather than a third
       * text line, so the card is a title row, a meta line, a reward row and a
       * footer instead of five stacked sentences. */}
     <View style={s.nameRow}>
      <Text style={[s.title,{color:C.text,flexShrink:1}]}>{m.name}</Text>
      <Text style={[s.pill,{color:tint,borderColor:tint}]}>{labels[m.difficulty]}</Text>
     </View>
     <Text style={[s.meta,{color:C.muted}]}>{m.region} · {adventureDurationLabel(m.minutes*60000)}</Text>
     <View style={s.icons}>
      <ResourceIcon resourceId="gold" size={16}/><Text style={[s.meta,{color:C.accent}]}>{m.rewards.gold.toLocaleString(language)}</Text>
      <ResourceIcon resourceId="essence" size={16}/><Text style={[s.meta,{color:C.accent}]}>{m.rewards.essence}</Text>
      {Object.entries(m.rewards.materials).map(([id,q])=><View key={id} style={s.inline}><ResourceIcon resourceId={id} size={16}/><Text style={[s.meta,{color:C.muted}]}>×{q}</Text></View>)}
      {/* The rare chance used to be its own sentence; the icon carries it into
        * the reward row, and the label keeps it spoken for screen readers. */}
      <View style={s.inline}><LineworkIcon name="rewards" size={16} tint={C.special}/><Text accessibilityLabel={t('rareFinds')+' '+(o.rareDiscoveryBps/100).toLocaleString(language,{maximumFractionDigits:2})+'%'} style={[s.meta,{color:C.special}]}>{(o.rareDiscoveryBps/100).toLocaleString(language,{maximumFractionDigits:2})}%</Text></View>
     </View>
     <View style={[s.footer,{borderTopColor:C.line}]}>
      <View style={[s.inline,{flex:1,minWidth:0}]}>
       <LineworkIcon name="companions" size={15} tint={C.muted}/>
       <Text style={[s.meta,{color:C.muted,flexShrink:1}]}>{m.minimumCompanions===m.maximumCompanions?m.minimumCompanions:m.minimumCompanions+'–'+m.maximumCompanions} {t('teamSize').toLocaleLowerCase(language)} · Lv. {m.minimumCompanionLevel}+</Text>
      </View>
      {reason?<Text style={[s.meta,{color:o.startedAssignmentId?C.good:C.warning,fontWeight:'700',flexShrink:1}]}>{reason}</Text>:null}
      {!locked?<Text style={{color:C.info,fontSize:20}}>›</Text>:null}
     </View>
    </View>
   </Pressable>;
  })}
  {releasable?<Pressable accessibilityRole="button" disabled={busy||expired} onPress={onReleaseCompanion} style={s.back}><Text style={{color:C.info,fontWeight:'700'}}>{t('release')}</Text></Pressable>:null}
  {trainingBusy?<Text style={[s.meta,{color:C.warning}]}>{t('xpBusy')}</Text>:null}
 </View>;
}
const s=StyleSheet.create({root:{gap:8},header:{flexDirection:'row',alignItems:'center',gap:6,padding:10,borderWidth:1,borderRadius:10},title:{fontSize:14,fontWeight:'800'},meta:{fontSize:12,lineHeight:17},refresh:{minHeight:44,minWidth:44,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3},back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},card:{flexDirection:'row',alignItems:'flex-start',gap:8,padding:9,borderWidth:1,borderRadius:9},nameRow:{flexDirection:'row',alignItems:'flex-start',justifyContent:'space-between',gap:8},pill:{fontSize:10,lineHeight:14,fontWeight:'700',letterSpacing:0.6,textTransform:'uppercase',borderWidth:1,borderRadius:999,paddingHorizontal:6,paddingVertical:1,overflow:'hidden'},footer:{flexDirection:'row',alignItems:'center',gap:6,borderTopWidth:1,paddingTop:5,marginTop:2},art:{width:58,height:48,borderRadius:6,overflow:'hidden'},icons:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:4},inline:{flexDirection:'row',alignItems:'center',gap:2}});
