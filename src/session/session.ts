import {DRAWN_CELLS,HALLOWEEN_THEME,LOOPS,composeTrack,formBars,makeTheme,randomSource,type Arrangement,type CompCell,type FormName,type GrooveCell,type KeyVoice,type Mode,type Mood,type Theme,type Track} from '../music/composer';

import {planSynthwave,synthTheme,type SynthArrangement} from '../music/synthwave/catalog';
import {composeSynthwave} from '../music/synthwave/composer';
import type {MusicStyle} from '../music/composer';
import type {Season} from '../scenes/edition';
export interface SessionSlot<A=Arrangement> {index:number;start:number;duration:number;chapter:string;arrangement:A}
export type EventKind='train'|'boat'|'birds'|'butterflies'|'shower'|'windows';
export interface SessionEvent {kind:EventKind;start:number;duration:number}
export interface ActiveEvent {kind:EventKind;progress:number;strength:number}
export interface SessionPlan {seed:number;mood:Mood;style:'lofi';duration:number;slots:SessionSlot[];events:SessionEvent[]}
export interface SynthSessionPlan extends Omit<SessionPlan,'style'|'slots'> {style:'synthwave';slots:SessionSlot<SynthArrangement>[]}
export type MusicSessionPlan=SessionPlan|SynthSessionPlan;
/** `events` are the ones under way now; `planned` is the hour's whole list, for what waits on an event having passed. */
export interface SessionState {elapsed:number;progress:number;chapter:string;caption:string;dusk:number;warmth:number;weather:number;lamps:number;events:ActiveEvent[];planned:readonly SessionEvent[]}

const chapters=['Arriving','Settling in','The long way home','Room to breathe','Lamplight','Stay a little longer'];
const voices:KeyVoice[]=['upright','felt','upright','electric','upright','electric','vibes','upright','felt','felt','vibes','felt','electric','upright','vibes','upright','felt','upright'];
/** Halloween adds vibes early in the hour and to the motif's return. */
const halloweenVoices=voices.map((voice,i):KeyVoice=>i===3||i===17?'vibes':voice);
const tempos=[74,74,76,76,78,80,80,78,76,74,72,72,74,76,78,80,78,74];
const energy=[.68,.7,.78,.85,.88,.94,.88,.8,.7,.55,.5,.58,.7,.8,.78,.8,.66,.5];
const keySteps=[0,0,0,5,5,0,0,7,7,0,0,5,5,0,0,7,0,0];
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};

const forms:Record<string,FormName>={B:'beat-tape',H:'hook',L:'long',N:'nocturne'};
/** Authored song shapes for the hour: 1128 bars each, no neighbours alike, nocturnes at 10 and 16, never on the train's track. */
export const FORM_SEQUENCES:FormName[][]=['BLHLBLHBLHNLBHLBNH','HLBHLBLHBLNBLHBLNH','BHLBLHLBLHNLHBLHNB'].map(s=>[...s].map(c=>forms[c]));
const compsFor:Record<FormName,CompCell[]>={'beat-tape':['roll','stab','charleston','push'],hook:['push','stab','roll','halves'],long:['charleston','halves','stab','roll'],nocturne:['halves']};
const grooves:GrooveCell[]=['home','skip','late','lean'];

/** Pick from options not used by the neighbours; the fallback order keeps assignment total. */
function pick<T>(random:()=>number,options:readonly T[],avoid:(T|undefined)[]):T {
  const open=options.filter(o=>!avoid.includes(o));
  return (open.length?open:options)[Math.floor(random()*(open.length||options.length))];
}

