import {SCENES,SCENE_IDS,SEASONS,SEASON_STARTS,placePath,type SceneId} from '../scenes/edition';
import {paintingUrl} from '../scenes/painting-source';

/** Link previews are read by crawlers that never run the page, so every place is
 * built as its own static page carrying its own title, description, card and caption. */
export const SITE='https://motes.sh';

type SeasonalPainting=readonly [month:number,firstDay:number,painting:string];
export interface PageMeta {
  title:string; description:string; path:string; image:string; imageAlt:string;
  /** The painting a place arrives to, and the one each of its seasons brings instead. */
  painting?:{ordinary:string;seasonal:readonly SeasonalPainting[]};
  caption?:{title:string;subtitle:string};
}

const descriptions:Record<SceneId,string>={
  rain:'A rooftop tea shelter above a rainy neon city. Stay an hour and it turns to evening, with warm lofi composed live in your browser.',
  meadow:'A stone sanctuary in a golden meadow. Stay an hour and the sun gives way to lanterns and fireflies, with warm lofi composed live in your browser.',
  snow:'A snowy mountain station with a warm café window. Stay an hour and the last light leaves the peaks, with warm lofi composed live in your browser.',
  coast:'A reading nook above the bay at sunset. Stay an hour and the harbour turns silver-blue, with warm lofi composed live in your browser.',
};

export function pageMeta(scene?:SceneId):PageMeta {
  if(!scene)return {
    title:'Motes — warm lofi and living scenes',
    description:'Beautiful living scenes and warm, jazzy lofi composed live in your browser, with a new atmosphere every day. A place to leave the world on quiet.',
    path:'/',image:'/scenes/og/neon-rain.jpg',imageAlt:'A rainy neon rooftop shelter turning from blue hour to evening.',
  };
  const place=SCENES[scene];
  const seasonal=SEASONS.flatMap((season):SeasonalPainting[]=>{
    const paintings=place[season],{month,day}=SEASON_STARTS[season];
    return paintings?[[month,day,paintingUrl(paintings.image,'avif')]]:[];
  });
  return {
    title:`${place.name} · Motes`,description:descriptions[scene],path:placePath(scene),
    image:`/scenes/og/${place.slug}.jpg`,imageAlt:`${place.name}, from arrival to evening.`,
    painting:{ordinary:paintingUrl(place.image,'avif'),seasonal},caption:{title:place.title,subtitle:place.subtitle},
  };
}

/** The plain account of what made Motes: the music, the paintings, the code, privacy and licences. */
export const madeMeta:PageMeta={
  title:'How Motes is made',
  description:'How the music, the paintings and the living light of Motes are made, what is measured, and the licences.',
  path:'/made/',image:'/scenes/og/made.jpg',
  imageAlt:'The four Motes places side by side: a rainy rooftop, a golden meadow, a snowy station and a bay at sunset.',
};

const escape=(value:string)=>value.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const setMeta=(html:string,attribute:'name'|'property',key:string,value:string)=>
  html.replace(new RegExp(`(<meta ${attribute}="${key}" content=")[^"]*(")`),`$1${escape(value)}$2`);

/** A place page asks for its painting before the app loads. On a season's days that is the season's
 * painting, and only the visitor's own date, or the day in the address, can tell, so the page chooses
 * inline. A wrong choice costs one wasted download; tests/pages.test.ts holds it to the app's own. */
function paintingPreload({ordinary,seasonal}:NonNullable<PageMeta['painting']>):string {
  return '<script>(function(){'
    +'var named=/[?&]day=\\d{4}-(\\d\\d)-(\\d\\d)(?:&|$)/.exec(location.search),now=new Date,'
    +`month=named?+named[1]:now.getMonth()+1,date=named?+named[2]:now.getDate(),painting=${JSON.stringify(ordinary)};`
    +`${JSON.stringify(seasonal)}.forEach(function(season){if(month===season[0]&&date>=season[1])painting=season[2]});`
    +"var link=document.createElement('link');link.rel='preload';link.as='image';link.type='image/avif';"
    +"link.setAttribute('fetchpriority','high');link.href=painting;document.head.appendChild(link)"
    +'})()</script>';
}

/** Rewrites index.html's preview tags (and a place's caption) for one page. */
export function withMeta(html:string,meta:PageMeta):string {
  let out=html.replace(/<title>[^<]*<\/title>/,`<title>${escape(meta.title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/,`$1${SITE}${meta.path}$2`);
  for(const [attribute,key,value] of [
    ['name','description',meta.description],['property','og:title',meta.title],['property','og:description',meta.description],
    ['property','og:url',`${SITE}${meta.path}`],['property','og:image',`${SITE}${meta.image}`],['property','og:image:alt',meta.imageAlt],
    ['name','twitter:title',meta.title],['name','twitter:description',meta.description],['name','twitter:image',`${SITE}${meta.image}`],
    ['name','twitter:image:alt',meta.imageAlt],
  ] as const)out=setMeta(out,attribute,key,value);
  // A place page knows its painting and its words before the app's script runs. The asking sits
  // ahead of every stylesheet, because an inline script waits for the stylesheets before it.
  const {painting}=meta;
  if(painting)out=out.replace(/<link rel="canonical"[^>]*>/,canonical=>`${canonical}\n  ${paintingPreload(painting)}`);
  if(meta.caption)out=out.replace(/(<h2 id="scene-title">)[^<]*(<\/h2>)/,`$1${escape(meta.caption.title)}$2`)
    .replace(/(<p id="scene-subtitle">)[^<]*(<\/p>)/,`$1${escape(meta.caption.subtitle)}$2`);
  return out;
}

/** Every page a search engine should know: home, the four places and How Motes is made. */
export const PAGES:readonly PageMeta[]=[pageMeta(),...SCENE_IDS.map(scene=>pageMeta(scene)),madeMeta];

export function sitemap():string {
  const urls=PAGES.map(page=>`  <url><loc>${SITE}${page.path}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
