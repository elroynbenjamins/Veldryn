import {View} from 'react-native';

export type FooterGlyph='inventory'|'bank'|'gear'|'sell'|'salvage';
type GlyphLine=[number,number,number,number];
// Small native line glyphs: no font, emoji, or extra native dependency needed.
const footerGlyphLines:Record<FooterGlyph,GlyphLine[]>={
 inventory:[[5,8,8,5],[8,5,16,5],[16,5,19,8],[19,8,19,20],[19,20,5,20],[5,20,5,8],[9,5,9,2],[9,2,15,2],[15,2,15,5],[8,12,16,12],[16,12,16,16],[16,16,8,16],[8,16,8,12]],
 bank:[[2,9,12,3],[12,3,22,9],[2,9,22,9],[5,11,5,19],[12,11,12,19],[19,11,19,19],[3,21,21,21]],
 gear:[[4,5,12,2],[12,2,20,5],[20,5,20,13],[20,13,16,19],[16,19,12,22],[12,22,8,19],[8,19,4,13],[4,13,4,5],[8,11,11,14],[11,14,16,9]],
 sell:[[3,5,6,2],[6,2,12,2],[12,2,15,5],[15,5,15,10],[15,10,12,13],[12,13,6,13],[6,13,3,10],[3,10,3,5],[9,5,9,10],[17,9,20,11],[20,11,22,14],[22,14,22,18],[22,18,19,21],[19,21,13,21],[13,21,10,18],[10,18,10,16],[16,14,16,18]],
 salvage:[[4,20,13,11],[7,22,16,13],[4,20,7,22],[9,7,14,2],[14,2,22,10],[22,10,17,15],[17,15,9,7]]
};
export function EquipmentActionGlyph({name,color}:{name:FooterGlyph;color:string}){
 return <View style={{width:24,height:24}}>{footerGlyphLines[name].map(([x1,y1,x2,y2],i)=>{const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);return <View key={i} style={{position:'absolute',width:length,height:1.8,borderRadius:1,backgroundColor:color,left:(x1+x2-length)/2,top:(y1+y2-1.8)/2,transform:[{rotate:`${Math.atan2(dy,dx)*180/Math.PI}deg`}]}}/>})}</View>;
}