/** A written hour: song shapes, loops, grooves and themes make a sequence, not eighteen shuffled songs. */
export function createSession(seed:number,mood:Mood,style?:'lofi',season?:Season):SessionPlan;
export function createSession(seed:number,mood:Mood,style:'synthwave',season?:Season):SynthSessionPlan;
export function createSession(seed:number,mood:Mood,style:MusicStyle,season?:Season):MusicSessionPlan;
export function createSession(seed:number,mood:Mood,style:MusicStyle='lofi',season?:Season):MusicSessionPlan {
  const halloween=season==='halloween';
  if(style==='synthwave') {
    const environment=createSession(seed,mood,'lofi',season);
    let start=0;
    const slots=planSynthwave(seed,halloween).map((arrangement,index)=>{
      const duration=arrangement.bars*240/arrangement.bpm;
      const slot={index,start,duration,chapter:chapters[Math.floor(index/3)],arrangement};start+=duration;return slot;
    });
    return {...environment,style,slots};
  }
  const random=randomSource(seed^0x527a91),tonic=[0,2,3,5,7,8,10][Math.floor(random()*7)];
  const swing=.082+random()*.02,sequence=FORM_SEQUENCES[Math.floor(random()*FORM_SEQUENCES.length)];
  const raw=tempos.map(bpm=>bpm+(random()-.5)*1.2);
  const scale=raw.reduce((sum,bpm,i)=>sum+formBars(sequence[i])*4*60/bpm,0)/3600;
  // Minor on both nocturnes and on one track in each of chapters 2, 3, 5 and 6 where a neighbour isn't already minor (never the opening or the final return).
  // Halloween opens and closes in minor with its motif, and adds chapter 4.
  const minor=new Set(sequence.flatMap((f,i)=>f==='nocturne'?[i]:[]));
  if(halloween){minor.add(0);minor.add(17);}
  for(const chapter of halloween?[1,2,3,4,5]:[1,2,4,5]){const choices=[0,1,2].map(k=>chapter*3+k).filter(i=>i!==17&&!minor.has(i)&&!minor.has(i-1)&&!minor.has(i+1));if(choices.length)minor.add(choices[Math.floor(random()*choices.length)]);}
  const hour=halloween?HALLOWEEN_THEME:makeTheme(random);
  const otherCell=()=>{let cell=hour.cell;while(cell===hour.cell)cell=Math.floor(random()*DRAWN_CELLS);return cell;};
  // The hour's rhythm belongs to the opening, its approach (15, 16) and its return (17); other songs borrow its contour or go their own way.
  const themes:Theme[]=sequence.map((_,i)=>i===0||i===17?hour:i===15||i===16?makeTheme(random,hour.cell):i%3===1?makeTheme(random,otherCell(),hour.contour):makeTheme(random,otherCell()));
  const stretch=new Set(sequence.flatMap((f,i)=>f==='long'&&energy[i]>=.8?[i]:[]).slice(0,2));
  const loops:string[]=[],comps:CompCell[]=[],grooveCells:GrooveCell[]=[];
  sequence.forEach((form,i)=>{
    const mode:Mode=minor.has(i)?'minor':'major';
    // The opening (and so the final return) starts on its tonic, so the hour's first bar says where home is.
    const candidates=LOOPS.filter(l=>l.mode===mode&&(form!=='nocturne'||l.nocturne)&&(i!==0||l.bars[0][0][0]===0)).map(l=>l.id);
    // Spread the loop library across the hour: the least-heard loops come first.
    const uses=(id:string)=>loops.filter(l=>l===id).length,fewest=Math.min(...candidates.filter(id=>id!==loops[i-1]).map(uses));
    loops.push(i===17?loops[0]:pick(random,candidates.filter(id=>uses(id)===fewest),[loops[i-1]]));
    const nextIsNocturne=sequence[i+1]==='nocturne';
    // Charleston songs spend half their phrases in halves, so the two never sit side by side.
    const previous=comps[i-1],cousin:CompCell|undefined=previous==='charleston'?'halves':previous==='halves'?'charleston':undefined;
    comps.push(pick(random,compsFor[form].filter(c=>mode==='major'||c!=='stab'),[previous,cousin,nextIsNocturne?'halves':undefined,nextIsNocturne?'charleston':undefined]));
    grooveCells.push(pick(random,grooves,[grooveCells[i-1]]));
  });
  let start=0;
  const slots=raw.map((bpm,index)=>{
    const form=sequence[index],tempo=bpm*scale,duration=formBars(form)*4*60/tempo;
    const arrangement:Arrangement={bpm:tempo,tonic:(tonic+keySteps[index])%12,voice:(halloween?halloweenVoices:voices)[index],energy:energy[index],swing,
      form,mode:minor.has(index)?'minor':'major',loop:loops[index],comp:comps[index],groove:grooveCells[index],theme:themes[index],stretch:stretch.has(index)};
    const slot={index,start,duration,chapter:chapters[Math.floor(index/3)],arrangement};start+=duration;return slot;
  });
  const event=(kind:EventKind,index:number,duration:number):SessionEvent=>({kind,start:slots[index].start+(kind==='train'?96*60/slots[index].arrangement.bpm:35)+random()*(kind==='train'?5:25),duration});
  const events:SessionEvent[]=mood==='snow'?[event('train',8,110),event('windows',13,100)]
    :mood==='coast'?[event('birds',2,38),event('boat',7,150),event('birds',14,35)]
    :mood==='meadow'?[event('butterflies',1,65),event('butterflies',4,65),event('birds',6,38)]
    :[event('shower',5,280),event('windows',12,120)];
  return {seed,mood,style:'lofi',duration:3600,slots,events};
}

