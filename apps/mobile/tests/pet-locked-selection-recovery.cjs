// Real mounted screens and real core validators, not a duplicate implementation of the gate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react');
const {act,create}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
const compiled=path.resolve(__dirname,'../.core-build/apps/mobile/src'),real=id=>require(path.join(compiled,id.replace(/^\.\.\//,'')));
const {createCharacter,newGame}=real('../core/game'),{unlockCollectible,selectCollectible}=real('../core/collectibles'),{earlyFeatureUnlocked}=real('../core/feature-unlocks'),{executeGameCommand}=real('../core/game-commands');
const {gameErrorText}=real('../i18n/game-error-text'),{companionTranslator,companionUnlockRequirement}=real('../i18n/companions'),{SUPPORTED_LANGUAGES}=real('../i18n/languages');
const native={View:'View',Text:'Text',Pressable:'Pressable',Image:'Image',ScrollView:'ScrollView',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:390,fontScale:1}),FlatList:props=>React.createElement('FlatList',props,props.ListHeaderComponent,props.data.map(item=>React.createElement(React.Fragment,{key:item.id},props.renderItem({item}))),props.ListFooterComponent)};
let language='en';
const mocks={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,'../i18n/GameLanguageProvider':{useGameLanguage:()=>language},'../components/GameButton':{GameButton:'GameButton'},'../components/GameUiV2':{ScreenTitleV2:'ScreenTitleV2',SectionHeadingV2:'SectionHeadingV2',DisclosureV2:'DisclosureV2'},'../components/GameTextInput':{GameTextInput:'GameTextInput'},'../components/GameModalSurface':{GameModalSurface:'GameModalSurface',GameModalHeader:'GameModalHeader'},'../components/ProfileFrameOverlay':{ProfileFrameOverlay:'ProfileFrameOverlay'},'../components/ProfileIcon':{ProfileIcon:'ProfileIcon'},'../components/RegionArtwork':{RegionArtwork:'RegionArtwork'},'../components/Panel':{Panel:'Panel'},'../theme/profile-background-assets':{profileBackgroundPreviewById:new Map()},'../theme/profile-border-assets':{profileBorderSourceById:new Map()},'../theme/pet-art':{petArtSource:()=>1,petDetailArtSource:()=>undefined},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{},spacing:{},typography:{}},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#fff'},'../ui/label-case':{labelCaseV2:x=>x}};
function load(name){const source=fs.readFileSync(path.resolve(__dirname,'../src/screens/'+name+'.tsx'),'utf8'),code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,id=>mocks[id]??real(id));return mod.exports[name];}
const Collections=load('CollectionsScreen'),PetBonus=load('PetBonusOverviewScreen');
const now=Date.now();const initial=unlockCollectible(createCharacter(newGame(now),'IRONWARDEN','Lock test'),'PET_001');
assert.equal(earlyFeatureUnlocked(initial,'pets'),false);assert.throws(()=>selectCollectible(initial,'pet','PET_001'),/pet_system_locked/);
const unlocked={...initial,quests:initial.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed'}:q)};assert.equal(earlyFeatureUnlocked(unlocked,'pets'),true);
// Keep the existing authoritative profile appearance policy: owned only, no new
// unlock restriction for premium/legacy cosmetic wardrobe or unchanged pets.
assert.throws(()=>executeGameCommand(initial,{type:'profile',args:{selectedCosmeticPetId:'PET_042'}},now),/cosmetic_not_owned/);
assert.equal(executeGameCommand(initial,{type:'profile',args:{selectedCosmeticPetId:'PET_001'}},now).state.character.selectedCosmeticPetId,'PET_001');
for(const lang of SUPPORTED_LANGUAGES){const title=companionTranslator(lang)('Pet system locked');assert.ok(title&&!title.includes('pet_system_locked'));assert.equal(gameErrorText(lang,'pet_system_locked'),title,lang);assert.ok(companionUnlockRequirement(lang,"Complete A Hound's Trail"));}
let screen,state,onChange,root,changes=[];
const props=()=>({state,onChange,...(screen===Collections?{initialCategory:'pet'}:{})});
async function mount(Component,s,handler){screen=Component;state=s;changes=[];onChange=handler??(next=>{changes.push(next);});await act(()=>{root=create(React.createElement(screen,props()));});}
async function update(s,handler=onChange){state=s;onChange=handler;await act(()=>root.update(React.createElement(screen,props())));}
const button=title=>root.root.findAllByType('GameButton').find(x=>x.props.title===title);
const allText=()=>root.root.findAllByType('Text').flatMap(node=>node.children.filter(x=>typeof x==='string')).join(' ');
const petName=real('../core/collectibles').collectibleJournal(initial).find(p=>p.id==='PET_001').name;
const press=label=>root.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel===label);
async function openPet(){const target=press(petName+', Owned');assert.ok(target);await act(()=>target.props.onPress());}
async function unmount(){await act(()=>root.unmount());}
(async()=>{
 await mount(Collections,initial);await openPet();assert.match(allText(),/A Hound's Trail/);assert.match(allText(),/Owned/);const locked=button('Pet system locked');assert.equal(locked.props.disabled,true);await act(()=>locked.props.onPress());assert.equal(changes.length,0);assert.match(allText(),/Pet system locked/);
 // Unlock uses roster quest history, not raw level or cosmetic ownership.
 const rosterUnlocked={...initial,otherCharacters:[{character:{...initial.character,id:'other'},quests:unlocked.quests}]};assert.equal(earlyFeatureUnlocked(rosterUnlocked,'pets'),true);
 await update(rosterUnlocked);const active=button('Use collectible');assert.equal(active.props.disabled,false);await act(()=>active.props.onPress());assert.equal(changes.length,1);assert.equal(changes[0].character.selectedCosmeticPetId,'PET_001');assert.deepEqual(changes[0].account.unlockedCosmeticPetIds,['PET_001']);await unmount();
 // Delayed native callback after relock/removal or character switch is denied.
 await mount(Collections,unlocked);await openPet();let stale=button('Use collectible').props.onPress;await update(initial);await act(()=>stale());assert.equal(changes.length,0);assert.match(allText(),/Pet system locked/);
 await update(unlocked);stale=button('Use collectible').props.onPress;await update({...unlocked,account:{...unlocked.account,unlockedCosmeticPetIds:[]}});await act(()=>stale());assert.equal(changes.length,0);
 await update(unlocked);stale=button('Use collectible').props.onPress;await update({...unlocked,character:{...unlocked.character,id:'replacement'}});await act(()=>stale());assert.equal(changes.length,0);await unmount();await act(()=>stale());assert.equal(changes.length,0,'unmounted native callback cannot save');
 // Save rejection stays on the detail rather than escaping onPress.
 await mount(Collections,unlocked,()=>Promise.reject(Error('stale_state')));await openPet();await act(()=>button('Use collectible').props.onPress());assert.match(allText(),/Refresh and try again/);assert.ok(root.root.findByType('GameModalSurface'));await unmount();
 // Non-pet profile icons retain selection even with Pets locked.
 await mount(Collections,initial);await act(()=>press('Icons').props.onPress());const starter=root.root.findByType('FlatList').props.data.find(x=>x.owned&&!x.selected);assert.ok(starter);await act(()=>press(starter.name+', Owned').props.onPress());assert.equal(button('Use profile icon').props.disabled,false);await act(()=>button('Use profile icon').props.onPress());assert.equal(changes[0].character.profileIconId,starter.id);await unmount();
 // Legacy PetBonus picker and its clear path, including stale callback after
 // feature lock, are also nonfatal. Current selected ownership is retained.
 // The actual active picker has radio roles and exactly one selected owned choice.
 const secondPet=real('../core/collectibles').collectibleJournal(unlocked).find(p=>p.kind==='pet'&&p.id!=='PET_001'&&!p.owned);assert.ok(secondPet);
 const twoOwned=unlockCollectible(unlocked,secondPet.id),activeFirst=selectCollectible(twoOwned,'pet','PET_001');
 await mount(PetBonus,activeFirst);await act(()=>button('Change Active Pet ▾').props.onPress());
 const radios=()=>root.root.findAllByType('Pressable').filter(node=>node.props.accessibilityRole==='radio');
 assert.equal(radios().length,2);assert.equal(radios().filter(node=>node.props.accessibilityState.selected).length,1);
 assert.ok(radios().every(node=>node.props.disabled===false&&node.props.accessibilityState.disabled===false));
 const unselected=radios().find(node=>!node.props.accessibilityState.selected);await act(()=>unselected.props.onPress());
 assert.equal(changes.length,1);assert.equal(changes[0].character.selectedCosmeticPetId,secondPet.id);
 await update(changes[0]);await act(()=>button('Change Active Pet ▾').props.onPress());
 assert.equal(radios().filter(node=>node.props.accessibilityState.selected).length,1);
 assert.ok(radios().find(node=>node.props.accessibilityState.selected).findAllByType('Text').some(node=>node.children.includes(secondPet.name)));
 const staleRadio=radios().find(node=>!node.props.accessibilityState.selected).props.onPress;
 await update({...changes[0],quests:initial.quests});assert.equal(radios().length,0);assert.match(allText(),/Pet system locked/);
 await act(()=>staleRadio());assert.equal(changes.length,1);await unmount();
 await mount(PetBonus,{...activeFirst,character:undefined});
 assert.equal(button('Change Active Pet ▾').props.disabled,true);
 assert.equal(radios().length,2);assert.ok(radios().every(node=>node.props.disabled===true&&node.props.accessibilityState.disabled===true));
 await act(()=>radios()[0].props.onPress());assert.equal(changes.length,0);await unmount();
 const selected=selectCollectible(unlocked,'pet','PET_001');await mount(PetBonus,selected);
 await act(()=>button('Change Active Pet ▾').props.onPress());const clear=button('Clear Active Pet').props.onPress;await act(()=>clear());assert.equal(changes.length,1);assert.equal(changes[0].character.selectedCosmeticPetId,undefined);assert.deepEqual(changes[0].account.unlockedCosmeticPetIds,['PET_001']);
 const relocked={...selected,quests:initial.quests};await update(relocked);await act(()=>clear());assert.equal(changes.length,1);assert.match(allText(),/Pet system locked/);assert.equal(relocked.character.selectedCosmeticPetId,'PET_001');await unmount();
 const app=fs.readFileSync(path.resolve(__dirname,'../App.tsx'),'utf8');assert.ok(app.includes("(tab==='Collections'||tab==='Pets')&&<CollectionsScreen"));assert.ok(app.includes("if(stateRef.current!==state)throw new Error('stale_state');return commit(candidate)"));
 console.log('PASS actual locked-owned pet preview, both native callbacks, account quest unlock, stale ownership/character/gate and save rejection, clear, appearance ownership, eleven languages and actual Pets route');
})().catch(error=>{console.error(error);process.exitCode=1;});
