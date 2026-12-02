import {CRIMSON_GLOWS,CRIMSON_TRACKS,CRIMSON_EFFECT_PERIOD_MS,CRIMSON_GLOW_PERIOD_MS} from '../src/dev/crimson-oath-motion-review';
import {STORMFORGED_GLOWS,STORMFORGED_TRACKS,STORMFORGED_EFFECT_PERIOD_MS,STORMFORGED_GLOW_PERIOD_MS} from '../src/dev/stormforged-motion-review';
import {PROFILE_COSMETIC_RUNTIME} from '../src/theme/profile-cosmetic-runtime-v1';
import {cosmeticGlowOpacity,MOTION_STEPS,sampleCosmeticTrack,samplePresentedCosmeticTrack,standardCosmeticTracks,samplePresentedCosmeticGlow,signatureFrameTimeline,ambientFrameTimeline,standardSignatureMoment,standardOrnamentFrame,standardSignaturePhase,standardSignatureFrame,signatureSceneFrameTimeline,standardTrackInterpolation,standardTrackWrapTimes,type MotionProfile,type MotionTrack} from '../src/core/profile-cosmetic-motion-v2';
import {profileSceneFrameSegments} from '../src/core/profile-frame-layout';
import {WAVE2_SETS,WAVE2_READY_SET_IDS} from '../src/core/profile-cosmetic-wave2';
import {wardrobeVisualSections,wardrobeVisualTier,wardrobeCollectionLabel,wardrobeCollectionName} from '../src/components/profile/wardrobe-visual-tiers';
import {PROFILE_COSMETIC_PORTRAITS} from '../src/core/profile-cosmetic-icons';
import {PREMIUM_PROFILE_COSMETICS} from '../src/core/profile-premium-cosmetics';
import type {WardrobeRow} from '../src/core/profile-wardrobe';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
function ok(value:unknown,message:string){if(!value)throw new Error(message);}
type Glow={periodMs:number;phaseMs:number;peakOpacity:number};
type ManifestGlow=Glow&{sourceRect?:number[]};
type ManifestTrack=MotionTrack&{sprite:string};
type Motion={collection:string;motionProfile:MotionProfile;effectPeriodMs:number;glows:readonly Glow[];tracks:readonly MotionTrack[]};
function metrics(row:Motion,w:number,h:number){
 let area=0,opacity=0,glow=0;
 for(const t of row.tracks)for(const f of MOTION_STEPS){const p=sampleCosmeticTrack(t,f,w,h);area+=p.width*p.height*p.opacity;opacity+=p.opacity;}
 for(const g of row.glows)for(const f of MOTION_STEPS)glow+=cosmeticGlowOpacity(row.motionProfile,f,g.periodMs,g.phaseMs,g.peakOpacity);
 return {area:area/MOTION_STEPS.length,opacity:opacity/(MOTION_STEPS.length*row.tracks.length),glow:glow/(MOTION_STEPS.length*row.glows.length)};
}
const standard=PROFILE_COSMETIC_RUNTIME.filter(r=>['gloamward','frostbound','amberglass','briarbound'].includes(r.motionProfile));
ok(standard.length===4,'standard reference collections');
const registry=readFileSync('src/theme/profile-cosmetic-wave2-assets.ts','utf8');
// Normalized runtime portraits retain the manifest-pinned originals as provenance.
const normalization=JSON.parse(readFileSync('../../docs/profile-icon-normalization-v1.json','utf8')) as {icons:Array<{id:string;original_source:string;original_source_sha256:string;runtime_asset:string;runtime_asset_sha256:string;normalized_visible_span:number}>};
const normalizedById=new Map(normalization.icons.map(row=>[row.id,row]));
const activeProfiles=new Set<string>();
for(const set of WAVE2_SETS){
 const dir='assets/profile-cosmetics-wave2/'+set.id;
 if(!existsSync(dir+'/manifest.json')){
  ok(!WAVE2_READY_SET_IDS.includes(set.id),set.name+' cannot be ready without asset manifest');continue;
 }
 const manifest=JSON.parse(readFileSync(dir+'/manifest.json','utf8')) as {effectPeriodMs:number;glowClockMs:number;glows:ManifestGlow[];tracks:ManifestTrack[];files:Record<string,{size:number[];bytes:number;sha256:string}>};
 const motionProfile=set.id as MotionProfile;
 const row:Motion={collection:set.name,motionProfile,effectPeriodMs:manifest.effectPeriodMs,glows:manifest.glows,tracks:manifest.tracks};
 ok(row.glows.length===8&&row.tracks.length===5,set.name+' standard motion budget');
 ok(manifest.glowClockMs===12000&&row.effectPeriodMs>=10800&&row.effectPeriodMs<=13200,set.name+' standard cadence range');
 ok(row.glows.every(g=>g.peakOpacity===.86),set.name+' equivalent peak border visibility');
 ok(row.tracks.every(t=>t.maxDp<=18&&t.opacity>=.35&&t.opacity<=.78),set.name+' bounded particle appearance');
 for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]]){
  const ref=standard.map(s=>metrics(s,w,h)),m=metrics(row,w,h);
  for(const key of ['area','opacity','glow'] as const){
   const lo=Math.min(...ref.map(v=>v[key])),hi=Math.max(...ref.map(v=>v[key]));
   ok(Number.isFinite(m[key])&&m[key]>=lo*.85&&m[key]<=hi*1.15,set.name+' '+key+' comparable to established standard range at '+w);
  }
  for(const t of row.tracks){
   ok(JSON.stringify(sampleCosmeticTrack(t,0,w,h))===JSON.stringify(sampleCosmeticTrack(t,1,w,h)),set.name+' seamless track');
  }
 }
 const presented=standardCosmeticTracks(motionProfile,manifest.tracks);
 ok(presented.length===7&&presented.slice(0,5).every((t,i)=>t===manifest.tracks[i]),set.name+' adds two presentation-only tracks');
 ok(presented.slice(5).every(t=>manifest.tracks.some(old=>old.sprite===t.sprite)),set.name+' extra effects reuse own hashed sprites');
 for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]]){
  for(const t of presented){
   const samples=MOTION_STEPS.map(f=>samplePresentedCosmeticTrack(motionProfile,t,f,w,h));
   ok(JSON.stringify(samples[0])===JSON.stringify(samples[samples.length-1]),set.name+' presented loop closes');
   ok(samples.every(p=>p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6&&p.width<=22&&p.opacity>=0&&p.opacity<=.88&&p.scale>=.68&&p.scale<=1),set.name+' presented sprite bounds');
  }
 }
 const artStart=registry.indexOf("borderId:'"+set.borderId+"'");
 ok(artStart>=0,set.name+' native registry entry exists');
 const end=registry.indexOf('],\n}',artStart);
 const art=registry.slice(artStart,end<0?undefined:end);
 ok(art.includes("effectId:'"+set.effectId+"'"),set.name+' effect registry ID');
 ok(art.includes("motionProfile:'"+set.id+"'"),set.name+' distinct motion identity');
 const rects=[...art.matchAll(/sourceRect:\[([^\]]+)\]/g)].map(m=>m[1].split(',').map(Number));
 ok(rects.length===8,set.name+' eight actual sprite anchors');
 // Validate the actual native source, not only the descriptive manifest. The
 // generated registry deliberately uses one single-line object per glow/track.
 const actualGlows=[...art.matchAll(/source:require\('([^']+)'\),sourceRect:\[([^\]]+)\],periodMs:([\d.]+),phaseMs:([\d.]+),peakOpacity:([\d.]+)/g)].map(m=>({source:m[1],sourceRect:m[2].split(',').map(Number),periodMs:Number(m[3]),phaseMs:Number(m[4]),peakOpacity:Number(m[5])}));
 const actualTracks=[...art.matchAll(/source:require\('([^']+)'\),points:(\[\[.*?\]\]),phase:([\d.]+),width:([\d.]+),maxDp:([\d.]+),opacity:([\d.]+),rotation:(-?[\d.]+),cycles:([\d.]+)/g)].map(m=>({source:m[1],points:JSON.parse(m[2]),phase:Number(m[3]),width:Number(m[4]),maxDp:Number(m[5]),opacity:Number(m[6]),rotation:Number(m[7]),cycles:Number(m[8])}));
 const prefix='../../'+dir+'/';
 ok(actualGlows.length===manifest.glows.length&&actualTracks.length===manifest.tracks.length,set.name+' runtime node counts match manifest');
 ok(art.includes('effectPeriodMs:'+manifest.effectPeriodMs+','),set.name+' native period matches manifest');
 const knownAsset=(source:string)=>source.startsWith(prefix)&&Object.prototype.hasOwnProperty.call(manifest.files,source.slice(prefix.length));
 for(const [i,g] of actualGlows.entries()){
  const expected=manifest.glows[i];
  ok(knownAsset(g.source),set.name+' glow references its own hashed sprite');
  ok(g.periodMs===expected.periodMs&&g.phaseMs===expected.phaseMs&&g.peakOpacity===expected.peakOpacity,set.name+' actual glow curve matches manifest');
  if(expected.sourceRect)ok(JSON.stringify(g.sourceRect)===JSON.stringify(expected.sourceRect),set.name+' actual glow rectangle matches manifest');
 }
 for(const [i,t] of actualTracks.entries()){
  const {sprite,...expected}=manifest.tracks[i],{source,...actual}=t;
  ok(knownAsset(source)&&source===prefix+sprite+'.png',set.name+' track uses its own intended sprite');
  for(const key of ['points','phase','width','maxDp','opacity','rotation','cycles'] as const)ok(JSON.stringify(actual[key])===JSON.stringify(expected[key]),set.name+' actual track '+key+' matches manifest');
 }
 const requiredSources=[...art.matchAll(/(?:border|wisp|particle|staticEffect):require\('([^']+)'\)/g)].map(m=>m[1]);
 ok(requiredSources.length===4&&requiredSources.every(knownAsset),set.name+' native frame and static fallback reference hashed assets');
 for(const id of set.iconIds){
  const marker="'"+id+"':require('",start=registry.indexOf(marker);
  ok(start>=0,set.name+' portrait registered');
  const source=registry.slice(start+marker.length).split("'")[0];
  const normalized=normalizedById.get(id);
  ok(normalized,set.name+' portrait has a normalization record: '+id);
  if(!normalized)throw new Error('Missing normalization record: '+id);
  const original=normalized.original_source.replace(/^apps\/mobile\//,'');
  ok(normalized.original_source.startsWith('apps/mobile/'+dir+'/')&&knownAsset('../../'+original),set.name+' portrait retains its own manifest-pinned original');
  const originalMeta=manifest.files[original.slice(dir.length+1)];
  ok(originalMeta.sha256===normalized.original_source_sha256&&createHash('sha256').update(readFileSync(original)).digest('hex')===originalMeta.sha256,set.name+' original portrait exact hash');
  const runtimeName=id.replace(/[^a-zA-Z0-9_-]+/g,'__')+'.webp';
  ok(normalized.runtime_asset===runtimeName&&source==='../../assets/profile-icons-normalized-v1/'+runtimeName,set.name+' portrait uses its own normalized runtime asset');
  const runtimeBytes=readFileSync('assets/profile-icons-normalized-v1/'+runtimeName);
  ok(createHash('sha256').update(runtimeBytes).digest('hex')===normalized.runtime_asset_sha256,set.name+' normalized portrait exact hash');
  ok(normalized.normalized_visible_span>=.90&&normalized.normalized_visible_span<=.94,set.name+' normalized portrait framing');
 }
 for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]]){
  const segments=profileSceneFrameSegments(w,h,16/9);
  for(const [x,y,sw,sh] of rects){
   ok(x>=0&&y>=0&&x+sw<=768&&y+sh<=432,set.name+' source rectangle is valid');
   const fragments=segments.filter(p=>{
    const left=p.x+p.imageLeft+x*p.imageWidth/768,top=p.y+p.imageTop+y*p.imageHeight/432;
    return Math.min(left+sw*p.imageWidth/768,p.x+p.width)>Math.max(left,p.x)&&Math.min(top+sh*p.imageHeight/432,p.y+p.height)>Math.max(top,p.y);
   });
   ok(fragments.length===1,set.name+' visible single fragment per glow at '+w);
  }
 }
 for(const [filename,meta] of Object.entries(manifest.files)){
  const bytes=readFileSync(dir+'/'+filename);
  ok(bytes.length===meta.bytes&&createHash('sha256').update(bytes).digest('hex')===meta.sha256,set.name+' asset exact bytes: '+filename);
  ok(bytes.readUInt32BE(16)===meta.size[0]&&bytes.readUInt32BE(20)===meta.size[1]&&bytes[25]===6,set.name+' RGBA dimensions: '+filename);
 }
 ok(set.iconIds.every(id=>registry.includes("'"+id+"':require(")),set.name+' both portrait assets registered');
 activeProfiles.add(set.id);
}
ok(WAVE2_READY_SET_IDS.every(id=>activeProfiles.has(id)),'all certified sets have validated assets and motion');
const tile=(kind:WardrobeRow['kind'],id:string,unlocked=true):WardrobeRow=>({kind,id,name:id,group:'test',unlocked,equipped:false});
const clear={...tile('frame',''),clear:true};
const normal=tile('frame','frame_gloamward');
const animated=tile('frame',standard[0].borderId);
const premium=tile('frame',PREMIUM_PROFILE_COSMETICS[0].borderId,false);
const sections=wardrobeVisualSections([premium,clear,animated,normal]);
ok(sections.standard[0]===clear&&sections.standard[1]===normal,'static rows preserve order and identity');
ok(sections.animated[0]===animated&&sections.premium[0]===premium&&!premium.unlocked,'tiers do not mutate row ownership');
for(const icon of PROFILE_COSMETIC_PORTRAITS)ok(wardrobeVisualTier(tile('icon',icon.id))==='animated','matching portrait belongs to animated collection');
for(const set of PREMIUM_PROFILE_COSMETICS){
 for(const row of [tile('frame',set.borderId),tile('effect',set.effectId),tile('scene',set.backgroundId),tile('pet',set.petId)])ok(wardrobeVisualTier(row)==='premium','premium piece belongs to premium tier');
 ok(wardrobeVisualTier(tile('frame',set.fallbackBorderId))==='standard','ordinary fallback does not become premium');
}
console.log('PASS standard cosmetic parity, exact assets, tier grouping and readiness fences');

