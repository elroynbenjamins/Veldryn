import {WORLD_ZONES} from '../src/content/world-map';
import {WORLD_CHAPTER_GROUPS,worldChapterForRegionId} from '../src/content/world-chapters';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS} from '../src/content/world-chapters';

function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
const ids=WORLD_CHAPTER_GROUPS.flatMap(chapter=>chapter.regionIds);
check(WORLD_CHAPTER_GROUPS.length===5,'Expected five visually grouped world chapters');
check(ids.length===WORLD_ZONES.length,'Every original travel region must appear once');
check(new Set(ids).size===ids.length,'No region ID may appear in multiple chapters');
check(WORLD_ZONES.every(zone=>ids.includes(zone.id)),'Existing travel IDs must remain unchanged');
const [heartlands,sunscar,frostmarch,ashlands,veillands]=WORLD_CHAPTER_GROUPS;
check(heartlands.name==='Asterfall Heartlands','The opening chapter must be named');
check(heartlands.artRegionId==='ASTERFALL_HEARTLANDS','Opening chapter must use dedicated artwork');
check(heartlands.regionIds.join(',')==='GREENFIELDS,SILVERBROOK,IRONWOOD,OLD_MINES,KINGS_ROAD','Opening zones must keep their existing IDs and order');
// Sunscar and Frostmarch were single regions of four sub-areas until those areas were
// promoted to independent regions, so each chapter now groups four real travel IDs and
// REGIONAL_AREAS is empty. The chapter's region list must match its own membership set.
check(sunscar.regionIds.join(',')==='SAFFRON_GATE,SCORCHWIND_FLATS,MIRAGE_BASIN,TYRANTS_CROWN','Sunscar must group its four promoted regions in order');
check(frostmarch.regionIds.join(',')==='THAWGATE,WHITEPINE_REACH,SHIVERLAKE,WYRMSPINE','Frostmarch must group its four promoted regions in order');
for(const [chapter,members] of [[sunscar,SUNSCAR_CHAPTER_IDS],[frostmarch,FROSTMARCH_CHAPTER_IDS]] as const){
  check(chapter.regionIds.length===4,chapter.id+' must keep exactly four regions');
  check(chapter.regionIds.every(id=>members.has(id))&&members.size===4,chapter.id+' region list and membership set must agree');
}
check(ashlands.regionIds.join(',')==='ASHLANDS','Ashlands must remain an existing travel region without fabricated zones');
check(veillands.regionIds.join(',')==='VEILLANDS'&&WORLD_ZONES.find(z=>z.id==='VEILLANDS')?.availability==='inDevelopment','Veillands must stay preview-only');
for(const chapter of WORLD_CHAPTER_GROUPS){
  check(chapter===heartlands||!!WORLD_ZONES.find(zone=>zone.id===chapter.artRegionId),'Other chapters must retain existing region panoramas');
  for(const id of chapter.regionIds)check(worldChapterForRegionId(id)?.id===chapter.id,'Chapter lookup failed for '+id);
}
console.log('PASS: world chapters retain every travel ID, with four promoted regions per later chapter');
