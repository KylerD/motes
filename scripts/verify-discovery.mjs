// Run after npm run build. Check the actual production routes, without relying on Vite's dev fallback.
import {preview} from 'vite';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';

const guides=[
  {path:'/listen/reading/',heading:'Lofi music for reading.',place:'the-last-chapter',ref:'reading-guide'},
  {path:'/listen/rainy-work/',heading:'Rainy lofi for working.',place:'neon-rain',ref:'rainy-work-guide'},
  {path:'/listen/winter-study/',heading:'Cosy winter study ambience.',place:'last-light-station',ref:'winter-study-guide'},
];
const server=await preview({preview:{host:'127.0.0.1',port:0},logLevel:'error'});
const base=server.resolvedUrls.local[0].replace(/\/$/,'');
const browser=await chromium.launch({args:['--mute-audio']}),errors=[],localLinks=new Set();
mkdirSync('captures-discovery',{recursive:true});
try {
  const noScript=await browser.newContext({javaScriptEnabled:false});
  const reader=await noScript.newPage();
  for(const guide of guides) {
    const response=await reader.goto(`${base}${guide.path}`);
    assert.equal(response.status(),200);
    assert.equal(await reader.locator('h1').textContent(),guide.heading);
    assert.equal(await reader.locator('link[rel="canonical"]').getAttribute('href'),`https://motes.sh${guide.path}`);
    const links=await reader.locator('a[href]').evaluateAll(anchors=>anchors.map(a=>a.getAttribute('href')));
    for(const link of links.filter(link=>link.startsWith('/')))localLinks.add(link.split('?')[0]);
    for(const link of links.filter(link=>link.startsWith('/places/')))
      assert.equal(new URL(link,base).searchParams.get('ref'),guide.ref,'Every place arrival keeps its source guide');
    assert.equal(await reader.locator('.listen-link').getAttribute('href'),`/places/${guide.place}/?ref=${guide.ref}`);
    await reader.locator('.listen-link').click();
    assert.equal(new URL(reader.url()).pathname,`/places/${guide.place}/`);
    assert.equal(await reader.locator('link[rel="canonical"]').getAttribute('href'),`https://motes.sh/places/${guide.place}/`);
    assert.equal(await reader.locator('#listen').textContent().then(text=>text.includes('Listen')),true);
  }
  // A 200 SPA fallback alone is insufficient: every link needs its own canonical built document.
  for(const path of localLinks) {
    const response=await reader.goto(`${base}${path}`);
    assert.equal(response.status(),200,path);
    assert.equal(await reader.locator('link[rel="canonical"]').getAttribute('href'),`https://motes.sh${path}`);
  }
  await noScript.close();

  for(const viewport of [{width:1280,height:900},{width:390,height:844},{width:320,height:568}]) {
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    const page=await context.newPage(),requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>requests.push(request.url()));
    for(const guide of guides) {
      requests.length=0;
      await page.goto(`${base}${guide.path}`);
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(image=>image.decode()));});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${guide.path}: no horizontal scroll at ${viewport.width}px`);
      assert.equal(requests.some(url=>url.includes('/audio/')||/\/assets\/main-/.test(url)),false,'Guides must not load the player or audio');
      const violations=(await new AxeBuilder({page}).analyze()).violations.filter(v=>v.impact==='serious'||v.impact==='critical');
      assert.deepEqual(violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],`${guide.path} at ${viewport.width}px`);
      await page.screenshot({path:`captures-discovery/${guide.ref}-${viewport.width}.png`,fullPage:true});
    }
    // Extra navigation must remain reachable even in a small, scrollable place panel.
    await page.goto(`${base}/?debug&day=2026-12-15&scene=rain`);
    await page.waitForFunction(()=>window.__motes?.ready);
    assert.equal(await page.evaluate(()=>window.__motes.radio.contextState),'uninitialized');
    await page.click('#scenes-toggle');
    for(const guide of guides) {
      const link=page.locator(`#scenes-panel a[href="${guide.path}"]`);
      await link.scrollIntoViewIfNeeded();
      await link.focus();
      assert.equal(await link.evaluate(element=>element===document.activeElement),true);
      assert.equal(await link.getAttribute('target'),'_blank');
      assert.equal(await link.getAttribute('rel'),'noopener');
      await link.press('Space');
      assert.equal(await page.evaluate(()=>window.__motes.radio.contextState),'uninitialized','Space on a link must not trigger the player shortcut');
      const [opened]=await Promise.all([page.waitForEvent('popup'),link.press('Enter')]);
      await opened.waitForLoadState();
      assert.equal(await opened.locator('h1').textContent(),guide.heading,'Enter opens the selected guide');
      await opened.close();
    }
    const panelViolations=(await new AxeBuilder({page}).analyze()).violations.filter(v=>v.impact==='serious'||v.impact==='critical');
    assert.deepEqual(panelViolations.map(v=>v.id),[],`Place panel at ${viewport.width}px`);
    await page.screenshot({path:`captures-discovery/place-panel-${viewport.width}.png`});
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#scenes-toggle').evaluate(element=>element===document.activeElement),true);
    await context.close();
  }
  const sitemap=readFileSync('dist/sitemap.xml','utf8');
  for(const guide of guides)assert.ok(sitemap.includes(`<loc>https://motes.sh${guide.path}</loc>`));
  assert.deepEqual(errors,[]);
  console.log('PASS: three production guides; no-JavaScript content and navigation; all local links; desktop, phone and narrow-phone layouts; no player downloads; axe; place-panel focus and opt-in audio.');
} finally {await browser.close();await server.close();}
