/** Holding − or + : one at a time, then in tens, hundreds and so on, landing on round numbers. `tick` counts the
 * repeats of this hold, `unit` is the smallest step (a lot when selling). */
export function heldStep(value:number,direction:-1|1,tick:number,unit:number,max:number):number{
 const step=unit*10**Math.min(5,Math.floor(tick/9)),lowest=Math.min(unit,max);
 const next=direction>0?Math.floor(value/step)*step+step:Math.ceil(value/step)*step-step;
 return Math.max(lowest,Math.min(max,next));
}
