import {describe,expect,it} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {SCENES,SCENE_IDS,arrivalImage,edition,placePath,sceneFromPath} from '../src/scenes/edition';
import {paintingUrl} from '../src/scenes/painting-source';
import {PAGES,SITE,madeMeta,pageMeta,sitemap,withMeta} from '../src/share/pages';

const index=readFileSync('index.html','utf8');
const tag=(html:string,attribute:string,name:string)=>new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(html)?.[1];
const guides=[
  {path:'/listen/reading/',scene:'coast',ref:'reading-guide'},
  {path:'/listen/rainy-work/',scene:'rain',ref:'rainy-work-guide'},
  {path:'/listen/winter-study/',scene:'snow',ref:'winter-study-guide'},
] as const;

interface Link { rel?:string; as?:string; type?:string; href?:string }
/** The pictures a page asks the browser for before the app loads, at that address on that date. */
function preloaded(html:string,search:string,today:string):Link[] {
  const links:Link[]=[],now=new Date(`${today}T12:00:00`);
  const page={createElement:()=>({setAttribute(){}}),head:{appendChild:(link:Link)=>links.push(link)}};
  for(const [,code] of html.matchAll(/<script>([^<]*)<\/script>/g))new Function('location','document','Date',code)({search},page,function(){return now;});
  return links.map(({rel,as,type,href})=>({rel,as,type,href}));
}
const DAYS=['2026-06-15','2026-10-23','2026-10-24','2026-10-31','2026-11-01','2026-12-18','2026-12-19','2026-12-31','2027-01-01'];
const visits=SCENE_IDS.flatMap(scene=>DAYS.map(day=>({scene,day})));

describe('place pages',()=>{
  it.each(SCENE_IDS)('%s has a stable shareable path',scene=>{
    expect(placePath(scene)).toBe(`/places/${SCENES[scene].slug}/`);
    expect(sceneFromPath(placePath(scene))).toBe(scene);
    expect(sceneFromPath(placePath(scene).slice(0,-1))).toBe(scene);
  });
  it('ignores paths that are not places',()=>{
    for(const path of ['/','/places/','/places/elsewhere/','/places/neon-rain/extra'])expect(sceneFromPath(path)).toBeUndefined();
  });
  it.each(SCENE_IDS)('%s carries its own link preview',scene=>{
    const meta=pageMeta(scene),html=withMeta(index,meta);
    expect(html).toContain(`<title>${meta.title}</title>`);
    expect(tag(html,'name','description')).toBe(meta.description);
    expect(tag(html,'property','og:title')).toBe(meta.title);
    expect(tag(html,'property','og:url')).toBe(`${SITE}${placePath(scene)}`);
    expect(tag(html,'property','og:image')).toBe(`${SITE}/scenes/og/${SCENES[scene].slug}.jpg`);
    expect(tag(html,'name','twitter:card')).toBe('summary_large_image');
    expect(tag(html,'name','twitter:image:alt')).toBe(meta.imageAlt);
    expect(html).toContain(`<link rel="canonical" href="${SITE}${placePath(scene)}" />`);
    expect(existsSync(`public/scenes/og/${SCENES[scene].slug}.jpg`)).toBe(true);
  });
  it.each(visits)('$scene asks first for the painting it shows on $day',({scene,day})=>{
    const painting=paintingUrl(arrivalImage(edition(day,scene)),'avif');
    expect(preloaded(withMeta(index,pageMeta(scene)),'',day)).toEqual([{rel:'preload',as:'image',type:'image/avif',href:painting}]);
  });
  it.each(visits)('$scene asks first for the painting of $day when the address names that day',({scene,day})=>{
    const painting=paintingUrl(arrivalImage(edition(day,scene)),'avif');
    for(const search of [`?day=${day}&ref=share`,`?ref=share&day=${day}`])
      expect(preloaded(withMeta(index,pageMeta(scene)),search,'2026-10-28').map(link=>link.href)).toEqual([painting]);
  });
  it.each(SCENE_IDS)('%s asks for its painting ahead of any stylesheet, which would hold the asking back',scene=>{
    expect(withMeta(index,pageMeta(scene))).toMatch(/<link rel="canonical" href="[^"]*" \/>\n {2}<script>/);
  });
  it.each(SCENE_IDS)('%s says its own words before any script runs',scene=>{
    const html=withMeta(index,pageMeta(scene));
    expect(html).toContain(`<h2 id="scene-title">${SCENES[scene].title}</h2>`);
    expect(html).toContain(`<p id="scene-subtitle">${SCENES[scene].subtitle}</p>`);
  });
  it('keeps the home page as today’s edition',()=>{
    const meta=pageMeta(),html=withMeta(index,meta);
    expect(tag(html,'property','og:url')).toBe(`${SITE}/`);
    expect(preloaded(html,'','2026-10-28')).toEqual([]);
    expect(withMeta(index,meta)).toBe(index);
  });
  it('gives the made page its own preview, kept in step with pages.ts',()=>{
    const made=readFileSync('made/index.html','utf8'),html=withMeta(made,madeMeta);
    expect(html).toBe(made);
    expect(html).toContain(`<title>${madeMeta.title}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${SITE}/made/" />`);
    expect(tag(html,'property','og:url')).toBe(`${SITE}/made/`);
    expect(tag(html,'property','og:image')).toBe(`${SITE}/scenes/og/made.jpg`);
    expect(tag(html,'name','twitter:card')).toBe('summary_large_image');
    expect(preloaded(html,'','2026-10-28')).toEqual([]);
    expect(tag(html,'name','twitter:image:alt')).toBe(madeMeta.imageAlt);
    expect(existsSync('public/scenes/og/made.jpg')).toBe(true);
  });
});

