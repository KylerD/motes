import * as playwright from 'playwright';
import {mkdirSync} from 'node:fs';

// Frames of one place on one day at chosen listening minutes, to look at before a visual change ships:
//   node scripts/capture-frames.mjs <day> <scene> <directory> [minute ...]
// MOTES_URL names the site, the live one included. VIEWS=phone,laptop keeps the run to those views, and
// ENGINE=webkit uses the engine Safari is built on. Listen is never pressed and nothing is counted.
const base=process.env.MOTES_URL||'http://127.0.0.1:5175',[day,scene,directory,...minutes]=process.argv.slice(2);
const views={
  desktop:{viewport:{width:1440,height:900}},
  laptop:{viewport:{width:1536,height:730}},
  short:{viewport:{width:1366,height:650}},
  wide:{viewport:{width:1920,height:1080}},
  phone:{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true},
};
const wanted=process.env.VIEWS?.split(',')??Object.keys(views);
mkdirSync(directory,{recursive:true});
const browser=await playwright[process.env.ENGINE||'chromium'].launch(),errors=[];
try {
  for(const view of wanted) {
    const context=await browser.newContext(views[view]),page=await context.newPage();
    page.on('pageerror',error=>errors.push(`${view}: ${error.message}`));
    // The app honours Global Privacy Control; the blocked route holds even if that ever changes.
    await context.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
    await context.route('**/ingest/**',route=>route.abort());
    await page.goto(`${base}/?debug&day=${day}&scene=${scene}`);
    await page.waitForFunction(()=>window.__motes?.ready&&window.__motes.rendering.lightingReady);
    await page.evaluate(()=>document.fonts.ready);
    for(const minute of minutes.length?minutes:[0,20,40,55]) {
      await page.evaluate(seconds=>window.__motes.previewSession(seconds),Number(minute)*60);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await page.waitForTimeout(400);
      await page.screenshot({path:`${directory}/${scene}-${day}-${view}-${String(minute).padStart(2,'0')}.png`});
    }
    await context.close();
  }
} finally {await browser.close();}
console.log(JSON.stringify({day,scene,views:wanted,errors}));
if(errors.length)process.exit(1);
