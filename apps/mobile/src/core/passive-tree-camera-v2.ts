/** Pure camera math for the isolated passive tree. No navigation or game state. */
export type TreePoint={x:number;y:number};
export type TreeViewport={width:number;height:number};
export type TreeCamera={zoom:number;x:number;y:number};
export const FIT_TREE_CAMERA:TreeCamera={zoom:1,x:0,y:0};
export const TREE_ZOOM_MIN=1,TREE_ZOOM_MAX=7;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export const treeRadius=(size:TreeViewport)=>Math.max(1,Math.min(size.width,size.height)*.45);
export function boundTreeCamera(camera:TreeCamera,size:TreeViewport):TreeCamera{
 const zoom=clamp(Number.isFinite(camera.zoom)?camera.zoom:1,TREE_ZOOM_MIN,TREE_ZOOM_MAX);
 const r=treeRadius(size)*zoom;
 // Fit never drifts. At higher zoom every outer node can be centered.
 const margin=(zoom-1)/Math.max(1,zoom-1);
 const limitX=r*margin,limitY=r*margin;
 return {zoom,x:clamp(Number.isFinite(camera.x)?camera.x:0,-limitX,limitX),y:clamp(Number.isFinite(camera.y)?camera.y:0,-limitY,limitY)};
}
export function treeScreenPoint(point:TreePoint,camera:TreeCamera,size:TreeViewport):TreePoint{
 const r=treeRadius(size)*camera.zoom;
 return {x:size.width/2+camera.x+point.x*r,y:size.height/2+camera.y+point.y*r};
}
export function panTree(camera:TreeCamera,delta:TreePoint,size:TreeViewport){
 return boundTreeCamera({...camera,x:camera.x+delta.x,y:camera.y+delta.y},size);
}
export function zoomTree(camera:TreeCamera,zoom:number,anchor:TreePoint,size:TreeViewport,target=anchor){
 const next=clamp(Number.isFinite(zoom)?zoom:camera.zoom,TREE_ZOOM_MIN,TREE_ZOOM_MAX),ratio=next/camera.zoom;
 return boundTreeCamera({zoom:next,x:target.x-size.width/2-(anchor.x-size.width/2-camera.x)*ratio,
 y:target.y-size.height/2-(anchor.y-size.height/2-camera.y)*ratio},size);
}
export function focusTree(point:TreePoint,zoom:number,size:TreeViewport){
 const z=clamp(Number.isFinite(zoom)?zoom:1,TREE_ZOOM_MIN,TREE_ZOOM_MAX),r=treeRadius(size)*z;
 return boundTreeCamera({zoom:z,x:-point.x*r,y:-point.y*r},size);
}
export function nearestTreeNode<T extends TreePoint&{id:string}>(nodes:readonly T[],point:TreePoint,camera:TreeCamera,size:TreeViewport,maxDistance=18):T|undefined{
 let nearest:T|undefined,best=maxDistance*maxDistance;
 for(const n of nodes){const p=treeScreenPoint(n,camera,size),d=(p.x-point.x)**2+(p.y-point.y)**2;
  if(d<best){best=d;nearest=n;}}
 return nearest;
}
export function touchGeometry(points:readonly TreePoint[]){
 if(points.length===0)return null;
 const a=points[0],b=points[1];
 return b?{center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),count:2}
  :{center:a,distance:1,count:1};
}

/** Fixed-size screen labels are only emitted near a selected node, at detail
 * zoom, and inside the viewport. No overlapping labels or graph mutation. */
export function treeDetailLabels<T extends TreePoint&{id:string;allocated:boolean;canAllocate:boolean;root:boolean}>(nodes:readonly T[],neighbors:ReadonlySet<string>,focus:string|null,camera:TreeCamera,size:TreeViewport){
 if(camera.zoom<3||!focus)return [];
 const items=nodes.filter(n=>n.id===focus||neighbors.has(n.id)).map(n=>({node:n,...treeScreenPoint(n,camera,size)}))
 .filter(n=>n.x>=28&&n.x<=size.width-28&&n.y>=12&&n.y<=size.height-30)
 .sort((a,b)=>Number(b.node.id===focus)-Number(a.node.id===focus)||Number(b.node.canAllocate)-Number(a.node.canAllocate)||Number(b.node.allocated)-Number(a.node.allocated)||a.node.id.localeCompare(b.node.id));
 const accepted:typeof items=[];
 for(const n of items){if(accepted.length>=6)break;
  if(!accepted.some(a=>Math.abs(a.x-n.x)<62&&Math.abs(a.y-n.y)<30))accepted.push(n);}
 return accepted;
}
