import {useGameTheme} from '../theme/ThemeContext';
import {ThemedNavigationIcon} from './ThemedNavigationIcon';
export type PrimaryNavigationDestination='Home'|'Skills'|'Character'|'World'|'Inventory'|'Account'|'More';
export function PrimaryNavigationIcon({destination,active,size=32,tint}:{destination:PrimaryNavigationDestination;active:boolean;size?:number;tint?:string}){
  const C=useGameTheme();
  return <ThemedNavigationIcon destination={destination} size={size} muted={!active} tint={tint??C.selectionLine}/>;
}