for(const set of WAVE2_SETS){
 for(const [kind,id] of [['frame',set.borderId],['effect',set.effectId],['icon',set.iconIds[0]],['icon',set.iconIds[1]]] as const)ok(wardrobeCollectionName(tile(kind,id))===set.name,'reserved set piece has consistent label without changing visibility');
}
for(const row of standard){
 ok(wardrobeCollectionName(tile('frame',row.borderId))===row.collection,'standard border label');
 ok(wardrobeCollectionName(tile('effect',row.effectId))===row.collection,'standard effect label');
}
const tide=wardrobeCollectionLabel({...tile('frame','cosmetic:tideborne:pearlframe'),name:'Tideborne Pearlframe'});
ok(tide?.short==='Tideborne'&&tide.item==='Pearlframe'&&tide.fullName==='Tideborne · Pearlframe','avoid repeated collection prefix');
const clock=wardrobeCollectionLabel({...tile('icon','cosmetic:clockwork:portrait-engineer'),name:'Covenant Engineer'});
ok(clock?.short==='Clockwork'&&clock.item==='Engineer'&&clock.collection==='Clockwork Covenant','compact label and full accessible collection');
for(const set of PREMIUM_PROFILE_COSMETICS){
 ok(wardrobeCollectionName(tile('frame',set.borderId))===set.name,'premium border label');
 ok(wardrobeCollectionName(tile('effect',set.effectId))===set.name,'premium effect label');
 ok(wardrobeCollectionName(tile('scene',set.backgroundId))===set.name,'premium scene label');
 ok(wardrobeCollectionName(tile('pet',set.petId))===set.name,'premium pet label');
 ok(!wardrobeCollectionName(tile('frame',set.fallbackBorderId)),'no set label on ordinary fallback');
}
ok(!wardrobeCollectionName(clear),'no label on clear');
console.log('PASS consistent set labels without ownership or ID changes');

 // Validate Stormforged motion authoring before bitmap import. Artwork geometry is
 // deliberately not certified here. The full manifest checks above apply after import.
