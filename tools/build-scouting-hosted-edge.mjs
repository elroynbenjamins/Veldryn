import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync} from 'node:fs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'backend/package.json'));
const out=path.join(root,'build/scouting-hosted-qa');
mkdirSync(out,{recursive:true});
await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/scouting-hosted-edge-candidate.mjs')],outfile:path.join(out,'index.ts'),bundle:true,format:'esm',platform:'neutral',external:['node:*','npm:*'],target:'es2022',legalComments:'none',logLevel:'info'});

await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/scouting-hosted-qa-migrate.mjs')],outfile:path.join(out,'migrate.ts'),bundle:true,format:'esm',platform:'neutral',external:['node:*','npm:*'],target:'es2022',legalComments:'none',logLevel:'info'});

await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/scouting-production-edge.mjs')],outfile:path.join(out,'production.ts'),bundle:true,format:'esm',platform:'neutral',external:['node:*','npm:*'],target:'es2022',legalComments:'none',logLevel:'info'});

await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/scouting-production-migrate.mjs')],outfile:path.join(out,'production-migrate.ts'),bundle:true,format:'esm',platform:'neutral',external:['node:*','npm:*'],target:'es2022',legalComments:'none',logLevel:'info'});
