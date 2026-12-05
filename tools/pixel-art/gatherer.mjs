// The gatherer: one small side-view adventurer rigged from stamped body parts plus
// procedurally posed arms and tools, so every frame of every action shares proportions.
// Each skill dresses the same person for the job: a lamp helmet and pack for the mine, a
// knit cap, plaid and a kindling carrier for the woods, a straw hat, vest and creel for the water,
// a hood, apron and gathering basket for the meadow. The same person works the crafting benches:
// headband and leather apron at the anvil, beret and waistcoat at the sewing table, pointed hat
// and robe over the cauldron.
import {PixelCanvas} from './canvas.mjs';

export const GATHERER_PALETTE={
  h:'#4a3020',H:'#7a5233',              // hair, hair highlight
  s:'#e8b48a',S:'#b9805c',e:'#2a1a1a',  // skin, skin shade, eye
  t:'#3f7f6d',T:'#58a58c',d:'#2a574e',  // tunic, tunic light, tunic shade
  b:'#6b4526',B:'#d9b160',              // belt, buckle
  p:'#4b4038',P:'#6a5b4d',              // trousers shade (back leg), trousers
  k:'#3a2a20',K:'#5a4030',c:'#7d5c44',  // boots shade, boots, boot cuff
  w:'#8a5f38',W:'#b98b52',              // tool handle wood, wood light
  m:'#9aa7b4',M:'#e6eef5',n:'#5d6975',  // metal, metal light, metal shade
  r:'#c9423a',R:'#f08a6a',              // bobber red, bobber highlight
  l:'#aebccb',                          // fishing line
  x:'#ffffff',y:'#bfe3ff',              // motion smear core, smear edge
  q:'#6e4a2c',Q:'#9a6e44',              // pack leather, pack light
  o:'#c79a2e',O:'#f0cc5a',              // headwear, headwear light
  a:'#b5503a',A:'#e07a5c',              // accent (neckerchief, band), accent light
  v:'#b9955a',V:'#dcc083',              // vest, vest light
  L:'#fff2a8',                          // helmet lamp
  g:'#e8b48a',                          // hand (skin, or a work glove)
};
export const INK='#1a1520';

const OUTFITS={
  miner:{t:'#56688c',T:'#7c90b5',d:'#3a4866',g:'#9a6e44',a:'#b5503a',A:'#e07a5c'},
  woodcutter:{t:'#a63d34',T:'#d0604c',d:'#6e2628',o:'#3f6a4a',O:'#62936a',a:'#e8dcc0',A:'#ffffff',g:'#9a6e44'},
  angler:{t:'#3f7f6d',T:'#58a58c',d:'#2a574e',o:'#d6b866',O:'#f3dc94',a:'#a63d34'},
  smith:{t:'#b9b2a4',T:'#dcd6c8',d:'#8a8478',v:'#6e4a2c',V:'#9a6e44',o:'#a63d34',O:'#d0604c',g:'#5a4030'},
  tailor:{t:'#5a6aa8',T:'#8090cc',d:'#3c4878',v:'#3a2c3c',V:'#5a4860',o:'#8a2c3a',O:'#b5485a'},
  alchemist:{t:'#5a3a7a',T:'#8460a8',d:'#3a2452',o:'#3a2452',O:'#6a4690',a:'#f0cc5a',A:'#fff0a8'},
  cook:{t:'#e6dfd0',T:'#ffffff',d:'#b8b09c',o:'#d6cfc0',O:'#ffffff',a:'#c2352c',A:'#f0624a',v:'#c9c2b2',V:'#f4efe4'},
  enchanter:{t:'#2c3a7a',T:'#4a5ea8',d:'#1c2452',o:'#1c2452',O:'#3a4a90',a:'#8fd6ff',A:'#e4f6ff',v:'#b0883a',V:'#f0cc5a'},
  forager:{t:'#7a8a4a',T:'#a3b56a',d:'#55632f',o:'#6a4a7a',O:'#8f6aa3',a:'#e8dcc0',A:'#ffffff',v:'#d9c9a0',V:'#f0e6c8',q:'#a8834e',Q:'#d6b47a'},
};

