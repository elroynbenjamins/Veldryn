// The crafting benches: the same adventurer at an anvil, a sewing table and a cauldron,
// each in its own workshop. Whatever is being made is drawn as a white layer the app tints,
// so one set of sprites covers every metal, cloth and potion in the game.
import {PixelCanvas,dither,mix,noise} from './canvas.mjs';
import {INK,SWING_FRAME,drawGatherer,smear} from './gatherer.mjs';
import {SCENE} from './scenes.mjs';

const WHITE=(alpha=255)=>[255,255,255,alpha];
const FEET_ROW=37;
/** Where the crafter's frame sits in the scene (the same spot as the gatherer's swing frame). */
export const CRAFTER={left:64,top:SCENE.ground-FEET_ROW};
const scenePoint=([x,y])=>[CRAFTER.left+x,CRAFTER.top+y];

// ---------------------------------------------------------------- work clips
const frame=(pose,extra)=>drawGatherer(SWING_FRAME.width,SWING_FRAME.height,pose,extra);

/** Smithing: ready, lift, coil, swing, strike, rebound, settle, recover. Tongs hold the work on the anvil. */
export function smithingFrames(){
  const hold=[31,27],work=[35,27];
  const poses=[
    {angle:-70,grip:[24,24]},
    {angle:-105,grip:[23,22],lean:-1},
    {angle:-135,grip:[22,21],lean:-1,headTilt:-1},
    {angle:-44,grip:[25,21],lean:1},
    {angle:8,grip:[26,22],lean:1,drop:1,bent:true},
    {angle:-10,grip:[26,21],lean:1,drop:1,bent:true},
    {angle:-24,grip:[25,22],lean:1,bent:true},
    {angle:-55,grip:[24,24]},
  ];
  const frames=poses.map((pose,index)=>frame({tool:'hammer',...pose,reach:hold},(canvas,P)=>{
    canvas.line(hold[0]+1,hold[1],work[0],work[1],P.n);
    if(index===3)smear(canvas,P,pose.grip,poses[2].angle,pose.angle,12);
  }));
  return {frames:frames.map(f=>f.canvas),durationsMs:[160,90,170,60,110,90,110,150],impactFrame:4,contact:frames[4].strike};
}
/** Tailoring: poise the needle, stitch, draw the thread up and out, return. */
export function tailoringFrames(){
  const stitch=[34,27],hold=[29,26];
  const poses=[
    {angle:52,grip:[30,23],lean:1},
    {angle:70,grip:[32,24],lean:1,headTilt:1},
    {angle:-18,grip:[32,22],lean:1},
    {angle:-48,grip:[31,18]},
    {angle:-62,grip:[30,15],lean:-1},
    {angle:14,grip:[30,20]},
  ];
  const frames=poses.map((pose,index)=>frame({tool:'needle',...pose,reach:hold},(canvas,P,tool)=>{
    // The thread runs from the last stitch to the needle once it is through the cloth.
    if(index>=2)canvas.line(stitch[0],stitch[1],tool.tip[0],tool.tip[1],P.V);
  }));
  return {frames:frames.map(f=>f.canvas),durationsMs:[260,160,150,160,260,200],impactFrame:1,contact:stitch};
}
/** Alchemy: four beats of a slow stir, then a pinch of something dropped in. */
export function alchemyFrames(){
  const pinch=[36,22];
  const poses=[
    {angle:58,grip:[27,22]},
    {angle:52,grip:[29,23],lean:1},
    {angle:60,grip:[31,22],lean:1},
    {angle:66,grip:[29,21]},
    {angle:58,grip:[27,22],reach:[35,20],headTilt:1},
    {angle:55,grip:[28,23]},
  ];
  const frames=poses.map((pose,index)=>frame({tool:'stirrer',...pose},(canvas,P)=>{
    if(index===4)for(const [dx,dy] of [[0,1],[1,3],[-1,4]])canvas.set(pinch[0]+dx,pinch[1]+dy,dy===3?P.A:P.a);
  }));
  return {frames:frames.map(f=>f.canvas),durationsMs:[220,220,220,220,300,220],impactFrame:4,contact:[pinch[0],pinch[1]+6]};
}

// ---------------------------------------------------------------- stations
const IRON='#4a4f5a',IRON_LIGHT='#7d8794',IRON_DARK='#2e323a',WOOD='#7d5a38',WOOD_LIGHT='#a67c4e',WOOD_DARK='#4a3524';

