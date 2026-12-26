/* The Class Codex: every class renders in every language without English left over, and what it says is what the game does. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const app=path.resolve(__dirname,'..'),repo=path.resolve(app,'../..');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.__DEV__=false;
const compile=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
Module._extensions['.ts']=compile;Module._extensions['.tsx']=compile;
const React=require('react'),{create,act}=require('react-test-renderer');
const window={width:360,height:800,scale:2,fontScale:1};
const native={StyleSheet:{create:styles=>styles,flatten:style=>Object.assign({},...[style].flat(Infinity))},useWindowDimensions:()=>window,Platform:{OS:'android',select:row=>row.android??row.default},Easing:{},Animated:{View:'View',Value:class{}},
 ...Object.fromEntries(['View','Text','Image','ScrollView','Pressable'].map(name=>[name,name]))};
const original=Module._load;
Module._load=function(request,parent,isMain){
 if(/\.(png|jpe?g|webp|gif|mp3|wav|ogg|ttf|m4a)$/i.test(request))return request;
 if(request==='react-native')return native;
 if(parent?.filename.startsWith(repo)&&request.startsWith('.')){
  const base=path.resolve(path.dirname(parent.filename),request);
  for(const file of [base.replace(/\.m?js$/,'.ts'),base+'.ts',base+'.tsx',base+'.json',base+'/index.ts'])if(fs.existsSync(file)&&fs.statSync(file).isFile())return original.call(this,file,parent,isMain);
 }
 if(!request.startsWith('.')&&!request.startsWith('/')&&!['react','react/jsx-runtime','react-test-renderer','typescript'].includes(request)&&!Module.builtinModules.includes(request.replace('node:',''))&&parent?.filename.startsWith(path.join(app,'src')))return {__esModule:true,default:'View'};
 return original.call(this,request,parent,isMain);
};
const src=file=>require(path.join(app,'src',file)),server=file=>require(path.join(repo,'backend/src/server/combat',file));
const {ClassCodexScreen}=src('screens/ClassCodexScreen.tsx'),{GameLanguageProvider}=src('i18n/GameLanguageProvider.tsx'),{SUPPORTED_LANGUAGES}=src('i18n/languages.ts');
const {CLASSES}=src('content/classes.ts'),guide=src('content/class-codex-guide.ts'),{classCodexText,statTreePathText}=src('i18n/class-codex.ts');
const {SKILL_UNLOCK_LEVELS_V2,skillsV2PreviewFor}=src('content/skills-v2-preview.ts'),{ITEMS}=src('content/items.ts');
const {statTreeV2}=src('core/stat-tree-concept-v2.ts'),{gemFamilyV2}=src('content/gems-v2.ts'),{characterClassEffects,MAX_CLASS_SKILL_XP}=src('core/class-skills.ts'),{classSkillsFor}=src('content/class-skills.ts');
const {CLASS_COMBAT_SCALING,CLASS_EQUIPMENT_ATTACK_SHARE}=src('core/class-stat-identity.ts'),{classCombatStyle}=src('core/class-combat.ts'),{equipmentV2WeaponArtworkSource}=src('theme/equipment-v2-weapon-art.generated.ts');
const {displayStat}=src('core/stat-display.ts'),{EARLY_LEVEL_FULL_STRENGTH_LEVEL,earlyLevelBaseStatScale}=src('core/early-level-scaling.ts');
const {isRetiredStandardOffhandId}=src('content/equipment-v2-shared-offhand-contract.ts');

const SECTIONS=['Overview','Scaling','Abilities','Builds'];
const texts=tree=>tree.root.findAll(node=>node.type==='Text').map(node=>node.children.filter(child=>typeof child==='string').join('')).filter(Boolean);
const labels=tree=>tree.root.findAll(node=>typeof node.type==='string'&&node.props.accessibilityLabel).map(node=>node.props.accessibilityLabel);
const press=(tree,testID)=>act(()=>tree.root.find(node=>node.type==='Pressable'&&node.props.testID===testID).props.onPress());
const open=(language,classId)=>{let tree;act(()=>{tree=create(React.createElement(GameLanguageProvider,{language},React.createElement(ClassCodexScreen,{currentClassId:classId})));});return tree;};
/** Everything a player reads per class and tab. */
function read(language){
 const tree=open(language,'IRONWARDEN'),pages={};
 for(const {id} of CLASSES){press(tree,'class-codex-'+id);for(const section of SECTIONS){press(tree,'class-codex-tab-'+section);pages[id+' '+section]=[...texts(tree),...labels(tree)];}}
 act(()=>tree.unmount());return pages;
}