const HEAD=[
  '..hhhh..',
  '.hHHhhh.',
  'hhHhhhhh',
  'hhhsssss',
  'hhssesss',
  'hhsssssS',
  '.hsssss.',
  '..SssS..',
];
// Headwear is stamped one pixel left of and above the head, so brims can overhang.
const HEADWEAR={
  miner:[
    '...oooo...',
    '..oOOOoo..',
    '.oOOoooooL',
    '.ooooooooo',
  ],
  woodcutter:[
    '....aA....',
    '..oooooo..',
    '.oOOOoooo.',
    '.aaAaaAaa.',
  ],
  angler:[
    '...oooo...',
    '..oOOOoo..',
    '..aaaaaa..',
    'oOOOOOooooo',
  ],
  // A sweat band knotted at the back.
  smith:[
    '..........',
    '..........',
    'ooOOOooooo',
    'o.oooooooo',
  ],
  tailor:[
    '..........',
    '.ooooooo..',
    'oOOOOoooo.',
    '.oooooooo.',
  ],
  // Stamped a row higher than the others (see HEADWEAR_LIFT) so the point clears the brim.
  alchemist:[
    '.....oo...',
    '....oOo...',
    '...oOOoo..',
    '..aaAaaa..',
    'ooOOOOooooo',
  ],
  // A tall white toque.
  cook:[
    '..OOOOO...',
    '.OOOOOOo..',
    '.oOOOOoo..',
    '..oOOoo...',
    '..oooooo..',
  ],
  // A deep cowl with a pale trim.
  enchanter:[
    '..ooooo...',
    '.oOOOooo..',
    '.aOOoooo..',
    '.aooo.....',
    '.ooo......',
    '.oo.......',
  ],
  // A soft hood, pushed back far enough to show the face.
  forager:[
    '..ooooo...',
    '.oOOOooo..',
    '.oOOoooo..',
    '.oooo.....',
    '.ooo......',
    '.oo.......',
  ],
};
const HEADWEAR_LIFT={alchemist:1,cook:1};
const TORSO={
  // A double-breasted jacket under a long apron.
  cook:[
    '..tTTt...',
    '.tTaTttt.',
    'tTVVVVttd',
    'tTVvVVttd',
    'tTVVVVttd',
    'tTVvVVttd',
    'vvvvVVvvv',
    'tvVVVVvtd',
    '.vVVVvvd.',
  ],
  // A robe with a gold-edged stole.
  enchanter:[
    '..tTTt...',
    '.tTVvttt.',
    'tTTVvtttd',
    'tTTVvtttd',
    'tTTaatttd',
    'tTTVvtttd',
    'vvvvVVvvv',
    'tTTTTtttd',
    '.tTTtttd.',
  ],
  smith:[
    '..tTTt...',
    '.tTvVttt.',
    'tTvVVvttd',
    'tTvVVvttd',
    'tTvVVvttd',
    'tTvVVvttd',
    'bbbbBBbbb',
    'tTvVVvttd',
    '.tvVvvtd.',
  ],
  tailor:[
    '..tTTt...',
    '.vVTTvvt.',
    'vVVTTvvvd',
    'vVVTtvvvd',
    'vVVTtvvvd',
    'vVvTtvvvd',
    'bbbbBBbbb',
    'tTTTTtttd',
    '.tTTtttd.',
  ],
  alchemist:[
    '..tTTt...',
    '.tTaattt.',
    'tTTaatttd',
    'tTTaatttd',
    'tTTaatttd',
    'tTTaatttd',
    'aaaaAAaaa',
    'tTTTTtttd',
    '.tTTtttd.',
  ],
  miner:[
    '..aAAa...',
    '.tTaAttt.',
    'tTTTqTttd',
    'tTTTTqttd',
    'tTTTTtqtd',
    'tTTTTttqd',
    'bbbbBBbbb',
    'tTTTTtttd',
    '.tTTtttd.',
  ],
  woodcutter:[
    '..tTTt...',
    '.tdTTdtt.',
    'tTdTTdttd',
    'ddddddddd',
    'tTdTTdttd',
    'tTdTTdttd',
    'bbbbBBbbb',
    'tTdTTdttd',
    '.tdTtdtd.',
  ],
  forager:[
    '..oOOo...',
    '.tTTTttt.',
    'tTvVVvttd',
    'tTvVVvttd',
    'tTvVVvttd',
    'tTvVVvttd',
    'bbbbBBbbb',
    'tTvVVvttd',
    '.tvVvvtd.',
  ],
  angler:[
    '..tTTt...',
    '.vVTTvvt.',
    'vVVTTvvvd',
    'vVVTtvvvd',
    'vVVTtvvvd',
    'vVvTtvvvd',
    'bbbbBBbbb',
    'tTTTTtttd',
    '.tTTtttd.',
  ],
};
// Carried on the back; stamped before the torso so the body overlaps it.
const PACK={
  // Nobody carries a pack indoors.
  smith:{dx:0,dy:0,rows:[]},tailor:{dx:0,dy:0,rows:[]},alchemist:{dx:0,dy:0,rows:[]},cook:{dx:0,dy:0,rows:[]},enchanter:{dx:0,dy:0,rows:[]},
  miner:{dx:-3,dy:0,rows:['.QQQ','qQQq','qqqq','qQqq','qqqq','.qq.']},
  woodcutter:{dx:-3,dy:-2,rows:['W.w.','WwW.','wWw.','qQQq','qqqq','qQqq','.qq.']},
  angler:{dx:-3,dy:4,rows:['.bb.','qQQq','qqQq','.qq.']},
  // A wicker basket with the morning's cuttings poking out of the top.
  forager:{dx:-4,dy:-1,rows:['.T.t.','tTtT.','qQqQq','QqQqQ','qQqQq','QqQqQ','.qqq.']},
};
const LEGS=[
  '.ppp.PPP.',
  '.ppp.PPP.',
  '.ppp.PPP.',
  '.ppp.PPP.',
  '.kkk.cKK.',
  '.kkkkKKKK',
];
// A planted, slightly bent stance used on the frames where weight comes down.
const LEGS_BENT=[
  '.ppp.PPP..',
  '.ppp.PPP..',
  '.ppp..PPP.',
  '.ppp..PPP.',
  '.kkk..cKK.',
  '.kkkk.KKKK',
];