/** An anvil on a block. The hammer lands on its top row. */
export function anvil(){
  const c=new PixelCanvas(24,10);
  c.rect(1,0,20,1,IRON_LIGHT);c.rect(0,1,22,2,IRON);c.rect(0,1,3,1,IRON_LIGHT);c.rect(19,2,3,1,IRON_DARK);
  c.rect(5,3,13,1,IRON_DARK);c.rect(8,4,8,1,IRON);c.rect(6,5,12,1,IRON);c.rect(6,5,12,1,IRON);c.set(6,5,IRON_LIGHT);c.rect(16,4,1,2,IRON_DARK);
  c.rect(4,6,16,4,WOOD);c.rect(4,6,16,1,WOOD_LIGHT);c.rect(18,6,2,4,WOOD_DARK);for(const x of [7,11,15])c.rect(x,7,1,3,WOOD_DARK);
  return c.outline(INK);
}
/** A trestle table. */
export function sewingTable(){
  const c=new PixelCanvas(28,12);
  c.rect(0,2,28,2,WOOD);c.rect(0,2,28,1,WOOD_LIGHT);c.rect(0,3,28,1,WOOD_DARK);
  for(const x of [3,23]){c.rect(x,4,2,8,WOOD);c.rect(x+1,4,1,8,WOOD_DARK);}
  c.rect(5,8,18,1,WOOD_DARK);c.line(5,5,9,8,WOOD_DARK);c.line(22,5,18,8,WOOD_DARK);
  // Shears and a spool at the far end.
  c.rect(22,0,3,2,'#c9423a');c.rect(22,0,3,1,'#f08a6a');c.set(25,1,IRON_LIGHT);
  return c.outline(INK);
}
/** A three-legged cauldron over a burner. Its mouth is the top row. */
export function cauldron(){
  const c=new PixelCanvas(22,11);
  c.ellipse(10.5,5,9.5,4.6,IRON_DARK);c.ellipse(9.5,4.4,8,3.6,IRON);c.rect(4,3,4,1,IRON_LIGHT);c.set(3,4,IRON_LIGHT);
  for(let y=0;y<1;y++)for(let x=0;x<22;x++)c.clear(x,y);
  c.rect(2,0,18,1,IRON_LIGHT);c.rect(1,1,20,1,IRON);c.rect(19,1,2,1,IRON_DARK);
  for(const x of [3,17]){c.rect(x,8,2,3,IRON_DARK);}
  // Coals.
  c.rect(7,9,8,2,'#3a2c2c');for(const x of [8,10,13])c.set(x,9,'#ff7a3c');c.set(11,10,'#ffd08a');
  return c.outline(INK);
}

// ---------------------------------------------------------------- what is being made (tinted)
/** A bar of hot metal lying on the anvil. */
export function workBar(){const c=new PixelCanvas(10,3);c.rect(0,1,10,2,WHITE(225));c.rect(0,0,9,1,WHITE());c.rect(8,2,2,1,WHITE(160));return c;}
/** Cloth laid across the table and falling over its near edge. */
export function workCloth(){
  const c=new PixelCanvas(20,7);
  c.rect(0,0,18,2,WHITE());c.rect(1,2,16,1,WHITE(215));
  for(let x=10;x<19;x++){const drop=2+Math.round(2*Math.abs(Math.sin(x*.9)));c.rect(x,2,1,drop,WHITE(x%3===0?170:225));}
  for(const x of [3,7,12])c.set(x,1,WHITE(170));
  return c;
}
/** The surface of whatever is brewing. */
export function workBrew(){const c=new PixelCanvas(16,2);c.rect(1,0,14,1,WHITE());c.rect(0,1,16,1,WHITE(215));c.rect(3,0,3,1,WHITE(150));c.set(11,1,WHITE(150));return c;}

/** A finished piece as two layers: `tint` takes the product colour, `line` is its ink and shine. */
function product(width,height,paint,shine){
  const tint=new PixelCanvas(width,height),line=new PixelCanvas(width,height),shape=new PixelCanvas(width,height);
  paint(shape,WHITE());paint(tint,WHITE());
  const edged=new PixelCanvas(width,height);edged.blit(shape,0,0);edged.outline(INK);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(edged.alpha(x,y)&&!shape.alpha(x,y))line.set(x,y,INK);
  shine(line);
  return {tint,line};
}
export function ingot(){
  return product(11,7,(c,w)=>{c.rect(2,1,7,2,w);c.rect(1,3,9,3,w);},line=>{line.rect(2,1,6,1,WHITE(170));line.rect(1,5,9,1,[26,21,32,90]);line.set(9,3,[26,21,32,90]);line.set(9,4,[26,21,32,90]);});
}
export function clothBolt(){
  return product(11,9,(c,w)=>{c.rect(1,2,9,6,w);c.rect(2,1,7,1,w);},line=>{line.rect(2,1,6,1,WHITE(170));for(const y of [3,5])line.rect(1,y,9,1,[26,21,32,70]);line.rect(4,2,3,6,[240,230,200,255]);line.rect(4,2,3,1,WHITE());line.rect(1,7,9,1,[26,21,32,90]);});
}
export function flask(){
  return product(9,11,(c,w)=>{c.rect(3,1,3,4,w);c.ellipse(4,7,3.2,2.8,w);},line=>{
    // Clear glass above the fill line, a cork, and a glint.
    for(let y=1;y<5;y++)for(let x=3;x<6;x++)line.set(x,y,[214,240,246,230]);
    line.rect(3,0,3,2,[154,110,68,255]);line.rect(3,0,3,1,[214,180,122,255]);
    line.set(2,6,WHITE(190));line.set(2,7,WHITE(140));line.rect(2,9,5,1,[26,21,32,80]);
  });
}

