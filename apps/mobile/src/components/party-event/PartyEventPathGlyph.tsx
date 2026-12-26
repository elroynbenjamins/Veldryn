import {Image,Text} from 'react-native';
import {partyEventPathGlyphArt} from '../../theme/party-event-art';
export function PartyEventPathGlyph({kind,fallback,color,size=22}:{kind:string;fallback:string;color:string;size?:number}){
 const source=partyEventPathGlyphArt(kind);
 return source?<Image accessible={false} source={source} resizeMode="contain" style={{width:size,height:size,tintColor:color,flexShrink:0}}/>:
  <Text accessible={false} style={{color,fontSize:size,lineHeight:size+3,fontWeight:'800'}}>{fallback}</Text>;
}
