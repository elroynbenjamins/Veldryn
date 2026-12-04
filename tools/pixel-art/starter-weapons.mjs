// Generates individual starter weapon + offhand icons for the 2.0 novice equipment.
// Each icon is a 48×48 pixel-art canvas exported at 4× (192×192 PNG) to match the
// EQ2 runtime art slot size.
//
//   node tools/pixel-art/starter-weapons.mjs
//
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PixelCanvas,rgba,mix,noise,dither} from './canvas.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const outDir=path.join(root,'apps/mobile/assets/starter-weapons-v2');
fs.mkdirSync(outDir,{recursive:true});

const SIZE=48;
const EXPORT_SCALE=4; // 48 × 4 = 192

// ── Palettes ─────────────────────────────────────────────────────────
const IRON  ={dark:'#3a3632',mid:'#6b6360',light:'#9b9490',edge:'#2a2420',shine:'#b8b0a8'};
const WOOD  ={dark:'#4a3020',mid:'#7a5838',light:'#a07848',edge:'#352015',grain:'#684828'};
const LEATHER={dark:'#4a2818',mid:'#6a4030',light:'#8a5840',edge:'#381810'};
const GOLD  ={dark:'#8a6a18',mid:'#c09828',light:'#e0c048',edge:'#6a5010'};
const BONE  ={dark:'#a09080',mid:'#c8b8a0',light:'#e0d8c8',edge:'#887868'};
const CRYSTAL={dark:'#5040a0',mid:'#7868c0',light:'#a898e0',edge:'#383070',glow:'#c0b0f0'};
const NATURE={dark:'#2a5020',mid:'#488038',light:'#68a858',edge:'#1a3810'};

// ── Drawing helpers ──────────────────────────────────────────────────
function drawHandle(c, cx, y0, y1, palette=WOOD) {
  for (let y=y0; y<=y1; y++) {
    const wrap = (y%3===0) ? palette.dark : (y%3===1) ? palette.mid : palette.grain||palette.light;
    c.set(cx-1, y, palette.edge);
    c.set(cx, y, wrap);
    c.set(cx+1, y, wrap);
    c.set(cx+2, y, palette.edge);
  }
}

function drawBlade(c, cx, y0, y1, width, palette=IRON) {
  for (let y=y0; y<=y1; y++) {
    const t = (y-y0)/(y1-y0);
    const w = Math.max(1, Math.round(width * (1 - t*0.4)));
    const x0 = cx - Math.floor(w/2);
    for (let x=x0; x<x0+w; x++) {
      const edgeDist = Math.min(x-x0, x0+w-1-x);
      if (edgeDist===0) c.set(x, y, palette.edge);
      else if (x === cx) c.set(x, y, palette.shine);
      else c.set(x, y, dither(x,y,0.5) ? palette.light : palette.mid);
    }
  }
}

// ── Weapon drawers ───────────────────────────────────────────────────

function drawSword(c) {
  // Pommel
  c.rect(22,38,5,3,GOLD.mid); c.rect(22,38,5,1,GOLD.light); c.rect(22,40,5,1,GOLD.dark);
  // Handle
  drawHandle(c, 23, 30, 37);
  // Guard
  c.rect(18,28,13,3,GOLD.mid); c.rect(18,28,13,1,GOLD.light); c.rect(18,30,13,1,GOLD.dark);
  // Blade
  drawBlade(c, 24, 8, 27, 7);
  // Tip
  c.set(24, 7, IRON.light); c.set(23, 8, IRON.edge); c.set(25, 8, IRON.edge);
}

