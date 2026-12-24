/** Lets a plain Node test require the TypeScript sources themselves, without a build. */
const {readFileSync}=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(readFileSync(file,'utf8'),{fileName:file,
 compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
for(const image of ['.webp','.png','.jpg'])require.extensions[image]=(module,file)=>{module.exports=file;};
