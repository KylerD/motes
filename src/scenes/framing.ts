import {SCENES,type SceneId} from './edition';
import type {EventKind,SessionEvent} from '../session/session';

const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};

/** A phone shows about a quarter of a painting's width. Its frame crosses the painting once in the listening
 * hour, too slowly to see: it rests at `from`, sets off at `leave` (seconds of the place's environment time, or
 * once the named event has passed) and comes to rest at `to` by `arrive`. Anchors place a cover crop: 0 shows
 * the painting's left edge, 1 its right. */
export interface FrameJourney {from:number;to:number;leave:number|{after:EventKind};arrive:number}
export const FRAME_JOURNEYS:Record<SceneId,FrameJourney>={
  // The lantern, its reflection and some of the city stay in frame all the way.
  rain:{from:.36,to:.24,leave:0,arrive:3000},
  // Reaches the stone lantern a little before it lights (meadow-light.ts).
  meadow:{from:.60,to:.89,leave:0,arrive:1440},
  // Stays with the tracks until the evening train has gone, then turns to the café window.
  snow:{from:.43,to:.03,leave:{after:'train'},arrive:3000},
  // Stays for the sunset, and comes indoors once the sun and its reflection have gone (scene-light.ts).
  coast:{from:.56,to:.16,leave:2100,arrive:3000},
};

/** Where a place's journey has brought the frame after `seconds` of its environment time. It never turns
 * back, and holds its end after hours. */
export function journeyAnchor(scene:SceneId,seconds:number,events:readonly SessionEvent[]):number {
  const journey=FRAME_JOURNEYS[scene],elapsed=Math.max(0,Number.isFinite(seconds)?seconds:0);
  let leave=0;
  if(typeof journey.leave==='number')leave=journey.leave;
  else for(const event of events)if(event.kind===journey.leave.after)leave=Math.max(leave,event.start+event.duration);
  return journey.from+(journey.to-journey.from)*smooth((elapsed-leave)/Math.max(1,journey.arrive-leave));
}

/** Only a view that shows less than this share of the painting's width travels. */
export const NARROW_VIEW=.5;

/** The horizontal anchor of a cover crop that shows `shown` of the painting's width. Wide views keep the place's
 * fixed anchor. A narrow view follows the place's journey, or rests at its start when the frame must not travel: the view
 * everyone arrives to, with the place's subject and its events in frame. */
export function frameAnchor(scene:SceneId,shown:number,seconds:number,events:readonly SessionEvent[],travels=true):number {
  if(shown>=NARROW_VIEW)return SCENES[scene].anchor;
  return travels?journeyAnchor(scene,seconds,events):FRAME_JOURNEYS[scene].from;
}
