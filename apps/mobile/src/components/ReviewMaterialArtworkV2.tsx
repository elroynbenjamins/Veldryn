import {memo} from 'react';
import {Image} from 'react-native';
import {ItemArtwork} from './ItemArtwork';
import {eq2MaterialReviewArtworkById} from '../theme/eq2-material-review-art.generated';

/** Private 2.0 artwork only. Exact canonical identity; no guessed aliases or gameplay authority. */
export const ReviewMaterialArtworkV2=memo(function ReviewMaterialArtworkV2({itemId,size=40}:{itemId:string;size?:number}){
 const source=Object.prototype.hasOwnProperty.call(eq2MaterialReviewArtworkById,itemId)?eq2MaterialReviewArtworkById[itemId]:undefined;
 return source?<Image source={source} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>:<ItemArtwork itemId={itemId} size={size}/>;
});
