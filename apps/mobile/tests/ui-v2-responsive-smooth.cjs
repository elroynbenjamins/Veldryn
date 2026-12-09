'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const src=read('src/ui/responsive-layout-v2.ts'),shell=read('src/components/GameShellV2.tsx'),ui=read('src/components/GameUiV2.tsx'),measure=read('src/components/usePanelWidthV2.ts'),quantity=read('src/components/CraftQuantitySelector.tsx'),modal=read('src/components/GameModalSurface.tsx'),button=read('src/components/GameButton.tsx'),host=read('src/dev/GameShellV2Review.tsx'),app=read('App.tsx');
assert.match(shell,/onLayout=\{navMeasure.onLayout\}/);
assert.match(shell,/Keyboard.isVisible\(\)/);
assert.match(shell,/ios\?'keyboardWillShow':'keyboardDidShow'/);
assert.match(shell,/paddingBottom:keyboardOpen\?0:Math.max\(bottom,4\)/);
assert.match(shell,/<ScreenTransition key=\{routeKey\}/);
assert.match(host,/routeKey=\{context==='dungeonLive'\|\|context==='dungeonOffline'\?context:home\?'home':active\+':'\+\(detail\?\?'hub'\)\}/);
assert.match(ui,/maxColumns=3/);
assert.match(ui,/responsiveColumnsV2\(width,options\.length,maxColumns>3\?76:88,spacing\.xs,fontScale,maxColumns\)/);
assert.match(ui,/responsiveColumnsV2\(width,items.length,84,spacing.sm,fontScale,3\)/);
assert.match(measure,/previous\?\.windowWidth===width&&previous.value===value\?previous/);
assert.match(quantity,/if\(!editing.current\)setDraft\(String\(current\)\)/);
assert.match(quantity,/onEndEditing=\{\(\)=>\{editing.current=false;setDraft\(String\(lastSelected.current\)\)/,'Blur restores the last committed quantity instead of applying stale native input');
assert.match(quantity,/trackWidth<=22/);
assert.match(quantity,/stackMax&&s.maxWide/);
assert.match(quantity,/origin.localX\+event.nativeEvent.pageX-origin.pageX/);
assert.match(modal,/useSystemReduceMotion\(visible\)/);
assert.match(modal,/reduceMotion\|\|systemReduced\?'none':'fade'/);
assert.match(button,/spinner:\{position:'absolute',top:0,bottom:0,left:0,right:0/);
assert.match(button,/opacity:loading\|\|pending\?0:1/);
assert.doesNotMatch(button,/transform:\[\{translateY:1\}\]/);
assert.equal((app.match(/backSwipe\.panHandlers/g)||[]).length,3);
(async()=>{
 const {stripTypeScriptTypes}=require('node:module');
 const {responsiveColumnsV2:columns,quantityRowLayoutV2:row}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
 let checked=0;const check=value=>{assert.ok(value);checked++};
 for(const width of [320,360,390,430])for(const font of [1,1.3,1.6]){
  for(const n of [2,3,4,5,6])for(const [min,gap,max] of [[60,0,n],[52,4,n],[88,4,3],[76,4,4],[84,8,3]]){
   const w=width-24,result=columns(w,n,min,gap,font,max);
   check(result.cellWidth>=44);check(result.columns*result.cellWidth+(result.columns-1)*gap<=w);
   check(result.columns<=Math.min(max,n));check(result.columns>=1);
  }
  check(row(width-46,font).stackMax===(width-46<88+Math.ceil(72*font)+Math.ceil(54*font)+21));
 }
 check(columns(320,5,60,0).columns===5);check(columns(320,5,60,0,1.6).columns===3);check(columns(296,5,52,4).columns===5);
 console.log('PASS: responsive geometry assertions',checked);
})().catch(error=>{console.error(error);process.exitCode=1;});
