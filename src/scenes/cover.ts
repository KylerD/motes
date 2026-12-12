/** The share of the painting's width that a cover crop shows: 1 when the view is at least as wide as the painting's shape. */
export const coverShown=(width:number,height:number,aspect:number)=>Math.min(1,width/(height*aspect));
/** A cover crop in CSS pixels: the painting fills the view; `anchor` places it horizontally (0 shows the left edge, 1 the right). */
export function coverLayout(width:number,height:number,aspect:number,anchor:number) {
  const iw=Math.max(width,height*aspect),ih=iw/aspect;
  return {iw,ih,ox:(width-iw)*anchor,oy:(height-ih)*.5};
}
