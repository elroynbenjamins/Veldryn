/** Personal frames are authored at 16:9. Keep corner/medallion proportions
 * in square and rectangular cards; scale only the unadorned connecting rails.
 * `minCorner` is the corner's target pixel size. Callers that pass nothing get it from
 * the card: the same frame has to read on a 44px collection chip, a 104px wardrobe tile,
 * the 168px customize stage and a 270px showcase card, so the ornament tracks the card's
 * short side rather than a constant that is heavy on small cards and thin on large ones. */
export function profileFrameCorner(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return 0;
 return Math.max(11,Math.min(72,Math.round(Math.min(width,height)*.26)));
}
export function profileFrameSegments(width:number,height:number,sourceAspect=16/9,minCorner?:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||!Number.isFinite(sourceAspect)||sourceAspect<=0)return [];
 const corner=minCorner===undefined?profileFrameCorner(width,height):minCorner;
 if(!Number.isFinite(corner)||corner<=0)return [];
 const sx=[0,.20,.34,.66,.80,1],sy=[0,.34,.42,.58,.66,1];
 const scale=Math.min(corner/(.20*sourceAspect),corner/.34,width*.25/(.20*sourceAspect),height*.25/.34);
 const cx=.20*sourceAspect*scale,cy=.34*scale,mx=.32*sourceAspect*scale,my=.16*scale;
 const xs=[0,cx,(width-mx)/2,(width+mx)/2,width-cx,width],ys=[0,cy,(height-my)/2,(height+my)/2,height-cy,height];
 const segments=[];
 for(let row=0;row<5;row++)for(let col=0;col<5;col++){
  if(row!==0&&row!==4&&col!==0&&col!==4)continue;
  const w=xs[col+1]-xs[col],h=ys[row+1]-ys[row],imageWidth=w/(sx[col+1]-sx[col]),imageHeight=h/(sy[row+1]-sy[row]);
  segments.push({key:`${row}:${col}`,x:xs[col],y:ys[row],width:w,height:h,imageWidth,imageHeight,imageLeft:-sx[col]*imageWidth,imageTop:-sy[row]*imageHeight});
 }
 return segments;
}

/** Provisional source-space top-rail calibration for the reported Gloamward
 * background bleed. Other artwork stays unchanged until its aperture is audited.
 * Keep this separate from content layout: only the backdrop is clipped.
 * 10% of source height is a conservative screenshot-derived safe edge, not
 * a claim that all legacy assets have the same aperture. */
export function profileBackdropTopInset(borderId:string|undefined,width:number,height:number,sourceAspect=16/9,existingInset=8){
 if(borderId!=='frame_gloamward')return 0;
 const rail=profileFrameSegments(width,height,sourceAspect).find(segment=>segment.key==='0:2');
 if(!rail)return 0;
 return Math.max(0,Math.min(height/4,Math.ceil(rail.imageHeight*.10)-existingInset));
}

/** Shared full-profile design contract, in outer card logical pixels (dp).
 * No cosmetic ID is allowed to alter these anchors. Compact authoring previews
 * scale the permitted ornament envelope down, never up. Top and bottom corners
 * reserve the same ornament envelope so inward crystal tips are not cut off. */
export const PROFILE_SCENE_SAFE_LAYOUT={sideAnchor:46,bottomAnchor:28,stageBottomAnchor:31,petSize:58,contentGap:8,sideRail:18,horizontalRail:24,topCorner:40,bottomCorner:40,referenceWidth:300,referenceHeight:205} as const;
/** Every frame, including the slim refined Aurora Bellframe, shares the standard corner geometry. */
export function profileSceneFrameCorner(width:number,height:number,_borderId?:string|null,requestedCorner?:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return 0;
 return requestedCorner??profileFrameCorner(width,height);
}
export function profileSceneContentAnchors(surfaceInset:number,compactStage=false){
 const l=PROFILE_SCENE_SAFE_LAYOUT;
 return {side:l.sideAnchor-surfaceInset,bottom:(compactStage?l.stageBottomAnchor:l.bottomAnchor)-surfaceInset,
  petSize:l.petSize,guildRightWithPet:l.sideAnchor+l.petSize+l.contentGap-surfaceInset};
}
type FrameRect={x:number;y:number;width:number;height:number};
export function profileSceneBorderZones(width:number,height:number):FrameRect[]{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return [];
 const l=PROFILE_SCENE_SAFE_LAYOUT,scale=Math.min(1,width/l.referenceWidth,height/l.referenceHeight);
 const x=l.sideRail*scale,y=l.horizontalRail*scale,t=l.topCorner*scale,b=l.bottomCorner*scale;
 const zones:FrameRect[]=[
  {x:0,y:0,width,height:y},{x:0,y:height-y,width,height:y},
  {x:0,y:y,width:x,height:height-2*y},{x:width-x,y:y,width:x,height:height-2*y},
  {x:x,y:y,width:t-x,height:t-y},{x:width-t,y:y,width:t-x,height:t-y},
  {x:x,y:height-b,width:b-x,height:b-y},{x:width-b,y:height-b,width:b-x,height:b-y},
 ];
 return zones.filter(r=>r.width>0&&r.height>0);
}
/** Clip existing segmented artwork into a non-overlapping perimeter stencil,
 * without rescaling any image pixels. Reuse the same stencil for animated
 * border ornaments; no static or moving art may escape this envelope. */
