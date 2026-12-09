/** Exact, staging-rehearsed Luxe authority release candidate. No network or DB writes.
 * --emit outputs the guarded SQL; an operator must arrange maintenance and compatible
 * Edge/client deployment, test exact live definitions, and apply through migration tooling.
 * Save cleanup helper is installed but never invoked by this assembly. */
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const files=[
  [
    "luxe-pet-independent-authority-candidate.sql",
    "3f85172b88d1a3620f2c5995113bb73f1c4becf5"
  ],
  [
    "luxe-badge-atomic-authority-candidate.sql",
    "dbf8598bb279d6d4cb7774a324cf9afea7314d30"
  ],
  [
    "luxe-independent-pet-authority-candidate.sql",
    "441737306cd2983d06ae6797ed82f50b04877455"
  ],
  [
    "luxe-retired-pet-save-cleanup-candidate.sql",
    "8e837da284dc604d93028871eda20f2cbe69d4d0"
  ]
];
const args=process.argv.slice(2);
if(args.length>1||args.length===1&&!['--check','--emit'].includes(args[0]))throw Error('Use --check or --emit; no database execution is supported.');
const segments=files.map(([file,expected])=>{
 const bytes=readFileSync(path.join(root,'docs/roadmap',file));
 const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(hash!==expected)throw Error('Unreviewed SQL source drift: '+file);
 const sql=bytes.toString('utf8');
 if(/^\s*(begin|commit|rollback)\s*;\s*$/im.test(sql))throw Error('Unexpected transaction controls: '+file);
 return '-- Source: '+file+' / '+expected+'\n'+sql.trim()+'\n';
});
const assembled="-- REVIEW ONLY: four-set Luxe authority and retired pet cleanup helper.\n-- Requires compatible Edge/client release and maintenance fence.\nbegin;\nset local lock_timeout='3s';\nset local statement_timeout='60s';\n"+segments.join('\n')+'\ncommit;\n';
if(args[0]==='--emit')process.stdout.write(assembled);
else console.log('PASS: four exact reviewed Luxe SQL blobs in dependency order; no database execution.');
