import {profileStandardFramePieces} from './profile-frame-layout';
/** Lights on the eight standard animated frames.
 *
 * The frames are one matching series: a slim rail, an emblem top and bottom, a gem on each
 * side and an ornament in every corner, all at the same painted positions. So one set of
 * anchors serves every frame and only the colour changes. Positions are fractions of the
 * 16:9 frame artwork and map through the same pieces the frame is drawn from. */
export type FrameLightKind='emblem'|'gem'|'corner'|'rail';
export type FrameLight={key:string;kind:FrameLightKind;x:number;y:number;size:number;phase:readonly number[];opacity:readonly number[];scale:readonly number[]};
export const STANDARD_SET_FRAME_LIGHT_LOOP_MS=12000;
/** Rail centre lines in artwork space. */
const RAIL_X=.032,RAIL_Y=.062,STEPS=25;
const PHASE=Array.from({length:STEPS},(_,i)=>i/(STEPS-1));
/** A breathing glow: `beats` whole pulses per loop so the loop closes. */
function pulse(beats:number,offset:number,low:number,high:number){
 return PHASE.map(t=>low+(high-low)*(.5-.5*Math.cos(2*Math.PI*(beats*t+offset))));
}
/** A glint that travels round the rail: bright only while the loop passes `at`. */
function glint(at:number,high:number){
 return PHASE.map(t=>{const d=Math.min(Math.abs(t-at),1-Math.abs(t-at));return d>=.09?0:high*(.5+.5*Math.cos(Math.PI*d/.09));});
}
const light=(key:string,kind:FrameLightKind,x:number,y:number,size:number,opacity:number[],grow=.18):FrameLight=>{
 const peak=Math.max(...opacity,.001);
 return {key,kind,x,y,size,phase:PHASE,opacity,scale:opacity.map(o=>1-grow+grow*o/peak)};
};
/** Rail points in clockwise order from the top left, so the glint reads as one lap. */
const LAP:readonly [number,number][]=[[.2,RAIL_Y],[.34,RAIL_Y],[.66,RAIL_Y],[.8,RAIL_Y],[1-RAIL_X,.3],[1-RAIL_X,.7],[.8,1-RAIL_Y],[.66,1-RAIL_Y],[.34,1-RAIL_Y],[.2,1-RAIL_Y],[RAIL_X,.7],[RAIL_X,.3]];
export const STANDARD_SET_FRAME_LIGHTS:readonly FrameLight[]=[
 light('emblem-top','emblem',.5,RAIL_Y-.004,26,pulse(3,0,.38,.95)),
 light('emblem-bottom','emblem',.5,1-RAIL_Y+.004,20,pulse(3,.5,.3,.8)),
 light('gem-left','gem',RAIL_X,.5,17,pulse(4,.25,.28,.85)),
 light('gem-right','gem',1-RAIL_X,.5,17,pulse(4,.75,.28,.85)),
 light('corner-tl','corner',.046,.08,18,pulse(2,0,.2,.6)),
 light('corner-tr','corner',.954,.08,18,pulse(2,.25,.2,.6)),
 light('corner-br','corner',.954,.92,18,pulse(2,.5,.2,.6)),
 light('corner-bl','corner',.046,.92,18,pulse(2,.75,.2,.6)),
 ...LAP.map(([x,y],i)=>light('rail-'+i,'rail',x,y,13,glint((i+.5)/LAP.length,.9),.4)),
];
/** Moment shown with motion off: the emblem lit, no glint on the rail. */
export const STANDARD_SET_FRAME_LIGHT_STILL_AT=1/6;
/** Centre of a light in card pixels, or null where the frame is not drawn at its painted proportions. */
export function standardSetFrameLightPoint(width:number,height:number,x:number,y:number,borderId?:string|null){
 const pieces=profileStandardFramePieces(width,height,16/9,borderId);
 if(!pieces)return null;
 for(const p of pieces){
  const dx=x*p.imageWidth+p.imageLeft,dy=y*p.imageHeight+p.imageTop;
  if(dx>=-1e-6&&dy>=-1e-6&&dx<=p.width+1e-6&&dy<=p.height+1e-6)return {x:p.x+dx,y:p.y+dy,scale:Math.min(p.imageWidth,p.imageHeight*16/9)/340};
 }
 return null;
}