const storm:Motion={collection:'Stormforged',motionProfile:'stormforged',effectPeriodMs:STORMFORGED_EFFECT_PERIOD_MS,glows:STORMFORGED_GLOWS,tracks:STORMFORGED_TRACKS};
ok(storm.glows.length===8&&storm.tracks.length===5,'Stormforged matches standard node budget');
ok(STORMFORGED_GLOW_PERIOD_MS===12000&&storm.effectPeriodMs===10800,'Stormforged shared clock and cadence');
for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]]){
 const refs=standard.map(s=>metrics(s,w,h)),m=metrics(storm,w,h);
 for(const key of ['area','opacity','glow'] as const){
  ok(m[key]>=Math.min(...refs.map(v=>v[key]))*.85&&m[key]<=Math.max(...refs.map(v=>v[key]))*1.15,'Stormforged '+key+' standard parity');
 }
 for(const t of storm.tracks){
  ok(t.maxDp<=18&&t.opacity>=.35&&t.opacity<=.78,'Stormforged bounded sprite');
  ok(JSON.stringify(sampleCosmeticTrack(t,0,w,h))===JSON.stringify(sampleCosmeticTrack(t,1,w,h)),'Stormforged closed path clock');
  for(const f of MOTION_STEPS){
   const p=sampleCosmeticTrack(t,f,w,h);
   ok(p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6,'Stormforged track stays within card');
  }
 }
}
for(const g of storm.glows){
 const samples=MOTION_STEPS.map(f=>cosmeticGlowOpacity('stormforged',f,g.periodMs,g.phaseMs,g.peakOpacity));
 ok(samples.every(v=>v>=0&&v<=.86),'Stormforged bounded glow');
 ok(samples[0]===samples[samples.length-1],'Stormforged closed glow clock');
 ok(samples.slice(1).every((v,i)=>Math.abs(v-samples[i])<.18),'Stormforged gradual glow, not abrupt strobe');
}
console.log('PASS Stormforged authoring motion parity; artwork still required');

