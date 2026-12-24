import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
import type {ReactNode} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GEAR_RARITIES} from '../core/item-rarity';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';

/** Presentation only: callers supply exact-copy or catalogue facts. Never infer rarity or rolls from an item ID. */
export function ItemIdentityV2({name,rarity,quality,tier,details=[],artwork,large=false,warning,detailDomain,children}:{name:string;rarity?:string|null;quality?:number|null;tier?:number|string|null;details?:readonly string[];artwork?:ReactNode;large?:boolean;warning?:string;detailDomain?:GameplayDomainV2;children?:ReactNode}){
 const language=useGameLanguage();
 const C=useGameTheme();
 const meta=GEAR_RARITIES.find(r=>r.id===rarity?.trim().toLowerCase());
 const color=meta?(C.dark?meta.color:meta.lightTextColor):C.text;
 const tierText=typeof tier==='number'&&Number.isFinite(tier)?'T'+tier:typeof tier==='string'?tier.trim():'';
 const qualityText=typeof quality==='number'&&Number.isFinite(quality)&&quality>=0&&quality<=100?'Q'+quality:'';
 const summary=[tierText,contentText(language,meta?.label),qualityText,...details].filter(Boolean).join(' · ');
 return <View style={s.row}>{artwork?<View accessible={false} importantForAccessibility="no-hide-descendants" style={s.art}>{artwork}</View>:null}<View style={s.copy}><Text style={[large?typography.title:typography.bodyStrong,{color}]}>{name}</Text>{summary?<Text style={[typography.caption,{color:detailDomain?gameplayAccentV2(C,detailDomain):C.muted,fontVariant:['tabular-nums']}]}>{summary}</Text>:null}{warning?<Text style={[typography.caption,{color:C.warning}]}>{warning}</Text>:null}{children}</View></View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minWidth:0,flexGrow:1,flexShrink:1,flexBasis:'auto'},art:{flexShrink:0},copy:{flex:1,minWidth:0,gap:spacing.xs}});