// ── languages ──
// Words a language keeps or happens to write as English does.
const SAME=new Set(['Berserker','Tank','de Builds','de Tempo','nl Builds','nl Focus','nl Tempo','tr Tempo','id Tempo','nl Momentum','nl Support','it Build','it Focus','fr Builds','fr Fortification','es Builds','pt Builds','id Damage','id Support','id Offhand','id Sentinel','id Resonance','id Build']);
const same=(language,text)=>text.replace(/ \d\/5$/,'').split(', ').every(part=>classNames.has(part)||SAME.has(part)||SAME.has(language+' '+part));
const classNames=new Set(CLASSES.map(row=>row.name)),english=read('en'),untranslated=[];
for(const page of Object.values(english))for(const text of page)assert(!/undefined|NaN|\[object|\{\w+\}/.test(text),'broken text: '+text);
for(const language of SUPPORTED_LANGUAGES.filter(code=>code!=='en')){
 const pages=read(language);
 for(const [page,shown] of Object.entries(pages)){
  assert.equal(shown.length,english[page].length,`${language} ${page} shows the same texts as English`);
  shown.forEach((text,index)=>{
   const source=english[page][index];
   assert(text.trim()&&!/undefined|NaN|\[object|\{\w+\}/.test(text),`${language} ${page}: broken text for ${source}`);
   if(text===source&&/[a-z]{3}/i.test(source)&&!same(language,source))untranslated.push(`${language}: ${source}`);
  });
 }
}
assert.deepEqual([...new Set(untranslated)],[],'texts of the codex that are still English');

// ── facts ──
const percent=value=>Math.round(value*100),shows=(page,text)=>assert(english[page].includes(text),`${page} shows ${text}`);
const buildNames=[];
for(const {id,name,role,...base} of CLASSES){
 // Stats and scaling
 // (in the units of the Character screen, which a character reaches in full at the level the note names)
 for(const stat of ['hp','attack','defense'])shows(id+' Overview',String(displayStat(base[stat])));
 assert.equal(earlyLevelBaseStatScale(EARLY_LEVEL_FULL_STRENGTH_LEVEL),1);assert(earlyLevelBaseStatScale(EARLY_LEVEL_FULL_STRENGTH_LEVEL-1)<1);
 shows(id+' Overview',`Full values from level ${EARLY_LEVEL_FULL_STRENGTH_LEVEL}. They are lower before that.`);
 for(const [index,label] of ['Attack','Defense','HP'].entries())shows(id+' Scaling',`${label} ${percent(CLASS_COMBAT_SCALING[id].shares[index])}%`);
 const converted=percent(Math.abs(2*CLASS_EQUIPMENT_ATTACK_SHARE[id]-1));
 shows(id+' Scaling',converted?`${converted}% of the ${CLASS_EQUIPMENT_ATTACK_SHARE[id]>.5?'Defense':'Attack'} on your gear is turned into ${CLASS_EQUIPMENT_ATTACK_SHARE[id]>.5?'Attack':'Defense'}.`:'Your gear keeps its Attack and Defense as shown.');
 // Hunting: core/game.ts multiplies both factors into the speed of a hunt
 const style=classCombatStyle(id),signed=value=>(value>0?'+':value<0?'−':'')+Math.abs(value)+'%';
 shows(id+' Overview','Hunt speed '+signed(percent(style.speedMultiplier*style.soloHuntTempoMultiplier-1)));
 shows(id+' Overview','Damage taken '+signed(percent(style.damageTakenMultiplier-1)));
 // Class skills: the sum of what both show is what combat applies at level 100
 const best=characterClassEffects({classId:id,classSkills:classSkillsFor(id).map(row=>({skillId:row.id,xp:MAX_CLASS_SKILL_XP}))});
 const key={Attack:'attack','Max HP':'hp',Defense:'defense',Accuracy:'accuracy','Dodge chance':'evasion',Speed:'haste',Ward:'ward',Penetration:'penetration','Hunt damage':'potency',Healing:'classHealing'},total={};
 for(const row of guide.codexClassPassives(id))total[row.label]=row.percent;
 shows(id+' Overview','Class passives');shows(id+' Overview','One Combat skill improves these bonuses up to level 60.');
 assert(!english[id+' Overview'].some(text=>text.includes('level 100')));
 for(const [label,stat] of Object.entries(key)){const effect=best[stat]-(['attack','hp','defense','classHealing'].includes(stat)?1:0);assert.equal(total[label]??0,percent(effect),`${id} ${label} at level 100`);}
 // Abilities: names, cooldowns, levels and resource as the server has them
 const {SKILL_CONCEPT_IDENTITY_V2,SKILLS_V2}=server('v2/skill-catalog.ts'),concept=SKILL_CONCEPT_IDENTITY_V2[name],preview=skillsV2PreviewFor(id);
 assert.deepEqual(preview.skills.map(row=>[row.name,row.cooldownSeconds]),(id==='DAWNKEEPER'||id==='STONECALLER'?[2,1,0,3,4,5]:[0,1,2,3,4,5]).map(i=>[concept.a[i][0],concept.a[i][1]]));
 assert.deepEqual(preview.specializations.map(row=>[row.name,row.capstone]),concept.s.map(row=>[...row]));
 assert.deepEqual([...SKILL_UNLOCK_LEVELS_V2],SKILLS_V2.filter(row=>row.classId===id).map(row=>row.unlockLevel));
 const {RESOURCE_CAP_V2,RESOURCE_BY_CLASS_V2,RESOURCE_NAME_V2}=src('core/class-resource-policy-v2.ts'),resource=RESOURCE_BY_CLASS_V2[id];
 assert.equal(preview.resource,RESOURCE_NAME_V2[resource]);assert.equal(preview.cap,RESOURCE_CAP_V2[resource]);
 // Builds: one per path of the Stat Tree, with that path's keystone, three own skills and real stats
 const tree=statTreeV2(id),builds=guide.codexBuilds(id);
 assert.deepEqual(builds.map(build=>build.name),[...tree.paths]);buildNames.push(...tree.paths);
 builds.forEach((build,path)=>{
  assert.equal(build.keystone,gemFamilyV2(tree.nodes.find(node=>node.path===path&&node.kind==='keystone').effect).name);
  assert.equal(new Set(build.skills).size,3,build.name+' uses three different skills');
  for(const skill of build.skills)assert(preview.skills.some(row=>row.name===skill),`${id} has no skill ${skill}`);
  assert.equal(new Set(build.bonusRolls).size,build.bonusRolls.length);
 });
 // Equipment: exactly the weapons and craftable off-hands the class can wear, all one-handed, with their picture
 const gear=ITEMS.filter(item=>/^EQ2_(ALT_)?(WEAPON|OFFHAND)_T3_/.test(item.id)&&!isRetiredStandardOffhandId(item.id)&&(item.classRestriction===id||(item.classRestrictions??[]).includes(id)));
 const shown=guide.codexEquipment(id),listed=[...shown.weapons,...shown.offhands];
 for(const item of listed){const def=ITEMS.find(row=>row.id===item.itemId);assert(def,item.itemId);assert.notEqual(def.hands,2);assert(equipmentV2WeaponArtworkSource(item.itemId),item.itemId+' has a picture');
  assert.deepEqual([...item.stats].sort(),[def.attack&&'Attack',def.defense&&'Defense',def.hp&&'HP'].filter(Boolean).sort(),item.itemId+' stats');}
 for(const item of gear)assert(gear.length>=4&&listed.length===gear.length&&listed.some(row=>row.itemId===item.id),`${id} can also use ${item.id}`);
}

// ── the website gives the same advice ──
const page=fs.readFileSync(path.join(repo,'website/guides/classes.html'),'utf8'),plain=text=>text.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
const cards=page.split('<div class="build-card">').slice(1).map(card=>{const row=label=>[...card.matchAll(new RegExp(`<span class="build-label">${label}</span>(.*?)(?=<div class="build-row">|\\n|$)`,'g'))].map(match=>[...match[1].matchAll(/class="(?:sg|skill-tag)[^"]*">([^<]+)</g)].map(tag=>tag[1]));return {name:/<h5>([^<]+?)\s*</.exec(card)[1],sets:row('Set Stats'),rolls:row('Bonus Rolls'),skills:row('Skills'),keystone:/gem-tag[^>]*>(?:<img[^>]*>)?([^<]+)</.exec(card)?.[1]};});
const advice=Object.fromEntries(CLASSES.map(row=>[row.id,guide.codexBuilds(row.id)]));
assert.equal(cards.length,buildNames.length);
for(const builds of Object.values(advice))for(const build of builds){
 const card=cards.find(row=>row.name===build.name&&row.keystone===build.keystone);assert(card,'website build '+build.name);
 assert.deepEqual(card.skills,[[...build.skills]],build.name+' skills on the website');assert.deepEqual(card.rolls,[[...build.bonusRolls]]);assert.deepEqual(card.sets,[[...build.setStats]]);
}
for(const {id} of CLASSES)for(const item of [...guide.codexEquipment(id).weapons,...guide.codexEquipment(id).offhands])assert(plain(page).includes(item.name),item.name+' on the website');
// Its numbers, skills and specializations are the game's too.
const guideCards=Object.fromEntries(page.split('<article class="class-card" id="').slice(1).map(part=>[part.slice(0,part.indexOf('"')).toUpperCase().replace('-','_'),part.split('</article>')[0]]));
const guideOf=Object.fromEntries(Object.entries(guideCards).map(([id,card])=>[id,plain(card).replace(/&amp;/g,'&').replace(/&lt;/g,'<')]));
// Production CSP rejects inline styles. The website must keep its bars, class
// accents and role layout functional without relaxing this security boundary.
const headers=fs.readFileSync(path.join(repo,'website/_headers'),'utf8'),css=fs.readFileSync(path.join(repo,'website/guides/classes.css'),'utf8');
assert(headers.includes("style-src 'self';")&&headers.includes("script-src 'none';"),'website keeps its restrictive CSP');
assert(!/\bstyle\s*=|<style\b|<script\b/i.test(page),'guide does not rely on CSP-blocked styles or scripts');
assert(css.includes('.stat-meter::-webkit-meter-optimum-value')&&css.includes('.stat-meter::-moz-meter-bar'),'native meter fill styled in the external stylesheet');
const guideStatLabels=[['HP','hp'],['Attack','attack'],['Defense','defense']];
const guideMaxima=Object.fromEntries(guideStatLabels.map(([,stat])=>[stat,Math.max(...CLASSES.map(row=>displayStat(row[stat])))]));
const roleGroups=[...page.matchAll(/<div class="class-nav-group class-nav-(tanks|damage|support)" role="group" aria-labelledby="([^"]+)">([\s\S]*?)<\/div>/g)];
assert.deepEqual(roleGroups.map(m=>m[1]),['tanks','damage','support'],'three role headings with their own class tiles');
for(const [group,role] of [['tanks','Tank'],['damage','Damage'],['support','Support']]){
 const [, ,heading,body]=roleGroups.find(m=>m[1]===group);
 assert(body.includes(`class="class-nav-role" id="${heading}"`),'role heading is associated with its group');
 const picks=[...body.matchAll(/<a href="#([^"]+)" class="class-pick"><img[^>]*><span>([^<]+)<\/span><\/a>/g)];
 assert.deepEqual(picks.map(m=>m[2]),CLASSES.filter(row=>row.role===role).map(row=>row.name),'role picker order from the catalogue');
 for(const [,id] of picks){
  assert(guideCards[id.toUpperCase().replace('-','_')],id+' links to an existing class');
  assert(css.includes(`:is(#${id},.class-pick[href="#${id}"]){--accent:`),id+' accent is available under CSP');
 }
}
assert(css.includes('.class-nav-role{grid-column:1/-1;')&&css.includes('@media(max-width:22em){.class-nav-damage{--columns:2}}'),'role headings occupy full rows; narrow damage uses a balanced two-column grid');
assert.equal((page.match(/<meter\b/g)||[]).length,CLASSES.length*guideStatLabels.length,'one meter for each of the 27 class stats');
for(const row of CLASSES){
 const text=guideOf[row.id],says=words=>assert(text.includes(words),`website ${row.id}: ${words}`),preview=skillsV2PreviewFor(row.id);
 says('Class Base Stats');
 says(`Class baseline before gear and bonuses, reached at level ${EARLY_LEVEL_FULL_STRENGTH_LEVEL}.`);
 says('Full bars mark the highest value for each stat across the nine classes.');
 const meters=[...guideCards[row.id].matchAll(/<span class="stat-label">([^<]+)<\/span><meter class="stat-meter stat-bar-[a-z]+" min="0" max="(\d+)" value="(\d+)" aria-label="([^"]+)">(\d+) of (\d+)<\/meter><span class="stat-value" aria-hidden="true">(\d+)<\/span>/g)];
 assert.equal(meters.length,guideStatLabels.length,row.id+' accessible native meters');
 guideStatLabels.forEach(([label,stat],i)=>{
  const [,actualLabel,max,value,accessible,fallbackValue,fallbackMax,displayed]=meters[i],expected=displayStat(row[stat]),ceiling=guideMaxima[stat];
  assert.equal(actualLabel,label);
  assert.equal(Number(value),expected,row.id+' '+label+' matches Character screen units');
  assert.equal(Number(max),ceiling,row.id+' '+label+' compares with common class maximum');
  assert.equal(accessible,label+' compared with highest class baseline');
  assert.equal(Number(fallbackValue),expected);assert.equal(Number(fallbackMax),ceiling);assert.equal(Number(displayed),expected);
  assert.equal(Number(value)===Number(max),row[stat]===Math.max(...CLASSES.map(c=>c[stat])),row.id+' only a highest class statistic fills its bar');
 });
 if(row.role==='Support'){
  const starter=preview.skills.slice(0,2).map(skill=>skill.name);
  says(`Starter skills in 2.0.7: ${starter.join(' and ')} (level ${SKILL_UNLOCK_LEVELS_V2[0]}).`);
  assert.equal(SKILL_UNLOCK_LEVELS_V2[0],SKILL_UNLOCK_LEVELS_V2[1]);
  says(`${preview.skills[2].name} unlocks at level ${SKILL_UNLOCK_LEVELS_V2[2]}`);
 }
 for(const skill of preview.skills)says(`${skill.name} ${skill.description}`);
 for(const spec of preview.specializations){says(`${spec.name} ${spec.theme}`);const [name,detail]=spec.capstoneDescription.split(' — ');says(`${name}: ${detail[0].toUpperCase()}${detail.slice(1)}`);}
 says(classCombatStyle(row.id).name+' —');
 const speed=guide.codexHuntSpeedPercent(row.id),told=/hunts (\d+)% faster/.exec(text);if(told)assert.equal(Number(told[1]),speed,row.id+' hunt speed on the website');
}
assert(!/\((?:1H|2H|dual wield)\)/.test(page),'every weapon is one-handed');

// ── names, and a character that is not there yet ──
assert.equal(statTreePathText('de','Fortification Keystone'),'Befestigung · Schlüsseltalent');
assert.equal(statTreePathText('de','Fortification & Retaliation'),'Befestigung & Vergeltung');
assert.equal(statTreePathText('en','Fortification Keystone'),'Fortification Keystone');
assert.equal(classCodexText('fr','Fortification'),'Fortification');
const empty=open('en',undefined);
assert(texts(empty).includes(CLASSES[0].name)&&!labels(empty).some(label=>label.includes('Your class')),'without a character no class is marked as yours');
act(()=>empty.unmount());
const tabs=open('en','RAVAGER');
assert(labels(tabs).includes('Ravager, Damage, Your class'));
for(const node of tabs.root.findAll(row=>row.type==='Pressable'))assert(node.props.accessibilityRole&&(node.props.accessibilityLabel||node.findAll(row=>row.type==='Text').length));
act(()=>tabs.unmount());
console.log('PASS class codex: '+CLASSES.length+' classes in '+SUPPORTED_LANGUAGES.length+' languages, every number from the game');
