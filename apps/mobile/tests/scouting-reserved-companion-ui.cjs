'use strict';
// A companion on a scouting trip cannot be picked for a dungeon, says why, and
// becomes free again as soon as the app learns that its report was collected.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=name=>path.join(__dirname,'../src',name);
function load(file,deps){
 const sandbox={exports:{},console,require:name=>{if(!(name in deps))throw Error(file+' needs '+name);return deps[name];}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(src(file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
 return sandbox.exports;
}
const store=load('core/scouting-reservations.ts',{});
const {useScoutingReservations}=load('online/use-scouting-reservations.ts',{react:React,'../core/scouting-reservations':store,'../core/scouting-reports':load('core/scouting-reports.ts',{}),'@react-native-async-storage/async-storage':{default:{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}}}});
const defs={UNIT_001:{name:'Ash',role:'tank',activeAbility:{name:'Guard'}},UNIT_002:{name:'Birch',role:'damage',activeAbility:{name:'Bite'}}};
const styles=new Proxy({},{get:()=>({})});
const {CoopDungeonCompanionSelector}=load('components/coop/CoopDungeonCompanionSelector.tsx',{
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{ActivityIndicator:'ActivityIndicator',Image:'Image',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x},Text:'Text',View:'View'},
 '../GameModalSurface':{GameModalSurface:'GameModalSurface'},'../../content/combat-companions':{combatCompanionDef:id=>defs[id]},
 '../../core/combat-companions':{canEquipCompanion:()=>true,classCompanionRole:()=>'tank'},
 '../../core/companion-runtime':{companionOnScoutingTrip:(state,id)=>state.scoutingCustody?.reservedCompanionIds.includes(id)===true},
 '../../i18n/content-text':{contentText:(_,text)=>text},'../../i18n/companion-combat-names-de':{companionCombatAbilityName:(_,id,text)=>text},'../../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>fallback},
 '../../../../../backend/src/server/coop/dungeon-companion-counters':{dungeonCompanionOpportunity:()=>undefined},
 '../../../../../backend/src/server/companions/content':{companionServerDefinition:()=>undefined},
 '../../theme/companion-art':{companionArtSource:()=>undefined},'../../theme/useCoopStyles':{useCoopStyles:()=>({styles})},
 '../../i18n/social':{useSocialText:()=>text=>text},'../UiIcon':{UiIcon:'UiIcon'},
});
const saved={character:{classId:'IRONWARDEN',equippedCombatCompanionId:'UNIT_001'},account:{unlockedCombatCompanionIds:['UNIT_001','UNIT_002'],combatCompanionProgress:{UNIT_001:{level:1,bondLevel:1},UNIT_002:{level:1,bondLevel:1}}}};
const picked=[],seen=[];
function Screen(){const state=useScoutingReservations(saved,'alice');seen.push(state);return React.createElement(CoopDungeonCompanionSelector,{state,visible:true,onClose:()=>{},onSelect:async id=>{picked.push(id);}});}
(async()=>{
 let tree;await act(async()=>{tree=create(React.createElement(Screen));});
 const row=()=>tree.root.findAll(node=>node.type==='Pressable'&&String(node.props.accessibilityLabel).startsWith('Birch'))[0];
 assert.equal(row().props.disabled,false);assert.equal(seen[0],saved,'nobody away: screens get the saved state itself');
 await act(async()=>{store.rememberScoutingAssignments('alice',[{status:'active',companionIds:['UNIT_002']}]);});
 assert.equal(row().props.disabled,true);assert.match(row().props.accessibilityLabel,/On scouting trip$/);
 await act(async()=>{row().props.onPress();});assert.deepEqual(picked,[],'no command is sent');
 await act(async()=>{store.rememberScoutingAssignments('alice',[{status:'claimed',companionIds:['UNIT_002']}]);});
 assert.equal(row().props.disabled,false);
 await act(async()=>{row().props.onPress();});assert.deepEqual(picked,['UNIT_002']);
 // Every scouting answer feeds the store, and the app puts it on the state all screens read.
 const client=fs.readFileSync(src('online/scouting-client.ts'),'utf8');
 assert.equal((client.match(/\.then\(withSnapshot\)/g)||[]).length,3);assert.match(client,/snapshot:\(characterId[^\n]*remember\(snapshot\)/);
 assert.match(fs.readFileSync(path.join(__dirname,'../App.tsx'),'utf8'),/const state=useScoutingReservations\(savedState,/);
 console.log('PASS companions on a scouting trip cannot be picked');
})().catch(error=>{console.error(error);process.exit(1);});
