import {afterEach,describe,expect,it,vi} from 'vitest';
import {loadPreferences,parsePreferences,savePreferences} from '../src/preferences';

const defaults=parsePreferences(null);
afterEach(()=>vi.unstubAllGlobals());

describe('listening preferences',()=>{
  it('starts with lofi, drums and speakers',()=>{
    expect(defaults).toMatchObject({mode:'beats',style:'lofi',space:'speakers'});
  });
  it('restores every choice it saved',()=>{
    const chosen={volume:.25,ambience:0,mode:'ambient',style:'synthwave',space:'headphones'} as const;
    expect(parsePreferences(JSON.stringify(chosen))).toEqual(chosen);
  });
  it('replaces only what it cannot use',()=>{
    expect(parsePreferences('{"volume":"loud","mode":"waltz","style":"synthwave","ambience":0.1}')).toEqual({...defaults,style:'synthwave',ambience:.1});
  });
  it('keeps levels between silent and full',()=>{
    expect(parsePreferences('{"volume":7,"ambience":-1}')).toMatchObject({volume:1,ambience:0});
  });
  it('starts again from anything unreadable',()=>{
    for(const stored of ['','{','null','7','"beats"','[]'])expect(parsePreferences(stored)).toEqual(defaults);
  });
  it('listens on without browser storage',()=>{
    const refuse=()=>{throw new DOMException('Denied','SecurityError');};
    vi.stubGlobal('localStorage',{getItem:refuse,setItem:refuse});
    expect(loadPreferences()).toEqual(defaults);
    expect(()=>savePreferences(defaults)).not.toThrow();
  });
});