// ---------------------------------------------------------------- workshops
function planks(c,y0,y1,base,light,dark,seed,spacing=13){
  for(let y=y0;y<y1;y++)for(let x=0;x<c.width;x++){
    const board=Math.floor(x/spacing),edge=x%spacing;
    c.set(x,y,edge===0?dark:noise(board,Math.floor(y/5),seed)>.82?light:noise(x,y,seed)>.975?dark:base);
  }
}
function glow(c,cx,cy,radius,color,strength=.8){
  for(let y=cy-radius;y<=cy+radius;y++)for(let x=cx-radius;x<=cx+radius;x++){
    const distance=Math.hypot(x-cx,(y-cy)*1.25)/radius;
    if(distance<1&&dither(x,y,(1-distance)*strength))c.set(x,y,color);
  }
}
function windowPane(c,x,y,w,h,sky,skyLight,frame,frameLight){
  c.rect(x-1,y-1,w+2,h+2,frame);c.rect(x-1,y-1,w+2,1,frameLight);
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)c.set(x+xx,y+yy,dither(xx,yy,1-yy/h)?skyLight:sky);
  c.rect(x+Math.floor(w/2),y,1,h,frame);c.rect(x,y+Math.floor(h/2),w,1,frame);
  c.rect(x-2,y+h+1,w+4,1,frameLight);
}
/** Light from a window falling across the wall and floor as a dithered wedge. */
function lightShaft(c,x,y,w,reach,color,floorY){
  for(let yy=y;yy<floorY+6;yy++){
    const t=(yy-y)/(floorY+6-y),left=x+Math.round(t*reach),width=w+Math.round(t*8);
    for(let xx=left;xx<left+width;xx++)if(dither(xx,yy,.34-.2*t))c.set(xx,yy,color);
  }
}
function shelf(c,x,y,w){c.rect(x,y,w,1,WOOD_LIGHT);c.rect(x,y+1,w,1,WOOD_DARK);c.set(x+1,y+2,WOOD_DARK);c.set(x+w-2,y+2,WOOD_DARK);}
function bottle(c,x,baseY,h,color,light){c.rect(x,baseY-h,2,h,color);c.set(x,baseY-h,light);c.rect(x,baseY-h-1,1,1,'#d6b47a');c.set(x+1,baseY-1,mix(color,INK,.35));}

/** Wall crystal positions do not apply indoors; these are the points the app animates instead. */
export const WORKSHOP_POINTS={
  smithing:{fire:[163,37],window:[26,12]},
  tailoring:{fire:[38,22],window:[24,10]},
  alchemy:{fire:[30,27],window:[150,10]},
  cooking:{fire:[168,37],window:[24,10]},
  enchanting:{fire:[40,24],window:[156,10]},
};