/** After the hour, the same shapes continue quietly with fresh themes, so nothing replays. */
export function composeSessionTrack(plan:MusicSessionPlan,index:number):Track {
  if(plan.style==='synthwave') {
    const safeIndex=Math.max(0,Math.floor(index)),cycle=Math.floor(safeIndex/18),slot=plan.slots[safeIndex%18];
    const arrangement=cycle?{...slot.arrangement,energy:Math.min(.56,slot.arrangement.energy),theme:synthTheme(randomSource(plan.seed^Math.imul(safeIndex+1,0x2545f491)))}:slot.arrangement;
    return {...composeSynthwave(plan.seed,plan.mood,safeIndex,arrangement),session:{seed:plan.seed,offset:cycle*3600+slot.start}};
  }
  const safeIndex=Math.max(0,Math.floor(index)),cycle=Math.floor(safeIndex/plan.slots.length),slot=plan.slots[safeIndex%plan.slots.length];
  const arrangement=cycle?{...slot.arrangement,energy:Math.min(.66,slot.arrangement.energy),stretch:false,theme:makeTheme(randomSource(plan.seed^Math.imul(safeIndex+1,0x2545f491)))}:slot.arrangement;
  const track=composeTrack(plan.seed,plan.mood,safeIndex,arrangement);
  track.session={seed:plan.seed,offset:cycle*plan.duration+slot.start};
  return track;
}

const captions:Record<Mood,string[]>={
  rain:['Rain on the rooftops','A city settling down','A passing shower','The rain begins to ease','Warm windows, blue streets','A quieter kind of night'],
  meadow:['A slow golden afternoon','A breeze through the flowers','Clouds wandering home','The light turns to honey','Fireflies in the long grass','The last warmth of the day'],
  snow:['Snowfall at the station','Warmth behind the windows','The evening train','The quiet after a goodbye','Lamps along the platform','Snow, and nowhere to hurry'],
  coast:['A sea breeze at sunset','Pages turning slowly','A boat crossing the bay','The harbour grows quiet','Lamplight over the water','One more chapter, then another'],
};

/** How strongly an event shows (and sounds) at its progress: it eases in and out over its first and last eighth. */
export const eventStrength=(progress:number)=>smooth(progress/.12)*smooth((1-progress)/.12);

/** Stateless sampling makes hidden-tab recovery and seeking skip old events instead of replaying them. */
export function sessionAt(plan:MusicSessionPlan,seconds:number):SessionState {
  const elapsed=Math.max(0,Number.isFinite(seconds)?seconds:0),progress=clamp(elapsed/plan.duration);
  const slot=[...plan.slots].reverse().find(s=>s.start<=elapsed)??plan.slots[0];
  const chapterIndex=Math.floor(slot.index/3),dusk=smooth((progress-.10)/.85);
  const events=plan.events.flatMap(event=>{
    const p=(elapsed-event.start)/event.duration;
    return p>=0&&p<1?[{kind:event.kind,progress:p,strength:eventStrength(p)}]:[];
  });
  const shower=events.find(e=>e.kind==='shower')?.strength??0;
  const weather=plan.mood==='rain'?.88+.38*Math.sin(Math.PI*progress)-.28*dusk+.36*shower
    :plan.mood==='snow'?.7+.62*smooth(progress/.7):.82+.16*Math.sin(Math.PI*progress)-.15*dusk;
  return {elapsed,progress,chapter:elapsed>=plan.duration?'After hours':slot.chapter,caption:captions[plan.mood][chapterIndex],
    dusk,warmth:Math.sin(Math.PI*progress)*.7,weather,lamps:smooth((progress-.25)/.55),events,planned:plan.events};
}

