'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react');
const {act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const load=(file,deps)=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../src',file),'utf8'),mod={exports:{}};
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>name==='react'?React:name==='react/jsx-runtime'?require(name):deps[name]??(()=>{throw Error('Unexpected dependency '+name)})());
 return mod.exports;
};
const math=load('core/sprite-animation.ts',{});
const timings=[],values=[],tracks=[];
class Value{
 constructor(value){this.value=value;this.stops=0;values.push(this);}
 setValue(value){this.value=value;}
 stopAnimation(){this.stops++;}
 interpolate(config){return {source:this,config,interpolate(next){return {source:this,config:next};}};}
}
const Animated={Value,View:'AnimatedView',Image:'AnimatedImage',
 timing(value,config){const record={value,config,started:0,stopped:0};timings.push(record);
  return {start(){record.started++;},stop(){record.stopped++;}};
 }};
const track=(progress,config)=>{const result=progress.interpolate({...config,extrapolate:'clamp'});tracks.push(result);return result;};
const {PixelFx}=load('components/anim/SpriteFrames.tsx',{
 'react-native':{Animated,Easing:{linear:x=>x},View:'View'},
 '../../core/sprite-animation':math,
 '../../theme/pixel-scene-assets':{PIXEL_UNIT:2,COMBAT_FX:{slash:{frameSize:32,frames:5,tint:1,core:2}}},
 './motion':{LOOP_NATIVE_DRIVER:true,track}
});
async function run(){
 const base={name:'slash',color:'#fff',eventKey:undefined,durationMs:360,delayMs:140,enabled:true,preload:true};
 let root;
 try{
  await act(async()=>{root=create(React.createElement(PixelFx,base));});
  assert.equal(root.root.findAllByType('AnimatedImage').length,2,'warm small assets before first event');
  assert.equal(timings.length,0);assert.equal(values.length,1);
  const update=async props=>{await act(async()=>root.update(React.createElement(PixelFx,{...base,...props})));};
  await update({eventKey:1});
  assert.equal(timings.length,1);assert.equal(timings[0].started,1);
  assert.equal(timings[0].config.duration,500);
  assert.equal(timings[0].config.useNativeDriver,true);assert.equal(timings[0].config.isInteraction,false);
  const node=root.root.findByType('AnimatedView').props.style[0].opacity;
  assert.deepEqual(node.source.config.inputRange,[0,.28,1],'travel delay on same timeline');
  await update({eventKey:1,color:'#f00'});
  assert.equal(timings.length,1);assert.equal(values.length,1);
  assert.equal(root.root.findByType('AnimatedView').props.style[0].opacity,node,'keep native interpolation stable');
  await update({eventKey:1,enabled:false});
  assert.equal(timings[0].stopped,1);assert.equal(root.toJSON(),null);assert.equal(values[0].value,0);
  await update({eventKey:1});
  assert.equal(timings.length,1,'resume must not replay interrupted hit');
  await update({eventKey:2});assert.equal(timings.length,2);
  await update({eventKey:3});assert.equal(timings[1].stopped,1);assert.equal(timings.length,3);
  assert.equal(values.length,1,'same component retains one driver across updates');
  await act(async()=>root.unmount());root=undefined;
  assert.equal(timings[2].stopped,1);
  console.log('PASS pixel effect component: prewarm, native delay, stable graph, suppression, new event and unmount cleanup (mock driver)');
 }finally{if(root)await act(async()=>root.unmount());}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
