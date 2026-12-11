const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const geometry=fs.readFileSync(path.join(root,'src/core/guild-frame-layout.ts'),'utf8');
const sandbox={exports:{}};
vm.runInNewContext(ts.transpileModule(geometry,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,sandbox);
const {guildFrameSegments}=sandbox.exports;
for(const [width,height] of [[40,40],[44,44],[54,54],[288,180],[400,180],[800,260],[288,360]]){
 const segments=guildFrameSegments(width,height);
 assert.equal(segments.length,16);
 for(const p of segments){
  assert.ok(p.width>0&&p.height>0);
  assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=width+.0001&&p.y+p.height<=height+.0001);
  assert.ok(p.imageLeft<=0&&p.imageTop<=0);
  assert.ok(p.imageLeft+p.imageWidth>=p.width-.0001&&p.imageTop+p.imageHeight>=p.height-.0001);
 }
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
  const a=segments[i],b=segments[j];
  const overlapX=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
  const overlapY=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
  assert.ok(overlapX<.0001||overlapY<.0001,'Frame pieces must not overlap');
 }
 assert.ok(!segments.some(p=>p.x<width/2&&p.x+p.width>width/2&&p.y<height/2&&p.y+p.height>height/2),'Keep content center clear');
 assert.equal(segments[0].width,Math.min(28,width*.28));
}
for(const [w,h] of [[0,40],[-1,40],[NaN,40],[40,Infinity]])assert.equal(guildFrameSegments(w,h).length,0);
const heraldry=fs.readFileSync(path.join(root,'src/components/GuildHeraldry.tsx'),'utf8');
const surface=heraldry.match(/surface:\{([^}]+)\}/)[1];
for(const side of ['top','right','bottom','left'])assert.ok(surface.includes(side+':3'),'Guild artwork must meet the thin frame rails: '+side);
assert.ok(surface.includes("overflow:'hidden'")&&surface.includes('borderRadius:7'),'Only background artwork should clip at the corners');
assert.ok(heraldry.indexOf('style={[s.surface')<heraldry.indexOf('style={[s.content')&&heraldry.indexOf('style={[s.content')<heraldry.indexOf('{segments.map'),'Surface, content and frame must remain independently layered');
assert.ok(heraldry.includes('!source&&{top:0,right:0,bottom:0,left:0,borderWidth:1'),'Fallback surface must not retain an empty gutter');
const social=fs.readFileSync(path.join(root,'src/components/SocialIdentity.tsx'),'utf8');
const crestStyle=social.match(/guildCrest:\{([^}]+)\}/)[1];
assert.ok(!/borderWidth|borderRadius|overflow/.test(crestStyle),'No synthetic outline or clipping around decorative crest');
assert.ok(social.includes('<GuildBannerArtwork height={size}'),'Compact views keep the full banner');
assert.ok(!social.includes('guildBorderSourceByKey'),'No ornate frame on compact banners');
const summary=fs.readFileSync(path.join(root,'src/components/GuildIdentitySummary.tsx'),'utf8');
assert.ok(summary.includes('<GuildProfileFrame frameId={frameId}'));
assert.ok(summary.includes('<GuildBannerArtwork height={120}'));
assert.ok(summary.includes('numberOfLines={1}'),'Guild names stay on one line in both card sizes');
assert.ok(summary.includes('<GuildTaggedPlayerName plainTag'),'No box around the profile tag');
assert.ok(!summary.includes('guildNameplateSourceByKey'),'No decorative artwork behind the name');
for(const file of ['GuildCustomizationPanel.tsx','OnlineGuildCustomizationPanel.tsx']){
 const source=fs.readFileSync(path.join(root,'src/components',file),'utf8');
 assert.ok(source.includes('<GuildIdentitySummary'),'Preview must use real profile presentation');
 assert.ok(source.includes('<GuildFrameSwatch'),'Preview actual frame artwork');
 assert.ok(source.includes('<GuildBannerArtwork'),'Preview actual banner artwork');
}
const guildAssets=fs.readFileSync(path.join(root,'src/theme/guild-customization-assets.ts'),'utf8');
for(const [id,asset] of [
 ['border_halloween_veil','../../assets/guild-customization/borders/border_halloween_veil_runtime.webp'],
 ['border_frostfall_frozen_majesty_2026','../../assets/events/frostfall/winter-hearth/border_frostfall_frozen_majesty_2026.webp'],
]){
 assert.ok(guildAssets.includes("'"+id+"',require('"+asset+"')"),'Missing seasonal guild frame mapping: '+id);
 assert.ok(fs.existsSync(path.resolve(root,'src/theme',asset)),'Missing seasonal guild frame artwork: '+id);
}
// Regenerated frames use the standard 1024x576 canvas; banners keep their released geometry.
for(const [id,asset,width,height] of [
 ['border_amethyst_raidforged','../../assets/guild-customization/borders/border_amethyst_raidforged.webp',1024,576],
 ['border_crimson_bossbreaker','../../assets/guild-customization/borders/border_crimson_bossbreaker.webp',1024,576],
 ['border_emerald_vanguard','../../assets/guild-customization/borders/border_emerald_vanguard.webp',1024,576],
 ['border_grand_gold','../../assets/guild-customization/borders/border_grand_gold.webp',1024,576],
 ['border_guild_verdant','../../assets/guild-customization/borders/border_guild_verdant.webp',1024,576],
 ['border_mythic_conqueror','../../assets/guild-customization/borders/border_mythic_conqueror.webp',1024,576],
 ['border_sapphire_dungeon','../../assets/guild-customization/borders/border_sapphire_dungeon.webp',1024,576],
 ['border_silver_fellowship','../../assets/guild-customization/borders/border_silver_fellowship.webp',1024,576],
 ['border_founder_iron','../../assets/guild-customization/borders/border_founder_iron.webp',1024,576],
 ['border_bronze_fellowship','../../assets/guild-customization/borders/border_bronze_fellowship.webp',1024,576],
 ['border_halloween_veil','../../assets/guild-customization/borders/border_halloween_veil_runtime.webp',1024,576],
 ['border_frostfall_frozen_majesty_2026','../../assets/events/frostfall/winter-hearth/border_frostfall_frozen_majesty_2026.webp',1024,576],
 ['banner_frostfall_standard_2026','../../assets/events/frostfall/winter-hearth/banner_frostfall_standard_2026.webp',1024,1536],
]){
 assert.ok(guildAssets.includes("'"+id+"',require('"+asset+"')"),'Missing seasonal artwork mapping: '+id);
 const data=fs.readFileSync(path.resolve(root,'src/theme',asset));
 assert.ok(data.length>=30,'Truncated WebP: '+id);
 assert.equal(data.toString('ascii',0,4),'RIFF',id);
 assert.equal(data.toString('ascii',8,12),'WEBP',id);
 assert.equal(data.readUInt32LE(4)+8,data.length,'WebP container length: '+id);
 const type=data.toString('ascii',12,16);
 let actualWidth,actualHeight,alpha;
 if(type==='VP8L'){
  assert.equal(data[20],0x2f,'Lossless WebP signature: '+id);
  const bits=data.readUInt32LE(21);
  actualWidth=1+(bits&0x3fff);actualHeight=1+((bits>>>14)&0x3fff);alpha=(bits&(1<<28))!==0;
 }else{
  assert.equal(type,'VP8X',id);
  actualWidth=data.readUIntLE(24,3)+1;actualHeight=data.readUIntLE(27,3)+1;alpha=(data[20]&0x10)!==0;
 }
 assert.ok(alpha,'Transparent WebP required: '+id);
 assert.equal(actualWidth,width,'WebP width: '+id);
 assert.equal(actualHeight,height,'WebP height: '+id);
}
console.log('PASS: guild frame geometry, unclipped crests, full banners and shared appearance previews');