const FEET_Y=37;      // sole row inside a frame
const BODY_X=15;      // left edge of the body column inside a frame
const rad=degrees=>degrees*Math.PI/180;

function fillPolygon(canvas,points,color){
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  for(let y=Math.floor(Math.min(...ys));y<=Math.ceil(Math.max(...ys));y++){
    for(let x=Math.floor(Math.min(...xs));x<=Math.ceil(Math.max(...xs));x++){
      let inside=false;
      for(let i=0,j=points.length-1;i<points.length;j=i++){
        const [xi,yi]=points[i],[xj,yj]=points[j];
        if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
      }
      if(inside)canvas.set(x,y,color);
    }
  }
}

function drawTool(canvas,P,tool,grip,angle){
  const u=[Math.cos(rad(angle)),Math.sin(rad(angle))],n=[-u[1],u[0]];
  const at=(along,across=0)=>[grip[0]+u[0]*along+n[0]*across,grip[1]+u[1]*along+n[1]*across];
  if(tool==='rod'){
    const butt=at(-3),tip=at(21);
    canvas.line(butt[0],butt[1],tip[0],tip[1],P.w);
    const reel=at(1,1);canvas.set(reel[0],reel[1],P.n);
    const upper=at(11);canvas.line(upper[0],upper[1],tip[0],tip[1],P.W);
    return {tip:[Math.round(tip[0]),Math.round(tip[1])]};
  }
  if(tool==='hammer'){
    const butt=at(-2),neck=at(9);canvas.thickLine(butt[0],butt[1],neck[0],neck[1],2,P.w);canvas.line(butt[0],butt[1],neck[0],neck[1],P.W);
    fillPolygon(canvas,[at(7,-3),at(11,-3),at(11,3),at(7,3)],P.m);
    const faceA=at(7,3),faceB=at(11,3);canvas.line(faceA[0],faceA[1],faceB[0],faceB[1],P.M);
    const backA=at(7,-3),backB=at(11,-3);canvas.line(backA[0],backA[1],backB[0],backB[1],P.n);
    return {tip:at(9,0).map(Math.round),strike:at(9,4).map(Math.round)};
  }
  if(tool==='needle'){
    const tip=at(4);canvas.line(grip[0],grip[1],tip[0],tip[1],P.M);
    return {tip:tip.map(Math.round)};
  }
  if(tool==='spatula'){
    const butt=at(-2),neck=at(9),tip=at(13);canvas.line(butt[0],butt[1],neck[0],neck[1],P.w);canvas.thickLine(neck[0],neck[1],tip[0],tip[1],2,P.m);canvas.line(neck[0],neck[1],tip[0],tip[1],P.M);
    return {tip:tip.map(Math.round)};
  }
  if(tool==='wand'){
    const butt=at(-1),tip=at(7);canvas.line(butt[0],butt[1],tip[0],tip[1],P.w);canvas.set(butt[0],butt[1],P.V??P.W);canvas.set(tip[0],tip[1],P.A);
    return {tip:tip.map(Math.round)};
  }
  if(tool==='stirrer'){
    const butt=at(-2),tip=at(14);canvas.line(butt[0],butt[1],tip[0],tip[1],P.w);
    const upper=at(5);canvas.line(butt[0],butt[1],upper[0],upper[1],P.W);
    return {tip:tip.map(Math.round)};
  }
  if(tool==='sickle'){
    // A short one-handed handle and a crescent blade that hooks back toward the stem.
    const butt=at(-2),neck=at(4);canvas.line(butt[0],butt[1],neck[0],neck[1],P.w);canvas.set(butt[0],butt[1],P.W);
    const points=[at(4,0),at(7,-3),at(10,-3),at(12,-1),at(12,2)];
    for(let i=0;i<points.length-1;i++)canvas.line(points[i][0],points[i][1],points[i+1][0],points[i+1][1],i<2?P.m:P.M);
    const inner=at(9,-2);canvas.set(inner[0],inner[1],P.n);
    return {tip:at(12,2).map(Math.round),strike:at(11,3).map(Math.round)};
  }
  const butt=at(-3),neck=at(14);
  canvas.thickLine(butt[0],butt[1],neck[0],neck[1],2,P.w);
  canvas.line(butt[0],butt[1],neck[0],neck[1],P.W);
  if(tool==='pickaxe'){
    // A curved double-pointed head, perpendicular to the handle.
    const points=[at(11,-6),at(13,-3),at(14,0),at(13,3),at(11,6)];
    for(let i=0;i<points.length-1;i++)canvas.thickLine(points[i][0],points[i][1],points[i+1][0],points[i+1][1],2,P.m);
    for(let i=1;i<points.length-2;i++)canvas.line(points[i][0],points[i][1],points[i+1][0],points[i+1][1],P.M);
    const tipA=at(11,-6),tipB=at(11,6);canvas.set(tipA[0],tipA[1],P.n);canvas.set(tipB[0],tipB[1],P.n);
    return {tip:[Math.round(at(14,0)[0]),Math.round(at(14,0)[1])],strike:at(12,6).map(Math.round)};
  }
  // Axe: a wedge that widens toward the cutting edge on the leading side of the swing.
  fillPolygon(canvas,[at(11,-2),at(15,-2),at(16,3),at(15,5),at(11,5),at(10,3)],P.m);
  const edgeA=at(10,5),edgeB=at(16,5);canvas.line(edgeA[0],edgeA[1],edgeB[0],edgeB[1],P.M);
  const backA=at(11,-2),backB=at(15,-2);canvas.line(backA[0],backA[1],backB[0],backB[1],P.n);
  const eye=at(13,1);canvas.set(eye[0],eye[1],P.n);
  return {tip:[Math.round(at(15,0)[0]),Math.round(at(15,0)[1])],strike:at(13,5).map(Math.round)};
}

