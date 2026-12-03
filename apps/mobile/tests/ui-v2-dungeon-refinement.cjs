const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const hub=read('src/components/WorldDungeonHubV2.tsx'),card=read('src/components/coop/CombatantProfileCard.tsx'),stage=read('src/components/coop/DungeonCombatStage.tsx'),route=read('src/components/coop/DungeonRouteChoices.tsx'),inspect=read('src/components/coop/CombatantInspectPanel.tsx');
assert.ok(hub.includes('Inspect preparation'));assert.match(hub,/DungeonPartyRoles language="en"/);assert.match(hub,/No dungeon start, queue or reward action connected/);
assert.ok(card.includes("names.join(' - ')"));assert.match(card,/height:lineHeight\*2\+4/);assert.match(card,/numberOfLines=\{1\} ellipsizeMode="tail"/);assert.match(card,/active:\{borderWidth:1/);assert.match(card,/targeted:\{borderWidth:1/);assert.match(card,/height:Math.ceil\(24\*Math.max\(1,fontScale\)\)\+4/);
assert.match(stage,/height:Math.ceil\(64\*Math.max\(1,fontScale\)\)/);assert.match(stage,/height:Math.ceil\(220\*Math.max\(1,fontScale\)\)/);assert.match(inspect,/target.statuses.map/);assert.doesNotMatch(inspect,/target.statuses.slice/);
assert.match(route,/myVote:\{width:18,height:18/);assert.match(route,/onPress=\{\(\)=>onChoose\?\.\(option.nodeId\)\}/);
assert.doesNotMatch(read('App.tsx'),/WorldDungeonHubV2/);
console.log('PASS: dungeon preparation and reserved combat/vote geometry source contract');
