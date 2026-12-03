const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const read=path=>readFileSync(path,'utf8');
const browser=read('src/dev/BrowserReview.tsx');
const extra=read('src/dev/AdditionalScreensReview.tsx');
const entry=read('index.js');
const workflow=read('../../.github/workflows/deploy-browser-review.yml');
assert.match(entry,/Platform\.OS==='web'&&process\.env\.EXPO_PUBLIC_BROWSER_REVIEW==='1'/,
 'Browser review must never replace the Android/iOS entrypoint');
assert.match(browser,/AdditionalScreensReview/, 'Account and progression screens must be reachable');
assert.match(browser,/NativeVisualReview/, 'Native game fixtures must be reachable');
assert.match(browser,/CompanionScreenReview/, 'Companion fixtures must be reachable');
assert.match(browser,/GuildPveReview/, 'Guild boss fixtures must be reachable');
const routes=[...browser.matchAll(/\{id:'[a-z0-9-]+',label:/g)];
assert.ok(routes.length>=50,'Review should expose at least 50 named screen/flow entries');
assert.match(browser,/window\.history\.pushState/, 'Selections must have shareable deep links');
assert.match(browser,/window\.addEventListener\('popstate'/, 'Browser history must work');
assert.doesNotMatch(extra,/AuthSessionProvider|useOnlineGame|supabase\.[a-z]/,
 'Extra fixtures must not mount real-account authentication or gameplay');
assert.match(extra,/buildAdminQaState\(undefined,'IRONWARDEN'\)/,
 'Review fixtures must be initialized locally');
assert.match(workflow,/EXPO_PUBLIC_BROWSER_REVIEW:\s*'1'/, 'Deploy explicit browser review entry');
assert.match(workflow,/EXPO_PUBLIC_SUPABASE_URL:\s*''/, 'Prevent the release fallback to production Supabase URL');
assert.match(workflow,/EXPO_PUBLIC_SUPABASE_ANON_KEY:\s*''/, 'Prevent production Supabase client creation');
assert.match(workflow,/CLOUDFLARE_API_TOKEN/, 'Deploy should use CI-only secrets');
assert.match(workflow,/veldryn-review/, 'Use separate review host, never control center');
console.log('PASS: isolated hosted review has '+routes.length+' deep-linkable screens and no production account entry');

// Candidate-specific browser integration. Legacy routes remain separately available.
assert.match(browser,/import GameShellV2Review from '\.\/GameShellV2Review'/);
assert.match(browser,/const routes:readonly Route\[\]=\[\s*\{id:'ui-2-0',label:/);
assert.match(browser,/case 'ui-v2':content=<GameShellV2Review initialSystem=\{route.target\}\/>/);
assert.match(browser,/LEGACY · COMPARISON/);
assert.match(workflow,/--branch=ui-2-0/);
assert.doesNotMatch(workflow,/--branch=main\b/);
assert.match(workflow,/refs\/heads\/review\/browser-ui-2-0-20261203/);
console.log('PASS: isolated 2.0 browser entry and preview deployment fence');

assert.match(workflow,/node tests\/ui-v2-expanded-catalogue\.cjs/);
assert.match(workflow,/equipment-launch-preview-v2\.js/);
assert.match(workflow,/git ls-remote origin refs\/heads\/review\/browser-ui-2-0-20261203/);
assert.match(workflow,/cmp apps\/mobile\/\.browser-review-dist\/review-build\.json/);

const shell=read('src/dev/GameShellV2Review.tsx');
const directory=JSON.parse(read('src/ui/shell-directory-v2.ts').match(/SYSTEM_DIRECTORY_V2=([\s\S]*?) as const satisfies/)[1]);
const targets=[...browser.matchAll(/\{id:'ui-2-0-([a-z0-9-]+)',label:.*?,group:'2\.0',kind:'ui-v2',target:\{owner:'([A-Za-z]+)',id:'([a-z0-9-]+)'\}\}/g)];
assert.equal(targets.length,29);
assert.equal(new Set(targets.map(r=>r[1])).size,targets.length);
for(const [,slug,owner,id] of targets){assert.equal(slug,id);assert.ok(directory[owner].some(row=>row[0]===id),id);assert.ok(id==='dungeons'||shell.includes("detail==='"+id+"'"),id);}
assert.match(shell,/useState\(!initialSystem\)/);
assert.match(shell,/initialSystem.id!=='dungeons'/);
assert.match(browser,/window.parent!==window/);
assert.match(browser,/reviewFrame:'1'/);
assert.match(browser,/createElement\('iframe'/);
assert.match(browser,/width:preset.width,height:preset.height/);
assert.match(browser,/if\(embedded\)return <GameShellV2Review/);
console.log('PASS: 29 direct local review routes and four browser viewport presets');

const acceptedArt=read('src/dev/AcceptedEquipmentArtworkV2.tsx');
const artManifest=JSON.parse(read('../../docs/art/ui-2-0-accepted-equipment-art.json'));
assert.equal(artManifest.rows.length,21);
assert.equal(new Set(artManifest.rows.map(r=>r.id)).size,21);
for(const r of artManifest.rows){assert.ok(acceptedArt.includes(r.id+':require('));assert.ok(require('node:fs').existsSync('../../'+r.reviewPath));}
assert.match(shell,/renderArtwork=\{renderAcceptedEquipmentArtworkV2\}/);
assert.match(acceptedArt,/resizeMode="contain"/);
console.log('PASS: accepted exact-ID artwork review wiring');