export function workshopBackground(kind){
  if(kind==='cooking')return kitchen();
  if(kind==='enchanting')return study();
  const c=new PixelCanvas(SCENE.width,SCENE.height),W=SCENE.width,floorY=SCENE.ground-2;
  if(kind==='smithing'){
    // Rough stone, a brick forge with a hood, a tool rack and a quench barrel.
    const wall='#4a4542',wallLight='#5f5852',wallDark='#34302e';
    for(let y=0;y<floorY;y++)for(let x=0;x<W;x++){
      const row=Math.floor(y/6),offset=row%2?5:0,edge=(x+offset)%11===0||y%6===0;
      c.set(x,y,edge?wallDark:noise(Math.floor((x+offset)/11),row,3)>.7?wallLight:wall);
    }
    c.rect(0,0,W,3,WOOD_DARK);c.rect(0,2,W,1,WOOD);
    windowPane(c,20,8,13,10,'#7fc4e0','#cfecf2',WOOD_DARK,WOOD);
    lightShaft(c,22,19,12,16,mix(wallLight,'#fff2c4',.4),floorY);
    // Tool rack above the anvil.
    c.rect(94,10,36,1,WOOD_LIGHT);c.rect(94,11,36,1,WOOD_DARK);
    for(const [x,h,head] of [[98,9,1],[105,7,0],[112,10,1],[119,8,2],[126,9,0]]){
      c.rect(x,12,1,h,WOOD);
      if(head===1){c.rect(x-2,12+h,5,3,IRON);c.rect(x-2,12+h,5,1,IRON_LIGHT);}
      else if(head===2){c.line(x,12+h,x-2,12+h+4,IRON);c.line(x,12+h,x+2,12+h+4,IRON_LIGHT);}
      else{c.rect(x-1,12+h,3,2,IRON);c.set(x-1,12+h,IRON_LIGHT);}
    }
    // The forge: brick hearth, glowing mouth, hood and flue.
    const brick='#8a4a3a',brickLight='#b06a52',brickDark='#5a2c26';
    for(let y=22;y<floorY;y++)for(let x=140;x<188;x++){
      const row=Math.floor(y/3),edge=(x+(row%2?3:0))%7===0||y%3===0;
      c.set(x,y,edge?brickDark:noise(x>>2,row,9)>.7?brickLight:brick);
    }
    c.rect(138,20,52,2,IRON);c.rect(138,20,52,1,IRON_LIGHT);
    for(let y=4;y<20;y++){const half=Math.round(6+(y-4)*1.1);c.rect(164-half,y,half*2,1,y%5===0?IRON_DARK:IRON);c.set(164-half,y,IRON_LIGHT);}
    c.rect(158,0,12,5,IRON_DARK);
    glow(c,164,36,22,mix(wall,'#ff7a3c',.35),.7);
    for(let y=27;y<floorY-1;y++){const half=Math.round(11-Math.pow((y-27)/3,1.6)*-1);const span=Math.min(11,6+(y-27));c.rect(164-span,y,span*2,1,'#2a1410');}
    c.ellipse(164,39,9,3.4,'#c9421c');c.ellipse(164,39,6.5,2.4,'#ff7a3c');c.ellipse(163,39,4,1.5,'#ffc24a');c.rect(161,38,4,1,'#fff2a8');
    for(const [x,y] of [[158,36],[163,34],[168,35],[171,37]])c.set(x,y,'#ffb04a');
    // Bellows handle and coal scuttle.
    c.rect(134,32,8,5,WOOD);c.rect(134,32,8,1,WOOD_LIGHT);c.line(134,34,128,30,WOOD_DARK);c.rect(127,29,2,2,WOOD);
    // Quench barrel.
    c.rect(46,34,12,12,WOOD);c.rect(46,34,3,12,WOOD_LIGHT);c.rect(55,34,3,12,WOOD_DARK);c.rect(46,36,12,1,IRON_LIGHT);c.rect(46,43,12,1,IRON);
    c.rect(47,33,10,1,'#4f9fc0');c.rect(49,33,4,1,'#bfeaf2');c.rect(46,33,1,1,WOOD_LIGHT);c.rect(57,33,1,1,WOOD_DARK);
    // Flagstone floor.
    for(let y=floorY;y<SCENE.height;y++)for(let x=0;x<W;x++){
      const row=Math.floor((y-floorY)/4),edge=(x+(row%2?8:0))%17===0||(y-floorY)%4===0;
      c.set(x,y,y===floorY?'#8a8078':edge?'#3a3430':noise(x>>3,row,5)>.7?'#6a6058':'#584f48');
    }
    glow(c,164,floorY+4,16,'#8a5a3c',.5);
    for(const [x,y] of [[70,floorY+6],[122,floorY+7],[150,floorY+5]]){c.rect(x,y,3,1,'#2a2422');c.set(x+1,y-1,'#2a2422');}
  }else if(kind==='tailoring'){
    // Warm plaster over wainscot, shelves of cloth, a dress form and a rug.
    const plaster='#cdbb9c',plasterLight='#e0d2b6',plasterDark='#b3a080';
    for(let y=0;y<30;y++)for(let x=0;x<W;x++)c.set(x,y,noise(x>>2,y>>2,7)>.84?plasterLight:noise(x,y,8)>.94?plasterDark:plaster);
    planks(c,30,floorY,'#7d5a38','#96704a','#5a3c22',11,9);
    c.rect(0,29,W,2,'#5a3c22');c.rect(0,29,W,1,'#a67c4e');
    c.rect(0,0,W,3,WOOD_DARK);c.rect(0,2,W,1,WOOD);
    windowPane(c,18,7,15,13,'#86c9e6','#d9f0f2',WOOD_DARK,WOOD_LIGHT);
    // Curtains.
    for(const [x,flip] of [[14,1],[34,-1]])for(let y=5;y<24;y++){c.rect(x,y,4,1,y%4===0?'#8a2c3a':'#b5485a');c.set(x+(flip>0?0:3),y,'#d0707e');}
    c.rect(13,4,26,1,'#d6b47a');
    lightShaft(c,20,21,14,18,mix(plasterLight,'#fff6d6',.6),floorY);
    // Shelves of folded cloth.
    const bolts=['#b5485a','#5a6aa8','#5fb04a','#f0cc5a','#8a72c4','#e8dcc0','#49b394','#d0604c','#3c4878'];
    for(const [y,start] of [[9,0],[18,4]]){
      shelf(c,132,y+5,58);
      for(let i=0;i<8;i++){const tone=bolts[(i+start)%bolts.length],x=134+i*7;c.rect(x,y,5,5,tone);c.rect(x,y,5,1,mix(tone,'#ffffff',.35));c.rect(x,y+2,5,1,mix(tone,INK,.25));c.rect(x+4,y,1,5,mix(tone,INK,.35));}
    }
    // Thread rack.
    c.rect(96,10,30,1,WOOD_LIGHT);for(let i=0;i<6;i++){const tone=bolts[(i*2+1)%bolts.length];c.rect(98+i*5,6,3,4,tone);c.rect(98+i*5,6,3,1,mix(tone,'#ffffff',.4));c.rect(99+i*5,5,1,1,WOOD);}
    // Dress form.
    c.rect(161,floorY-14,1,14,WOOD_DARK);c.rect(157,floorY-1,9,1,WOOD_DARK);
    c.ellipse(161,floorY-21,4.5,6,'#e8dcc0');c.ellipse(160,floorY-22,3,4.4,'#f6eedc');c.rect(159,floorY-28,4,2,'#e8dcc0');c.rect(160,floorY-30,2,2,WOOD);
    c.line(157,floorY-23,165,floorY-18,'#f0cc5a');
    // Floorboards and a rug under the table.
    planks(c,floorY,SCENE.height,'#8a6844','#a67c4e','#5a3c22',13,23);c.rect(0,floorY,W,1,'#b98b52');
    for(let y=floorY+2;y<floorY+8;y++)for(let x=60;x<132;x++)c.set(x,y,y===floorY+2||y===floorY+7||x<62||x>129?'#8a2c3a':(x+y)%6===0?'#f0cc5a':'#b5485a');
    // Basket of scraps.
    c.rect(44,floorY-5,11,6,'#a8834e');for(let x=44;x<55;x+=2)c.rect(x,floorY-5,1,6,'#d6b47a');c.rect(46,floorY-7,3,2,'#5a6aa8');c.rect(50,floorY-8,3,3,'#5fb04a');
  }else{
    // An apothecary: dark panelling, bottles, hanging herbs, a candle-lit desk.
    planks(c,0,floorY,'#33423f','#40524e','#232e2c',15,12);
    c.rect(0,0,W,3,WOOD_DARK);c.rect(0,2,W,1,WOOD);
    windowPane(c,146,7,13,11,'#3a4a7a','#8a9ad0',WOOD_DARK,WOOD);
    c.set(155,10,'#fff6d6');c.set(149,13,'#ffffff');
    lightShaft(c,146,19,12,-14,'#4a5e66',floorY);
    // Bottles in every colour.
    const tones=[['#c9423a','#f08a6a'],['#49c2b1','#b6fff0'],['#8a72c4','#e0d6f5'],['#f0b63e','#fff0a8'],['#5fb04a','#a6e06a'],['#5f9ac6','#d7ebf6']];
    for(const [y,start] of [[12,0],[23,3],[34,1]]){
      shelf(c,166,y,30);
      for(let i=0;i<7;i++){const [tone,light]=tones[(i+start)%tones.length];bottle(c,168+i*4,y,3+((i+start)%3),tone,light);}
    }
    // Herb bundles drying on a line.
    c.line(56,6,138,8,'#d6c08a');
    for(const [x,tone,bloom] of [[62,'#5fb04a','#bfeaf2'],[74,'#49b394','#c9a6f0'],[88,'#a9c4b0','#f0b63e'],[104,'#5f9a6a','#8a72c4'],[120,'#6fb8b0','#ffffff'],[132,'#d9a83a','#f0763a']]){
      const y=7+Math.round((x-56)/41);
      c.rect(x,y,1,2,'#d6c08a');c.rect(x-1,y+2,3,5,tone);c.rect(x-2,y+5,5,3,mix(tone,INK,.2));c.set(x-1,y+8,bloom);c.set(x+1,y+7,bloom);c.set(x,y+9,bloom);
    }
    // Desk with books, a mortar and a candle.
    c.rect(14,31,34,2,WOOD);c.rect(14,31,34,1,WOOD_LIGHT);for(const x of [16,44]){c.rect(x,33,2,floorY-33,WOOD);c.rect(x+1,33,1,floorY-33,WOOD_DARK);}
    for(const [x,w,h,tone] of [[17,3,6,'#8a2c3a'],[20,2,7,'#3c4878'],[22,4,5,'#5a4a2a']]){c.rect(x,31-h,w,h,tone);c.rect(x,31-h,1,h,mix(tone,'#ffffff',.3));}
    glow(c,30,26,11,'#4a4a3a',.6);glow(c,30,26,6,'#6a6040',.7);
    c.rect(29,28,2,3,'#f0e6d0');c.set(30,27,'#ffc24a');c.set(30,26,'#fff2a8');
    c.rect(37,28,6,3,'#8b95a3');c.rect(37,28,6,1,'#c4ccd6');c.line(42,27,45,23,WOOD_LIGHT);
    // Flagstones, darker toward the edges.
    for(let y=floorY;y<SCENE.height;y++)for(let x=0;x<W;x++){
      const row=Math.floor((y-floorY)/4),edge=(x+(row%2?9:0))%19===0||(y-floorY)%4===0;
      c.set(x,y,y===floorY?'#6a7470':edge?'#232a29':noise(x>>3,row,6)>.7?'#4a5653':'#3a4542');
    }
    glow(c,101,floorY+3,13,'#5a4a3c',.45);
  }
  // A dark fringe along the bottom edge frames the room the way it frames the outdoor scenes.
  for(let x=0;x<W;x++){const edge=Math.max(0,1-Math.min(x,W-1-x)/30),h=Math.floor(edge*3.4+noise(x,91,17)*.9);if(h>0)for(let y=SCENE.height-h;y<SCENE.height;y++)c.set(x,y,mix(c.get(x,y),INK,.55));}
  return c;
}

