/** Explicit development entry: the expedition board, its team screen and the update notice with synthetic state. */
import {useMemo,useState} from 'react';
import {ScrollView,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {expeditionRequirementsForRoster} from '../../../../backend/src/server/exploration/rotating-expedition-definition';
import {ROTATING_EXPEDITION_TEMPLATES} from '../../../../backend/src/server/exploration/rotating-expedition-catalogue-review';
import type {ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
import {RotatingExpeditionBoardReview} from '../components/RotatingExpeditionBoardReview';
import {RolloutSettlementNotice} from '../components/RolloutSettlementNotice';
import {CompanionExpeditionsV50Panel} from '../components/CompanionExpeditionsV50Panel';
import {createCharacter,newGame} from '../core/game';
import {companionOwned} from '../core/companion-runtime';
import {unlockCombatCompanion} from '../core/combat-companions';
import {executeGameCommand} from '../core/game-commands';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {isSupportedLanguage} from '../i18n/languages';
import {GameThemeProvider,useGameTheme} from '../theme/ThemeContext';
const now=Date.now(),query=()=>typeof window==='undefined'?new URLSearchParams():new URLSearchParams(window.location.search);
function fixture(ids:string[]){
 let state=createCharacter(newGame(now),'IRONWARDEN','Expedition Review','female');
 for(const id of ids)state=unlockCombatCompanion(state,id,now);
 state.character!.gold=50000;state.inventory.stacks=[{itemId:'TRAVEL_RATION',quantity:400}];
 state.account.combatCompanionProgress=Object.fromEntries(Object.entries(state.account.combatCompanionProgress??{}).map(([id,p])=>[id,{...p,level:35,bondLevel:6}]));
 state.account.companionSanctuary={...state.account.companionSanctuary!,expeditionPensLevel:3};
 return state;
}
export default function ExpeditionBoardReview(){
 const lang=query().get('lang');
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={isSupportedLanguage(lang)?lang:'en'}><Content/></GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
function Content(){
 const C=useGameTheme(),[state,setState]=useState(()=>fixture(['UNIT_001','UNIT_002','UNIT_003','UNIT_004','UNIT_005','UNIT_006','UNIT_007','UNIT_008','UNIT_013'])),owned=companionOwned(state),[sent,setSent]=useState('');
 const board=useMemo(()=>{const picks=['easy','normal','advanced','elite','legendary'].flatMap(d=>ROTATING_EXPEDITION_TEMPLATES.filter(t=>t.difficulty===d).slice(0,d==='advanced'?2:1));return {rotation:1,expiresAt:now+5*3600_000,offers:picks.map(t=>({offerId:'review:'+t.id,template:{...t,requirements:expeditionRequirementsForRoster(t,owned)},rareDiscoveryBps:100,routeAvailableForCharacter:true}))};},[]);
 const snapshot={account:{accountId:'review',xp:0,level:60,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId:state.character!.id,retainedRegionIds:[],retainedAreaIds:[],discoveredRouteIds:board.offers.map(o=>o.template.routeId),retainedPrerequisiteRouteIds:[]},assignments:[],camp:{level:3,capacity:3,active:0},legacyReports:0,expeditionBoard:board,eliteDiscoveries:[],landmarks:[]} as unknown as ScoutingSnapshotProjection;
 return <View style={{flex:1,backgroundColor:C.bg}}><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:10,gap:10}}>
  {query().get('screen')==='sanctuary'?<CompanionExpeditionsV50Panel state={state} now={now} onCommand={async command=>setState(s=>executeGameCommand(s,command,Date.now()).state)}/>:<>
   <RolloutSettlementNotice accountId="review" notice={{count:3,gold:4210,essence:38,explorationXp:120,materials:[{itemId:'COPPER_ORE',quantity:62},{itemId:'IRONWOOD_FANG',quantity:6},{itemId:'GREENWOOD_LOG',quantity:48}]}}/>
   <RotatingExpeditionBoardReview board={board} snapshot={snapshot} state={state} owned={owned} available={Object.keys(owned).filter(id=>id!=='UNIT_003')} nowMs={now} busy={false} trainingBusy={false} onSend={command=>setSent(JSON.stringify(command))} onRefresh={()=>undefined}/>
   <Text style={{color:C.muted}}>{sent}</Text></>}
 </ScrollView></View>;
}
