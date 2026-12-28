import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {ListeningMeter} from '../src/measure/listening-meter';

const analytics=vi.hoisted(()=>({on:true,events:[] as [string,unknown][]}));
vi.mock('../src/measure/analytics',()=>({
  WEEK_KEY:'motes-week',measuring:()=>analytics.on,
  track:(event:string,properties:unknown)=>{analytics.events.push([event,properties]);},
}));

let stored:Map<string,string>,writes:number;
const heard={audible:true,place:'rain',style:'lofi'},record=()=>JSON.parse(stored.get('motes-week')!);
/** Plays minutes of music at the page's own pace of refreshing, near enough. */
function listen(meter:ListeningMeter,from:number,to:number,hearing=heard) {for(let second=from*60;second<=to*60;second+=1)meter.update(second,hearing);}

beforeEach(()=>{
  stored=new Map();writes=0;analytics.on=true;analytics.events=[];
  vi.stubGlobal('localStorage',{getItem:(key:string)=>stored.get(key)??null,removeItem:(key:string)=>stored.delete(key),setItem:(key:string,value:string)=>{writes++;stored.set(key,value);}});
  vi.useFakeTimers({now:new Date(2026,9,7,20)}); // a Wednesday; its week began on the 5th
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

describe('the weekly listening meter',()=>{
  it('reports 5, 20 and 60 minutes, and the week it becomes engaged, once each',()=>{
    listen(new ListeningMeter(),0,70);
    const minutes=(mark:number)=>['listened',{minutes:mark,place:'rain',style:'lofi',weeks_since_first:'0'}];
    expect(analytics.events).toEqual([minutes(5),minutes(20),['engaged_week',{weeks_since_first:'0'}],minutes(60)]);
  });
  it('writes about once a minute, not at every refresh',()=>{
    listen(new ListeningMeter(),0,10);
    expect(writes).toBeLessThanOrEqual(12);
    expect(record()).toMatchObject({week:'2026-10-05',first:'2026-10-05',sent:false});
  });
  it('carries a week over from an earlier visit',()=>{
    stored.set('motes-week',JSON.stringify({week:'2026-10-05',minutes:19,sent:false,first:'2026-09-28'}));
    const meter=new ListeningMeter();
    expect(meter.returning).toBe(true);
    listen(meter,0,2);
    expect(analytics.events).toEqual([['engaged_week',{weeks_since_first:'1'}]]);
  });
  it('counts nothing at zero volume',()=>{
    const meter=new ListeningMeter();
    listen(meter,0,30,{...heard,audible:false});
    expect(analytics.events).toEqual([]);expect(stored.size).toBe(0);expect(meter.returning).toBe(false);
  });
  it('deletes a record past its thirteen months',()=>{
    stored.set('motes-week',JSON.stringify({week:'2025-09-08',minutes:30,sent:true,first:'2025-09-01'}));
    expect(new ListeningMeter().returning).toBe(false);expect(stored.size).toBe(0);
  });
  it('neither reads nor keeps a record while counting is off',()=>{
    stored.set('motes-week',JSON.stringify({week:'2026-10-05',minutes:3,sent:false,first:'2026-10-05'}));
    analytics.on=false;
    expect(new ListeningMeter().returning).toBe(false);
    analytics.on=true;const meter=new ListeningMeter();expect(meter.returning).toBe(true);
    analytics.on=false;listen(meter,0,30);
    expect(meter.returning).toBe(false);expect(analytics.events).toEqual([]);
  });
});
