import {describe,expect,it} from 'vitest';
import {coverLayout,coverShown} from '../src/scenes/cover';
import {SCENES,SCENE_IDS,edition,type SceneId} from '../src/scenes/edition';
import {FRAME_JOURNEYS,frameAnchor,journeyAnchor} from '../src/scenes/framing';
import {meadowLightAt} from '../src/scenes/meadow-light';
import {sceneLightAt} from '../src/scenes/scene-light';
import {createSession,type SessionEvent} from '../src/session/session';

const aspect=1672/941,phone={width:390,height:844},phoneShows=coverShown(phone.width,phone.height,aspect);
const planned=(scene:SceneId)=>{const day=edition('2026-09-18',scene);return createSession(day.seed,scene,'lofi',day.season).events;};
const everyTenSeconds=Array.from({length:721},(_,i)=>i*10);
const train=(start:number):SessionEvent[]=>[{kind:'train',start,duration:110}];

describe('the frame\'s journey on a narrow view',()=>{
  it.each(SCENE_IDS)('%s sets off from its start, never turns back and is at its end by the settled evening',scene=>{
    const {from,to}=FRAME_JOURNEYS[scene],events=planned(scene);
    const anchors=everyTenSeconds.map(seconds=>journeyAnchor(scene,seconds,events));
    const steps=anchors.slice(1).map((anchor,i)=>(anchor-anchors[i])*Math.sign(to-from));
    expect(anchors[0]).toBe(from);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(journeyAnchor(scene,3000,events)).toBeCloseTo(to,10);
  });
  it.each(SCENE_IDS)('%s holds its end after hours',scene=>{
    const events=planned(scene);
    expect(journeyAnchor(scene,7200,events)).toBe(journeyAnchor(scene,3600,events));
    expect(journeyAnchor(scene,7200,events)).toBeCloseTo(FRAME_JOURNEYS[scene].to,10);
  });
  it.each(SCENE_IDS)('%s rests at its start for a time that is no time',scene=>{
    expect([-20,NaN,Infinity].map(seconds=>journeyAnchor(scene,seconds,planned(scene)))).toEqual(Array(3).fill(FRAME_JOURNEYS[scene].from));
  });
  it.each(SCENE_IDS)('%s moves too slowly to see: under a CSS pixel a second on a phone',scene=>{
    const events=planned(scene),travel=coverLayout(phone.width,phone.height,aspect,1).ox;
    const speeds=everyTenSeconds.slice(1).map(seconds=>Math.abs(journeyAnchor(scene,seconds,events)-journeyAnchor(scene,seconds-10,events))*Math.abs(travel)/10);
    expect(Math.max(...speeds)).toBeLessThan(1);
  });
  it('keeps Neon rain\'s lantern in a phone\'s frame all the way',()=>{
    const lantern=.312,events=planned('rain');
    const positions=everyTenSeconds.map(seconds=>{const {ox,iw}=coverLayout(phone.width,phone.height,aspect,journeyAnchor('rain',seconds,events));return ox+lantern*iw;});
    expect(Math.min(...positions)).toBeGreaterThan(40);
    expect(Math.max(...positions)).toBeLessThan(phone.width-40);
  });
  it('reaches the meadow\'s stone lantern a little before it lights',()=>{
    const arrived=10*everyTenSeconds.findIndex(seconds=>Math.abs(journeyAnchor('meadow',seconds,[])-FRAME_JOURNEYS.meadow.to)<1e-9);
    expect(arrived).toBeGreaterThan(0);
    expect(meadowLightAt(arrived).lamps).toBe(0);
    expect(meadowLightAt(arrived+300).lamps).toBeGreaterThan(0);
  });
  it('stays with the station\'s tracks until the evening train has gone, whenever it runs',()=>{
    const {from}=FRAME_JOURNEYS.snow;
    expect(journeyAnchor('snow',1810,train(1700))).toBe(from);
    expect(journeyAnchor('snow',1900,train(1700))).toBeLessThan(from);
    expect(journeyAnchor('snow',2010,train(1900))).toBe(from);
    expect(journeyAnchor('snow',3000,train(1900))).toBeCloseTo(FRAME_JOURNEYS.snow.to,10);
  });
  it.each(['2026-09-18','2026-10-28'])('waits for the train in the station\'s own plan on %s',day=>{
    const visit=edition(day,'snow'),events=createSession(visit.seed,'snow','lofi',visit.season).events;
    const gone=events.filter(event=>event.kind==='train').map(event=>event.start+event.duration);
    expect(gone).toHaveLength(1);
    expect(journeyAnchor('snow',gone[0],events)).toBe(FRAME_JOURNEYS.snow.from);
    expect(journeyAnchor('snow',gone[0]+120,events)).toBeLessThan(FRAME_JOURNEYS.snow.from);
  });
  it('stays for the coast\'s sunset until the sun and its reflection have all but gone',()=>{
    const {from}=FRAME_JOURNEYS.coast;
    const leaves=10*(everyTenSeconds.findIndex(seconds=>journeyAnchor('coast',seconds,[])!==from)-1);
    expect(leaves).toBeGreaterThan(0);
    const light=sceneLightAt('coast',leaves);
    expect(Math.min(light.sky,light.water)).toBeGreaterThan(.9);
  });
});

describe('which views travel',()=>{
  it('leaves today\'s fixed anchors as they were',()=>{
    expect(SCENE_IDS.map(scene=>SCENES[scene].anchor)).toEqual([.43,.60,.43,.56]);
  });
  it.each(SCENE_IDS)('%s keeps its fixed anchor on a wide view through the whole hour and after',scene=>{
    const events=planned(scene),desktop=coverShown(1440,900,aspect);
    expect(new Set(everyTenSeconds.map(seconds=>frameAnchor(scene,desktop,seconds,events)))).toEqual(new Set([SCENES[scene].anchor]));
  });
  it.each([['a phone',390,844],['a portrait tablet',768,1024]])('%s travels',(_,width,height)=>{
    expect(frameAnchor('snow',coverShown(width,height,aspect),3000,[])).toBeCloseTo(FRAME_JOURNEYS.snow.to,10);
  });
  it.each([['a square window',1024,1024],['a phone on its side',844,390],['a desktop',1440,900]])('%s keeps the fixed anchor',(_,width,height)=>{
    expect(frameAnchor('snow',coverShown(width,height,aspect),3000,[])).toBe(SCENES.snow.anchor);
  });
  it('travels only when the crop shows less than half the painting\'s width',()=>{
    expect(frameAnchor('coast',.5,3000,[])).toBe(SCENES.coast.anchor);
    expect(frameAnchor('coast',.499,3000,[])).toBeCloseTo(FRAME_JOURNEYS.coast.to,10);
  });
  it.each(SCENE_IDS)('%s rests at its journey\'s start for the whole hour when the frame must not travel',scene=>{
    expect([0,600,3000].map(seconds=>frameAnchor(scene,phoneShows,seconds,planned(scene),false))).toEqual(Array(3).fill(FRAME_JOURNEYS[scene].from));
    expect(frameAnchor(scene,coverShown(1440,900,aspect),0,[],false)).toBe(SCENES[scene].anchor);
  });
});
