#!/usr/bin/env node
/** Regenerates the server's mirror of the 2.0 stat tree.
 *
 * backend/src/server/combat/v2/stat-tree-constellation.generated.ts says it is
 * generated and must not be hand-edited, but no generator shipped with it, so
 * the two copies were kept in step by hand. This is that generator: the mirror
 * is the client tree with server imports and without the display helper, which
 * the server cannot import.
 *
 * Run with --check to verify the mirror is current without writing, which is
 * what CI should do; run with no arguments to rewrite it.
 */
import {readFileSync,writeFileSync} from 'node:fs';
const SOURCE='apps/mobile/src/core/stat-tree-concept-v2.ts';
const TARGET='backend/src/server/combat/v2/stat-tree-constellation.generated.ts';
const HEADER='// Generated mirror of '+SOURCE+'; do not hand-edit.\n';
const NOTE=` * This is a gameplay source of truth: gameplay-tree-authority-v2 and the choice
 * edge bundles compile saved builds from these amounts, so a change here has to
 * be mirrored and redeployed.
`;
const read=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n');
function mirror(source){
 let out=source;
 const sub=(a,b)=>{
  if(out.split(a).length-1!==1)throw new Error('anchor is not unique in '+SOURCE+': '+a.slice(0,60));
  out=out.replace(a,b);
 };
 // The server has no ClassId union of its own and cannot format display stats.
 sub("import type {ClassId} from './types';\nimport {displayStat} from './stat-display';",
     "import type {ClassIdV2 as ClassId} from './build-contract';");
 sub('+String(displayStat(size));','+String(Math.round(size));');
 // The note sits at the end of the leading block comment.
 const close=out.indexOf(' */');
 if(close<0)throw new Error('no leading block comment in '+SOURCE);
 out=out.slice(0,close)+NOTE+out.slice(close);
 return HEADER+out;
}
const generated=mirror(read(SOURCE));
const current=read(TARGET);
if(process.argv.includes('--check')){
 if(generated===current){console.log('stat tree mirror is current');process.exit(0);}
 console.error('stat tree mirror is stale: run node tools/generate-stat-tree-mirror.mjs');
 process.exit(1);
}
writeFileSync(TARGET,generated);
console.log(generated===current?'stat tree mirror unchanged':'stat tree mirror rewritten');