/** Where each station stands, derived from the clip's own contact point. */
export function workshopLayout(){
  const smith=smithingFrames(),tailor=tailoringFrames(),brew=alchemyFrames(),cook=cookingFrames(),charm=enchantingFrames();
  const fry=scenePoint(cook.contact),focus=scenePoint(charm.contact);
  const hit=scenePoint(smith.contact),stitch=scenePoint(tailor.contact),drop=scenePoint(brew.contact);
  // Every station stands on the floor; the clips are posed so the tool meets its top.
  const onFloor=height=>SCENE.ground+1-height;
  const anvilAt={left:hit[0]-5,top:onFloor(10)},tableAt={left:stitch[0]-6,top:onFloor(12)},potAt={left:drop[0]-10,top:onFloor(11)};
  return {
    clips:{smithing:smith,tailoring:tailor,alchemy:brew,cooking:cook,enchanting:charm},
    cooking:{contact:fry,station:{left:fry[0]-15,top:onFloor(12)},work:{left:fry[0]-4,top:onFloor(12)}},
    enchanting:{contact:focus,station:{left:focus[0]-8,top:onFloor(13)},work:{left:focus[0]-3,top:focus[1]-4}},
    smithing:{contact:hit,station:anvilAt,work:{left:hit[0]-3,top:anvilAt.top-2}},
    tailoring:{contact:stitch,station:tableAt,work:{left:stitch[0]-4,top:tableAt.top}},
    alchemy:{contact:drop,station:potAt,work:{left:potAt.left+3,top:potAt.top}},
  };
}