const crimson:Motion={collection:'Crimson Oath',motionProfile:'crimson-oath',effectPeriodMs:CRIMSON_EFFECT_PERIOD_MS,glows:CRIMSON_GLOWS,tracks:CRIMSON_TRACKS};
ok(crimson.glows.length===8&&crimson.tracks.length===5,'Crimson matches standard node budget');
ok(CRIMSON_GLOW_PERIOD_MS===12000&&crimson.effectPeriodMs===13200,'Crimson shared clock and cadence');
for(const [w,h] of [[104,72],[260,174],[340,205],[480,270]]){
 const refs=standard.map(s=>metrics(s,w,h)),m=metrics(crimson,w,h);
 for(const key of ['area','opacity','glow'] as const)ok(m[key]>=Math.min(...refs.map(v=>v[key]))*.85&&m[key]<=Math.max(...refs.map(v=>v[key]))*1.15,'Crimson '+key+' standard parity');
 for(const t of crimson.tracks){
  ok(t.maxDp<=18&&t.opacity>=.35&&t.opacity<=.78,'Crimson bounded sprite');
  ok(JSON.stringify(sampleCosmeticTrack(t,0,w,h))===JSON.stringify(sampleCosmeticTrack(t,1,w,h)),'Crimson closed path clock');
  for(const f of MOTION_STEPS){
   const p=sampleCosmeticTrack(t,f,w,h);
   ok(p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6,'Crimson track stays within card');
  }
 }
}
for(const g of crimson.glows){
 const samples=MOTION_STEPS.map(f=>cosmeticGlowOpacity('crimson-oath',f,g.periodMs,g.phaseMs,g.peakOpacity));
 ok(samples.every(v=>v>=0&&v<=.86),'Crimson bounded glow');
 ok(samples[0]===samples[samples.length-1],'Crimson closed glow clock');
}
const profileIcon=readFileSync('src/components/ProfileIcon.tsx','utf8');
ok(!profileIcon.includes('ProfileFrameOverlay')&&!profileIcon.includes('profileBorderSourceById')&&!profileIcon.includes('profileBorderId'),'portrait renderer stays independent of equipped scene frames');
console.log('PASS Crimson authoring motion parity and independent icon renderer; artwork still requires review');

 // New atlas sprites are actual bundled frames, not opacity-only animation.