function arm(canvas,P,from,to,sleeve){
  canvas.thickLine(from[0],from[1],to[0],to[1],2,sleeve);
  canvas.rect(Math.round(to[0])-1,Math.round(to[1])-1,2,2,P.g);
}

const ROLE_OF={pickaxe:'miner',axe:'woodcutter',rod:'angler',sickle:'forager',hammer:'smith',needle:'tailor',stirrer:'alchemist',spatula:'cook',wand:'enchanter'};

/**
 * `reach` sends the free hand somewhere else (steadying a stem) instead of onto the tool handle.
 * @param {{tool:'pickaxe'|'axe'|'rod'|'sickle'|'hammer'|'needle'|'stirrer',angle:number,grip:[number,number],lean?:number,drop?:number,bent?:boolean,headTilt?:number,reach?:[number,number]}} pose
 * @returns {{canvas:PixelCanvas,tip:[number,number],strike?:number[]}}
 */
export function drawGatherer(width,height,pose,extra){
  const role=ROLE_OF[pose.tool],canvas=new PixelCanvas(width,height),P={...GATHERER_PALETTE,...OUTFITS[role]};
  const lean=pose.lean??0,drop=pose.drop??0;
  const legsTop=FEET_Y-5,torsoTop=legsTop-9+drop,headTop=torsoTop-8;
  const bodyX=BODY_X+lean,headX=bodyX+(pose.headTilt??0)+(lean>0?1:0);
  const shoulderBack=[bodyX+2,torsoTop+2],shoulderFront=[bodyX+6,torsoTop+2];
  const u=[Math.cos(rad(pose.angle)),Math.sin(rad(pose.angle))];
  const gripBack=pose.grip,gripFront=pose.reach?pose.grip:[pose.grip[0]+u[0]*4,pose.grip[1]+u[1]*4];
  arm(canvas,P,shoulderBack,pose.reach??gripBack,P.d);
  const pack=PACK[role];
  // The pack trails the body by a pixel when the weight shifts, a little secondary motion.
  canvas.stamp(bodyX+pack.dx-(lean>1?1:0),torsoTop+pack.dy,pack.rows,P);
  canvas.stamp(BODY_X,legsTop,pose.bent?LEGS_BENT:LEGS,P);
  canvas.stamp(bodyX,torsoTop,TORSO[role],P);
  canvas.stamp(headX,headTop,HEAD,P);
  canvas.stamp(headX-1,headTop-1-(HEADWEAR_LIFT[role]??0),HEADWEAR[role],P);
  const tool=drawTool(canvas,P,pose.tool,gripBack,pose.angle);
  arm(canvas,P,shoulderFront,gripFront,P.t);
  canvas.outline(INK);
  // Anything drawn after the outline (line, bobber, smear, droplets) keeps its own thin silhouette.
  extra?.(canvas,P,tool);
  return {canvas,tip:tool.tip,strike:tool.strike};
}

