import {ThemedNavigationIcon} from './ThemedNavigationIcon';
export type PrimaryNavigationDestination='Home'|'Skills'|'Character'|'World'|'Inventory'|'Account'|'More';
export function PrimaryNavigationIcon({destination,active,size=32}:{destination:PrimaryNavigationDestination;active:boolean;size?:number}){
  return <ThemedNavigationIcon destination={destination} size={size} muted={!active}/>;
}