function drawTowerShield(c) {
  // Large kite shield
  for (let y=8; y<40; y++) {
    const t = (y-8)/32;
    const halfW = Math.round(10 * (1 - t*0.7));
    const x0 = 24 - halfW;
    for (let x=x0; x<=24+halfW; x++) {
      const edge = x===x0||x===24+halfW||y===8||y===39;
      if (edge) c.set(x, y, WOOD.edge);
      else if (x===24) c.set(x, y, IRON.mid);
      else c.set(x, y, dither(x,y,0.3) ? WOOD.light : WOOD.mid);
    }
  }
  // Boss
  c.ellipse(24, 22, 3, 3, IRON.mid);
  c.ellipse(24, 22, 2, 2, IRON.light);
  c.set(24, 21, IRON.shine);
  // Rim bands
  for (let y of [12, 20, 28]) {
    for (let x=16; x<33; x++) {
      if (c.alpha(x, y)) c.set(x, y, IRON.mid);
    }
  }
}

function drawChainedWeapon(c) {
  // Handle
  drawHandle(c, 23, 30, 42);
  // Chain
  for (let y=18; y<=29; y++) {
    const sway = Math.round(Math.sin(y*0.8)*1.5);
    c.set(24+sway, y, IRON.mid);
    c.set(25+sway, y, IRON.dark);
  }
  // Spiked ball
  c.ellipse(24, 14, 4, 4, IRON.mid);
  c.ellipse(24, 13, 2, 2, IRON.light);
  // Spikes
  for (const [dx,dy] of [[-4,0],[4,0],[0,-4],[0,4],[-3,-3],[3,-3],[-3,3],[3,3]]) {
    c.set(24+dx, 14+dy, IRON.edge);
  }
}

function drawMace(c) {
  // Handle
  drawHandle(c, 23, 28, 42);
  // Head
  c.ellipse(24, 22, 5, 5, GOLD.mid);
  c.ellipse(24, 21, 3, 3, GOLD.light);
  // Flanges
  for (const dy of [-5, -3, 0, 3, 5]) {
    c.set(19, 22+dy, GOLD.dark);
    c.set(29, 22+dy, GOLD.dark);
  }
  c.set(24, 16, GOLD.edge);
}

function drawBow(c) {
  // String
  for (let y=8; y<=40; y++) c.set(30, y, BONE.dark);
  // Limbs (curved)
  for (let y=8; y<=40; y++) {
    const t = (y-24)/16;
    const curve = Math.round(8 * (1-t*t));
    const x = 30 - curve;
    const pal = Math.abs(t) > 0.7 ? WOOD.dark : WOOD.mid;
    c.set(x, y, pal);
    c.set(x-1, y, WOOD.edge);
  }
  // Grip
  for (let y=22; y<=26; y++) {
    c.set(22, y, LEATHER.mid);
    c.set(21, y, LEATHER.dark);
  }
  // Tips
  c.set(29, 7, BONE.light); c.set(29, 41, BONE.light);
}

function drawTwoHandedAxe(c) {
  // Handle
  drawHandle(c, 23, 24, 44);
  // Axe head — double-bit
  for (let y=8; y<=23; y++) {
    const t = Math.abs((y-15.5)/8);
    const w = Math.round(8 * (1-t*t));
    for (let x=24; x<24+w; x++) {
      if (x===24+w-1) c.set(x, y, IRON.edge);
      else c.set(x, y, dither(x,y,0.4) ? IRON.light : IRON.mid);
    }
    // Mirror left
    for (let x=24-w; x<24; x++) {
      if (x===24-w) c.set(x, y, IRON.edge);
      else c.set(x, y, dither(x,y,0.4) ? IRON.light : IRON.mid);
    }
  }
  c.set(24, 7, IRON.edge);
}

function drawWand(c) {
  // Shaft
  for (let y=20; y<=42; y++) {
    const pal = y%4<2 ? WOOD.mid : WOOD.dark;
    c.set(24, y, pal);
    c.set(25, y, WOOD.edge);
  }
  // Crystal tip
  c.set(24, 14, CRYSTAL.glow);
  c.set(23, 15, CRYSTAL.light); c.set(24, 15, CRYSTAL.mid); c.set(25, 15, CRYSTAL.light);
  c.set(23, 16, CRYSTAL.mid); c.set(24, 16, CRYSTAL.dark); c.set(25, 16, CRYSTAL.mid);
  c.set(23, 17, CRYSTAL.light); c.set(24, 17, CRYSTAL.mid); c.set(25, 17, CRYSTAL.light);
  c.set(24, 18, CRYSTAL.glow);
  // Binding
  c.set(23, 19, GOLD.mid); c.set(24, 19, GOLD.light); c.set(25, 19, GOLD.mid);
  c.set(23, 20, GOLD.dark); c.set(25, 20, GOLD.dark);
}

