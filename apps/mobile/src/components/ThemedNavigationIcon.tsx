import type {QuickNavDestination} from '../core/quick-navigation';
import type {UiIconName} from '../theme/ui-icons';
import {LineworkIcon,LineworkNavigationIcon} from './LineworkIcon';

export function ThemedIcon({name,size=24,muted=false,tint}:{name:UiIconName;size?:number;muted?:boolean;tint?:string}){
 return <LineworkIcon name={name} size={size} muted={muted} tint={tint}/>;
}

export function ThemedNavigationIcon({destination,size=32,muted=false,tint}:{destination:QuickNavDestination;size?:number;muted?:boolean;tint?:string}){
 return <LineworkNavigationIcon destination={destination} size={size} muted={muted} tint={tint}/>;
}
