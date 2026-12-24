/** Holding − or + : one at a time, then in tens, hundreds and so on, landing on round numbers. `tick` counts the repeats
 * of this hold. The first step from nothing is the smallest amount allowed. */
export function heldStep(value:number,direction:-1|1,tick:number,min:number,max:number):number{
 const step=10**Math.min(5,Math.floor(tick/9));
 const next=direction>0?Math.floor(value/step)*step+step:Math.ceil(value/step)*step-step;
 return Math.min(max,Math.max(min,next));
}