function drawDualBlades(c) {
  // Left blade
  drawBlade(c, 18, 8, 26, 5);
  c.set(18, 7, IRON.light);
  // Left handle
  for (let y=27; y<=36; y++) {
    c.set(17, y, LEATHER.mid); c.set(18, y, LEATHER.dark); c.set(19, y, LEATHER.mid);
  }
  // Right blade
  drawBlade(c, 30, 8, 26, 5);
  c.set(30, 7, IRON.light);
  // Right handle
  for (let y=27; y<=36; y++) {
    c.set(29, y, LEATHER.mid); c.set(30, y, LEATHER.dark); c.set(31, y, LEATHER.mid);
  }
  // Guards
  c.rect(15, 26, 7, 2, GOLD.mid);
  c.rect(27, 26, 7, 2, GOLD.mid);
}

function drawStaff(c) {
  // Shaft
  for (let y=12; y<=44; y++) {
    c.set(24, y, y%3===0 ? WOOD.dark : WOOD.mid);
    c.set(25, y, WOOD.edge);
  }
  // Crystal orb top
  c.ellipse(24, 10, 3, 3, CRYSTAL.mid);
  c.ellipse(24, 9, 2, 2, CRYSTAL.light);
  c.set(24, 8, CRYSTAL.glow);
  // Prongs holding orb
  c.set(21, 12, WOOD.dark); c.set(27, 12, WOOD.dark);
  c.set(21, 11, WOOD.mid); c.set(27, 11, WOOD.mid);
}

// ── Offhand drawers ──────────────────────────────────────────────────

function drawShield(c) {
  // Round shield
  c.ellipse(24, 24, 11, 13, WOOD.mid);
  c.ellipse(24, 24, 10, 12, dither(12,12,0.5) ? WOOD.light : WOOD.mid);
  // Rim
  for (let angle=0; angle<360; angle+=5) {
    const rad=angle*Math.PI/180;
    const x=Math.round(24+11*Math.cos(rad)), y=Math.round(24+13*Math.sin(rad));
    c.set(x, y, IRON.mid);
  }
  // Boss
  c.ellipse(24, 24, 3, 3, IRON.mid);
  c.ellipse(24, 23, 2, 2, IRON.light);
  // Cross band
  c.rect(14, 23, 21, 2, IRON.dark);
  c.rect(23, 12, 2, 25, IRON.dark);
}

function drawGuardBell(c) {
  // Bell body
  for (let y=12; y<=34; y++) {
    const t = (y-12)/22;
    const w = Math.round(5 + t*8);
    const x0 = 24 - w/2;
    for (let x=Math.round(x0); x<Math.round(x0+w); x++) {
      if (x===Math.round(x0)||x===Math.round(x0+w-1)) c.set(x, y, GOLD.edge);
      else c.set(x, y, dither(x,y,0.4) ? GOLD.light : GOLD.mid);
    }
  }
  // Rim
  c.rect(16, 34, 17, 2, GOLD.dark);
  // Handle loop
  c.set(23, 10, GOLD.mid); c.set(24, 9, GOLD.mid); c.set(25, 10, GOLD.mid);
  c.set(24, 8, GOLD.light);
  // Clapper
  c.set(24, 32, IRON.dark); c.set(24, 33, IRON.mid);
}

