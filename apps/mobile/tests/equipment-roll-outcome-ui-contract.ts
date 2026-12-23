export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const outcome=read('src/core/equipment-roll-outcome.ts');
const workshop=read('src/components/WorkshopV2.tsx');
const inspect=read('src/components/ItemQuickInspect.tsx');
const preview=read('src/components/EquipmentPreview.tsx');
const pouch=read('src/i18n/equipment-pouch-ui.ts');

// --- one source of truth ---------------------------------------------------
// The whole point of the module: both screens read the multipliers the Forge
// mints, instead of each re-deriving 0.75 + q*0.005 and a rarity table.
ok(outcome.includes('craftedRarityStatMultiplier')&&outcome.includes('craftedGearQualityMultiplier'),
  'The outcome module must read the same two multipliers craftedGearInstances stamps on a receipt');
for(const [name,source] of [['WorkshopV2',workshop],['ItemQuickInspect',inspect],['EquipmentPreview',preview]] as const){
  ok(/from '\.\.\/core\/equipment-roll-outcome'/.test(source),
    name+' must take its roll maths from the shared outcome module');
  ok(!/0\.75\s*\+/.test(source)&&!/\.75\s*\+\s*\w*[Qq]uality\s*\*/.test(source),
    name+' must not re-derive the quality multiplier inline');
  ok(!source.includes('EQ2_RARITY_ROLLS'),
    name+' must not read a rarity stat table directly; the module resolves the right one per item');
}

// --- Workshop: the multiplier stack ----------------------------------------
ok(workshop.includes('function StatRollCardV2'),'The Workshop needs its stat roll card');
ok(workshop.includes('<StatRollCardV2'),'The stat roll card must actually be rendered on the piece page');
ok(workshop.includes('rollMultiplierStack('),'The Workshop stack must come from the shared module');
ok(workshop.includes('rollQualityLuck('),'The Workshop must tell the player how the previewed roll compares');
ok(!workshop.includes('rollOutcomeLuck'),'The Workshop must compare within the previewed rarity, not across the table');
ok(workshop.includes('rollOutcomeRibbon('),'The Workshop rarity chips must come from the item\u2019s own rarity table');
{
  // Reading order carries the arithmetic, so assert the four rungs appear in order.
  const rungs=['Base roll','× Quality','× Rarity','= This craft'];
  let cursor=-1;
  for(const rung of rungs){
    const at=workshop.indexOf(rung,cursor+1);
    ok(at>cursor,'The stack must read base, then quality, then rarity, then the result. Out of order at: '+rung);
    cursor=at;
  }
}
ok(workshop.includes('ROLL_QUALITY_PRESETS=[0,25,50,75,100]'),
  'Quality must be explorable across its whole range, floor and ceiling included');
ok(workshop.includes('accessibilityState={{selected:q===quality}}')&&workshop.includes('accessibilityState={{selected:on}}'),
  'Both chip rows must report their selection to a screen reader');
ok(workshop.includes('accessibilityLabel={\'Preview quality \'+q}'),
  'A quality chip needs a label; "Q75" alone does not say what it does');
