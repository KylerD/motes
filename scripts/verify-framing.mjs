import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';

// A phone's frame travels once through the listening hour and a wide view's never moves; the caption and
// tagline step back once someone is listening. Also makes the sheets to judge a retuned journey by:
//   node scripts/verify-framing.mjs [directory]     phone-hour.jpg and phone-settled-before-after.jpg land there
const base=process.env.MOTES_URL||'http://127.0.0.1:5175',directory=process.argv[2]||'captures-framing';
mkdirSync(directory,{recursive:true});
const browser=await chromium.launch({args:['--mute-audio']}),errors=[],report={};
const places={rain:'Neon rain',meadow:'Golden hour',snow:'Last light station',coast:'The last chapter'};
const fixedAnchors={rain:.43,meadow:.60,snow:.43,coast:.56},minutes=[0,17,33,50];
const phone={viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true};

const open=async(context,scene)=>{
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}/?debug&day=2026-09-18&scene=${scene}`);
  await page.waitForFunction(()=>window.__motes?.ready&&window.__motes.rendering.lightingReady);
  await page.evaluate(()=>document.fonts.ready);
  // A dev server applies the stylesheet after first paint, so controls fade in from the browser's own grey.
  await page.evaluate(()=>Promise.allSettled(document.getAnimations().filter(animation=>animation instanceof CSSTransition).map(animation=>animation.finished)));
  return page;
};
const frames=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const at=async(page,seconds,preserveMotion=false)=>{await page.evaluate(([seconds,preserve])=>window.__motes.previewSession(seconds,preserve),[seconds,preserveMotion]);await frames(page);};
/** Where the crop sits across the painting: 0 shows its left edge, 1 its right. */
const anchor=page=>page.evaluate(()=>{const left=window.__motes.point(0,0).x,width=window.__motes.point(1,0).x-left;return Math.round(1000*left/(innerWidth-width))/1000;});
const listen=async page=>{await page.click('#listen');await page.waitForFunction(()=>window.__motes.radio.playing);};
const settled=page=>page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='true',null,{timeout:20000});
const shown=(page,selector)=>page.locator(selector).evaluate(element=>{const style=getComputedStyle(element);return {opacity:Number(style.opacity),visibility:style.visibility};});
const label=(text,width)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="34"><rect width="100%" height="100%" fill="#211e1b"/><text x="10" y="22" font-family="Arial" font-size="14" fill="#fff1da">${text}</text></svg>`);
const sheet=async(file,tiles,columns)=>{
  const width=390,height=844,gap=10,rows=Math.ceil(tiles.length/columns),composites=[];
  for(const [index,tile] of tiles.entries()) {
    const left=(index%columns)*(width+gap),top=Math.floor(index/columns)*(height+34+gap);
    composites.push({input:label(tile.label,width),left,top},{input:await sharp(tile.image).resize(width,height).toBuffer(),left,top:top+34});
  }
  await sharp({create:{width:columns*(width+gap)-gap,height:rows*(height+34+gap)-gap,channels:3,background:'#110e0b'}}).composite(composites).jpeg({quality:90}).toFile(`${directory}/${file}`);
};

