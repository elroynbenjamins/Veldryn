import {legacyCharacterTotalXpAtLevel} from '../src/core/progression';
import {createCharacter,newGame} from '../src/core/game';
import {currentRegionId} from '../src/core/combat-region';
import {FROSTMARCH_CHAPTER_IDS} from '../src/content/world-chapters';
import {formatGameNumber} from '../src/core/number-format';
import {createSaveBackup,parseSaveBackup} from '../src/core/save-transfer';

function ok(value:boolean,message:string){if(!value)throw new Error(message)}

const base=createCharacter(newGame(1_000),'IRONWARDEN','Backup Tester');
const state={...base,currentRegionId:'ASHLANDS',character:{...base.character!,level:75,xp:legacyCharacterTotalXpAtLevel(75)},defeatedBossIds:['FALLEN_KNIGHT'],exploredRouteIds:['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_FROSTMARCH'],unlockedMonsterIds:[...base.unlockedMonsterIds,'BLACKGLASS_MIRELING']};
const backup=createSaveBackup(state,new Date('2026-09-08T00:00:00.000Z'));
const restored=parseSaveBackup(backup);
ok(restored.character?.name==='Backup Tester','A versioned backup must restore the character');
// Frostmarch is a chapter of four regions now, not a region, so the restore lands on one of
// its members rather than on a literal 'FROSTMARCH'. Which member is a detail of the
// fallback walk; what matters is that the save comes back inside the last playable chapter
// and keeps what it had discovered.
ok(FROSTMARCH_CHAPTER_IDS.has(restored.currentRegionId??'')&&restored.unlockedMonsterIds.includes('BLACKGLASS_MIRELING'),'A backup from unreleased Ashlands must return to Frostmarch without losing discovered content');
ok(FROSTMARCH_CHAPTER_IDS.has(currentRegionId(restored)),'An Ashlands veteran must land in an actually accessible Frostmarch region');
const unprovenAshlands={...state,exploredRouteIds:[]};
const unprovenRestored=parseSaveBackup(createSaveBackup(unprovenAshlands));
ok(unprovenRestored.currentRegionId!=='FROSTMARCH','An unproven unreleased-region save cannot bypass the new Frostmarch level gate');
ok(parseSaveBackup(JSON.stringify(state)).version===6,'A raw legacy-style save export must remain importable');
let invalidRejected=false;
try{parseSaveBackup('{broken')}catch(error){invalidRejected=error instanceof Error&&error.message.includes('valid JSON')}
ok(invalidRejected,'Malformed backup JSON must be rejected without producing a save');
let futureRejected=false;
try{parseSaveBackup(JSON.stringify({format:'veldryn-save-backup',formatVersion:2,save:state}))}catch(error){futureRejected=error instanceof Error&&error.message.includes('format version')}
ok(futureRejected,'Unknown future backup envelope versions must be rejected');
ok(formatGameNumber(999,'abbreviated')==='999','Small abbreviated values must remain exact');
ok(formatGameNumber(12_500,'abbreviated')==='12.5K','Large abbreviated values must be compact');
ok(formatGameNumber(12_500,'exact')==='12,500','Exact number mode must use grouped digits');

console.log('PASS: versioned save export/import validation and display number formatting');
