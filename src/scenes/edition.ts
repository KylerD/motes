export const SCENE_IDS = ['rain', 'meadow', 'snow', 'coast'] as const;
export type SceneId = typeof SCENE_IDS[number];
export type Point = readonly [number, number];
interface Paintings { image: string; eveningImage: string }
export interface Scene extends Paintings {
  name: string; slug: string; title: string; subtitle: string; halloween?: Paintings; midwinter?: Paintings; anchor: number;
  color: string; water: readonly Point[]; weather: string;
}
export const SCENES: Record<SceneId, Scene> = {
  rain: { name: 'Neon rain', slug: 'neon-rain', title: 'Rain, above the city.', subtitle: 'The rest of the world can wait.', image: '/scenes/neon-rain', eveningImage: '/scenes/neon-rain-night', halloween: { image: '/scenes/neon-rain-halloween', eveningImage: '/scenes/neon-rain-halloween-evening' }, anchor: .43, color: '#071b38', weather: 'Rain on the rooftops',
    water: [[.16,.82],[.23,.745],[.41,.657],[.52,.625],[.66,.667],[.774,.706],[.717,.813],[.651,.944],[.45,.98],[.253,.915]] },
  meadow: { name: 'Golden hour', slug: 'golden-hour', title: 'Nowhere else to be.', subtitle: 'A little longer in the afternoon.', image: '/scenes/golden-hour', eveningImage: '/scenes/golden-hour-dusk', halloween: { image: '/scenes/golden-hour-halloween', eveningImage: '/scenes/golden-hour-halloween-evening' }, anchor: .60, color: '#173d3d', weather: 'A breeze through the meadow',
    water: [[.29,.81],[.40,.74],[.48,.71],[.51,.67],[.61,.65],[.77,.71],[.88,.73],[.84,.87],[.70,1],[.48,.98],[.39,.94]] },
  snow: { name: 'Last light station', slug: 'last-light-station', title: 'Let the snow fall.', subtitle: 'Somewhere warm, along the way.', image: '/scenes/last-light-station', eveningImage: '/scenes/last-light-station-night', halloween: { image: '/scenes/last-light-station-halloween', eveningImage: '/scenes/last-light-station-halloween-evening' }, midwinter: { image: '/scenes/last-light-station-midwinter', eveningImage: '/scenes/last-light-station-midwinter-evening' }, anchor: .43, color: '#151c37', weather: 'Snow in the mountains', water: [] },
  coast: { name: 'The last chapter', slug: 'the-last-chapter', title: 'One more chapter.', subtitle: 'An evening with nowhere to go.', image: '/scenes/the-last-chapter', eveningImage: '/scenes/the-last-chapter-night', halloween: { image: '/scenes/the-last-chapter-halloween', eveningImage: '/scenes/the-last-chapter-halloween-evening' }, anchor: .56, color: '#152d40', weather: 'Waves below the window',
    water: [[.39,.353],[.728,.343],[.683,.428],[.749,.454],[.772,.49],[.884,.544],[.87,.725],[.758,.83],[.73,.763],[.683,.71],[.625,.687],[.59,.636],[.541,.612],[.495,.566],[.469,.498],[.44,.44]] },
};
export function hash(value: string): number {
  let n = 2166136261;
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619);
  return n >>> 0;
}
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state += 0x6D2B79F5; let n = state; n = Math.imul(n ^ n >>> 15,n | 1); n ^= n + Math.imul(n ^ n >>> 7,n | 61); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
}
export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function validDay(day: string | null): day is string {
  if (!day || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === day;
}
export function isScene(value: string | null): value is SceneId { return SCENE_IDS.some(id => id === value); }
/** A chosen place has its own shareable page, so link previews can show it. */
export function placePath(scene: SceneId): string { return `/places/${SCENES[scene].slug}/`; }
export function sceneFromPath(path: string): SceneId | undefined {
  const slug = /^\/places\/([a-z-]+)\/?$/.exec(path)?.[1];
  return SCENE_IDS.find(id => SCENES[id].slug === slug);
}
export const SEASONS = ['halloween', 'midwinter'] as const;
export type Season = typeof SEASONS[number];
/** Halloween runs from 24 to 31 October and midwinter from 19 to 31 December: each from its first day to the end of its month, by the viewer's local date, every year. */
export const SEASON_STARTS: Record<Season,{month:number;day:number}> = { halloween: { month: 10, day: 24 }, midwinter: { month: 12, day: 19 } };
export function seasonOf(day: string): Season | undefined {
  if (!validDay(day)) return undefined;
  const month = Number(day.slice(5,7)), date = Number(day.slice(8));
  return SEASONS.find(season => month === SEASON_STARTS[season].month && date >= SEASON_STARTS[season].day);
}
const HALLOWEEN: Record<SceneId,{light:string;caption:string;subtitle:string}> = {
  rain: { light: 'Pumpkins on the rooftop', caption: 'Pumpkin light above the city', subtitle: 'A quiet Halloween above the rain.' },
  meadow: { light: 'Pumpkins by the water', caption: 'A harvest moon over the meadow', subtitle: 'A quiet Halloween in the long grass.' },
  snow: { light: 'Pumpkins on the platform', caption: 'A harvest moon over the peaks', subtitle: 'A quiet Halloween between trains.' },
  coast: { light: 'Pumpkins on the terrace', caption: 'A harvest moon over the bay', subtitle: 'A quiet Halloween by the sea.' },
};
export interface Edition { day: string; scene: SceneId; seed: number; intensity: number; wind: number; warmth: number; light: string; season?: Season; }
export function edition(day = localDay(), scene?: SceneId): Edition {
  const safeDay = validDay(day) ? day : localDay();
  const ordinal = Math.floor(Date.parse(`${safeDay}T12:00:00Z`)/86400000);
  const place = scene ?? SCENE_IDS[((ordinal % 4)+4)%4];
  const seed = hash(`motes-radio-1:${safeDay}:${place}`), rng = random(seed);
  const intensity = .45 + rng() * .65, wind = (rng()-.5)*.8, warmth = rng();
  const lights: Record<SceneId,string[]> = {
    rain: ['Blue hour, soft rain', 'A passing shower', 'City lights, late evening'],
    meadow: ['Sun through the branches', 'A slow golden afternoon', 'Warm light, wandering clouds'],
    snow: ['The quiet between trains', 'Snowfall at dusk', 'Warm windows, winter sky'],
    coast: ['A sea breeze at sunset', 'The tide coming in', 'Last light over the bay'],
  };
  // The light is drawn either way, so a season changes no other draw.
  const light = lights[place][Math.floor(rng()*3)], season = seasonOf(safeDay);
  const draws = { day: safeDay, scene: place, seed, intensity, wind, warmth };
  // A place is in season only when it has that season's paintings: midwinter is the station's alone.
  if (!season || !SCENES[place][season]) return { ...draws, light };
  return { ...draws, light: season === 'halloween' ? HALLOWEEN[place].light : light, season };
}
/** A season brings its own authored pair of paintings; a place without one keeps its usual pair. */
function paintings(edition: Pick<Edition,'scene'|'season'>): Paintings {
  const scene = SCENES[edition.scene];
  return (edition.season && scene[edition.season]) ?? scene;
}
export const arrivalImage = (edition: Pick<Edition,'scene'|'season'>) => paintings(edition).image;
export const eveningImage = (edition: Pick<Edition,'scene'|'season'>) => paintings(edition).eveningImage;
/** A Halloween edition keeps its place's own words for the first half-hour, then takes on the season's. */
export function seasonalWords(edition: Edition, seconds: number): { caption?: string; subtitle?: string } {
  if (edition.season !== 'halloween') return {};
  const words = HALLOWEEN[edition.scene], subtitle = edition.day.endsWith('-10-31') ? 'Happy Halloween.' : words.subtitle;
  return { ...(seconds >= 1800 ? { caption: words.caption } : {}), ...(seconds >= 2400 ? { subtitle } : {}) };
}
export function dayLabel(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return date.toLocaleDateString('en-GB',{day:'numeric',month:'long'});
}