/** Scene sounds take their randomness from the edition's seed, never from the audio clock. Each sound has its own
 * stream, sampled by position, so any stretch of listening plans the same way without keeping state, and after
 * hours carries on with new draws rather than replaying the hour. */
function ambienceRandom(seed:number,name:string,index:number) {
  let hash=seed^0x3c6ef372;
  for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),0x01000193);
  return randomSource(hash^Math.imul(index+1,0x9e3779b1));
}
export interface SpotFamily {name:string;period:number;chance:number;variants:number;spread:number;places?:number}
/** A spot: when, which variant, small changes of pitch, level and direction, and which of the family's places. */
export interface PlannedSpot {time:number;variant:number;detune:number;gain:number;azimuth:number;elevation:number;place:number}
function spotIn(seed:number,family:SpotFamily,slot:number):PlannedSpot|undefined {
  const random=ambienceRandom(seed,family.name,slot);
  if(random()>=family.chance)return undefined;
  return {time:(slot+random()*.8)*family.period,variant:Math.floor(random()*family.variants),detune:(random()*2-1)*50,
    gain:10**((random()*2-1)*2.5/20),azimuth:(random()*2-1)*family.spread,elevation:(random()*2-1)*family.spread*.3,
    place:Math.floor(random()*(family.places??1))};
}
/** The spots of one family that start within [from, to) seconds of listening. */
export function spotsBetween(seed:number,family:SpotFamily,from:number,to:number):PlannedSpot[] {
  const spots:PlannedSpot[]=[];
  for(let slot=Math.max(0,Math.floor(from/family.period));slot*family.period<to;slot++) {
    const spot=spotIn(seed,family,slot);
    if(!spot||spot.time<from||spot.time>=to)continue;
    // Neighbours never repeat a variant, so a short family doesn't sound like a loop.
    const previous=slot>0?spotIn(seed,family,slot-1):undefined;
    if(family.variants>1&&previous?.variant===spot.variant)spot.variant=(spot.variant+1)%family.variants;
    spots.push(spot);
  }
  return spots;
}
/** Calls that belong to one planned event (birds over the bay): the family's spots that fall within it, with their progress. */
export function eventSpotsBetween(seed:number,family:SpotFamily,event:SessionEvent,index:number,from:number,to:number) {
  const start=Math.max(from,event.start),end=Math.min(to,event.start+event.duration);
  if(end<=start)return [];
  return spotsBetween(seed,{...family,name:`${family.name}:${event.kind}:${index}`},start,end).map(spot=>({...spot,progress:(spot.time-event.start)/event.duration}));
}
/** Beds swap between two readings of their recording about every BED_SWAP seconds. */
export const BED_SWAP=14,BED_SWAP_JITTER=4;
export interface BedSegment {index:number;start:number;offset:number;drift:number}
/** Segment `index` of a bed: when it takes over, where in the recording it reads from (0–1), and its level drift in dB. */
export function bedSegment(seed:number,bed:string,index:number):BedSegment {
  const random=ambienceRandom(seed,`bed:${bed}`,index),jitter=(random()*2-1)*BED_SWAP_JITTER;
  return {index,start:index?index*BED_SWAP+jitter:0,offset:random(),drift:(random()*2-1)*1.5};
}
/** The segment playing at `seconds` of listening. */
export function bedSegmentAt(seed:number,bed:string,seconds:number):BedSegment {
  let index=Math.max(0,Math.floor(Math.max(0,seconds)/BED_SWAP));
  while(index>0&&bedSegment(seed,bed,index).start>seconds)index--;
  while(bedSegment(seed,bed,index+1).start<=seconds)index++;
  return bedSegment(seed,bed,index);
}
