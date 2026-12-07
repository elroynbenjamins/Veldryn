import {WORLD_ZONES} from '../src/content/world-map';
import {WORLD_CHAPTER_GROUPS,worldChapterForRegionId} from '../src/content/world-chapters';
import {regionAreas} from '../src/content/regional-areas';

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
check(sunscar.regionIds.join(',')==='SAFFRON_GATE,SCORCHWIND_FLATS,MIRAGE_BASIN,TYRANTS_CROWN'&&regionAreas('SAFFRON_GATE').length===0,'Sunscar must expose its four promoted regions');
check(frostmarch.regionIds.join(',')==='THAWGATE,WHITEPINE_REACH,SHIVERLAKE,WYRMSPINE'&&regionAreas('THAWGATE').length===0,'Frostmarch must expose its four promoted regions');
check(ashlands.regionIds.join(',')==='ASHLANDS','Ashlands must remain an existing travel region without fabricated zones');
check(veillands.regionIds.join(',')==='VEILLANDS'&&WORLD_ZONES.find(z=>z.id==='VEILLANDS')?.availability==='inDevelopment','Veillands must stay preview-only');
for(const chapter of WORLD_CHAPTER_GROUPS){
  check(chapter===heartlands||!!WORLD_ZONES.find(zone=>zone.id===chapter.artRegionId),'Other chapters must retain existing region panoramas');
  for(const id of chapter.regionIds)check(worldChapterForRegionId(id)?.id===chapter.id,'Chapter lookup failed for '+id);
}
console.log('PASS: world chapters group every travel region once, with four promoted regions per later chapter');
