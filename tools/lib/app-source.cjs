'use strict';
// Loads the app's own TypeScript modules in Node: sources are transpiled on demand, native packages are stubs.
// Used by the localization checks, which ask the lookups of the app instead of reading its tables.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'../..'),app=path.join(root,'apps/mobile'),SRC=path.join(app,'src');
const ts=require(path.join(app,'node_modules/typescript'));
/** The language that components see: useContext answers it. */
const shown={language:'en'};
const stub=()=>new Proxy(function(){},{get:(target,key)=>key==='__esModule'?true:key===Symbol.toPrimitive?()=>'':key==='then'?undefined:key==='OS'?'android':key==='select'?options=>options.android??options.default:key==='create'?styles=>styles:key==='prototype'?target.prototype:stub(),apply:()=>stub(),construct:()=>({})});
const react={createContext:value=>({Provider:stub(),value}),useContext:()=>shown.language,useCallback:fn=>fn,useMemo:fn=>fn(),useState:value=>[typeof value==='function'?value():value,()=>{}],useRef:value=>({current:value}),useEffect(){},memo:component=>component,Component:class{},forwardRef:component=>component,createElement:()=>null};
react.default=react;react.__esModule=true;
globalThis.__DEV__=false;process.env.EXPO_PUBLIC_SUPABASE_URL='';
const options={target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true};
const compile=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:options}).outputText,file);
Module._extensions['.ts']=compile;Module._extensions['.tsx']=compile;
const inRepo=file=>file.startsWith(root)&&!file.includes('node_modules');
/** Relative specifiers may name the emitted ".js" of a TypeScript source. */
function sourceOf(spec,from){
 const base=path.resolve(path.dirname(from),spec);
 for(const file of [base,base.replace(/\.m?js$/,'.ts'),base+'.ts',base+'.tsx',base+'.js',base+'.mjs',base+'.json',path.join(base,'index.ts'),path.join(base,'index.tsx')])if(fs.existsSync(file)&&fs.statSync(file).isFile())return file;
}
const load=Module._load;
Module._load=function(request,parent,main){
 if(/\.(png|jpe?g|webp|gif|mp3|wav|ogg|ttf|m4a)$/i.test(request))return 1;
 if(parent?.filename&&inRepo(parent.filename)&&/\.tsx?$/.test(parent.filename)){
  if(request==='react')return react;
  if(request.startsWith('.')){const file=sourceOf(request,parent.filename);if(file)return load.call(this,file,parent,main);}
  else if(!path.isAbsolute(request)&&!Module.builtinModules.includes(request.replace('node:',''))){try{if(request.startsWith('@noble/'))return load.call(this,request,parent,main);}catch{}return stub();}
 }
 return load.call(this,request,parent,main);
};
/** One module of apps/mobile/src, for example src('i18n/content-text.ts'). */
const src=file=>require(path.join(SRC,file));
module.exports={LANGS:['de','es','nl','it','fr','ru','tr','id','pt','zh'],SRC,app,inRepo,options,react,root,shown,sourceOf,src,ts};
