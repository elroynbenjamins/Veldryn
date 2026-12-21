import {
  CRASH_QUEUE_LIMIT,
  CRASH_REPORT_MAX_AGE_MS,
  buildCrashReport,
  crashReportId,
  describeThrown,
  mergeCrashQueue,
  parseCrashQueue,
  removeCrashReports,
  type CrashEnvironment,
} from '../src/core/crash-capture';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}

const environment:CrashEnvironment={appVersion:'2.0.6',buildNumber:'63',sourceCommit:'abc',releaseChannel:'production',platform:'android',osVersion:'35',deviceModel:'Test Phone'};
const now=Date.parse('2026-12-21T12:00:00Z');
const report=(id:string,at=now)=>buildCrashReport({error:new Error(`boom ${id}`),fatal:true,source:'global',environment,now:at,id});

// Thrown values of every shape become a readable message.
const typeError=describeThrown(new TypeError("Cannot read property 'x' of undefined"));
ok(typeError.name==='TypeError'&&typeError.message.includes("property 'x'")&&typeError.stack,'Error keeps name, message and stack');
ok(describeThrown('plain string').message==='plain string','A thrown string is its own message');
ok(describeThrown(undefined).message==='undefined','A thrown undefined is named');
ok(describeThrown({code:42}).message==='{"code":42}','A thrown object is serialized');
const circular:Record<string,unknown>={};circular.self=circular;
ok(describeThrown(circular).message.length>0,'A circular object does not throw');
const hostile={get message():string{throw new Error('getter')}};
ok(describeThrown(hostile).message==='Thrown value could not be read','A throwing getter is contained');
ok(describeThrown(new Error('x'.repeat(5000))).message.length===2000,'Long messages are truncated');

// Report shape.
const built=buildCrashReport({error:new Error('render failed'),fatal:false,source:'render',componentStack:'\n    in Screen',screen:'Guild',environment,now});
ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(built.id),'Report id is a v4 uuid');
ok(crashReportId()!==crashReportId(),'Ids differ');
ok(built.occurredAt==='2026-12-21T12:00:00.000Z'&&built.screen==='Guild'&&built.componentStack==='in Screen'&&built.appVersion==='2.0.6'&&!built.fatal,'Report carries context');

// Queue parsing tolerates bad storage.
ok(parseCrashQueue(null).length===0&&parseCrashQueue('not json').length===0&&parseCrashQueue('{"a":1}').length===0,'Bad storage yields an empty queue');
ok(parseCrashQueue(JSON.stringify([report('00000000-0000-4000-8000-000000000001'),{junk:true},null])).length===1,'Foreign entries are dropped');

// Merge: dedupe, expiry, cap keeps the newest.
const a=report('a'),b=report('b');
ok(mergeCrashQueue([a],[a,b],now).length===2,'Merge dedupes by id');
const old=report('old',now-CRASH_REPORT_MAX_AGE_MS-1);
ok(mergeCrashQueue([old,a],[],now).map(r=>r.id).join()==='a','Expired reports are dropped');
const many=Array.from({length:CRASH_QUEUE_LIMIT+5},(_,index)=>report(`r${index}`));
const capped=mergeCrashQueue(many,[],now);
ok(capped.length===CRASH_QUEUE_LIMIT&&capped[capped.length-1].id===`r${CRASH_QUEUE_LIMIT+4}`&&capped[0].id==='r5','Cap keeps the newest reports');

// Round trip through storage and removal after upload.
const roundTrip=parseCrashQueue(JSON.stringify([a,b]));
ok(roundTrip.length===2&&roundTrip[0].message==='boom a','Queue survives serialization');
ok(removeCrashReports(roundTrip,new Set(['a'])).map(r=>r.id).join()==='b','Uploaded reports are removed');

console.log('crash-capture: ok');