// ---------------------------------------------------------------- kitchen and enchanter's study
/** Cooking: work the spatula under the food, flip it, settle it back in the pan. */
export function cookingFrames(){
  const pan=[35,26];
  const poses=[
    {angle:52,grip:[27,21]},
    {angle:44,grip:[28,22],lean:1},
    {angle:24,grip:[29,22],lean:1,headTilt:1},
    {angle:-12,grip:[28,19]},
    {angle:30,grip:[28,21],lean:1},
    {angle:55,grip:[27,22]},
  ];
  const frames=poses.map(pose=>frame({tool:'spatula',...pose}));
  return {frames:frames.map(f=>f.canvas),durationsMs:[240,180,130,170,200,240],impactFrame:3,contact:pan};
}
/** Enchanting: draw the wand back, gather, and cast at the crystal with the free hand held out to steady it. */
export function enchantingFrames(){
  const crystal=[38,17],steady=[30,24];
  const poses=[
    {angle:-30,grip:[26,22]},
    {angle:-58,grip:[25,20],lean:-1},
    {angle:-82,grip:[25,18],lean:-1,headTilt:-1},
    {angle:-24,grip:[27,19],lean:1},
    {angle:-8,grip:[28,20],lean:1},
    {angle:-16,grip:[27,21]},
  ];
  const frames=poses.map((pose,index)=>frame({tool:'wand',...pose,reach:steady},(canvas,P,tool)=>{
    // The wand tip flares on the cast and for a beat after it.
    if(index>=4){canvas.set(tool.tip[0]+1,tool.tip[1]-1,P.A);canvas.set(tool.tip[0]+2,tool.tip[1],P.A);if(index===4)canvas.set(tool.tip[0]+1,tool.tip[1]+1,P.a);}
  }));
  return {frames:frames.map(f=>f.canvas),durationsMs:[260,180,220,90,260,200],impactFrame:4,contact:crystal};
}

/** An iron range with a lit firebox and a pan on the hob. The food sits in the pan's top rows. */
export function stove(){
  const c=new PixelCanvas(24,12);
  c.rect(1,3,22,9,IRON_DARK);c.rect(1,3,22,1,IRON_LIGHT);c.rect(2,4,20,1,IRON);c.rect(21,4,2,8,'#22252b');
  c.rect(5,6,12,5,'#2a1c1c');c.rect(5,6,12,1,IRON);for(const [x,y,tone] of [[7,9,'#ff7a3c'],[9,8,'#ffd08a'],[11,9,'#ff7a3c'],[13,8,'#ffb04a'],[14,10,'#ff7a3c'],[8,10,'#c2553a']])c.set(x,y,tone);
  c.set(19,7,IRON_LIGHT);c.set(19,9,IRON_LIGHT);
  // The pan and its handle.
  c.rect(9,1,12,2,'#2e323a');c.rect(9,1,12,1,IRON);c.rect(3,1,6,1,WOOD);c.set(3,1,WOOD_LIGHT);
  return c.outline(INK);
}
/** Whatever is frying. */
export function workFood(){const c=new PixelCanvas(8,2);c.rect(1,0,6,1,WHITE());c.rect(0,1,8,1,WHITE(215));c.set(2,0,WHITE(150));c.set(6,1,WHITE(160));return c;}
/** A served dish: the food takes the tint, the bowl is ink. */
export function dish(){
  return product(11,8,(c,w)=>{c.rect(3,1,5,1,w);c.rect(2,2,7,2,w);},line=>{
    line.rect(0,4,11,1,[240,232,214,255]);line.rect(1,5,9,2,[204,192,166,255]);line.rect(1,5,9,1,[226,216,192,255]);line.rect(3,7,5,1,[138,128,112,255]);
    line.set(4,1,WHITE(150));
  });
}

const STONE='#5a5f78',STONE_LIGHT='#8088a6',STONE_DARK='#3a3e54',RUNE='#8fd6ff';
/** A rune-cut plinth. The crystal hangs in the air above it. */
export function plinth(){
  const c=new PixelCanvas(16,13);
  c.rect(2,0,12,2,STONE);c.rect(2,0,12,1,STONE_LIGHT);c.rect(4,2,8,8,STONE);c.rect(4,2,2,8,STONE_LIGHT);c.rect(10,2,2,8,STONE_DARK);
  c.rect(1,10,14,3,STONE);c.rect(1,10,14,1,STONE_LIGHT);c.rect(12,11,3,2,STONE_DARK);
  for(const [x,y] of [[7,3],[8,4],[7,5],[6,6],[7,7],[8,7]])c.set(x,y,RUNE);
  return c.outline(INK);
}
/** The crystal being charged. */
export function workCrystal(){
  const c=new PixelCanvas(7,9),rows=[1,3,5,7,7,5,5,3,1];
  rows.forEach((w,y)=>{const x=(7-w)/2;c.rect(x,y,w,1,WHITE(225));c.set(x,y,WHITE());if(w>3)c.set(x+w-1,y,WHITE(150));});
  c.rect(2,2,1,3,WHITE());c.set(3,1,WHITE());
  return c;
}
export function gem(){
  return product(9,9,(c,w)=>{[3,5,7,7,5,3,1].forEach((width,y)=>c.rect((9-width)/2,y+1,width,1,w));},line=>{
    line.set(3,2,WHITE(210));line.set(2,3,WHITE(210));line.set(3,3,WHITE(130));line.set(6,4,[26,21,32,70]);line.set(5,5,[26,21,32,70]);line.set(4,6,[26,21,32,70]);
  });
}

