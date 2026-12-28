import {WEEK_KEY,measuring,track} from './analytics';
import {addListening,crossed,expired,parseWeek,weekOf,weeksSinceFirst,type WeekRecord} from './listening';

export interface Hearing {audible:boolean;place:string;style:string}

function storedWeek():WeekRecord|undefined {
  if(!measuring())return undefined;
  try {
    const week=parseWeek(localStorage.getItem(WEEK_KEY));
    if(!week||!expired(week,weekOf(new Date())))return week;
    // A record past its thirteen months is deleted, not extended.
    localStorage.removeItem(WEEK_KEY);
  } catch{/* Storage may be unavailable. */}
  return undefined;
}

/** Weekly engaged listening (GOAL.md): only this week's audible minutes and the first week are kept. */
export class ListeningMeter {
  private week=storedWeek();
  private visitMinutes=0;
  private countedSeconds=0;

  /** Whether this browser had listened before, as far as its record goes. */
  get returning():boolean {return this.week!==undefined;}

  /** Counts what has been heard since the last call, from the radio's running total. */
  update(listenedSeconds:number,{audible,place,style}:Hearing):void {
    // Counting switched off in another tab forgets this tab's record too.
    if(!measuring()){this.week=undefined;return;}
    const minutes=(listenedSeconds-this.countedSeconds)/60;this.countedSeconds=listenedSeconds;
    if(minutes<=0||!audible)return;
    const before=this.visitMinutes;this.visitMinutes+=minutes;
    const {record,engaged}=addListening(this.week,weekOf(new Date()),minutes),weeks=weeksSinceFirst(record);
    for(const mark of crossed(before,this.visitMinutes))track('listened',{minutes:mark,place,style,weeks_since_first:weeks});
    if(engaged)track('engaged_week',{weeks_since_first:weeks});
    // Write roughly once a minute; a lost fraction of a minute doesn't change who counts.
    if(engaged||Math.floor(record.minutes)!==Math.floor(this.week?.minutes??-1))
      try{localStorage.setItem(WEEK_KEY,JSON.stringify(record));}catch{/* Private browsing may disable persistence. */}
    this.week=record;
  }
}
