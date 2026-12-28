import './style.css';
import {$,setAttribute,setText} from './dom';
import {loadPreferences,savePreferences} from './preferences';
import {RadioAudio} from './music/audio';
import type {KeyVoice,MusicStyle,SynthFamily} from './music/composer';
import { edition,dayLabel,localDay,validDay,isScene,placePath,sceneFromPath,seasonalWords,SCENES,SCENE_IDS,type SceneId } from './scenes/edition';
import { SceneRenderer } from './scenes/renderer';
import {createSession,sessionAt} from './session/session';
import {sceneLightAt} from './scenes/scene-light';
import {frameDelay} from './scenes/frame-budget';
import {shareLink,shareMessage} from './share/link';
import {ClipPanel} from './clip/panel';
import {canOpenSmallWindow,openSmallWindow,type SmallWindow} from './scenes/small-window';
import {refOf,track} from './measure/analytics';
import {ListeningMeter} from './measure/listening-meter';

const params = new URLSearchParams(location.search), reduced = matchMedia('(prefers-reduced-motion: reduce)');
// A place page (/places/<slug>/) pins its place; ?scene= links from before place pages still work.
const queryDay = params.get('day'), queryScene = params.get('scene'), chosenScene = sceneFromPath(location.pathname)??(isScene(queryScene)?queryScene:undefined);
const arrivalRef = refOf(params);
let today = localDay(), current = edition(validDay(queryDay)?queryDay:today,chosenScene);
let scenePinned = chosenScene!==undefined;
const audio = new RadioAudio(current.seed,current.scene,current.season);
const canvas=$<HTMLCanvasElement>('scene');
let renderer:SceneRenderer;
try { renderer=new SceneRenderer(canvas,current); }
catch(error) { $('failure').hidden=false;$('failure').textContent=error instanceof Error?error.message:'The scene could not start. Try reloading.';throw error; }

const preferences=loadPreferences(),meter=new ListeningMeter();
audio.setVolume(preferences.volume);audio.setAmbience(preferences.ambience);audio.setMode(preferences.mode);audio.setSpace(preferences.space);
void audio.setStyle(preferences.style);
function showLevel(name:'music'|'ambience',percent:number) {$(`${name}-level`).textContent=`${percent}%`;$(`${name}-volume`).style.setProperty('--level',`${percent}%`);}
for(const [name,value] of [['music',preferences.volume],['ambience',preferences.ambience]] as const) {
  const percent=Math.round(value*100);
  $<HTMLInputElement>(`${name}-volume`).value=String(percent);showLevel(name,percent);
}
$<HTMLSelectElement>('music-mode').value=preferences.mode;
$<HTMLSelectElement>('music-style').value=preferences.style;
$<HTMLSelectElement>('listening-space').value=preferences.space;

let visualTime=0,last=performance.now(),frame=0,starting=false,listened=false,quiet=false,disposed=false;
let frameTimer:number|undefined;
/** The small window, while the scene is in it; the window that painting was last scheduled on. */
let small:SmallWindow|undefined,smallWindowUsed=false,paintHost:Window=window;
let previewSeconds:number|undefined;
const plannedSession=()=>createSession(current.seed,current.scene,'lofi',current.season);
/** Where the place's hour has got to, or the moment a check asked to see. */
const environmentNow=()=>previewSeconds===undefined?audio.environment:sessionAt(plannedSession(),previewSeconds);
let statusTimer:ReturnType<typeof setTimeout>|undefined;
let styleRequest=0,switchingStyle=false;
/** Once the music has been audible this long, the caption and tagline step back, until it pauses or the listener arrives somewhere new. */
const SETTLE_AFTER_MS=12000;
let audibleSince:number|undefined;
const panelIds=['mix','scenes','edition','share'] as const;
type PanelId=typeof panelIds[number];
let openPanel:PanelId|null=null;
const clips=new ClipPanel(()=>({edition:current,style:preferences.style,mode:preferences.mode}));
function say(message:string,persistent=false) {
  if(statusTimer)clearTimeout(statusTimer);
  $('status').textContent=message;$('status').hidden=false;
  if(!persistent)statusTimer=setTimeout(()=>{$('status').hidden=true;},5500);
}
function closePanels(focus=true) {
  clips.cancel();const previous=openPanel;
  for(const id of panelIds){$(`${id}-panel`).hidden=true;$(`${id}-toggle`).setAttribute('aria-expanded','false');}
  openPanel=null;if(focus&&previous)$(`${previous}-toggle`).focus();
}
function togglePanel(id:PanelId) {
  const shouldOpen=openPanel!==id;closePanels(false);
  if(shouldOpen){openPanel=id;$(`${id}-panel`).hidden=false;$(`${id}-toggle`).setAttribute('aria-expanded','true');$(`${id}-panel`).querySelector<HTMLElement>('input,button,select')?.focus();}
  if(shouldOpen&&id==='share')void clips.checkSupport();
}
for(const id of panelIds)$(`${id}-toggle`).addEventListener('click',()=>togglePanel(id));
document.querySelectorAll('.close-panel').forEach(el=>el.addEventListener('click',()=>closePanels()));
document.addEventListener('pointerdown',e=>{const el=e.target as Element;if(openPanel&&!el.closest('.panel')&&!el.closest('[aria-controls]'))closePanels(false);});
function setQuiet(value:boolean) {
  quiet=value;closePanels(false);$('experience').classList.toggle('quiet',value);$('return-controls').hidden=!value;
  if(value)$('return-controls').focus();else $('quiet').focus();
}
$('quiet').addEventListener('click',()=>setQuiet(true));$('return-controls').addEventListener('click',()=>setQuiet(false));

