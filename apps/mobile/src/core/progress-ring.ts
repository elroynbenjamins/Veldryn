/**
 * Rotations for a ring drawn as two clipped half circles.
 *
 * Each half shows a circle with two neighbouring borders coloured, which is a
 * 180 degree arc. Unrotated, the right one (top + right) covers -45..135 degrees
 * clockwise from the top and the left one (bottom + left) covers 135..315. Turn
 * each so its arc ENDS at the wanted angle; the clip hides the rest.
 */
export function progressRingRotations(percent:number){
 const safe=Number.isFinite(percent)?Math.min(100,Math.max(0,percent)):0,end=safe*3.6;
 return {rightDeg:Math.min(180,end)-135,leftDeg:Math.max(180,end)-315,showRight:end>0,showLeft:end>180};
}