function drawRelic(c) {
  // Holy ankh / cross relic
  // Vertical bar
  c.rect(23, 14, 3, 24, GOLD.mid);
  c.rect(23, 14, 3, 1, GOLD.light);
  // Horizontal bar
  c.rect(17, 20, 15, 3, GOLD.mid);
  c.rect(17, 20, 15, 1, GOLD.light);
  // Loop at top
  c.ellipse(24, 12, 3, 3, GOLD.light);
  c.ellipse(24, 12, 2, 2, rgba('#000000', 0));
  c.set(24, 10, GOLD.mid); c.set(24, 11, GOLD.mid);
  // Gem center
  c.ellipse(24, 21, 2, 1, CRYSTAL.mid);
  c.set(24, 21, CRYSTAL.light);
}

function drawHuntingKnife(c) {
  // Blade (angled)
  for (let i=0; i<16; i++) {
    const x = 24 - Math.round(i*0.3);
    const y = 10 + i;
    const w = Math.max(1, 4 - Math.round(i*0.15));
    for (let dx=0; dx<w; dx++) {
      c.set(x+dx, y, dx===0 ? IRON.edge : (dither(x+dx,y,0.5) ? IRON.light : IRON.mid));
    }
  }
  c.set(23, 9, IRON.light);
  // Guard
  c.rect(19, 26, 10, 2, IRON.dark);
  // Handle
  for (let y=28; y<=38; y++) {
    c.set(23, y, LEATHER.dark); c.set(24, y, LEATHER.mid); c.set(25, y, LEATHER.dark);
  }
}

function drawWarCharm(c) {
  // Leather cord
  for (let y=8; y<=16; y++) c.set(24, y, LEATHER.dark);
  // Bone/tooth disc
  c.ellipse(24, 24, 7, 7, BONE.mid);
  c.ellipse(24, 23, 5, 5, BONE.light);
  // Carved rune symbol
  c.set(22, 23, IRON.dark); c.set(26, 23, IRON.dark);
  c.set(23, 21, IRON.dark); c.set(25, 21, IRON.dark);
  c.set(24, 20, IRON.dark); c.set(24, 26, IRON.dark);
  c.line(22, 25, 26, 25, IRON.dark);
  // Feathers hanging
  for (let dy=0; dy<6; dy++) {
    c.set(17, 24+dy, NATURE.mid);
    c.set(18, 24+dy, NATURE.dark);
    c.set(31, 24+dy, NATURE.mid);
    c.set(30, 24+dy, NATURE.dark);
  }
}

function drawFocus(c) {
  // Floating crystal orb
  c.ellipse(24, 20, 6, 6, CRYSTAL.mid);
  c.ellipse(24, 19, 4, 4, CRYSTAL.light);
  c.ellipse(24, 18, 2, 2, CRYSTAL.glow);
  // Inner facets
  c.set(21, 20, CRYSTAL.dark); c.set(27, 20, CRYSTAL.dark);
  // Rune ring around it
  for (let angle=0; angle<360; angle+=20) {
    const rad=angle*Math.PI/180;
    const x=Math.round(24+9*Math.cos(rad)), y=Math.round(20+9*Math.sin(rad));
    c.set(x, y, CRYSTAL.edge);
  }
  // Base pedestal
  c.rect(21, 30, 7, 2, GOLD.mid);
  c.rect(20, 32, 9, 2, GOLD.dark);
  c.rect(22, 28, 5, 2, GOLD.light);
  // Energy lines
  c.set(24, 26, CRYSTAL.glow);
  c.set(24, 27, CRYSTAL.light);
}

function drawSecondBlade(c) {
  // Slightly curved short blade
  for (let i=0; i<14; i++) {
    const x = 24 + Math.round(Math.sin(i*0.15)*1);
    const y = 8 + i;
    const w = Math.max(2, 5 - Math.round(i*0.2));
    for (let dx=0; dx<w; dx++) {
      c.set(x+dx, y, dx===0||dx===w-1 ? IRON.edge : (dither(x+dx,y,0.5) ? IRON.light : IRON.mid));
    }
  }
  c.set(24, 7, IRON.light);
  // Guard
  c.rect(20, 22, 9, 2, GOLD.mid);
  // Handle
  for (let y=24; y<=34; y++) {
    c.set(23, y, LEATHER.mid); c.set(24, y, LEATHER.dark); c.set(25, y, LEATHER.mid);
  }
  // Pommel
  c.ellipse(24, 36, 2, 1, IRON.mid);
}

