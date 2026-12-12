import {describe,it,expect} from 'vitest';
import {edition,seasonOf,seasonalWords,arrivalImage,eveningImage,SCENES} from '../src/scenes/edition';
import {createSession} from '../src/session/session';

describe('midwinter at the station',()=>{
  it.each(['2026-12-19','2026-12-25','2026-12-31','2031-12-19'])('includes %s',day=>{
    expect(seasonOf(day)).toBe('midwinter');
  });
  it.each(['2026-12-18','2027-01-01','2026-11-19','2026-12-32'])('leaves %s out',day=>{
    expect(seasonOf(day)).toBeUndefined();
  });
  it.each(['2026-12-19','2026-12-23','2026-12-27','2026-12-31'])('is the day\'s place on %s',day=>{
    expect(edition(day)).toMatchObject({scene:'snow',season:'midwinter'});
  });
  it('paints the station with its midwinter pair',()=>{
    const midwinter=edition('2026-12-24','snow');
    expect(arrivalImage(midwinter)).toBe('/scenes/last-light-station-midwinter');
    expect(eveningImage(midwinter)).toBe('/scenes/last-light-station-midwinter-evening');
  });
  it('returns the station to its usual pair in the new year',()=>{
    const ordinary=edition('2027-01-01','snow');
    expect(arrivalImage(ordinary)).toBe(SCENES.snow.image);
    expect(eveningImage(ordinary)).toBe(SCENES.snow.eveningImage);
  });
  it.each(['rain','meadow','coast'] as const)('leaves %s out of the season',scene=>{
    const ordinary=edition('2026-12-24',scene);
    expect(ordinary).not.toHaveProperty('season');
    expect(arrivalImage(ordinary)).toBe(SCENES[scene].image);
    expect(eveningImage(ordinary)).toBe(SCENES[scene].eveningImage);
  });
  it('changes nothing about the day but its paintings',()=>{
    const midwinter=edition('2026-12-24','snow');
    // The station's 24 December 2026 as main drew it before the season existed.
    expect(midwinter).toEqual({day:'2026-12-24',scene:'snow',seed:568709969,intensity:0.652747570653446,wind:0.20218811985105278,
      warmth:0.5869890649337322,light:'The quiet between trains',season:'midwinter'});
    expect(seasonalWords(midwinter,3000)).toEqual({});
  });
  it.each(['lofi','synthwave'] as const)('keeps the station\'s ordinary %s hour',style=>{
    const {seed}=edition('2026-12-24','snow');
    expect(createSession(seed,'snow',style,'midwinter')).toEqual(createSession(seed,'snow',style));
  });
});