export function profileSceneFrameSegments(width:number,height:number,sourceAspect=16/9,minCorner?:number){
 const zones=profileSceneBorderZones(width,height);
 return profileFrameSegments(width,height,sourceAspect,minCorner).flatMap(p=>zones.flatMap((z,i)=>{
  const x=Math.max(p.x,z.x),y=Math.max(p.y,z.y),right=Math.min(p.x+p.width,z.x+z.width),bottom=Math.min(p.y+p.height,z.y+z.height);
  if(right<=x||bottom<=y)return [];
  return [{...p,key:p.key+':'+i,x,y,width:right-x,height:bottom-y,imageLeft:p.imageLeft-(x-p.x),imageTop:p.imageTop-(y-p.y)}];
 }));
}

/** Keep the whole procedural glow inside the same perimeter stencil as the border.
 * Project its authored center to the nearest zone that can contain its full diameter. */
export function profileSceneGlowBounds(width:number,height:number,x:number,y:number,diameter:number){
 if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(diameter)||diameter<=0)return null;
 const zones=profileSceneBorderZones(width,height);
 if(!zones.length)return null;
 const d=Math.min(diameter,Math.max(...zones.map(z=>Math.min(z.width,z.height))));
 const cx=x*width,cy=y*height;
 let best:FrameRect|null=null,bestDistance=Infinity;
 for(const z of zones){
  if(z.width<d||z.height<d)continue;
  const left=Math.max(z.x,Math.min(z.x+z.width-d,cx-d/2));
  const top=Math.max(z.y,Math.min(z.y+z.height-d,cy-d/2));
  const distance=(left+d/2-cx)**2+(top+d/2-cy)**2;
  if(distance<bestDistance){best={x:left,y:top,width:d,height:d};bestDistance=distance;}
 }
 return best;
}

/** Map authored 16:9 artwork coordinates through the same segmented transform
 * as the actual frame, then enforce the shared safe perimeter envelope. */
export function profileSceneArtworkGlowBounds(width:number,height:number,x:number,y:number,diameter:number,sourceAspect=16/9,borderId?:string|null){
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)return null;
 const pieces=profileStandardFramePieces(width,height,sourceAspect,borderId);
 if(pieces){
  // A frame drawn at its painted proportions keeps every ornament where it was painted.
  if(!Number.isFinite(diameter)||diameter<=0)return null;
  const d=Math.min(diameter,width,height);
  for(const p of pieces){
   const dx=x*p.imageWidth+p.imageLeft,dy=y*p.imageHeight+p.imageTop;
   if(dx>=-1e-6&&dy>=-1e-6&&dx<=p.width+1e-6&&dy<=p.height+1e-6)return {x:Math.max(0,Math.min(width-d,p.x+dx-d/2)),y:Math.max(0,Math.min(height-d,p.y+dy-d/2)),width:d,height:d};
  }
  return null;
 }
 const segments=profileFrameSegments(width,height,sourceAspect);
 for(const p of segments){
  const dx=x*p.imageWidth+p.imageLeft,dy=y*p.imageHeight+p.imageTop;
  if(dx>=-1e-6&&dy>=-1e-6&&dx<=p.width+1e-6&&dy<=p.height+1e-6){
   return profileSceneGlowBounds(width,height,(p.x+dx)/width,(p.y+dy)/height,diameter);
  }
 }
 // The artwork point is in its transparent interior, not on a frame segment.
 return null;
}

/** Ornate premium art is exported as a complete transparent landscape frame.
 * At its intended aspect, draw it in one pass instead of cutting crystal tips
 * with the generic perimeter stencil. Small chips and non-landscape frames
 * keep the established protected-content renderer. */
