import type {GameState} from '../core/types';
import {FeaturePending} from '../components/FeaturePending';
export interface PlayerMarketScreenProps{state:GameState;onClose:()=>void;onSaveChanged:()=>void;reduceMotion?:boolean}
export function PlayerMarketScreen(_props:PlayerMarketScreenProps){return <FeaturePending/>;}