function fringe(c){
  const W=c.width;
  for(let x=0;x<W;x++){const edge=Math.max(0,1-Math.min(x,W-1-x)/30),h=Math.floor(edge*3.4+noise(x,91,17)*.9);if(h>0)for(let y=SCENE.height-h;y<SCENE.height;y++)c.set(x,y,mix(c.get(x,y),INK,.55));}
  return c;
}
function kitchen(){
  const c=new PixelCanvas(SCENE.width,SCENE.height),W=SCENE.width,floorY=SCENE.ground-2;
  // Warm plaster over a half-timbered frame.
  for(let y=0;y<floorY;y++)for(let x=0;x<W;x++)c.set(x,y,noise(x>>2,y>>2,21)>.8?'#e2cfa4':noise(x,y,22)>.985?'#b89c6c':'#d2bd90');
  c.rect(0,0,W,3,WOOD_DARK);c.rect(0,2,W,1,WOOD);for(const x of [0,58,134])c.rect(x,3,2,floorY-3,WOOD_DARK);
  for(let y=floorY-12;y<floorY;y++)for(let x=0;x<W;x++)c.set(x,y,(y-floorY+12)%4===0||(x+(Math.floor((y-floorY+12)/4)%2?4:0))%8===0?'#8a7a66':'#b8a88c');
  c.rect(0,floorY-13,W,1,WOOD);
  windowPane(c,18,7,13,11,'#8fcbe6','#dff2f4',WOOD_DARK,WOOD);
  lightShaft(c,20,19,12,16,'#f4e6b8',floorY);
  // Pans and ladles on a rail.
  c.rect(70,8,52,1,IRON_LIGHT);
  for(const [x,kind] of [[75,0],[84,1],[93,0],[103,2],[113,1]]){
    c.rect(x,9,1,3,IRON);
    if(kind===0){c.ellipse(x,15,3.4,3,'#b0683a');c.ellipse(x-.5,14.5,2.2,1.8,'#d98a4e');}
    else if(kind===1){c.rect(x,12,1,5,WOOD);c.rect(x-1,17,3,2,IRON_LIGHT);}
    else{c.ellipse(x,15,3,3,IRON_DARK);c.ellipse(x-.5,14.5,1.8,1.6,IRON);}
  }
  // Strings of garlic and peppers.
  for(const [x,tone,light] of [[44,'#efe6d2','#ffffff'],[51,'#c2352c','#f0624a']]){c.rect(x,3,1,3,'#d6c08a');for(let i=0;i<4;i++){c.rect(x-1+(i%2),6+i*3,2,2,tone);c.set(x-1+(i%2),6+i*3,light);}}
  // The bread oven: a brick dome with a glowing mouth and a flue.
  const brick='#a2573f',brickLight='#c9785a',brickDark='#6a3226';
  c.rect(160,0,8,12,brickDark);c.rect(161,0,2,12,brick);
  for(let y=10;y<floorY;y++)for(let x=144;x<190;x++){
    const half=23,dx=Math.abs(x-167),top=10+Math.round(Math.max(0,(dx/half)**3)*14);
    if(y<top)continue;
    const row=Math.floor(y/3),edge=(x+(row%2?3:0))%7===0||y%3===0;
    c.set(x,y,edge?brickDark:noise(x>>2,row,23)>.72?brickLight:brick);
  }
  c.ellipse(168,37,9,7,'#1c1210');c.rect(159,37,19,floorY-37,'#1c1210');
  glow(c,168,38,7,'#c2452a',.9);glow(c,168,39,4,'#ff9a3c',.9);c.rect(165,39,6,2,'#ffd08a');c.rect(166,38,3,1,'#fff2c4');
  c.rect(156,floorY-1,25,1,brickLight);
  // Shelf of jars and a loaf.
  shelf(c,62,26,34);
  for(const [x,h,tone] of [[64,5,'#c9a24a'],[69,4,'#8a5a3a'],[74,6,'#7fae5a'],[80,4,'#c2352c'],[86,5,'#e8dcc0']]){c.rect(x,26-h,4,h,tone);c.rect(x,26-h,4,1,mix(tone,'#ffffff',.4));c.rect(x,26-h-1,4,1,WOOD_LIGHT);c.rect(x+3,26-h,1,h,mix(tone,INK,.3));}
  // Prep table with vegetables.
  c.rect(20,33,30,2,WOOD);c.rect(20,33,30,1,WOOD_LIGHT);for(const x of [22,46]){c.rect(x,35,2,floorY-35,WOOD);c.rect(x+1,35,1,floorY-35,WOOD_DARK);}
  c.ellipse(27,31,3,2,'#e07a3a');c.set(26,30,'#ffb04a');c.rect(26,28,2,1,'#5fb04a');c.ellipse(35,31,2.6,2,'#c2352c');c.set(34,30,'#f0624a');c.rect(40,29,6,4,'#d9b06a');c.rect(40,29,6,1,'#f0d08a');
  // Terracotta tiles.
  for(let y=floorY;y<SCENE.height;y++)for(let x=0;x<W;x++){
    const row=Math.floor((y-floorY)/3),edge=(x+(row%2?6:0))%12===0||(y-floorY)%3===0;
    c.set(x,y,y===floorY?'#d09a6a':edge?'#6a3a2a':noise(x>>3,row,24)>.7?'#b8683e':'#a2573a');
  }
  glow(c,168,floorY+3,12,'#c9785a',.4);
  return fringe(c);
}
function study(){
  const c=new PixelCanvas(SCENE.width,SCENE.height),W=SCENE.width,floorY=SCENE.ground-2;
  // Midnight stone, cut in large blocks.
  for(let y=0;y<floorY;y++)for(let x=0;x<W;x++){
    const row=Math.floor(y/8),offset=row%2?8:0,edge=(x+offset)%16===0||y%8===0;
    c.set(x,y,edge?'#1c1e34':noise(Math.floor((x+offset)/16),row,31)>.7?'#34385a':'#2a2d4a');
  }
  c.rect(0,0,W,3,'#14152a');c.rect(0,2,W,1,'#3a3e64');
  // A tall window on a night sky.
  windowPane(c,150,6,13,13,'#141a3c','#2c3a7a','#14152a','#4a4e7a');
  for(const [x,y] of [[152,8],[158,11],[154,15],[160,7]])c.set(x,y,'#ffffff');c.set(156,9,'#fff2a8');
  lightShaft(c,150,20,12,-14,'#3a4470',floorY);
  // A rune circle carved into the wall behind the plinth.
  for(let a=0;a<360;a+=3){const r=rad(a);c.set(102+Math.cos(r)*15,20+Math.sin(r)*13,a%24<15?'#5f86c6':'#3a4a86');if(a%45===0)c.set(102+Math.cos(r)*11,20+Math.sin(r)*9.5,RUNE);}
  for(let a=0;a<360;a+=6){const r=rad(a);c.set(102+Math.cos(r)*8,20+Math.sin(r)*7,'#3a4a86');}
  for(const [x,y] of [[102,8],[102,32],[88,20],[116,20]]){c.set(x,y,RUNE);c.set(x,y+1,'#5f86c6');}
  // Bookshelves.
  c.rect(170,6,26,floorY-6,'#2c2030');c.rect(170,6,26,1,'#5a4460');c.rect(170,6,1,floorY-6,'#5a4460');
  const spines=['#8a2c3a','#3c4878','#5a4a2a','#3f6a4a','#6a4690','#b0883a'];
  for(const y of [8,18,28,38]){
    let x=172;for(let i=0;x<194;i++){const w=2+((i*7+y)%2),h=6+((i*5+y)%3),tone=spines[(i+y)%spines.length];c.rect(x,y+9-h,w,h,tone);c.set(x,y+9-h,mix(tone,'#ffffff',.35));x+=w+((i+y)%4===0?1:0);}
    c.rect(171,y+9,24,1,'#5a4460');
  }
  // A reading desk with candles and an open tome.
  c.rect(24,31,34,2,'#3a2a3c');c.rect(24,31,34,1,'#5a4460');for(const x of [26,54]){c.rect(x,33,2,floorY-33,'#3a2a3c');c.rect(x+1,33,1,floorY-33,'#241a28');}
  glow(c,40,25,12,'#3c3a5c',.6);glow(c,40,25,6,'#5c5470',.7);
  for(const [x,h] of [[39,5],[43,3]]){c.rect(x,31-h,2,h,'#f0e6d0');c.set(x,31-h-1,'#ffc24a');c.set(x,31-h-2,'#fff2a8');}
  c.rect(28,29,8,2,'#e8dcc0');c.rect(32,29,1,2,'#8a7a5a');c.rect(28,29,8,1,'#ffffff');c.rect(48,27,3,4,'#8f7fd0');c.set(48,27,'#e0d6f5');
  // Flagstones with a faint circle under the plinth.
  for(let y=floorY;y<SCENE.height;y++)for(let x=0;x<W;x++){
    const row=Math.floor((y-floorY)/4),edge=(x+(row%2?10:0))%21===0||(y-floorY)%4===0;
    c.set(x,y,y===floorY?'#5a5f8a':edge?'#16172c':noise(x>>3,row,32)>.7?'#34385a':'#2a2d48');
  }
  for(let a=0;a<360;a+=4){const r=rad(a);const x=102+Math.cos(r)*20,y=floorY+4+Math.sin(r)*3;if(y>floorY)c.set(x,y,a%16<10?'#5f86c6':'#3a4a86');}
  return fringe(c);
}
const rad=degrees=>degrees*Math.PI/180;
