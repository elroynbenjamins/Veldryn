import {useState,type ReactNode} from 'react';
import {View,useWindowDimensions,type Animated,type ImageSourcePropType} from 'react-native';
import {useCosmeticMotionPolicy,useLoopProgress} from '../anim/motion';
import {NEXT_PREMIUM_SETS,NEXT_PREMIUM_STAGE,nextPremiumStageSupported} from '../../core/next-premium-set-review';
import {NextPremiumShowcaseReview,NextPremiumStandardBorderEffects} from './NextPremiumShowcaseReview';
/** Callers pass only a collection id that already passed the verified-ownership selectors. */
export {LuxeSignatureSceneEffect,LuxeEffectThumbnail} from './NextPremiumShowcaseReview';
type Props={alternatePetSource?:ImageSourcePropType;petAccessibilityLabel?:string;portrait:ReactNode;identity:ReactNode;badges?:ReactNode;guild?:ReactNode;fallback:ReactNode;fullSet?:boolean;active?:boolean;reduceMotion?:boolean;collectionId:string;combatPower?:number;
 /** Review tooling only: an externally driven 0..1 scene clock. Never set by profile routes. */
 reviewClock?:Animated.Value};
export function VerifiedCandidateShowcase({collectionId,reviewClock,...props}:Props){
 if(NEXT_PREMIUM_SETS.some(set=>set.id===collectionId))return <VerifiedNextPremiumShowcase collectionId={collectionId} reviewClock={reviewClock} {...props}/>;
 return <>{props.fallback}</>;
}
/** Only reachable through the existing verified collection/pair selector. Keep
 * unsupported sizes static and do not infer a badge or full-set from artwork. */
function VerifiedNextPremiumShowcase({collectionId,alternatePetSource,portrait,identity,combatPower,badges,guild,fallback,fullSet=false,active=false,reduceMotion=false,reviewClock}:Props){
 const [width,setWidth]=useState(0),{fontScale}=useWindowDimensions();
 const set=NEXT_PREMIUM_SETS.find(row=>row.id===collectionId);
 const supported=!!set&&nextPremiumStageSupported(width,fontScale);
 const {running}=useCosmeticMotionPolicy(active&&supported,reduceMotion);
 const clock=useLoopProgress(NEXT_PREMIUM_STAGE.loopMs,running);
 return <View style={{width:'100%',maxWidth:NEXT_PREMIUM_STAGE.maxWidth,alignSelf:'center'}} onLayout={e=>{const next=e.nativeEvent.layout.width;setWidth(old=>Math.abs(old-next)<.5?old:next);}}>
  {supported&&set?<NextPremiumShowcaseReview setId={set.id} width={width} fontScale={fontScale} clock={reviewClock??clock} running={reviewClock?active&&supported&&!reduceMotion:running} alternatePetArt={alternatePetSource} fullSet={fullSet} portrait={portrait} identity={identity} combatPower={combatPower} badges={badges} guild={guild} fallback={fallback}/>:fallback}
 </View>;
}
export function VerifiedCandidateBorderEffects({id,active,reduceMotion}:{id:string;active:boolean;reduceMotion?:boolean}){
 const set=NEXT_PREMIUM_SETS.find(s=>s.border===id);
 return set?<NextPremiumStandardBorderEffects set={set} active={active} reduceMotion={reduceMotion}/>:null;
}
