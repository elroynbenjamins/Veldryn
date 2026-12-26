/** Two same-ID Party frames share the shop/profile artwork and verified straight opaque exterior.
 * Pixel alpha was decoded and inspected at export (outer four source pixels fully opaque, transparent
 * center); checksums bind that exact export so a later image change cannot silently reintroduce bleed. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=path.resolve(__dirname,'../src'),cache=new Map();
const image=props=>React.createElement('Image',props);
image.resolveAssetSource=()=>({width:1024,height:576});
const native={View:'View',Image:image,StyleSheet:{absoluteFill:{position:'absolute',top:0,bottom:0,left:0,right:0}}};
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>{
  if(name==='react-native')return native;
  if(!name.startsWith('.'))return require(name);
  if(/\.(webp|png)$/.test(name))return path.resolve(path.dirname(file),name);
  if(name.endsWith('profile-standard-replacement-frames'))return {STANDARD_REWORK_FRAME_REVIEW:[]};
  if(name.endsWith('event-decoration-assets-active'))return {EVENT_DECORATIONS:[]};
  if(name.endsWith('profile-cosmetic-wave2-assets'))return {WAVE2_ART:[]};
  const target=path.resolve(path.dirname(file),name);
  return load(fs.existsSync(target+'.ts')?target+'.ts':target+'.tsx');
 });
 return mod.exports;
}
const {PARTY_EVENT_BORDER_ART}=load(path.join(src,'theme/party-event-cosmetic-art.ts'));
const {partySigilOfferArt}=load(path.join(src,'theme/party-event-art.ts'));
const {profileBorderSourceById}=load(path.join(src,'theme/profile-border-assets.ts'));
const {ProfileFrameOverlay}=load(path.join(src,'components/ProfileFrameOverlay.tsx'));
const rows=[
 {id:'party:broken-caravan:lantern-frame',offer:'psigil_caravan_border',file:'party-broken-caravan-lantern-frame.webp',sha:'eac91fd69b7a21ebfb77fd4a06239615a1e943c36d51b2b0a8c0f3b58663d10b'},
 {id:'party:nightfall-hunt:moonfang-frame',offer:'psigil_nightfall_border',file:'party-nightfall-hunt-moonfang-frame.webp',sha:'84e43df275a9eb8d51fb35ad936cab27611d09807b7cb60a00aa39785fde7fb4'},
];
for(const row of rows){
 const source=PARTY_EVENT_BORDER_ART.find(([id])=>id===row.id)?.[1];
 assert.equal(path.basename(source),row.file);assert.equal(profileBorderSourceById.get(row.id),source);assert.equal(partySigilOfferArt(row.offer),source);
 const bytes=fs.readFileSync(source);assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.equal(bytes.subarray(12,16).toString(),'VP8X');
 assert.equal(bytes.readUIntLE(24,3)+1,1024);assert.equal(bytes.readUIntLE(27,3)+1,576);assert.ok(bytes[20]&16,'alpha channel retained');
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),row.sha,'preserve alpha-inspected asset bytes');
}
const eps=1e-6;
function covers(spans,total){
 let right=0;for(const [a,b] of spans.sort((x,y)=>x[0]-y[0])){assert.ok(a<=right+eps,'no gap between adjacent clipped perimeter bands');right=Math.max(right,b);}
 assert.ok(Math.abs(right-total)<eps,'perimeter fully covered');
}
async function run(){
 for(const row of rows)for(const [width,height,sceneSafe] of [[358,168,true],[300,205,true],[104,104,false],[104,58,false]]){
  let tree;const source=profileBorderSourceById.get(row.id);
  await act(async()=>{tree=create(React.createElement(ProfileFrameOverlay,{source,sceneSafe,borderId:row.id}))});
  const outer=tree.root.findAllByType('View')[0];assert.equal(outer.props.pointerEvents,'none');assert.equal(outer.props.accessible,false);
  await act(async()=>outer.props.onLayout({nativeEvent:{layout:{width,height}}}));
  const pieces=tree.root.findAllByType('View').filter(view=>view.props.style?.overflow==='hidden');
  const styles=pieces.map(p=>p.props.style);
  assert.ok(styles.length>=16);for(const p of pieces){const img=p.findByType('Image');assert.equal(img.props.source,source);assert.equal(img.props.resizeMode,'stretch');assert.equal(img.props.accessible,false);}
  covers(styles.filter(s=>s.top<eps).map(s=>[s.left,s.left+s.width]),width);
  covers(styles.filter(s=>Math.abs(s.top+s.height-height)<eps).map(s=>[s.left,s.left+s.width]),width);
  covers(styles.filter(s=>s.left<eps).map(s=>[s.top,s.top+s.height]),height);
  covers(styles.filter(s=>Math.abs(s.left+s.width-width)<eps).map(s=>[s.top,s.top+s.height]),height);
  assert.ok(styles.every(s=>s.left>=0&&s.top>=0&&s.left+s.width<=width+eps&&s.top+s.height<=height+eps),'no segment outside the outer rectangle');
  await act(async()=>tree.unmount());
 }
 console.log('PASS Party straight frames: same cosmetic/shop ID mappings, both 1024×576 alpha-inspected export hashes, mounted perimeter clipping at four sizes');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