ok(workshop.includes('minHeight:touchTargetMin')&&/rollChip:\{minHeight:touchTargetMin/.test(workshop),
  'Roll chips must meet the shared minimum touch target');
// The neutral roll has to stay on screen, or there is nothing to judge a roll against.
ok(workshop.includes('rollGhost')&&workshop.includes('Q50 Common craft'),
  'The Workshop must keep the neutral Q50 Common roll visible as the reference');
ok(workshop.indexOf('rollGhost,{left:')>workshop.indexOf('backgroundColor:statColor(k,C)'),
  'The neutral tick must be drawn over the bar, or a good roll hides the thing it is measured against');
ok(/rollGhost:\{position:'absolute'[^}]*width:2/.test(workshop),
  'The neutral reference must be a tick, not a band that a good roll paints over');

// --- Inspect: the outcome ribbon -------------------------------------------
ok(inspect.includes('rollOutcomeRibbon(')&&inspect.includes('rollQualityLuck(')&&inspect.includes('rollOutcomeMultiplier('),
  'Inspect must read its lanes, luck and multiplier from the shared module');
// The ribbon already shows which lane the copy is in, so the number says how it
// rolled inside that lane. Naming the rarity is what keeps the two from reading
// as the same claim, so the copy must interpolate it rather than hard-code one.
ok(inspect.includes("ui('Better than {percent} of {rarity} crafts'")&&inspect.includes('rarity:rarityWord('),
  'The inspect luck line must name the copy\u2019s own rarity, localised');
ok(inspect.includes("ui('WHERE THIS ROLL LANDED')"),'The ribbon section needs its heading');
ok(/if\(ribbonItem\.type!=='gear'\|\|!isRollQuality\(\w+\)\)return undefined/.test(inspect),
  'The ribbon may only be drawn for a gear copy that really has a rolled quality');
// contentText lowercases the rarity word, which reads as a typo next to the sheet's
// own "Rare · Q83" heading two lines above it.
ok(inspect.includes('rarityWord(lane.label)')&&inspect.includes('rarity:rarityWord('),
  'Ribbon rarity words must be capitalised the way the rest of the sheet writes them');
ok(inspect.includes('lane.rarity===rollRibbon.rarity'),'The lane the player actually rolled must be marked');
ok(inspect.includes("ui('Yours')"),'The marked lane needs a readable tag, not colour alone');
ok(inspect.includes('catch{return undefined}'),
  'A retired or non-forged item id must not break the inspect sheet');
// Hooks must run in the same order on every render. ItemQuickInspect returns null
// before it has a model, so a hook added below that line runs only once the sheet has
// an item: React then throws "rendered more hooks than during the previous render"
// and the sheet crashes the first time a player opens it.
{
  const guard=inspect.indexOf('if(!itemId||!model)return null;');
  ok(guard>0,'Expected the inspect early return to still be there');
  const body=inspect.slice(guard,inspect.indexOf('function Section('));
  const late=body.match(/\buse(Memo|State|Effect|Callback|Ref|Reducer|WindowDimensions|GameTheme)\s*\(/g);
  ok(!late,'A hook runs after the inspect early return, so the hook count changes when the '+
    'sheet opens: '+(late??[]).join(', '));
  ok(inspect.indexOf('const rollRibbon=useMemo(')<guard,
    'The roll ribbon memo must stay above the early return');
}
ok(inspect.includes('Math.max(.02,lane.end-lane.start)'),
  'A very narrow lane must stay visible rather than collapsing to nothing');

// --- the equip preview: the roll where the decision is made ----------------
// The sheet that asks "is this better than what I'm wearing?" showed a bare quality
// number. It now shows what that quality is worth, from the same shared module.
ok(preview.includes('const rollSummary=')&&preview.includes('rollOutcomeMultiplier(')&&preview.includes('rollQualityLuck('),
  'The equip preview must read the roll from the shared module');
ok(preview.includes('isRollQuality(quality)')&&preview.includes('catch{return undefined}'),
  'A copy with no rolled quality, or a retired id, must not break the equip sheet');
// rollSummary must stay a plain function: EquipmentPreview returns early above the
// render, so a hook here would change the hook count the way ItemQuickInspect's did.
ok(!/const rollSummary=useMemo|const rollSummary=useCallback/.test(preview),
  'The roll summary must not be a hook; this file returns early before the render');
// Both copies carry the multiplier, so the two can be compared at a glance...
ok(preview.includes('{oldRoll?<Text style={s.rollMultiplier}>')&&preview.includes('{newRoll?<Text style={[s.rollMultiplier'),
  'Each copy must show its own multiplier beside its quality bar');
// ...and the percentile reads once, naming the rarity it is measured against.
const notes=preview.split("Better than {percent} of {rarity} crafts").length-1;
ok(notes===1,'The percentile must appear exactly once in the equip preview, found '+notes);
ok(preview.includes("rarity:gl(rarity.label)"),'The percentile must name the rarity, localised');
ok(preview.includes('const gearText=(source:string,params?:Record<string,string|number>)'),
  'The preview text helper must pass interpolation params through');

// --- localisation ----------------------------------------------------------
// Inspect is a fully localised sheet; new copy there must ship all seven locales.
const SEVEN=7;
for(const key of ['WHERE THIS ROLL LANDED','Better than {percent} of {rarity} crafts','{multiplier} of base','Yours',
                  'Rarity picks the lane. Quality picks the place along it.']){
  const row=new RegExp('"'+key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'":\\s*\\[([^\\]]*)\\]').exec(pouch);
  ok(!!row,'Missing inspect ribbon copy: '+key);
  const parts=row![1].split('","').length;
  ok(parts===SEVEN,key+' must ship all seven non-English locales, found '+parts);
}
for(const [key,tokens] of [['Better than {percent} of {rarity} crafts',['{percent}','{rarity}']],
                           ['{multiplier} of base',['{multiplier}']]] as const){
  const row=new RegExp('"'+key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'":\\s*\\[([^\\]]*)\\]').exec(pouch)!;
  for(const translation of row[1].split('","')) for(const token of tokens)
    ok(translation.includes(token),key+' loses its '+token+' placeholder in: '+translation);
}
ok(inspect.includes('(label:string,params?:Record<string,string|number>)=>equipmentPouchText(language,label,params)'),
  'The inspect text helper must pass interpolation params through');

console.log('PASS: the Workshop stack and the inspect ribbon share one roll model, and ship localised');
