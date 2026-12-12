// CPU of a listening Motes tab on two or more builds in turn, measured the way scripts/score.mjs measures G2.
// The score's window is 1280×720, where a narrow view's frame never travels; this measures a phone by default,
// in Golden hour, whose frame travels from the first second.
//   node scripts/compare-cpu.mjs <rounds> <label=url> [<label=url> ...]
//   VIEW=desktop   a 1280×720 window in Neon rain, as G2 has it
//   HEADED=1       a visible window of installed Chrome on the graphics card, as G2 has it; without it the
//                  figures come from software rendering and run higher
// Serve each build first (npm run build, then npx vite preview --port N). Sound is muted.
import {chromium} from 'playwright';

const [,,rounds='2',...targets]=process.argv,warm=20,measure=60,desktop=process.env.VIEW==='desktop';
const launchArgs=['--mute-audio','--autoplay-policy=no-user-gesture-required','--disable-features=CalculateNativeWinOcclusion','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling'];
const view=desktop?{viewport:{width:1280,height:720}}:{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true};

async function cpuOf(base) {
  const browser=await chromium.launch(process.env.HEADED?{headless:false,channel:'chrome',args:launchArgs}:{args:launchArgs}),cdp=await browser.newBrowserCDPSession();
  try {
    const page=await (await browser.newContext(view)).newPage();
    await page.addInitScript(()=>{window.__frames=0;const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>raf(time=>{window.__frames++;callback(time);});});
    await page.goto(`${base}/places/${desktop?'neon-rain':'golden-hour'}/?day=2026-09-17&debug`,{waitUntil:'domcontentloaded'});
    await page.click('#listen');await page.waitForFunction(()=>document.querySelector('#listen')?.getAttribute('aria-pressed')==='true',null,{timeout:30000});
    await page.waitForTimeout(warm*1000);
    const sample=async()=>({
      at:Date.now(),
      cpu:(await cdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((sum,each)=>sum+each.cpuTime,0),
      ...await page.evaluate(()=>({frames:window.__frames,left:window.__motes.point(0,0).x,listened:window.__motes.environment.elapsed})),
    });
    const start=await sample();await page.waitForTimeout(measure*1000);const end=await sample(),seconds=(end.at-start.at)/1000;
    return {percentOfCore:+(100*(end.cpu-start.cpu)/seconds).toFixed(1),fps:+((end.frames-start.frames)/seconds).toFixed(1),frameMovedCssPx:+(end.left-start.left).toFixed(2),listenedSeconds:+end.listened.toFixed(0)};
  } finally {await browser.close();}
}

const results={};
for(let round=0;round<Number(rounds);round++)for(const target of targets) {
  const [label,url]=target.split('='),result=await cpuOf(url);
  (results[label]??=[]).push(result);console.log(label,JSON.stringify(result));
}
for(const [label,runs] of Object.entries(results))console.log(label,'mean',(runs.reduce((sum,run)=>sum+run.percentOfCore,0)/runs.length).toFixed(1),'% of a core over',runs.length,'runs');
