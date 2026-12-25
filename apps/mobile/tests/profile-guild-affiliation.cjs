const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.join(__dirname,'../src');
function load(file,dependencies={}){const sandbox={exports:{},require:name=>dependencies[name]??{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,sandbox);return sandbox.exports}
(async()=>{
 const {localProfileGuild}=load('core/profile-guild.ts');
 assert.equal(localProfileGuild({account:{guildMember:false,guildBannerId:'world_tree_green'}}),null);
 assert.equal(localProfileGuild({account:{guildMember:true,guildBannerId:'phoenix_crimson'}}).bannerId,'phoenix_crimson');
 let query=[];const mockClient={from:table=>({select:fields=>({eq:(key,value)=>({maybeSingle:async()=>{query.push({table,fields,key,value});return {data:{id:'g1',name:'The Bloomwardens',tag:'BLM',tag_color_id:'tag_emerald',name_color_id:'name_emerald',banner_id:'world_tree_green'},error:null}}})})})};
 const social=load('online/social.ts',{'./supabase':{supabase:mockClient}});
 const guild=await social.profileGuildByTag('BLM');assert.equal(guild.name,'The Bloomwardens');assert.equal(guild.bannerId,'world_tree_green');assert.equal(query[0].table,'guilds');assert.equal(query[0].key,'tag');assert.equal(query[0].value,'BLM');
 const fixture={accountId:'player',character:{name:'Aster'},masteryShowcaseActionIds:[]};
 let profileResult=fixture,tag='BLM',lookupCount=0,fail=false,gone=false;
 const {RequestSingleflight}=load('core/request-singleflight.ts');
 const achievementOptions=load('core/profile-achievement-options.ts');
 const profiles=load('online/profile-extension-v43.ts',{
  '../core/request-singleflight':{RequestSingleflight},
  '../core/profile-achievement-options':achievementOptions,
  '../core/profile-equipped-gear':{normalizeProfileGear:()=>[]},
  './supabase':{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:'viewer'}}},error:null})},rpc:async()=>({data:profileResult,error:null})}},
  './social':{guildIdentities:async()=>new Map([['player',{guild_tag:tag,guild_tag_color_id:'tag_emerald'}]]),profileGuildByTag:async()=>{lookupCount++;if(fail)throw Error('offline');return gone?null:guild}},
 });
 const legacy=await profiles.publicPlayerProfileV43('player');
 assert.equal(legacy.guild.name,'The Bloomwardens');
 assert.equal(legacy.claimedAchievementEntries.length,0,'legacy profile payload has no claimed metadata');
 profileResult={...fixture,achievementShowcaseIds:['receipt_delver_1'],claimedAchievementEntries:[{id:'receipt_delver_1',name:'First Delve',category:'Expeditions',points:10,requestId:'private'},{id:'receipt_delver_5',name:'Dungeon Adventurer',category:'Expeditions',points:15}]};
 const pinned=await profiles.publicPlayerProfileV43('player');
 assert.equal(JSON.stringify(pinned.claimedAchievementEntries),JSON.stringify([{id:'receipt_delver_1',name:'First Delve',category:'Expeditions',points:10}]),'only selected claimed metadata and public fields survive guild enrichment');
 profileResult=fixture;
 fail=true;const fallback=await profiles.publicPlayerProfileV43('player');assert.equal(fallback.guild.tag,'BLM');assert.equal(fallback.guild.bannerId,undefined,'failed lookup must not invent heraldry');
 fail=false;gone=true;assert.equal((await profiles.publicPlayerProfileV43('player')).guild,null);
 tag=null;lookupCount=0;assert.equal((await profiles.publicPlayerProfileV43('player')).guild,null);assert.equal(lookupCount,0);
 profileResult=null;tag='BLM';assert.equal(await profiles.publicPlayerProfileV43('player'),null);assert.equal(lookupCount,0,'hidden profiles never trigger guild enrichment');
 const personal=fs.readFileSync(path.join(root,'components/ProfileScenePreview.tsx'),'utf8');
 assert.ok(!personal.includes('ProfileGuildAffiliation'),'Personal card has no guild button');
 assert.ok(personal.includes('s.identityPlate')&&personal.includes('s.identityStack'),'Personal identity overlays the artwork and is bracketed by the portrait beside it');
 assert.ok(!personal.includes('s.info'),'Personal card has no separate details footer');
 assert.ok(fs.readFileSync(path.join(root,'screens/ProfileScreen.tsx'),'utf8').includes('showGuild={false}'),'Online self profile also hides the guild button');
 let detailsCalls=0,tagCalls=0,unavailable=false;
 const cards=load('online/profile-guild-card.ts',{'./social':{
  profileGuildByTag:async()=>{tagCalls++;return unavailable?null:{id:'g1'}},
  guildDetails:async id=>{detailsCalls++;assert.equal(id,'g1');return {id,name:'Wardens of the Silver',tag:'BLM',level:12,banner_id:'world_tree_green',profile_frame_id:'silver_fellowship',background_id:'forest_sanctum',motto:'Together.'}},
 }});
 assert.equal((await cards.loadProfileGuildCard({name:'Local Guild',level:1})).name,'Local Guild');assert.equal(detailsCalls,0);
 const full=await cards.loadProfileGuildCard({id:'g1',name:'Stale name'});assert.equal(full.name,'Wardens of the Silver');assert.equal(full.frameId,'silver_fellowship');assert.equal(full.backgroundId,'forest_sanctum');assert.equal(tagCalls,0);
 await cards.loadProfileGuildCard({tag:'BLM'});assert.equal(tagCalls,1);assert.equal(detailsCalls,2);
 unavailable=true;await assert.rejects(cards.loadProfileGuildCard({tag:'GON'}),/Guild unavailable/);assert.equal(detailsCalls,2);
 const link=fs.readFileSync(path.join(root,'components/ProfileGuildAffiliation.tsx'),'utf8');
 assert.ok(link.includes('accessibilityRole="button"'));assert.ok(link.includes('<ProfileGuildCardModal'));assert.ok(!link.includes('GuildBannerArtwork'));
 const scene=fs.readFileSync(path.join(root,'components/PublicProfileScene.tsx'),'utf8');assert.ok(scene.includes('s.guildAnchor'));assert.ok(scene.includes('left:anchors.side,bottom:anchors.bottom'),'Guild tag uses shared scene anchors');
 const {profileSceneContentAnchors}=load('core/profile-frame-layout.ts');
 for(const inset of [0,8]){const anchors=profileSceneContentAnchors(inset);assert.equal(anchors.side+inset,46);assert.equal(anchors.bottom+inset,28);assert.equal(anchors.guildRightWithPet+inset,112);}assert.ok(!scene.includes('guildFooter'));
 assert.ok(link.includes('minHeight:28')&&link.includes('hitSlop='),'Slim visual keeps an extended touch area');
 assert.ok(scene.includes("CLASSES.find(row=>row.id===classId)!.name"),'Public class uses its authored display name');
 assert.ok(!scene.includes("classId.replace("),'Internal uppercase class IDs are not displayed');
 assert.ok(personal.includes('profileShowcaseStyles(C)')&&scene.includes('profileShowcaseStyles(C)'),'Cards share readable identity styling');
 const {profileShowcaseStyles}=load('theme/profile-showcase-styles.ts',{'react-native':{StyleSheet:{create:value=>value}},'./theme':{radii:{md:8},typography:{bodyStrong:{}}}});
 for(const dark of [true,false]){
  const styles=profileShowcaseStyles({dark,text:dark?'#fff':'#111',lineStrong:'#789'});
  assert.ok(styles.name.fontSize>styles.title.fontSize&&styles.title.fontSize>=11);
  assert.ok(styles.meta.fontSize>=10);assert.equal(styles.meta.textTransform,undefined);
  assert.equal(styles.title.fontStyle,undefined);
  assert.match(styles.shade.backgroundImage,/^radial-gradient\(ellipse farthest-corner at 73% 31%/);
  // The scrim must reach full transparency before the edge; the exact stop is tuned to the art.
  assert.match(styles.shade.backgroundImage,dark?/rgba\(3,4,5,0\) \d{2}%\)$/:/rgba\(255,255,255,0\) \d{2}%\)$/,'Artwork fades to a transparent edge in both themes');
  assert.equal(styles.shade.backgroundColor,undefined,'No full-art flat wash');
 }
 for(const surface of [personal,scene]){
  assert.ok(surface.includes('<View pointerEvents="none" accessible={false} style={s.shade}/>'),'Shared decorative scrim does not intercept gestures or accessibility');
  assert.ok(!surface.includes('rgba(3,4,5,.72)'),'Old full-scene dark overlay is removed');
 }
 assert.ok(scene.includes("accountText(language,'Combat power')"));
 for(const [component,labels] of [
  ['ChatPlayerSheet.tsx',['Player profile','This is your profile','Player actions','Profile bio']],
  ['ProfileCharacterSelector.tsx',['Character showcases']],
  ['ProfileEquippedGearShowcase.tsx',['Equipped gear']],
  ['ProfileFavoriteHighlights.tsx',['Favorite skill','Favorite companion']],
 ]){
  const source=fs.readFileSync(path.join(root,'components',component),'utf8');
  for(const label of labels){assert.ok(source.includes(label),component+': sentence-case '+label);assert.ok(!source.includes(label.toUpperCase()),component+': no uppercase '+label);}
 }
 console.log('PASS: live guild projection, no-guild and hidden-profile handling, failure fallback, and shared card rendering');
})().catch(error=>{console.error(error);process.exitCode=1});
