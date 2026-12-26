/**
 * Developer-only: World Bosses, Party Events and the Player Market as testers get them, on sample data.
 * They open from the Account screen of a development build. Nothing here reaches a server or changes a save.
 */
import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {TRAINING_GROUNDS_PREVIEW_ENABLED,type FeatureHubPreviewRoute} from '../core/feature-hub-routes';
import {TrainingGroundsScreen} from '../screens/TrainingGroundsScreen';
import type {GameState} from '../core/types';
import type {MarketMaterial} from '../online/market';
import {ScreenHeadingV2} from '../components/GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {MarketHubScreen} from '../screens/MarketHubScreen';
import {WorldBossScreen} from '../screens/WorldBossScreen';
import PartyEventLiveReview from './PartyEventLiveReview';
import {sampleApi} from './WorldBossScreenReview';
import marketFixture from './market-review-fixture.json';

const TITLES:Record<Exclude<FeatureHubPreviewRoute,'TrainingGroundsPreview'>,string>={WorldBossPreview:'World Bosses',PartyEventPreview:'Party Events',PlayerMarketPreview:'Player Market'};
const ids=marketFixture.status.tradableItemIds;
const lowest=(itemId:string)=>4+ids.indexOf(itemId)*3;

/** A small order book: three sellers, two waiting buy orders. */
export function sampleMaterial(itemId:string):MarketMaterial{
 const low=lowest(itemId);
 return {itemId,approved:true,minUnitPrice:Math.max(1,Math.floor(low/2)),maxUnitPrice:low*5,tick:1,minimumLot:1,feeBasisPoints:800,
  units:1180,listings:3,bestUnitGold:low,highUnitGold:low+5,averageUnitGold:low+1,mineUnits:0,mineListings:0,
  offers:[{units:180,unitGold:low,mine:false,seller:'Mirelle'},{units:400,unitGold:low+2,mine:false,seller:'Tobren'},{units:600,unitGold:low+5,mine:false,seller:'Aldric'}],
  orders:[{units:250,unitGold:Math.max(1,low-1),mine:false},{units:900,unitGold:Math.max(1,low-2),mine:false}]};
}
export const sampleMarket={
 ...marketFixture,
 status:{...marketFixture.status,ordersEnabled:true,maxOpenOrders:10,openOrders:0,test:true},
 // Every third material has nobody selling it, so that row is shown as well.
 depth:{entries:ids.filter((_,index)=>index%3!==2).map(itemId=>({itemId,units:1180,listings:3,bestUnitGold:lowest(itemId),highUnitGold:lowest(itemId)+5,mineUnits:0,mineListings:0})),
  total:ids.length,offset:0,limit:100,hasMore:false},
 material:sampleMaterial,
};

export default function ModePreview({route,state,reduceMotion,onClose}:{route:FeatureHubPreviewRoute;state:GameState;reduceMotion:boolean;onClose:()=>void}){
 const C=useGameTheme(),api=useMemo(sampleApi,[]);
 if(route==='TrainingGroundsPreview')return TRAINING_GROUNDS_PREVIEW_ENABLED?<TrainingGroundsScreen key={state.character?.id} state={state} onClose={onClose}/>:null;
 return <View style={s.fill}>
  <View style={s.head}>
   <ScreenHeadingV2 domain="social" title={TITLES[route]} onBack={onClose} backLabel="Account"/>
   <Text style={[typography.caption,{color:C.warning}]}>Development preview with sample data. Buttons change nothing in your account.</Text>
  </View>
  <View style={s.fill}>
   {route==='WorldBossPreview'?<WorldBossScreen api={api} onClose={onClose} onSaveChanged={()=>{}} reduceMotion={reduceMotion}/>
    :route==='PartyEventPreview'?<PartyEventLiveReview/>
    :<MarketHubScreen state={state} online onRefresh={async()=>{}} preview={sampleMarket as never}/>}
  </View>
 </View>;
}
const s=StyleSheet.create({fill:{flex:1},head:{paddingHorizontal:spacing.lg,paddingTop:spacing.md,gap:spacing.xs}});
