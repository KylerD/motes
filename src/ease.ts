/** Holds a value between 0 and 1. */
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
/** Eases from 0 to 1 as `x` goes from 0 to 1, and holds either side of that (smoothstep). */
export const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
