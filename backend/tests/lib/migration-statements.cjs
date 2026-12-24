/** Reads the migrations statement by statement, so a check follows whatever the LAST migration
 * left behind instead of one pinned file. */
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const folder=join(__dirname,'../../supabase/migrations');

/** Top-level statements of a script: semicolons inside quotes, comments and dollar bodies do not end one. */
function splitStatements(sql){
 const out=[];let start=0,i=0;
 const skipTo=(end,from)=>{const at=sql.indexOf(end,from);return at<0?sql.length:at+end.length;};
 while(i<sql.length){
  const two=sql.slice(i,i+2),dollar=sql[i]==='$'&&/^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i,i+64));
  if(two==='--')i=skipTo('\n',i);
  else if(two==='/*')i=skipTo('*/',i);
  else if(dollar)i=skipTo(dollar[0],i+dollar[0].length);
  else if(sql[i]==="'"||sql[i]==='"')i=skipTo(sql[i],i+1);
  else if(sql[i++]===';'){out.push(sql.slice(start,i));start=i;}
 }
 out.push(sql.slice(start));
 return out.map(text=>text.replace(/^(?:\s+|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/,'').trim()).filter(Boolean);
}
/** Every statement in migration order that `wanted` accepts, with its file for messages. */
function migrationStatements(wanted){
 return readdirSync(folder).filter(file=>file.endsWith('.sql')).sort()
  .flatMap(file=>splitStatements(readFileSync(join(folder,file),'utf8')).filter(wanted).map(sql=>({file,sql})));
}
module.exports={splitStatements,migrationStatements};
