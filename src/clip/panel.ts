import {$,setAttribute,setText} from '../dom';
import {track} from '../measure/analytics';
import type {MusicMode,MusicStyle} from '../music/composer';
import type {Edition} from '../scenes/edition';
import {shareMessage} from '../share/link';
import {canMakeClips} from './support';

/** What a clip would show and play if it were made now. */
export interface ClipSubject {edition:Edition;style:MusicStyle;mode:MusicMode}
type PanelState='idle'|'working'|'ready'|'failed';

const sharesClip=(file:File)=>matchMedia('(pointer: coarse)').matches&&!!navigator.canShare?.({files:[file]});

/** The share panel's clip: made on request, then shared or saved by a second tap.
 * The renderer and encoder (export.ts) load only when someone makes one. */
export class ClipPanel {
  private job?:AbortController;
  private ready?:File;
  private support?:Promise<boolean>;
  private sharing=false;

  constructor(private readonly subject:()=>ClipSubject) {
    $('make-clip').addEventListener('click',()=>void this.start());
    $('clip-deliver').addEventListener('click',()=>void this.deliver());
  }

  get state():'idle'|'working'|'ready' {return this.job?'working':this.ready?'ready':'idle';}

  /** Closing the panel, or anything that closes it, abandons the clip. */
  cancel():void {this.job?.abort();this.job=undefined;this.ready=undefined;this.show('idle');}

  async checkSupport():Promise<void> {
    this.support??=canMakeClips();const supported=await this.support;
    $<HTMLButtonElement>('make-clip').disabled=!supported;$('clip-unsupported').hidden=supported;
  }

  private show(state:PanelState,message='') {
    $('clip-progress').hidden=state!=='working';$('make-clip').hidden=state==='ready';$('clip-deliver').hidden=state!=='ready';
    // Working keeps the action focusable, so focus never drops to the page, where Space would pause the music.
    // `disabled` is left to checkSupport, for browsers that can't encode video.
    setAttribute($('make-clip'),'aria-disabled',String(state==='working'));
    setText('clip-make-label',state==='failed'?'Try again':'Make a 15-second clip');setText('clip-status',message);setText('clip-percent','');
    // Failure hands focus to Try again, unless the listener has moved on outside the panel.
    const focused=document.activeElement;
    if(state==='failed'&&(!focused||focused===document.body||$('share-panel').contains(focused)))$('make-clip').focus();
  }

  private async start() {
    if(this.job)return;
    const job=new AbortController(),{edition,style,mode}=this.subject();this.job=job;this.ready=undefined;
    this.show('working','Preparing the painting…');$<HTMLProgressElement>('clip-bar').value=0;
    try {
      // A tab left open across a deploy can't fetch the old build's clip code. Reloading brings the new one, but stops the music, so it's the listener's choice.
      const clip=await import('./export').catch(()=>undefined);
      if(job.signal.aborted)return;
      if(!clip){this.show('failed','Motes has been updated. Reload the page to make a clip.');return;}
      const file=await clip.makeClip(edition,style,mode,{signal:job.signal,onProgress:(stage,fraction)=>{
        if(job.signal.aborted)return;
        const overall=stage==='frames'?.1+.9*fraction:stage==='music'?.05:0;
        $<HTMLProgressElement>('clip-bar').value=Math.round(overall*100);
        // The live region announces each stage once; the percentage is for the eye, and the progress bar carries it for assistive tech.
        setText('clip-status',stage==='frames'?'Painting the evening…':stage==='music'?'Recording the music…':'Preparing the painting…');
        setText('clip-percent',stage==='frames'?`${Math.round(overall*100)}%`:'');
      }});
      if(job.signal.aborted)return;
      this.ready=file;this.show('ready','Your clip is ready.');
      setText('clip-deliver-label',sharesClip(file)?'Share clip':'Save clip');$('clip-deliver').focus();
    } catch(error) {
      if(job.signal.aborted)return;
      this.show('failed',error instanceof Error&&error.name==='ClipPaintingError'?'The painting couldn’t load for the clip. Check your connection and try again.':'The clip couldn’t be made this time.');
    } finally {if(this.job===job)this.job=undefined;}
  }

  /** A second tap: share sheets need a fresh gesture, which a long export outlives. */
  private async deliver() {
    const file=this.ready;if(!file||this.sharing)return;
    const done=(method:'sheet'|'download',message:string)=>{
      const {edition,style}=this.subject();
      track('clip',{method,place:edition.scene,style});setText('clip-status',message);
    };
    if(sharesClip(file)) {
      // A second tap while the sheet is open would throw InvalidStateError and fall through to a download.
      this.sharing=true;
      try{await navigator.share({files:[file],...shareMessage(this.subject().edition.scene)});done('sheet','Shared. Thank you for passing it on.');return;}
      catch(error){if(error instanceof DOMException&&error.name==='AbortError')return;}
      finally{this.sharing=false;}
    }
    const url=URL.createObjectURL(file),link=document.createElement('a');
    link.href=url;link.download=file.name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    done('download','Saved to your downloads.');
  }
}
