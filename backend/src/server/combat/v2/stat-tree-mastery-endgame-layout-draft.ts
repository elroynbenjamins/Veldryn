/** Fixed full-budget comparisons, independent of stats, gear and RNG.
 * The actual candidate constellation compiler must validate these IDs.
 * A single path has 31 non-bridge nodes; 59 points cannot be spent on
 * just one path. Compare equal-investment distributions instead. */
export type EndgameMasteryKindDraft='endgame_focused'|'endgame_hybrid'|'endgame_three_path';
export type EndgameMasteryLayoutDraft=Readonly<{kind:EndgameMasteryKindDraft;paths:readonly number[];selectedNodeIds:readonly string[]}>;
const trunk=['t1','t2','t3','t4','t5','t6','k'];
const branches=[0,1,2,3].flatMap(b=>['a','b','c','n','f','m'].map(x=>'b'+b+x));
const full=[...trunk,...branches];
const focusedSecondary=full.filter(x=>!x.startsWith('b1')&&x!=='b0m'&&x!=='b3n');
const balanced=full.filter(x=>!['b0m','b1n','b1m','b3n'].includes(x));
const threePathCore=[...trunk,'b0a','b0b','b0c','b0n','b2a','b2b','b2f','b2m'];
const triple18=[...threePathCore,'b3a','b3b','b3f'];
const triple17=[...threePathCore,'b3a','b3b'];
const bridge=['x0','x1','x2','x3','x4'];
const halfBridge=bridge.slice(0,3);
const ids=(cls:string,p:number,locals:readonly string[])=>locals.map(x=>cls+':'+p+':'+x);
export function endgameMasteryLayoutsDraft(cls:string):readonly EndgameMasteryLayoutDraft[]{
 const layouts:EndgameMasteryLayoutDraft[]=[];
 const add=(kind:EndgameMasteryKindDraft,paths:number[],selectedNodeIds:string[])=>{
  if(selectedNodeIds.length!==59||new Set(selectedNodeIds).size!==59)throw Error('mastery_endgame_budget');
  layouts.push(Object.freeze({kind,paths:Object.freeze(paths),selectedNodeIds:Object.freeze(selectedNodeIds)}));
 };
 for(let p=0;p<3;p++){
  const q=(p+1)%3,r=(p+2)%3;
  // Both focused orientations on the exact same pair, with the same bridge.
  add('endgame_focused',[p,q],[...ids(cls,p,full),...ids(cls,q,focusedSecondary),...ids(cls,p,bridge)]);
  add('endgame_focused',[q,p],[...ids(cls,p,focusedSecondary),...ids(cls,q,full),...ids(cls,p,bridge)]);
  add('endgame_hybrid',[p,q],[...ids(cls,p,balanced),...ids(cls,q,balanced),...ids(cls,p,bridge)]);
  // Three equal-budget rotations; two conditional bridge nodes and
  // three Keystones. No comparison to lower-point partial trees.
  add('endgame_three_path',[p,q,r],[...ids(cls,p,triple18),...ids(cls,q,triple18),...ids(cls,r,triple17),...ids(cls,p,halfBridge),...ids(cls,q,halfBridge)]);
 }
 return Object.freeze(layouts);
}