try {
  // The places run side by side: most of each journey is spent waiting for its words to step back.
  const narrow=await browser.newContext(phone),starts={},ends={};
  const hour=await Promise.all(Object.entries(places).map(async([scene,name])=>{
    const page=await open(narrow,scene),tiles=[];
    starts[scene]=await anchor(page);
    const before=scene==='snow'?await page.screenshot():undefined;
    assert.deepEqual(await shown(page,'.scene-caption'),{opacity:1,visibility:'visible'},'the caption is there before Listen');
    await listen(page);await settled(page);
    assert.ok(await page.evaluate(()=>window.__motes.environment.elapsed)>=11,'the words stay for about twelve seconds of listening');
    await page.waitForTimeout(1200);
    for(const selector of ['.scene-caption','.identity p'])assert.deepEqual(await shown(page,selector),{opacity:0,visibility:'hidden'},`${selector} steps back while listening`);
    assert.equal(await page.getByRole('heading',{level:2}).count(),0,'a hidden caption is not announced');
    for(const control of ['#listen','#next-track','#mix-toggle','#scenes-toggle','#quiet','#share-toggle','#edition-toggle'])assert.ok(await page.locator(control).isVisible(),`${control} stays`);
    if(before) {
      await page.waitForFunction(()=>window.__motes.environment.elapsed>=30,null,{timeout:40000});
      await sheet('phone-settled-before-after.jpg',[{label:`${name} · before Listen`,image:before},{label:`${name} · thirty seconds into listening`,image:await page.screenshot()}],2);
    }
    const journey=[];
    for(const minute of minutes) {
      await at(page,minute*60);journey.push(await anchor(page));
      tiles.push({label:`${name} · minute ${minute} · frame at ${journey.at(-1).toFixed(2)}`,image:await page.screenshot()});
    }
    ends[scene]=journey.at(-1);
    assert.equal(journey[0],starts[scene],`${scene} is at its start at minute 0`);
    assert.notEqual(ends[scene],starts[scene],`${scene} travels on a phone`);
    const steps=journey.slice(1).map((value,index)=>Math.sign(value-journey[index])).filter(Boolean);
    assert.equal(new Set(steps).size,1,`${scene} never turns back: ${journey}`);
    await at(page,7200);assert.equal(await anchor(page),ends[scene],`${scene} holds its end after hours`);
    // Still holds the frame with the light, and it catches up when motion returns.
    await at(page,1200);const held=await anchor(page);
    await page.click('#mix-toggle');await page.click('#motion');await page.keyboard.press('Escape');
    await at(page,3000,true);assert.equal(await anchor(page),held,`${scene}: Still holds the frame`);
    await page.click('#mix-toggle');await page.click('#motion');await page.keyboard.press('Escape');await frames(page);
    assert.equal(await anchor(page),ends[scene],`${scene}: the frame catches up after Still`);
    // Taps follow the painting through the moved crop: water ripples, the bank beside it doesn't.
    if(scene==='rain') {
      const tap=async(u,v)=>{const {x,y}=await page.evaluate(([u,v])=>window.__motes.point(u,v),[u,v]);await page.touchscreen.tap(x,y);return page.evaluate(()=>window.__motes.rendering.ripples);};
      assert.equal(await tap(.30,.60),0,'the bank is not water');assert.equal(await tap(.35,.76),1,'the pond ripples where it is painted');
    }
    // Pausing brings the words back.
    await page.click('#listen');await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='false');
    assert.equal((await shown(page,'.scene-caption')).visibility,'visible');
    // A phone shows a track's name; the whole title stays in the text and the tooltip.
    const title=await page.evaluate(()=>window.__motes.track.title);
    assert.ok(title.includes(' · '));
    assert.equal(await page.locator('#track-title').getAttribute('title'),title);assert.equal(await page.locator('#track-title').textContent(),title);
    assert.equal(await page.locator('#track-name').textContent(),title.split(' · ')[0]);
    assert.ok((await page.locator('#track-variation').boundingBox()).width<=1,'the variation is not shown on a phone');
    await page.close();return tiles;
  }));
  await sheet('phone-hour.jpg',hour.flat(),minutes.length);
  report.phoneJourneys={starts,ends};report.settlesWhileListening=true;report.phoneTrackName=true;

  // Arriving in another place starts that place's journey from its start, and its words greet the arrival.
  const arriving=await open(narrow,'rain');await listen(arriving);await at(arriving,3000);
  assert.equal(await anchor(arriving),ends.rain);await settled(arriving);
  await arriving.evaluate(()=>window.__motes.visit('2026-09-18','coast'));
  assert.equal(await arriving.locator('#experience').getAttribute('data-settled'),'false','the new place\'s words are shown on arrival');
  await arriving.waitForFunction(()=>window.__motes.ready&&window.__motes.rendering.lightingReady);await frames(arriving);
  assert.equal(await anchor(arriving),starts.coast);await settled(arriving);
  await narrow.close();report.arrivalStartsTheJourney=true;report.wordsGreetAnArrival=true;

  // Reduced motion: no travel, the journey's start for the whole hour, and no fade.
  const calm=await browser.newContext({...phone,reducedMotion:'reduce'});
  await Promise.all(Object.keys(places).map(async scene=>{
    const page=await open(calm,scene);
    await at(page,3000);assert.equal(await anchor(page),starts[scene],`${scene} rests at its journey's start under reduced motion`);
    if(scene==='coast') {
      assert.equal(await page.locator('.scene-caption').evaluate(element=>getComputedStyle(element).transitionDuration),'0s');
      await page.click('#mix-toggle');await page.click('#motion');await page.keyboard.press('Escape');
      await at(page,3000,true);assert.equal(await anchor(page),starts[scene],'scene motion switched back on still does not travel');
      await page.screenshot({path:`${directory}/reduced-motion-phone.png`});
    }
    await page.close();
  }));
  await calm.close();report.reducedMotionRestsAtTheStart=true;

  // Wide views keep their fixed anchors through the whole hour, and show whole track titles.
  await Promise.all([{width:1440,height:900},{width:1280,height:800},{width:1024,height:1024}].map(async viewport=>{
    const wide=await browser.newContext({viewport});
    for(const scene of Object.keys(places)) {
      const page=await open(wide,scene);
      for(const seconds of [0,1800,3000,7200]){await at(page,seconds);assert.equal(await anchor(page),fixedAnchors[scene],`${scene} at ${viewport.width}×${viewport.height} must not move`);}
      if(viewport.width===1440)assert.ok((await page.locator('#track-variation').boundingBox()).width>20,'a desktop shows the whole title');
      await page.close();
    }
    await wide.close();
  }));report.wideViewsUnchanged=true;
  // A portrait tablet shows less than half the painting, so it travels too.
  const tablet=await browser.newContext({viewport:{width:768,height:1024}}),portrait=await open(tablet,'snow');
  assert.equal(await anchor(portrait),starts.snow);await at(portrait,3000);assert.equal(await anchor(portrait),ends.snow);
  await tablet.close();report.portraitTabletTravels=true;

  assert.deepEqual(errors,[]);report.errors=errors;
  writeFileSync(`${directory}/verification.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await browser.close();}
