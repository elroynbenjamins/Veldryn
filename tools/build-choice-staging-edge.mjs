import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const backendRoot=path.join(root,'backend');
const require=createRequire(path.join(backendRoot,'package.json'));
await require('esbuild').build({
 absWorkingDir:backendRoot,
 entryPoints:[path.join(backendRoot,'supabase/functions/choice-loadouts-staging/index.ts')],
 outfile:path.join(root,'.choice-staging-edge/index.ts'),
 bundle:true,format:'esm',platform:'neutral',external:['npm:postgres@3.4.3'],
 target:'es2022',legalComments:'none',logLevel:'info',
});