const signatureProfiles=['gloamward','frostbound','amberglass','briarbound','tideborne','clockwork','stormforged','crimson-oath'] as const;
const renderer=readFileSync('src/components/ProfileCosmeticMotion.tsx','utf8');
const spriteHashes=new Set<string>();
for(const profile of signatureProfiles){
 const png=readFileSync('assets/profile-cosmetics-signatures/'+profile+'.png');
 ok(png.readUInt32BE(16)===96&&png.readUInt32BE(20)===24&&png[24]===4&&png[25]===3,profile+' four 24px indexed frames');
 let pos=8,alpha=false;const idat:Buffer[]=[];
 while(pos+12<=png.length){
  const length=png.readUInt32BE(pos),tag=png.toString('ascii',pos+4,pos+8),data=png.subarray(pos+8,pos+8+length);
  if(tag==='tRNS')alpha=data[0]===0;
  if(tag==='IDAT')idat.push(data);
  pos+=length+12;
 }
 ok(alpha,profile+' atlas transparent background');
 const raw=inflateSync(Buffer.concat(idat));
 ok(raw.length===24*49,profile+' expected decoded pixel rows');
 const frames=Array.from({length:4},()=>[] as number[]);
 for(let y=0;y<24;y++){
  ok(raw[y*49]===0,profile+' unfiltered scanline');
  for(let x=0;x<96;x++){
   const packed=raw[y*49+1+Math.floor(x/2)],pixel=x%2?packed&15:packed>>4;
   frames[Math.floor(x/24)].push(pixel);
   if(x%24===0||x%24===23||y===0||y===23)ok(pixel===0,profile+' transparent frame gutter');
  }
 }
 ok(new Set(frames.map(f=>f.join(','))).size===4,profile+' all four artwork frames differ');
 ok(frames.every(f=>f.filter(Boolean).length>=30),profile+' visible frame artwork');
 ok(frames.every(f=>f.filter(v=>v>=3).length>=35&&f.filter(v=>v===5).length>=3),profile+' readable bright core and specular highlights');
 ok(frames.every(f=>f.filter(v=>v===1).length>=12),profile+' contrasting silhouette outline');
 ok(frames.slice(1).every((f,i)=>f.filter((v,j)=>v!==frames[i][j]).length>=40),profile+' strong adjacent-frame differences');

 ok(renderer.includes('profile-cosmetics-signatures/'+profile+'.png'),profile+' bundled native source');
 spriteHashes.add(createHash('sha256').update(png).digest('hex'));
 for(const [x,y] of [[.1,.1],[.9,.1],[.9,.9],[.1,.9]]){
  const samples=MOTION_STEPS.map(f=>samplePresentedCosmeticGlow(profile,f,3200,550,.86,x,y));
  ok(JSON.stringify(samples[0])===JSON.stringify(samples[samples.length-1]),profile+' border sweep seamless');
  ok(samples.every(p=>p.opacity>=0&&p.opacity<=.86&&p.scale>=.76&&p.scale<=1),profile+' border sweep contained');
  ok(samples.slice(1).every((p,i)=>Math.abs(p.opacity-samples[i].opacity)<.22),profile+' no abrupt border flash');
 }
}
ok(spriteHashes.size===8,'eight distinct signature atlases');
for(const offset of [0,3]){
 const {inputRange,frames}=signatureFrameTimeline(offset);
 ok(inputRange.length===97&&frames.length===97&&inputRange[0]===0&&inputRange[96]===1,'native frame timeline covers one loop');
 ok(frames[0]===frames[96]&&new Set(frames).size===4,'frame cycle closes and uses all four frames');
 ok(inputRange.slice(1).every((t,i)=>t>inputRange[i]),'frame timeline strictly increasing');
}
ok(renderer.includes('signatureSprite(art.motionProfile,i')&&renderer.includes('signatureSprite(runtime.motionProfile,i')&&renderer.includes('size*4,height:size,transform:[{translateX:sprite.translateX}]'),'both native scene paths use clipped sprite strips');
ok(renderer.includes('samplePresentedCosmeticGlow(art.motionProfile')&&renderer.includes('samplePresentedCosmeticGlow(runtime.motionProfile'),'both native border paths use themed sweeps');
console.log('PASS eight unique transparent signature atlases, real frames, closed native timeline and bounded border motion');

 // Phone-sized signature sprites reserve their larger footprint before sampling.
const momentShapes=new Set<string>();
for(const profile of signatureProfiles){
 const moment=MOTION_STEPS.map(f=>standardSignatureMoment(profile,f));
 ok(moment[0]===0&&moment[120]===0&&Math.max(...moment)>.95,profile+' bounded finite signature accent');
 ok(moment.every(v=>v>=0&&v<=1),profile+' signature moment range');
 momentShapes.add(moment.map(v=>v.toFixed(5)).join(','));
 for(const [w,h] of [[48,48],[64,64],[104,72],[260,174],[340,205],[480,270]]){
  const baseTrack:MotionTrack={points:[[.02,.08],[.17,.35],[.86,.94]],phase:36,width:.034,maxDp:16,opacity:.56,rotation:90,cycles:1.15};
  for(const index of [5,6]){
   const samples=MOTION_STEPS.map(f=>samplePresentedCosmeticTrack(profile,baseTrack,f,w,h,index));
   ok(JSON.stringify(samples[0])===JSON.stringify(samples[120]),profile+' compact signature closes');
   ok(samples.every(p=>p.width<=22&&p.width<=Math.min(w,h)*.18+1e-6&&p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6&&p.opacity>=0&&p.opacity<=.88&&p.scale>=.68&&p.scale<=1),profile+' compact reserved footprint and bounds');
   ok(samples[0].width>=Math.min(9,Math.min(w,h)*.18)-1e-6,profile+' minimum readable signature footprint');
  }
 }
 for(const d of [4,6,9,16]){
  const animated=Array.from({length:8},(_,i)=>i).filter(i=>standardOrnamentFrame(profile,i,d));
  ok(animated.join(',')===(d>=6?'0,4':''),profile+' maximum two ornaments with compact fallback');
 }
}
ok(momentShapes.size===8,'each standard collection has distinct signature timing');
for(const premium of ['celestial','draconic','abyssal','paradox'] as const){
 ok(standardSignatureMoment(premium,.5)===0&&!standardOrnamentFrame(premium,0,20),'premium motion excluded');
}
for(const offset of [0,3]){
 const slow=signatureFrameTimeline(offset,4);
 ok(slow.inputRange.length===49&&slow.frames[0]===slow.frames[48]&&new Set(slow.frames).size===4,'ornament uses slower closed frame timeline');
}
ok(renderer.includes('signatureSprite(art.motionProfile,index,diameter,clock,true)')&&renderer.includes('signatureSprite(runtime.motionProfile,index,bounds.width,clock,true)')&&renderer.includes('reduceMotion||pieces.length!==1?undefined')&&renderer.includes('reduceMotion||!bounds?undefined'),'both ornament renderers preserve clipping and reduced-motion gates');
ok(renderer.includes('samplePresentedCosmeticTrack(art.motionProfile,t,f,size.width,size.height,i)')&&renderer.includes('samplePresentedCosmeticTrack(runtime.motionProfile,t,f,size.width,size.height,i)'),'both scene renderers use compact signature sizing');
console.log('PASS distinct signature accents, compact footprints and bounded animated frame ornaments');

 // Choreography: the seventh-track budget is unchanged; index four becomes a
 // quiet delayed trail while both signature sprites share a local cadence.