/** A two-tone motion smear along the arc the tool head just travelled. */
export function smear(canvas,P,grip,fromAngle,toAngle,radius){
  const steps=Math.max(6,Math.round(Math.abs(toAngle-fromAngle)/6));
  for(let i=0;i<=steps;i++){
    const angle=rad(fromAngle+(toAngle-fromAngle)*i/steps),fade=i/steps;
    const x=grip[0]+Math.cos(angle)*radius,y=grip[1]+Math.sin(angle)*radius;
    if(fade>.35)canvas.set(x,y,fade>.7?P.x:P.y);
    if(fade>.6)canvas.set(grip[0]+Math.cos(angle)*(radius-1),grip[1]+Math.sin(angle)*(radius-1),P.y);
  }
}

export const SWING_FRAME={width:48,height:40};
function swingClip(tool,poses,smearFrame){
  const frames=poses.map((pose,index)=>drawGatherer(SWING_FRAME.width,SWING_FRAME.height,{tool,...pose},index===smearFrame
    ?(canvas,P)=>smear(canvas,P,pose.grip,poses[index-1].angle,pose.angle,tool==='pickaxe'?16:17)
    :undefined));
  return frames;
}

/** Mining: ready, anticipation, coiled wind-up, swing, impact, rebound, settle, recover. */
export function miningFrames(){
  const frames=swingClip('pickaxe',[
    {angle:-78,grip:[23,24]},
    {angle:-112,grip:[22,23],lean:-1},
    {angle:-144,grip:[21,22],lean:-1,headTilt:-1},
    {angle:-56,grip:[24,22],lean:1},
    {angle:10,grip:[25,25],lean:2,drop:1,bent:true},
    {angle:-8,grip:[25,24],lean:2,drop:1,bent:true},
    {angle:0,grip:[25,25],lean:1,bent:true},
    {angle:-52,grip:[24,24]},
  ],3);
  return {frames:frames.map(f=>f.canvas),durationsMs:[150,90,190,60,110,90,110,160],impactFrame:4,contact:frames[4].strike,frame:SWING_FRAME};
}

/** Woodcutting: ready, anticipation, shoulder wind-up, swing, bite into the trunk, wrench, hold, recover. */
export function choppingFrames(){
  const frames=swingClip('axe',[
    {angle:-76,grip:[23,24]},
    {angle:-114,grip:[22,23],lean:-1},
    {angle:-150,grip:[21,22],lean:-1,headTilt:-1},
    {angle:-52,grip:[24,22],lean:1},
    {angle:-6,grip:[25,24],lean:2,drop:1,bent:true},
    {angle:-14,grip:[25,24],lean:2,bent:true},
    {angle:-8,grip:[25,24],lean:1,bent:true},
    {angle:-50,grip:[24,24]},
  ],3);
  return {frames:frames.map(f=>f.canvas),durationsMs:[170,100,200,60,130,90,120,170],impactFrame:4,contact:frames[4].strike,frame:SWING_FRAME};
}