const ornatePremiumFrameIds=new Set([
 'premium:celestial-sovereign:crown-of-cosmos','premium:draconic-dominion:throne-of-embers',
 'premium:abyssal-majesty:crown-of-the-depths','premium:paradox-eternal:fractured-eternity',
 'ascendant-celestial-crown-of-the-cosmos','ascendant-draconic-throne-of-embers',
 'ascendant-abyssal-crown-of-the-depths','ascendant-paradox-fractured-eternity',
 'ascendant-sakura-blossom-crown','ascendant-stormforged-steel-crown',
]);
export function isOrnatePremiumFrame(borderId?:string|null){return !!borderId&&ornatePremiumFrameIds.has(borderId);}
export function profileSceneUsesWholeFrame(width:number,height:number,aspect:number,borderId?:string|null){
 if(!Number.isFinite(width)||!Number.isFinite(height)||!Number.isFinite(aspect)||width<=0||height<160||aspect<=0||!isOrnatePremiumFrame(borderId))return false;
 const ratio=width/height/aspect;
 return ratio>=.85&&ratio<=1.15;
}

/** The eight standard animated frames are painted as complete 16:9 borders with thin rails.
 * The generic renderer shrank their ornaments and stretched their rails about three times,
 * which read as a squashed frame. On a landscape scene they are drawn at their painted
 * proportions instead: one uniform scale, and only two plain stretches of rail on the long
 * mismatch take up whatever the card differs from 16:9. Corners and the centre ornaments
 * are never stretched. Small chips keep the generic renderer. */
const standardWholeFrameIds=new Set([
 'cosmetic:frostbound:chime-frame','cosmetic:tideborne:pearlframe','cosmetic:briarbound:verdant-frame','cosmetic:amberglass:loop-frame',
 'cosmetic:crimson-oath:oathguard','cosmetic:nightreaver:frame','cosmetic:amethyst-sanctum:frame','cosmetic:sunforged-crown:frame',
]);
export function isStandardWholeFrame(borderId?:string|null){return !!borderId&&standardWholeFrameIds.has(borderId);}
/** Source bands: corner, plain rail, centre ornament, plain rail, corner. */
const STANDARD_FRAME_BANDS=[0,.22,.44,.56,.78,1] as const;
export type ProfileFramePiece={key:string;x:number;y:number;width:number;height:number;imageWidth:number;imageHeight:number;imageLeft:number;imageTop:number};
export function profileStandardFramePieces(width:number,height:number,sourceAspect=16/9,borderId?:string|null):ProfileFramePiece[]|null{
 if(!isStandardWholeFrame(borderId)||!Number.isFinite(width)||!Number.isFinite(height)||!Number.isFinite(sourceAspect)||width<=0||height<160||sourceAspect<=0)return null;
 const ratio=width/height/sourceAspect;
 if(ratio<.6||ratio>1.4)return null;
 const b=STANDARD_FRAME_BANDS,tall=ratio<=1;
 // Tall card: fit the width and lengthen the side rails. Wide card: fit the height and lengthen the top and bottom rails.
 const natural=tall?width/sourceAspect:height*sourceAspect,total=tall?height:width,extra=(total-natural)/2;
 const pieces:ProfileFramePiece[]=[];let at=0;
 for(let i=0;i<5;i++){
  const span=b[i+1]-b[i],size=span*natural+(i===1||i===3?extra:0),image=size/span;
  pieces.push(tall?{key:'band:'+i,x:0,y:at,width,height:size,imageWidth:width,imageHeight:image,imageLeft:0,imageTop:-b[i]*image}
   :{key:'band:'+i,x:at,y:0,width:size,height,imageWidth:image,imageHeight:height,imageLeft:-b[i]*image,imageTop:0});
  at+=size;
 }
 return pieces;
}
/** The pieces a scene frame is drawn from. Border ornaments map through the same pieces. */
export function profileSceneFramePieces(width:number,height:number,sourceAspect=16/9,borderId?:string|null):ProfileFramePiece[]{
 return profileStandardFramePieces(width,height,sourceAspect,borderId)??profileSceneFrameSegments(width,height,sourceAspect);
}

/** The large top medallions occupy almost a quarter of the authored frame.
 * Reserve that space even when a mixed set uses the ordinary profile layout.
 * The short strip keeps its previous compact anchors. */
export function profileOrnateIdentityTop(borderId:string|null|undefined,outerHeight:number,inset:number){
 if(!borderId||!ornatePremiumFrameIds.has(borderId)||!Number.isFinite(outerHeight)||outerHeight<160)return 24;
 return Math.max(24,Math.ceil(outerHeight*.25)-inset+3);
}
