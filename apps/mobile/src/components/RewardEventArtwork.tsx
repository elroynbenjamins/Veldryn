import {Image,Text} from 'react-native';
import {liveEventDef} from '../content/live-events';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {useGameTheme} from '../theme/ThemeContext';
import {NavigationLinework} from './NavigationLinework';

/** Live-event currency icon for reward receipts, with a neutral glyph when the event has no art. */
export function EventCurrencyArtwork({eventId,size=28}:{eventId:string;size?:number}){
 const C=useGameTheme();
 const definition=liveEventDef(eventId),source=definition?liveEventVisuals(definition.visualKey).commonCurrencyIcon:undefined;
 return source?<Image source={source} resizeMode="contain" style={{width:size,height:size}}/>:<Text style={{width:size,textAlign:'center',color:C.info}}>✦</Text>;
}

/** Dedicated artwork for a rare live-event discovery. */
export function EventDiscoveryArtwork({eventId,discoveryId,size=34}:{eventId:string;discoveryId:string;size?:number}){
 const C=useGameTheme();
 const definition=liveEventDef(eventId),source=definition?liveEventVisuals(definition.visualKey).discoveryArt[discoveryId]:undefined;
 return source?<Image source={source} resizeMode="contain" style={{width:size,height:size}}/>:<NavigationLinework name="rewardGem" size={size} color={C.special}/>;
}