/** Herbalism: ready, bend, crouch and steady the stem, cut, hold, lift the sprig, tuck it away, settle. */
export function harvestFrames(){
  const poses=[
    {angle:-62,grip:[24,25]},
    {angle:-20,grip:[26,27],lean:1,drop:1,reach:[27,30]},
    {angle:-4,grip:[28,29],lean:2,drop:3,bent:true,reach:[33,31],headTilt:1},
    {angle:24,grip:[28,30],lean:2,drop:3,bent:true,reach:[34,31],headTilt:1},
    {angle:36,grip:[27,30],lean:2,drop:3,bent:true,reach:[34,30],headTilt:1},
    {angle:-10,grip:[26,28],lean:1,drop:2,bent:true,reach:[31,26]},
    {angle:-50,grip:[24,26],drop:1,reach:[21,24]},
    {angle:-62,grip:[24,25]},
  ];
  const frames=poses.map((pose,index)=>drawGatherer(SWING_FRAME.width,SWING_FRAME.height,{tool:'sickle',...pose},index===3
    ?(canvas,P)=>smear(canvas,P,pose.grip,poses[2].angle-22,pose.angle+6,12)
    :undefined));
  return {frames:frames.map(f=>f.canvas),durationsMs:[260,170,190,70,170,200,210,190],impactFrame:3,contact:frames[3].strike,frame:SWING_FRAME};
}

const FISH_FRAME={width:80,height:48};
/** Where the bobber rests on the water, in fishing-frame pixels. */
export const BOBBER_REST=[66,42];

function bobber(canvas,P,x,y,submerged=0){
  if(submerged<2){canvas.rect(x-1,y-2+submerged,3,2-Math.max(0,submerged-1),P.r);canvas.set(x-1,y-2+submerged,P.R);}
  if(submerged<1)canvas.rect(x-1,y,3,1,P.x);
  canvas.set(x,y-3+submerged,INK);
}
function fishingLine(canvas,P,from,to,sag){
  const mid=[(from[0]+to[0])/2,(from[1]+to[1])/2+sag];
  canvas.line(from[0],from[1],mid[0],mid[1],P.l);
  canvas.line(mid[0],mid[1],to[0],to[1],P.l);
}
/** Water shaken loose as the catch leaves the surface. */
function droplets(canvas,P,points){
  points.forEach(([x,y],index)=>canvas.set(x,y,index%2?P.x:P.y));
}

/**
 * Fishing: a cast, a calm waiting loop, and a catch reaction that only plays for a resolved action.
 * The catch itself is not drawn here: `pull.hooks` says where the line ends on each frame, and the
 * scene hangs the sprite of whichever fish is actually being caught from that point.
 */
