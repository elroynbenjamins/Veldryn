import {memo} from 'react';
import {ItemArtwork} from './ItemArtwork';

/** Thin wrapper kept for call-site compatibility; all 2.0 artwork now resolves through eq2IconById / ingredientIcons. */
export const ReviewMaterialArtworkV2=memo(function ReviewMaterialArtworkV2({itemId,size=40}:{itemId:string;size?:number}){
 return <ItemArtwork itemId={itemId} size={size}/>;
});