const phaseDistance=(a:number,b:number)=>((a-b)%1+1)%1;
for(const profile of signatureProfiles){
 const source:MotionTrack={points:[[.08,.72],[.15,.42],[.25,.25],[.38,.19]],phase:36,width:.034,maxDp:16,opacity:.56,rotation:90,cycles:1.15};
 const tracks=standardCosmeticTracks(profile,Array.from({length:5},()=>source));
 ok(tracks.length===7&&tracks.slice(0,5).every(t=>t===source),profile+' choreography retains authored sources and budget');
 const echoDelay=phaseDistance(standardSignaturePhase(profile,0,5),standardSignaturePhase(profile,0,6));
 const trailDelay=phaseDistance(standardSignaturePhase(profile,0,5),standardSignaturePhase(profile,0,4));
 ok(trailDelay>=.034&&trailDelay<=.091&&echoDelay>trailDelay&&echoDelay<=.161,profile+' bounded staggered delays');
 for(const f of MOTION_STEPS){
  const lead=standardSignaturePhase(profile,f,5),echo=standardSignaturePhase(profile,f,6),trail=standardSignaturePhase(profile,f,4);
  ok(Math.abs(phaseDistance(lead,echo)-echoDelay)<1e-8&&Math.abs(phaseDistance(lead,trail)-trailDelay)<1e-8,profile+' fixed phase relationship');
 }
 for(const [w,h] of [[48,48],[104,72],[260,174],[340,205],[480,270]]){
  for(const index of [4,5,6]){
   const samples=MOTION_STEPS.map(f=>samplePresentedCosmeticTrack(profile,tracks[index],f,w,h,index));
   ok(JSON.stringify(samples[0])===JSON.stringify(samples[120]),profile+' choreographed loop closes');
   ok(samples.every(p=>p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6&&p.opacity>=0&&p.opacity<=(index===4?.44:.88)&&p.scale>=.68&&p.scale<=1),profile+' choreographed geometry and opacity bounded');
   if(index===4)ok(Math.abs(samples[0].width/samplePresentedCosmeticTrack(profile,tracks[5],0,w,h,5).width-.60)<1e-8,profile+' smaller trail footprint');
  }
 }
 for(const index of [5,6]){
  const {inputRange,frames}=signatureSceneFrameTimeline(profile,index);
  ok(inputRange[0]===0&&inputRange[inputRange.length-1]===1&&frames[0]===frames[frames.length-1],profile+' local frame cadence closes');
  ok(inputRange.length===frames.length&&inputRange.length<=74&&inputRange.slice(1).every((t,i)=>t>inputRange[i]),profile+' bounded native frame interpolation');
  ok(new Set(frames).size===4,profile+' all four artwork frames remain');
  ok(frames[0]===standardSignatureFrame(profile,0,index),profile+' phase-locked initial frame');
  // Verify held frame at each interval midpoint, excluding intentionally tiny transitions.
  for(let i=1;i<inputRange.length;i++)if(inputRange[i]-inputRange[i-1]>.0001){
   ok(frames[i]===frames[i-1]&&frames[i]===standardSignatureFrame(profile,(inputRange[i]+inputRange[i-1])/2,index),profile+' held frame follows local phase');
  }
 }
}
ok(renderer.includes('ornament?signatureFrameTimeline(index===0?0:3,4):signatureSceneFrameTimeline(profile,index)'),'native renderer uses phase-locked scene frames and retains slow ornament cadence');
console.log('PASS synchronized lead, echo and trailing particle, continuous bounded paths and phase-locked frame cadence');

 // Final presentation: a lifetime reset must happen only between two invisible keys.