export function fishingFrames(){
  const make=(pose,extra)=>drawGatherer(FISH_FRAME.width,FISH_FRAME.height,{tool:'rod',...pose},extra).canvas;
  const [bx,by]=BOBBER_REST;
  // Draw back, coil, whip, flight, touchdown, settle.
  const cast=[
    make({angle:-108,grip:[22,25]},(c,P,t)=>{fishingLine(c,P,t.tip,[t.tip[0]-1,t.tip[1]+8],0);bobber(c,P,t.tip[0]-1,t.tip[1]+11);}),
    make({angle:-140,grip:[21,25],lean:-1,headTilt:-1},(c,P,t)=>{fishingLine(c,P,t.tip,[t.tip[0]-4,t.tip[1]+6],1);bobber(c,P,t.tip[0]-4,t.tip[1]+9);}),
    make({angle:-64,grip:[24,24],lean:1},(c,P,t)=>{smear(c,P,[24,24],-140,-64,21);fishingLine(c,P,t.tip,[46,6],-2);bobber(c,P,46,7);}),
    make({angle:-34,grip:[25,25],lean:1,bent:true},(c,P,t)=>{fishingLine(c,P,t.tip,[60,22],-5);bobber(c,P,60,23);}),
    make({angle:-36,grip:[25,25]},(c,P,t)=>{fishingLine(c,P,t.tip,[bx,by-1],2);bobber(c,P,bx,by,1);}),
    make({angle:-38,grip:[25,25]},(c,P,t)=>{fishingLine(c,P,t.tip,[bx,by-2],4);bobber(c,P,bx,by);}),
  ];
  // Breathing, a glance at the float, and one nibble that tugs the line without a catch.
  const wait=[
    {bob:0},{bob:1,drop:1},{bob:0,drop:1},{bob:0},{bob:1,angle:-36,sag:1},{bob:0,headTilt:1},
  ].map(({bob,drop=0,angle=-38,sag=4,headTilt=0})=>make({angle,grip:[25,25+drop],drop,headTilt},(c,P,t)=>{
    fishingLine(c,P,t.tip,[bx,by-2+bob],sag-bob);bobber(c,P,bx,by+bob);
  }));
  // Bite, strike, heave, swing in, catch, admire.
  const hooks=[null,[bx-2,by-9],[bx-9,by-18],[41,13],[34,17],[34,18]];
  const taut=index=>(c,P,t)=>fishingLine(c,P,t.tip,hooks[index],0);
  const pull=[
    make({angle:-28,grip:[25,25],lean:1,bent:true},(c,P,t)=>{fishingLine(c,P,t.tip,[bx,by],0);bobber(c,P,bx,by,2);}),
    make({angle:-50,grip:[24,24],bent:true},(c,P,t)=>{taut(1)(c,P,t);droplets(c,P,[[bx-8,by-2],[bx+4,by-4],[bx-1,by+1],[bx+2,by-8]]);}),
    make({angle:-68,grip:[24,24],lean:-1,bent:true},(c,P,t)=>{taut(2)(c,P,t);droplets(c,P,[[bx-4,by-3],[bx-1,by-6],[bx-6,by-1]]);}),
    make({angle:-94,grip:[22,25],lean:-1,bent:true},taut(3)),
    make({angle:-74,grip:[23,25]},taut(4)),
    make({angle:-76,grip:[23,25],headTilt:1},taut(5)),
  ];
  return {
    cast:{frames:cast,durationsMs:[170,150,80,130,150,220],landFrame:4},
    wait:{frames:wait,durationsMs:[800,700,700,800,260,700]},
    pull:{frames:pull,durationsMs:[160,110,130,170,200,330],hooks},
    frame:FISH_FRAME,bobber:BOBBER_REST,
  };
}

// ---------------------------------------------------------------- the catch
/**
 * Every fish the game lets you catch, drawn to its own length, girth and colours.
 * `style:'eel'` is a long ribbon body; `pattern` adds the species' markings.
 */
export const FISH={
  MEADOW_PERCH:{length:11,girth:5,back:'#5c7a3a',body:'#a8b84a',belly:'#f0e6a0',fin:'#e0763a',pattern:'bars',mark:'#3f5a2a'},
  SILVERFIN:{length:10,girth:4,back:'#56707f',body:'#9fb9c9',belly:'#e3f0f6',fin:'#7fa6c0'},
  RIVER_EEL:{length:18,girth:3,back:'#34452f',body:'#5f7350',belly:'#c9c890',fin:'#34452f',style:'eel'},
  ROOTSTREAM_TROUT:{length:13,girth:5,back:'#6a5a3c',body:'#b58a6a',belly:'#f2d6c0',fin:'#d06a5a',pattern:'spots',mark:'#4a3a2a'},
  OATHSCALE_PIKE:{length:18,girth:5,back:'#54428a',body:'#8a72c4',belly:'#e0d6f5',fin:'#cdbcf5',pattern:'scales',mark:'#cdbcf5'},
  CAVE_LOACH:{length:12,girth:3,back:'#9a8a96',body:'#d6c2c8',belly:'#f6ecec',fin:'#e0a0a8',style:'eel'},
  CROWN_CARP:{length:16,girth:7,back:'#b0761a',body:'#f0b63e',belly:'#fff0a8',fin:'#e0562c',pattern:'scales',mark:'#fff0a8',crest:true},
  OASIS_CARP:{length:14,girth:6,back:'#e0763a',body:'#f6a45a',belly:'#fff6e6',fin:'#fff6e6',pattern:'patches',mark:'#ffffff'},
  GLASSFIN:{length:12,girth:5,back:'#6fc6cc',body:'#b6f0ea',belly:'#f2fffc',fin:'#e2fffa',pattern:'spine',mark:'#4f9aa6'},
  ICEFIN:{length:14,girth:5,back:'#5f9ac6',body:'#a9d6f0',belly:'#f2fbff',fin:'#ffffff',pattern:'bars',mark:'#e4f6fc'},
  EMBERFIN:{length:17,girth:6,back:'#2a1a1e',body:'#54342e',belly:'#c9623c',fin:'#ff9a4a',pattern:'spots',mark:'#ffd08a'},
};
/** Species without their own entry hang a plain silver fish rather than nothing. */
export const FALLBACK_FISH={length:10,girth:4,back:'#56707f',body:'#9fb9c9',belly:'#e3f0f6',fin:'#7fa6c0'};