function drawTotem(c) {
  // Carved wooden totem pole
  c.rect(22, 10, 5, 32, WOOD.mid);
  c.rect(22, 10, 1, 32, WOOD.edge);
  c.rect(26, 10, 1, 32, WOOD.edge);
  // Top carving (face)
  c.rect(21, 10, 7, 8, WOOD.dark);
  c.set(23, 12, BONE.light); c.set(25, 12, BONE.light); // eyes
  c.rect(22, 15, 5, 2, WOOD.edge); // mouth
  // Middle band
  c.rect(21, 22, 7, 3, NATURE.mid);
  c.set(22, 23, NATURE.light); c.set(26, 23, NATURE.light);
  // Bottom carving
  c.rect(21, 30, 7, 4, WOOD.dark);
  c.set(23, 31, CRYSTAL.mid); c.set(25, 31, CRYSTAL.mid);
  // Feather tassels
  for (let dy=0; dy<4; dy++) {
    c.set(20, 18+dy, NATURE.dark); c.set(28, 18+dy, NATURE.dark);
  }
}

// ── Weapon registry ──────────────────────────────────────────────────
const WEAPONS = [
  { id: 'NOVICE_IRONWARDEN_WEAPON',  draw: drawSword },
  { id: 'NOVICE_IRONWARDEN_OFFHAND', draw: drawShield },
  { id: 'NOVICE_BASTION_WEAPON',     draw: drawTowerShield },
  { id: 'NOVICE_BASTION_OFFHAND',    draw: drawGuardBell },
  { id: 'NOVICE_DREADGUARD_WEAPON',  draw: drawChainedWeapon },
  { id: 'NOVICE_DREADGUARD_OFFHAND', draw: drawShield },
  { id: 'NOVICE_DAWNKEEPER_WEAPON',  draw: drawMace },
  { id: 'NOVICE_DAWNKEEPER_OFFHAND', draw: drawRelic },
  { id: 'NOVICE_WAYFINDER_WEAPON',   draw: drawBow },
  { id: 'NOVICE_WAYFINDER_OFFHAND',  draw: drawHuntingKnife },
  { id: 'NOVICE_RAVAGER_WEAPON',     draw: drawTwoHandedAxe },
  { id: 'NOVICE_RAVAGER_OFFHAND',    draw: drawWarCharm },
  { id: 'NOVICE_HEXWEAVER_WEAPON',   draw: drawWand },
  { id: 'NOVICE_HEXWEAVER_OFFHAND',  draw: drawFocus },
  { id: 'NOVICE_KNIFE_DANCER_WEAPON',draw: drawDualBlades },
  { id: 'NOVICE_KNIFE_DANCER_OFFHAND',draw: drawSecondBlade },
  { id: 'NOVICE_STONECALLER_WEAPON', draw: drawStaff },
  { id: 'NOVICE_STONECALLER_OFFHAND',draw: drawTotem },
];

// ── Generate ─────────────────────────────────────────────────────────
let count = 0;
for (const {id, draw} of WEAPONS) {
  const canvas = new PixelCanvas(SIZE, SIZE);
  draw(canvas);
  canvas.outline('#1a1410');
  const exported = canvas.scaled(EXPORT_SCALE);
  const pngData = exported.png();
  const outPath = path.join(outDir, `${id}.png`);
  fs.writeFileSync(outPath, pngData);
  count++;
  console.log(`  ${id}.png  (${exported.width}×${exported.height})`);
}
console.log(`\nGenerated ${count} starter weapon icons in ${outDir}`);