function updateUrl() {
  const url=new URL(location.href);for(const key of ['seed','habitat','view','scene','ref'])url.searchParams.delete(key);
  url.pathname=scenePinned?placePath(current.scene):'/';
  if(current.day===localDay())url.searchParams.delete('day');else url.searchParams.set('day',current.day);
  history.replaceState(null,'',url);
}
function updateEdition() {
  const place=SCENES[current.scene];
  $('experience').dataset.scene=current.scene;$('scene-title').textContent=place.title;$('scene-subtitle').textContent=place.subtitle;
  $('experience').style.setProperty('--place',place.color);if(small)small.window.document.title=`${place.name} · Motes`;
  $('atmosphere-description').textContent=current.light;
  $('edition-label').textContent=`${current.day===localDay()?'Today · ':''}${dayLabel(current.day)}`;
  $('edition-short-label').textContent=new Date(`${current.day}T12:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  $('edition-toggle').title=`Revisit a day · ${dayLabel(current.day)}`;
  $<HTMLInputElement>('edition-date').value=current.day;
  canvas.setAttribute('aria-label',`${place.name}. ${current.light}. Use Scene motion in Sound & motion to pause animation.`);
  document.querySelectorAll<HTMLElement>('[data-place]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.place===current.scene)));
  updateUrl();updatePlayer();
}
function visit(day:string,scene?:SceneId) {
  scenePinned=scene!==undefined;current=edition(day,scene);renderer.setEdition(current);audio.setEdition(current.seed,current.scene,current.season);visualTime=0;previewSeconds=undefined;
  // The new place's words greet the arrival, then step back again.
  audibleSince=undefined;
  $('new-day').hidden=true;closePanels();updateEdition();repaint();
}
for(const id of SCENE_IDS) {
  const place=SCENES[id],button=document.createElement('button');button.className='scene-choice';button.dataset.place=id;
  button.setAttribute('aria-pressed',String(current.scene===id));
  const image=document.createElement('img');image.src=`/scenes/thumbs/${place.slug}.webp`;image.alt='';image.loading='lazy';image.decoding='async';
  const copy=document.createElement('span'),title=document.createElement('strong'),description=document.createElement('small');
  title.textContent=place.name;description.textContent=place.weather;copy.append(title,description);button.append(image,copy);
  button.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>');
  button.addEventListener('click',()=>visit(current.day,id));$('scene-list').append(button);
}
$<HTMLInputElement>('edition-date').addEventListener('change',e=>{
  const date=(e.currentTarget as HTMLInputElement).value;
  if(validDay(date))visit(date);else say('Choose a valid date between 2000 and 2100.');
});
for(const id of ['today','daily-place','new-day'])$(id).addEventListener('click',()=>visit(localDay()));
function checkDay() {
  const now=localDay();
  if(now!==today) { today=now;$('new-day').hidden=current.day===now;updateEdition(); }
}

async function toggleListening() {
  if(starting)return;
  if(audio.playing){audio.pause();updatePlayer();return;}
  starting=true;$('status').hidden=true;updatePlayer();
  try { await audio.enable();if(!listened)track('listen_start',{place:current.scene,style:preferences.style,returning:meter.returning});listened=true; }
  catch { say('The music couldn’t start. Check your connection, then press Listen to try again.',true); }
  finally { starting=false;updatePlayer(); }
}
const PIANO_VOICES:Record<KeyVoice,string>={upright:'Upright piano',felt:'Felt piano',electric:'Electric keys',vibes:'Soft mallets'};
const SYNTH_FAMILIES:Record<SynthFamily,string>={arpeggio:'Arpeggios & warm pads',pulse:'Pulsing bass',drift:'Drifting pads',lead:'Night-drive melodies'};
/** The page and the small window each have a Listen button, and both show the same state. */
function showListenState(button:HTMLButtonElement,playing:boolean) {
  button.disabled=starting;
  setAttribute(button,'aria-pressed',String(playing));setAttribute(button,'aria-label',playing?'Pause music':'Listen to music');
  setAttribute(button.querySelector('path')!,'d',playing?'M8 5v14M16 5v14':'m9 5 11 7-11 7Z');
}
function trackDetail(style:MusicStyle,playingNow:string) {
  if(switchingStyle)return 'Tuning into your music…';
  if(starting)return style==='synthwave'?'Warming up the synths…':'Preparing the piano…';
  return listened?playingNow:'An hour, unfolding here';
}
function updatePlayer() {
  const playing=audio.playing,song=audio.current,session=audio.session;
  const voice=song.style==='synthwave'?SYNTH_FAMILIES[song.family??'arpeggio']:PIANO_VOICES[song.voice],playingNow=`${voice} · ${session.chapter}`;
  setAttribute($('experience'),'data-playing',String(playing));
  if(!playing)audibleSince=undefined;else audibleSince??=performance.now();
  setAttribute($('experience'),'data-settled',String(audibleSince!==undefined&&performance.now()-audibleSince>=SETTLE_AFTER_MS));
  showListenState($<HTMLButtonElement>('listen'),playing);
  if(small){showListenState(small.listen,playing);setAttribute(small.listen,'title',playing?'Pause music':'Listen to music');}
  setText('listen-label',starting?'Tuning in…':playing?'Pause':listened?'Resume':'Listen');
  // A phone shows only the name; what follows the interpunct stays in the text for assistive technology.
  const [name]=song.title.split(' · ');
  setText('track-name',name);setText('track-variation',song.title.slice(name.length));setAttribute($('track-title'),'title',song.title);
  setText('track-detail',trackDetail(song.style,playingNow));
  setAttribute($('track-detail'),'title',`${playingNow}${preferences.mode==='ambient'?' · Without drums':''}`);
  const environment=environmentNow(),shownEnvironment=renderer.motion?environment:renderer.diagnostics.session??environment;
  const light={...sceneLightAt(current.scene,shownEnvironment.elapsed),...seasonalWords(current,shownEnvironment.elapsed)};
  setText('atmosphere-description',light.caption);setText('scene-subtitle',light.subtitle);
  $('track-progress').style.transform=`scaleX(${session.progress})`;
  $<HTMLButtonElement>('next-track').disabled=!listened||starting;
  $('scene-sounds-failed').hidden=audio.sceneSounds!=='failed';
  if('mediaSession' in navigator) {
    navigator.mediaSession.playbackState=playing?'playing':'paused';
    if(navigator.mediaSession.metadata?.title!==song.title)navigator.mediaSession.metadata=new MediaMetadata({title:song.title,artist:'Motes',album:`${SCENES[current.scene].name} · ${dayLabel(current.day)}`});
  }
}
$('listen').addEventListener('click',()=>void toggleListening());
async function share() {
  const url=shareLink(location.origin,current.scene,current.day,localDay());
  const shared=(method:string)=>{track('share',{method,place:current.scene});closePanels();};
  if(navigator.share) {
    try{await navigator.share({...shareMessage(current.scene),url});shared('sheet');return;}
    catch(error){if(error instanceof DOMException&&error.name==='AbortError')return;}
  }
  try{await navigator.clipboard.writeText(url);shared('copy');say('Link copied. Pass this place on to someone who needs a quiet hour.');}
  catch{shared('shown');say(`Copy this link to share the place: ${url}`,true);}
}
$('share-link').addEventListener('click',()=>void share());
$('next-track').addEventListener('click',()=>{audio.next();updatePlayer();});
function onLevel(name:'music'|'ambience',apply:(value:number)=>void) {
  $(`${name}-volume`).addEventListener('input',e=>{
    const percent=Number((e.target as HTMLInputElement).value);
    apply(percent/100);showLevel(name,percent);savePreferences(preferences);
  });
}
onLevel('music',value=>{preferences.volume=value;audio.setVolume(value);});
onLevel('ambience',value=>{preferences.ambience=value;audio.setAmbience(value);});
$<HTMLSelectElement>('listening-space').addEventListener('change',e=>{preferences.space=(e.target as HTMLSelectElement).value==='headphones'?'headphones':'speakers';audio.setSpace(preferences.space);savePreferences(preferences);});
$('retry-scene-sounds').addEventListener('click',()=>{
  const retry=audio.retrySceneSounds();$('scene-sounds-failed').hidden=true;
  // Focus moves to the panel's next control rather than dropping to the page, where Space would pause the music.
  $('motion').focus();
  void retry.catch(()=>undefined).finally(updatePlayer);
});
$<HTMLSelectElement>('music-mode').addEventListener('change',e=>{preferences.mode=(e.target as HTMLSelectElement).value==='ambient'?'ambient':'beats';audio.setMode(preferences.mode);savePreferences(preferences);updatePlayer();});
$<HTMLSelectElement>('music-style').addEventListener('change',async e=>{
  const select=e.target as HTMLSelectElement,style:MusicStyle=select.value==='synthwave'?'synthwave':'lofi';
  const request=++styleRequest;switchingStyle=true;updatePlayer();
  try {
    await audio.setStyle(style);
    if(request!==styleRequest)return;
    preferences.style=style;savePreferences(preferences);
  } catch {
    if(request!==styleRequest)return;
    select.value=audio.current.style;
    say('That music couldn’t load. Your current style is still here. Choose the style again to retry.',true);
  } finally {if(request===styleRequest){switchingStyle=false;updatePlayer();}}
});
function setMotion(on:boolean){renderer.motion=on;$('motion').setAttribute('aria-pressed',String(on));$('motion-label').textContent=on?'On':'Still';last=performance.now();repaint();}
/** A reduced-motion preference starts the scene still, and keeps a narrow view's frame from travelling. */
function followMotionPreference(){renderer.travels=!reduced.matches;setMotion(!reduced.matches);}
followMotionPreference();$('motion').addEventListener('click',()=>setMotion(!renderer.motion));reduced.addEventListener('change',followMotionPreference);
canvas.addEventListener('pointerup',e=>{const box=canvas.getBoundingClientRect();renderer.ripple(e.clientX-box.left,e.clientY-box.top,visualTime);});
$('retry-art').addEventListener('click',()=>{renderer.retry();repaint();});
canvas.addEventListener('contextlost',e=>{e.preventDefault();say('The picture is taking a moment. Your music will keep playing.',true);});
canvas.addEventListener('contextrestored',()=>{renderer.resize();$('status').hidden=true;repaint();});
$('fullscreen').addEventListener('click',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('experience').requestFullscreen();}
  catch{say('Fullscreen isn’t available here. Hide controls for an uninterrupted view.');}
});
document.addEventListener('fullscreenchange',()=>{const label=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen';$('fullscreen').setAttribute('aria-label',label);$('fullscreen').title=label;renderer.resize();repaint();});
// The small window takes the scene's own canvas, so nothing is drawn twice (src/scenes/small-window.ts).
function setAway(away:boolean) {
  $('experience').dataset.away=String(away);$('away').hidden=!away;$('art-status').hidden=away||renderer.ready&&!renderer.failed;
  const label=away?'Bring this place back':'Keep this place in a small window';
  for(const name of ['aria-label','title'])setAttribute($('small-window-toggle'),name,label);
}
function smallWindowClosed() {
  // Keyboard focus in the card would be lost as it hides, so it moves to the header action.
  const refocus=$('away').contains(document.activeElement);
  stopPainting();small=undefined;paintHost=window;setAway(false);
  if(refocus)$('small-window-toggle').focus();
  renderer.resize();repaint();updatePlayer();
}
let openingSmallWindow=false;
async function toggleSmallWindow() {
  if(small){small.close();return;}
  if(openingSmallWindow)return;
  openingSmallWindow=true;
  try {
    small=await openSmallWindow(canvas,{title:`${SCENES[current.scene].name} · Motes`,onListen:()=>void toggleListening(),onClose:smallWindowClosed});
    if(quiet)setQuiet(false);
    closePanels(false);setAway(true);
    small.window.addEventListener('resize',()=>{renderer.resize();repaint();});
    small.window.document.addEventListener('visibilitychange',visibilityChanged);
    if(!smallWindowUsed){smallWindowUsed=true;track('small_window',{place:current.scene});}
    renderer.resize();repaint();updatePlayer();
  } catch { say('The small window couldn’t open. The place is still here.'); }
  finally { openingSmallWindow=false; }
}
$('small-window-toggle').hidden=!canOpenSmallWindow();
$('small-window-toggle').addEventListener('click',()=>void toggleSmallWindow());
$('bring-back').addEventListener('click',()=>small?.close());
document.addEventListener('keydown',e=>{
  const target=e.target as HTMLElement;
  if(e.key==='Escape'){if(openPanel)closePanels();else if(quiet)setQuiet(false);return;}
  if(target.closest('input,select,button')||target.isContentEditable)return;
  if(e.code==='Space'){e.preventDefault();void toggleListening();}
});
if('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('play',()=>{if(!audio.playing)void toggleListening();});
  navigator.mediaSession.setActionHandler('pause',()=>{audio.pause();updatePlayer();});
  navigator.mediaSession.setActionHandler('nexttrack',()=>{audio.next();updatePlayer();});
}
function stopPainting() {paintHost.cancelAnimationFrame(frame);if(frameTimer)paintHost.clearTimeout(frameTimer);frameTimer=undefined;}
/** Paint again after the frame budget allows; animation frames still align drawing with the display.
 * Painting follows the window that shows the canvas: a hidden tab's timers are throttled, and a
 * place in the small window keeps moving while its tab is hidden. */
function schedulePaint(delay:number) {
  stopPainting();const view=small?.window??window;
  if(disposed||view.document.hidden)return;
  paintHost=view;
  if(delay<=1)frame=view.requestAnimationFrame(paint);
  else frameTimer=view.setTimeout(()=>{frameTimer=undefined;frame=view.requestAnimationFrame(paint);},delay);
}
function repaint() {schedulePaint(0);}
function paint() {
  if(disposed)return;
  // The two windows' frame timestamps have different origins, so time is read from the page.
  const now=performance.now();
  if(renderer.motion)visualTime+=Math.min(.07,Math.max(0,(now-last)/1000));last=now;
  renderer.draw(visualTime,now,environmentNow());
  $('art-status').hidden=!!small||renderer.ready&&!renderer.failed;$('retry-art').hidden=!renderer.failed;
  $('art-message').textContent=renderer.ready&&renderer.lightingFailed?'The evening light couldn’t load. You can still stay here.':renderer.failed?'The painting couldn’t load. The music is still here.':'Finding a quiet place…';
  schedulePaint(frameDelay({motion:renderer.motion,smooth:renderer.smooth,spent:performance.now()-now}));
}
renderer.onChange=repaint;
track('$pageview',{ref:arrivalRef,$referrer:document.referrer||undefined,place:current.scene,pinned:scenePinned});
const uiTimer=setInterval(()=>{
  updatePlayer();checkDay();
  meter.update(audio.listenedSeconds,{audible:preferences.volume>0,place:current.scene,style:preferences.style});
},700);
window.addEventListener('resize',()=>{renderer.resize();repaint();});
function visibilityChanged() {
  stopPainting();last=performance.now();checkDay();repaint();
  // The radio owns its own audio clock. A hidden tab must never stop the music.
}
document.addEventListener('visibilitychange',visibilityChanged);
let cachedPlayback=false;
window.addEventListener('pagehide',e=>{
  stopPainting();
  if(e.persisted){cachedPlayback=audio.playing;audio.pause();}
  else{disposed=true;clearInterval(uiTimer);if(statusTimer)clearTimeout(statusTimer);audio.dispose();renderer.dispose();}
});
window.addEventListener('pageshow',e=>{
  if(e.persisted){last=performance.now();repaint();if(cachedPlayback)void toggleListening();}
});
// The browser checks in scripts/ drive the page through this.
if(params.has('debug'))Object.assign(window,{__motes:{
  get edition(){return current;},
  get time(){return visualTime;},
  get ready(){return renderer.ready;},
  get failed(){return renderer.failed;},
  get motion(){return renderer.motion;},
  get rendering(){return renderer.diagnostics;},
  get radio(){return audio.diagnostics;},
  get track(){return audio.current;},
  get session(){return audio.session;},
  get environment(){return audio.environment;},
  get clip(){return clips.state;},
  get sessionPlan(){return plannedSession();},
  visit,
  previewSession(seconds:number,preserveMotion=false) {
    previewSeconds=Math.max(0,seconds);if(!preserveMotion)visualTime=seconds;
    renderer.draw(visualTime,performance.now(),environmentNow());updatePlayer();
  },
  advance(seconds:number) {visualTime+=seconds;renderer.draw(visualTime);},
  point:(u:number,v:number)=>renderer.point(u,v),
}});
updateEdition();repaint();
