const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const hub=read('src/components/AlliesHubV2Review.tsx'),shell=read('src/dev/GameShellV2Review.tsx');
for(const token of ['visibleCombatCompanions(state.account,now)','companionAvailability(state,d.id)','companionCurrentLevelCap(d,p)','activeCompanionMissions(now)','companionExpeditionPenCapacity(','collectionBonusBreakdown(state,petCatalog)','collectibleJournal(state,petCatalog)','earlyFeatureUnlockProgress(state,','companionArtSource(','petArtSource(','filter===\'owned\'?owned:!owned','accessibilityState={{expanded:selected===id}}'])assert.ok(hub.includes(token),token);
assert.match(shell,/detail==='companions'\|\|detail==='pets'/);
assert.match(shell,/<AlliesHubV2Review key=\{detail\}/);
assert.doesNotMatch(hub,/executeGameCommand|onCommand|supabase|AsyncStorage/);
assert.doesNotMatch(read('App.tsx'),/AlliesHubV2Review/);
console.log('PASS: private allies review uses existing progression, expedition and pet rules');