const speck=(x,y,seed)=>{let h=(x*374761393+y*668265263+seed*2147483647)|0;h=(h^(h>>>13))*1274126177|0;return (((h^(h>>>16))>>>0)%1000)/1000;};

/** One fish, hooked head-up, with its mouth at the top centre so it hangs from the line. */
export function fishSprite(spec){
  const {length,girth}=spec,eel=spec.style==='eel',tail=eel?0:length>=14?3:2;
  // Painted swimming right, then stood on its tail.
  const W=length+2,H=girth+6,flat=new PixelCanvas(W,H),cy=Math.floor(H/2),seed=length*7+girth;
  const half=x=>{
    const t=(x-tail)/Math.max(1,length-1-tail);
    if(eel)return t>.9?Math.max(.5,girth/2-1):t<.25?Math.max(.5,girth/2*(.4+t*2.4)):girth/2;
    return Math.max(.6,girth/2*Math.pow(Math.sin(Math.PI*(.12+.78*t)),.7));
  };
  const wave=x=>eel?Math.round(Math.sin(x/length*Math.PI*2.2)*1):0;
  for(let x=tail;x<length;x++){
    const h=half(x),top=Math.round(cy+wave(x)-h+.5),bottom=Math.round(cy+wave(x)+h-.5);
    for(let y=top;y<=bottom;y++){
      const band=(y-top)/Math.max(1,bottom-top);
      let color=bottom-top<2?(y===top?spec.back:spec.belly):band<.3?spec.back:band>.66?spec.belly:spec.body;
      const marked=band<.72&&x<length-2&&x>tail;
      if(marked&&spec.pattern==='bars'&&(x-tail)%3===1)color=spec.mark;
      if(marked&&spec.pattern==='spots'&&speck(x,y,seed)>.72)color=spec.mark;
      if(marked&&spec.pattern==='scales'&&band>=.3&&(x+y)%2===0)color=spec.mark;
      if(marked&&spec.pattern==='patches'&&speck(Math.floor(x/2),Math.floor(y/2),seed)>.55)color=spec.mark;
      if(spec.pattern==='spine'&&y===cy&&x<length-2)color=spec.mark;
      flat.set(x+1,y,color);
    }
  }
  // Forked tail, dorsal and belly fins.
  for(let i=0;i<tail;i++){
    const spread=Math.max(1,Math.round((tail-i)/tail*girth/2*.85));
    for(let y=cy-spread;y<=cy+spread;y++)if(!(i===0&&Math.abs(y-cy)<Math.max(1,spread-1)))flat.set(i+1,y,i===tail-1?spec.back:spec.fin);
  }
  const mid=tail+Math.round((length-tail)*.45);
  if(eel){for(let x=tail+2;x<length-3;x+=2)flat.set(x+1,Math.round(cy+wave(x)-half(x)-.5),spec.fin);}
  else{
    const topAt=x=>Math.round(cy-half(x)+.5)-1,bottomAt=x=>Math.round(cy+half(x)-.5)+1;
    for(let x=mid-1;x<=mid+1;x++)flat.set(x+1,topAt(x),spec.fin);
    if(girth>=5)flat.set(mid+1,topAt(mid)-1,spec.fin);
    flat.set(mid+2,bottomAt(mid+1),spec.fin);
    if(length>=12)flat.set(tail+3,bottomAt(tail+2),spec.fin);
    if(spec.crest)for(const x of [length-5,length-3])flat.set(x+1,topAt(x),spec.belly);
  }
  flat.set(length-1,cy+wave(length-2)-(girth>3?1:0),INK);
  flat.outline(INK);
  const upright=new PixelCanvas(H,W);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const pixel=flat.get(x,y);if(pixel[3])upright.set(y,W-1-x,pixel);}
  return upright;
}