for(const profile of signatureProfiles){
 const source:MotionTrack={points:[[.08,.72],[.15,.42],[.25,.25],[.38,.19]],phase:36,width:.034,maxDp:16,opacity:.56,rotation:90,cycles:1.15};
 const tracks=standardCosmeticTracks(profile,Array.from({length:5},()=>source));
 for(const [w,h] of [[48,48],[104,72],[260,174],[340,205],[480,270]]){
  for(const [index,t] of tracks.entries()){
   const wraps=standardTrackWrapTimes(profile,t,index);
   const {inputRange,samples}=standardTrackInterpolation(profile,t,w,h,index,f=>samplePresentedCosmeticTrack(profile,t,f,w,h,index));
   ok(wraps.length===1,profile+' single lifetime reset');
   ok(inputRange.length<=123&&inputRange.length===samples.length&&inputRange[0]===0&&inputRange[inputRange.length-1]===1,profile+' bounded interpolation graph');
   ok(inputRange.slice(1).every((v,i)=>v>inputRange[i]),profile+' strictly ascending motion keys');
   ok(JSON.stringify(samples[0])===JSON.stringify(samples[samples.length-1]),profile+' no outer loop seam');
   for(const wrap of wraps){
    const j=inputRange.indexOf(wrap);
    ok(j>0&&samples[j].opacity===0&&samples[j-1].opacity===0&&inputRange[j]-inputRange[j-1]<=.000041,profile+' invisible reset anchors');
   }
   ok(samples.every(p=>p.x>=-1e-6&&p.y>=-1e-6&&p.x+p.width<=w+1e-6&&p.y+p.height<=h+1e-6&&p.opacity>=0&&p.opacity<=.88),profile+' final interpolation bounds');
  }
 }
 for(const i of [5,6])ok(signatureSceneFrameTimeline(profile,i)===signatureSceneFrameTimeline(profile,i),profile+' shared immutable phase timeline');
}
for(const profile of ['celestial','draconic','abyssal','paradox'] as const){
 const t:MotionTrack={points:[[.1,.1],[.9,.9]],phase:36,width:.05,maxDp:20,opacity:.8,rotation:180,cycles:2};
 const g=standardTrackInterpolation(profile,t,340,205,4,f=>samplePresentedCosmeticTrack(profile,t,f,340,205,4));
 ok(g.inputRange.length===121&&standardTrackWrapTimes(profile,t,4).length===0&&g.samples.every((p,i)=>JSON.stringify(p)===JSON.stringify({...sampleCosmeticTrack(t,MOTION_STEPS[i],340,205),scale:1})),profile+' exact original premium grid and values');
}
ok(renderer.includes("enabled=running&&size.width>0&&size.height>0")&&renderer.includes("!active||(!running&&!reduceMotion)||!size.width||!size.height"),'no background native interpolation graphs');
ok(renderer.includes('useNativeDriver:LOOP_NATIVE_DRIVER')&&renderer.includes('StaticSignatureSprite profile={runtime.motionProfile} size={d}'),'native-device driver and static signature thumbnail');
ok(renderer.includes('standardTrackInterpolation(art.motionProfile')&&renderer.includes('standardTrackInterpolation(runtime.motionProfile'),'both scene paths hide lifetime reset');
console.log('PASS final presentation: invisible path reset, bounded native graphs, cached phase timelines and static wardrobe signature');

// Frostbound's quieter snow presentation must keep the seven native tracks and
// hide every lifetime reset, with a visibly smaller distant-particle footprint.
const frost=standard.find(r=>r.motionProfile==='frostbound')!;
const snowTracks=standardCosmeticTracks('frostbound',frost.tracks);
for(const [w,h] of [[48,48],[104,72],[340,205],[480,270]]){
 const mid=(index:number)=>samplePresentedCosmeticTrack('frostbound',snowTracks[index],.5,w,h,index,.5);
 ok(snowTracks.length===7&&mid(1).width<mid(0).width&&mid(3).width<mid(2).width,'snow has distinct distance sizes');
 ok(mid(1).opacity<=.36&&mid(4).opacity<=.26&&mid(5).opacity<=.73,'snow has restrained depth opacity');
 for(const [index,t] of snowTracks.entries()){
  const p=mid(index);
  ok(Math.abs(p.rotation)<=60&&p.scale>=.88&&p.scale<=.96+1e-8,'snow rotation and scale restrained');
  const g=standardTrackInterpolation('frostbound',t,w,h,index,f=>samplePresentedCosmeticTrack('frostbound',t,f,w,h,index));
  ok(JSON.stringify(g.samples[0])===JSON.stringify(g.samples[g.samples.length-1]),'snow closes exactly');
 }
}
for(const name of ['far','crystal','flake']){
 const png=readFileSync('assets/profile-cosmetics-frost/'+name+'.png');
 ok(png.readUInt32BE(16)===16&&png.readUInt32BE(20)===16&&png[25]===6,'snow sprite is transparent RGBA pixel art: '+name);
}
console.log('PASS Frostbound layered snowfall geometry and sprite assets');

// Original normal sets share the rendering budget, but each owns distinct ambient art.
for(const name of ['wisp','arcane-spark','ember','ember-spark','leaf','firefly']){
 const png=readFileSync('assets/profile-cosmetics-ambient/'+name+'.png');
 ok(png.readUInt32BE(16)===16&&png.readUInt32BE(20)===16&&png[25]===6,'ambient sprite RGBA dimensions: '+name);
}
const ambientNames=['wisp','arcane-spark','ember','ember-spark','leaf','firefly'];
ok(new Set(ambientNames.map(n=>createHash('sha256').update(readFileSync('assets/profile-cosmetics-ambient/'+n+'.png')).digest('hex'))).size===6,'six unique ambient sprites');
for(const profile of ['gloamward','amberglass','briarbound'] as const){
 const row=standard.find(r=>r.motionProfile===profile)!;
 const tracks=standardCosmeticTracks(profile,row.tracks);
 for(const [w,h] of [[48,48],[104,72],[340,205],[480,270]])for(const [i,t] of tracks.entries()){
  const g=standardTrackInterpolation(profile,t,w,h,i,f=>samplePresentedCosmeticTrack(profile,t,f,w,h,i));
  ok(tracks.length===7&&g.samples.every(p=>p.scale>=.84&&p.scale<=1&&p.opacity<=(i===4?.33:.78)+1e-8),'subtle normal ambient motion: '+profile);
  ok(JSON.stringify(g.samples[0])===JSON.stringify(g.samples[g.samples.length-1]),'ambient scene closes: '+profile);
 }
}
console.log('PASS distinct original standard ambient sprites and restrained motion');

