import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

/** Technical gate for painted 2.0 skill icons. Coverage is allowed to be
 * partial — unpainted names fall back to the drawn mark — but every file that
 * IS installed must match the class-skill-icons-v1 template exactly. */
const repoRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const artDir=join(repoRoot,'apps/mobile/assets/class-skill-icons-v3');
const CANVAS=192; // matches assets/class-skill-icons-v1
const fail=(message)=>{throw new Error(message)};
const slug=(name)=>name.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');

function webpSize(file){
 const bytes=readFileSync(file);
 if(bytes.length<30||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')fail(`Not a WebP: ${file}`);
 const kind=bytes.toString('ascii',12,16);
 if(kind==='VP8X')return {width:1+bytes.readUIntLE(24,3),height:1+bytes.readUIntLE(27,3),lossless:false,kind};
 if(kind==='VP8L'){const n=bytes.readUInt32LE(21);return {width:(n&0x3fff)+1,height:((n>>14)&0x3fff)+1,lossless:true,kind};}
 if(kind==='VP8 ')return {width:bytes.readUInt16LE(26)&0x3fff,height:bytes.readUInt16LE(28)&0x3fff,lossless:false,kind};
 return fail(`Unrecognized WebP chunk ${kind}: ${file}`);
}

const source=readFileSync(join(repoRoot,'apps/mobile/src/content/skills-v2-preview.ts'),'utf8');
const catalogue=JSON.parse(source.match(/SKILLS_V2_DESIGN_CATALOGUE=(\{.*?\}) as const/s)[1]);
const names=[];
for(const entry of Object.values(catalogue)){
 for(const skill of entry.a)names.push(skill[0]);
 for(const spec of entry.s)names.push(spec[1]);
}
const expected=new Map(names.map(name=>[slug(name)+'.webp',name]));

if(!existsSync(artDir)){console.log('No painted skill icons installed; all 72 marks are drawn. OK.');process.exit(0);}
const files=readdirSync(artDir).filter(file=>!file.startsWith('.'));
for(const file of files){
 if(!file.endsWith('.webp'))fail(`Only .webp belongs in class-skill-icons-v3: ${file}`);
 if(!expected.has(file))fail(`${file} matches no 2.0 skill or capstone name`);
 const {width,height,lossless,kind}=webpSize(join(artDir,file));
 if(width!==CANVAS||height!==CANVAS)fail(`${file}: expected ${CANVAS}x${CANVAS}, got ${width}x${height}`);
 if(!lossless)fail(`${file}: expected lossless WebP to match class-skill-icons-v1, got ${kind}`);
}
const painted=files.length,missing=names.length-painted;
const registry=readFileSync(join(repoRoot,'apps/mobile/src/theme/skill-icon-art.generated.ts'),'utf8');
const declared=Number(registry.match(/SKILL_ICON_ART_COUNT=(\d+)/)?.[1]);
if(declared!==painted)fail(`Registry is stale: it lists ${declared} painted icons but ${painted} are installed. Run tools/generate-skill-icon-art-registry.mjs.`);
console.log(`Skill icon art OK: ${painted}/${names.length} painted at ${CANVAS}px lossless, ${missing} still drawn.`);
