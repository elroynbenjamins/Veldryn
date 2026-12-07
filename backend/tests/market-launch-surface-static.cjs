'use strict';
/**
 * Static guard for the hidden Market mobile surface.
 *
 * Two owner decisions are enforced here because nothing else can enforce them:
 *  - every Market component is authored-and-unmounted while the feature is
 *    hidden, so no navigator, screen or panel may import one;
 *  - the first released Market screen ships with NO price history graphs
 *    (owner, 2026-12-06), so the chart must not quietly become mounted UI
 *    when the listing transport lands.
 *
 * Deliberately a source-text guard: it fails if someone wires the UI up, which
 * is exactly the change that no runtime test would catch while the feature is
 * switched off.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const MOBILE=path.resolve(__dirname,'../../apps/mobile/src');
const HIDDEN_COMPONENTS=['MarketPriceHistoryChart','MarketOfferLockBadge'];
const CHART_RPC='market_completed_price_chart_v13';

function sources(dir,out=[]){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,entry.name);
  if(entry.isDirectory())sources(full,out);
  else if(/\.tsx?$/.test(entry.name))out.push(full);
 }
 return out;
}
const files=sources(MOBILE);
assert(files.length>0,'found no mobile sources to scan');

// The components themselves must exist; this guard is about who imports them.
for(const component of HIDDEN_COMPONENTS){
 const file=path.join(MOBILE,'components',component+'.tsx');
 assert(fs.existsSync(file),component+'.tsx is missing');
}

let scanned=0;
for(const file of files){
 const rel=path.relative(MOBILE,file).split(path.sep).join('/');
 const text=fs.readFileSync(file,'utf8');
 for(const component of HIDDEN_COMPONENTS){
  if(rel==='components/'+component+'.tsx')continue;
  assert(!text.includes(component),
   rel+' references '+component+', but every hidden Market component must stay '
   +'unmounted until the authenticated listing transport is released');
 }
 // No client may call the private chart read model: its EXECUTE is revoked from
 // anon and authenticated, so a call could only ever fail at runtime.
 assert(!text.includes(CHART_RPC),
  rel+' calls '+CHART_RPC+', which is private, ungranted and deferred past the '
  +'first Market release');
 scanned++;
}
console.log('PASS: '+scanned+' mobile sources mount no hidden Market component and call no price-chart RPC; the first Market screen stays graph-free');