// Wave 2 keeps its hashed base artwork/manifest and native budget; only its
// presentation chooses richer primary motifs and theme-specific motion.
for(const name of ['pearl-bubble','brass-gear','lightning-branch','scarlet-petal']){
 const png=readFileSync('assets/profile-cosmetics-ambient/'+name+'.png');
 ok(png.readUInt32BE(16)===16&&png.readUInt32BE(20)===16&&png[25]===6,'wave2 ambient RGBA dimensions: '+name);
}
for(const set of WAVE2_SETS){
 const profile=set.id;
 const manifest=JSON.parse(readFileSync('assets/profile-cosmetics-wave2/'+profile+'/manifest.json','utf8')) as {tracks:ManifestTrack[]};
 const tracks=standardCosmeticTracks(profile,manifest.tracks);
 for(const [w,h] of [[48,48],[104,72],[340,205],[480,270]])for(const [i,t] of tracks.entries()){
  const g=standardTrackInterpolation(profile,t,w,h,i,f=>samplePresentedCosmeticTrack(profile,t,f,w,h,i));
  ok(tracks.length===7&&g.samples.every(p=>p.scale>=.84&&p.scale<=1&&p.opacity<=(i===4?.33:.78)+1e-8),'subtle wave2 ambient motion: '+profile);
  ok(JSON.stringify(g.samples[0])===JSON.stringify(g.samples[g.samples.length-1]),'wave2 ambient scene closes: '+profile);
 }
}
console.log('PASS Wave 2 ambient artwork, native motion budget and closed loops');

// Four genuinely different frames per standard ambient hero, no extra clock.
const ambientAtlasHashes=new Set<string>();
for(const profile of signatureProfiles){
 const png=readFileSync('assets/profile-cosmetics-ambient-motion/'+profile+'.png');
 ok(png.readUInt32BE(16)===96&&png.readUInt32BE(20)===24&&png[24]===8&&png[25]===6,profile+' four 24px RGBA frames');
 const idat:Buffer[]=[];let pos=8;
 while(pos+12<=png.length){const n=png.readUInt32BE(pos),tag=png.toString('ascii',pos+4,pos+8);if(tag==='IDAT')idat.push(png.subarray(pos+8,pos+8+n));pos+=n+12;}
 const raw=inflateSync(Buffer.concat(idat));
 ok(raw.length===24*385,profile+' decoded RGBA atlas');
 const frames=Array.from({length:4},()=>[] as number[]);
 for(let y=0;y<24;y++){
  ok(raw[y*385]===0,profile+' unfiltered atlas');
  for(let x=0;x<96;x++){
   const start=y*385+1+x*4,alpha=raw[start+3];
   if(x%24===0||x%24===23||y===0||y===23)ok(alpha===0,profile+' transparent gutter');
   frames[Math.floor(x/24)].push(raw.readUInt32BE(start));
  }
 }
 ok(new Set(frames.map(f=>f.join(','))).size===4,profile+' every artwork frame changes');
 ok(frames.every(f=>f.filter(v=>(v&255)>0).length>=30),profile+' visible particle artwork');
 ok(frames.slice(1).every((f,i)=>f.filter((v,j)=>v!==frames[i][j]).length>=8),profile+' noticeable frame detail changes');
 ambientAtlasHashes.add(createHash('sha256').update(png).digest('hex'));
 const {inputRange,frames:held}=ambientFrameTimeline(profile);
 ok(inputRange[0]===0&&inputRange[inputRange.length-1]===1&&held[0]===held[held.length-1]&&new Set(held).size===4,profile+' closed ambient frame loop');
 ok(inputRange.length<=61&&inputRange.slice(1).every((t,i)=>t>inputRange[i]),profile+' bounded held-frame graph');
 ok(renderer.includes('profile-cosmetics-ambient-motion/'+profile+'.png'),profile+' atlas is bundled in native renderer');
}
ok(ambientAtlasHashes.size===8,'eight distinct ambient animation atlases');
for(const profile of ['celestial','draconic','abyssal','paradox'] as const)ok(ambientFrameTimeline(profile).frames.join(',')==='0,0','premium excluded from new artwork cadence');
console.log('PASS eight unique four-frame ambient sprite atlases and closed native cadence');

// The native ambient atlas now follows authored lifetime instead of spinning
// independently; center readability and border ornaments are kept restrained.
for(const profile of signatureProfiles){
 const track:MotionTrack={points:[[.1,.2],[.5,.5],[.9,.8]],phase:36,width:.04,maxDp:16,opacity:.65,rotation:100,cycles:1.15};
 const {inputRange,frames}=ambientFrameTimeline(profile,track);
 ok(inputRange[0]===0&&inputRange[inputRange.length-1]===1&&frames[0]===frames[frames.length-1],profile+' lifetime atlas closes');
 ok(new Set(frames).size===4&&inputRange.length<=65&&inputRange.slice(1).every((v,i)=>v>inputRange[i]),profile+' bounded lifetime artwork transitions');
 const center=samplePresentedCosmeticTrack(profile,track,.5,340,205,0,.5);
 const edge=samplePresentedCosmeticTrack(profile,{...track,points:[[.1,.2],[.1,.5],[.1,.8]]},.5,340,205,0,.5);
 ok(center.opacity<edge.opacity&&center.opacity>0,profile+' text-safe center attenuation');
}
console.log('PASS lifetime-locked ambient artwork and center readability');
