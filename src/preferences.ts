import {DEFAULT_MIX,type ListeningSpace} from './music/audio';
import type {MusicMode,MusicStyle} from './music/composer';

const STORAGE_KEY='motes-listening';

export interface Preferences {volume:number;ambience:number;mode:MusicMode;style:MusicStyle;space:ListeningSpace}

// Browsers can't tell whether headphones are plugged in, so scene sounds start out placed for speakers.
const DEFAULTS:Readonly<Preferences>={volume:DEFAULT_MIX.music,ambience:DEFAULT_MIX.ambience,mode:'beats',style:'lofi',space:'speakers'};

const level=(value:unknown,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(1,value)):fallback;
const choice=<T extends string>(value:unknown,choices:readonly T[],fallback:T):T=>choices.find(option=>option===value)??fallback;

/** Reads each stored preference on its own, so one that is missing or unreadable falls back alone. */
export function parsePreferences(stored:string|null):Preferences {
  let saved:Partial<Record<keyof Preferences,unknown>>|null=null;
  try{saved=JSON.parse(stored??'null');}catch{/* Unreadable preferences start again. */}
  return {
    volume:level(saved?.volume,DEFAULTS.volume),
    ambience:level(saved?.ambience,DEFAULTS.ambience),
    mode:choice(saved?.mode,['beats','ambient'],DEFAULTS.mode),
    style:choice(saved?.style,['lofi','synthwave'],DEFAULTS.style),
    space:choice(saved?.space,['speakers','headphones'],DEFAULTS.space),
  };
}

export function loadPreferences():Preferences {
  try{return parsePreferences(localStorage.getItem(STORAGE_KEY));}
  catch{return {...DEFAULTS};} // Listening still works when browser storage is unavailable.
}

export function savePreferences(preferences:Preferences):void {
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(preferences));}catch{/* Private browsing may disable persistence. */}
}