describe('search',()=>{
  it.each(guides)('$path is a static entry point with a matching place and preview',guide=>{
    const html=readFileSync(`.${guide.path}index.html`,'utf8');
    const meta=PAGES.find(page=>page.path===guide.path);
    expect(meta).toBeDefined();
    expect(withMeta(html,meta!)).toBe(html);
    expect(html).toContain(`href="${placePath(guide.scene)}?ref=${guide.ref}"`);
    for(const scene of SCENE_IDS)expect(html).toContain(`href="${placePath(scene)}?ref=${guide.ref}"`);
    expect(html).toMatch(/<h1>[^<]+<\/h1>/);
    expect(html).not.toContain('/src/main.ts');
    expect(existsSync(`public${meta!.image}`)).toBe(true);
    for(const other of guides.filter(other=>other.path!==guide.path))expect(html).toContain(`href="${other.path}"`);
  });
  it('links the guides from existing pages without requiring script',()=>{
    for(const html of [index,readFileSync('made/index.html','utf8')])
      for(const guide of guides)expect(html).toContain(`href="${guide.path}"`);
  });
  it('lists every page in the sitemap at its canonical address',()=>{
    const locs=[...sitemap().matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
    expect(locs).toEqual([`${SITE}/`,...SCENE_IDS.map(scene=>`${SITE}${placePath(scene)}`),`${SITE}/made/`,...guides.map(guide=>`${SITE}${guide.path}`)]);
    expect(new Set(locs).size).toBe(locs.length);
    expect(PAGES.map(page=>`${SITE}${page.path}`)).toEqual(locs);
  });
  it('points crawlers at the sitemap',()=>{
    expect(readFileSync('public/robots.txt','utf8')).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
  it('names the site for search results on the home page',()=>{
    const json=/<script type="application\/ld\+json">([^<]+)<\/script>/.exec(index)?.[1];
    expect(JSON.parse(json??'{}')).toMatchObject({'@type':'WebSite',name:'Motes',url:`${SITE}/`});
  });
});
