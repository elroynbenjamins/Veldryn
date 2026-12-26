/** Explicit local build only. Writes a staging rehearsal artifact to the
 * supplied temporary directory; never modifies a tracked Edge bundle. */
import {createRequire} from 'node:module';import {mkdtempSync,writeFileSync} from 'node:fs';import path from 'node:path';import {tmpdir} from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
import {partyFormationChoiceIsolationPlugin} from './build-party-formation-production.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(path.join(root,'backend/package.json'));
export const TRAINING_PREVIEW_ACK='I_UNDERSTAND_TRAINING_GROUNDS_STAGING_ONLY';
export async function buildTrainingPreview(ack){
 if(ack!==TRAINING_PREVIEW_ACK)throw Error('training_preview_opt_in_required');
 const result=await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/training-grounds-edge.ts')],outfile:path.join(tmpdir(),'training-grounds.mjs'),bundle:true,format:'esm',platform:'neutral',external:['node:crypto'],target:'es2022',legalComments:'none',logLevel:'silent',write:false,metafile:true,plugins:[partyFormationChoiceIsolationPlugin()]});
 const text=result.outputFiles[0].text;if(/prepareChoiceEncounterV2|choice-progression-engine-authority|choice-allocation-api|choice-loadout-api-review/.test(text))throw Error('training_private_choice_leak');
 const dir=mkdtempSync(path.join(tmpdir(),'training-preview-')),file=path.join(dir,'index.mjs');writeFileSync(file,text);return {file,bytes:Buffer.byteLength(text)};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){const args=process.argv.slice(2);if(args.length!==1)throw Error('exact preview acknowledgement required');console.log(JSON.stringify(await buildTrainingPreview(args[0])));}
