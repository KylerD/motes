import { SCENES, arrivalImage, eveningImage, type Edition, type Point, type SceneId } from './edition';
import type {SessionState} from '../session/session';
import {drawSessionEffects} from './session-effects';
import {coverLayout,coverShown} from './cover';
import {frameAnchor} from './framing';
import {meadowLightAt} from './meadow-light';
import {SceneLight,sceneLightAt} from './scene-light';
import {loadPainting,tierDevice,wantsFullTier} from './painting-source';

const TAU = Math.PI*2;
const noise = (n: number) => { const f = Math.sin(n*127.1+311.7)*43758.5453; return f-Math.floor(f); };
interface Ripple { u:number; v:number; born:number; }

/** A place unfolding in time. No organism model or simulated music controls the painting. */
export class SceneRenderer {
  private ctx: CanvasRenderingContext2D;
  /** One arrival painting per place: the current edition's, which a season may change. */
  private images = new Map<SceneId,{source:string;image:HTMLImageElement}>();
  private failures = new Set<string>();
  private glows = new Map<string,HTMLCanvasElement>();
  private previous: HTMLCanvasElement | null = null;
  private changedAt = 0;
  private width = 1; private height = 1; private ratio = 1;
  private iw = 1; private ih = 1; private ox = 0; private oy = 0;
  private ripples: Ripple[] = [];
  private environment?:SessionState;
  /** One evening painting per place: the current edition's, which a season may change. */
  private evenings=new Map<SceneId,{source:string;image:HTMLImageElement}>();
  private eveningFailures=new Set<string>();
  private sceneLight?:SceneLight;
  /** The active place's full tier, once its screen asks for one. No other place keeps one. */
  private full?:{key:string;images:HTMLImageElement[];ready:boolean};
  private fullFailed=new Set<string>();
  /** The width of the painting last drawn, so a change of tier can be crossfaded. */
  private shownWidth=0;
  private observer?:ResizeObserver;
  /** What a still picture last showed; an unchanged still picture is not redrawn. */
  private drawn?:string;
  private painted=false;
  motion = true;
  /** Off for a reduced-motion preference: a narrow view then rests at the start of its frame's journey (framing.ts). */
  travels = true;
  /** A clip renders at a fixed size instead of measuring the page. */
  private size?:{width:number;height:number;ratio:number};
  private pan?:number;
  /** Called when a painting arrives or fails, so a still picture can repaint promptly. */
  onChange?:()=>void;
  constructor(private canvas: HTMLCanvasElement, public edition: Edition, options:{size?:{width:number;height:number;ratio:number}}={}) {
    const ctx = canvas.getContext('2d',{alpha:false});
    if (!ctx) throw new Error('This browser could not open the scene. Try reloading the page.');
    this.ctx = ctx; this.size = options.size; this.load(edition.scene); this.resize();
    // The canvas box can change without any window resize event: phones re-resolve
    // dynamic viewport units after the first layout, fullscreen changes the host,
    // fonts and panels reflow. Follow the element itself, not the window.
    if(!this.size&&typeof ResizeObserver!=='undefined') {
      // Resizing clears the bitmap, so ask for a frame now rather than at a still picture's next check.
      this.observer=new ResizeObserver(()=>{this.resize();this.onChange?.();});
      this.observer.observe(canvas);
    }
  }
  /** Dimensions arrive before the pixels, so a painting is ready only once it has fully loaded. */
  /** The current edition's arrival painting, once it is the one in the cache. */
  private get arrival() { const cached=this.images.get(this.edition.scene); return cached?.source===arrivalImage(this.edition)?cached.image:undefined; }
  private get evening() { const cached=this.evenings.get(this.edition.scene); return cached?.source===eveningImage(this.edition)?cached.image:undefined; }
  private get pair() { return `${arrivalImage(this.edition)}|${eveningImage(this.edition)}`; }
  get ready() { const image=this.arrival; return !!image?.complete&&!!image.naturalWidth; }
  get lightingFailed() {return this.eveningFailures.has(eveningImage(this.edition));}
  get failed() { return this.failures.has(arrivalImage(this.edition))||this.lightingFailed; }
  /** Crossfades and ripples deserve smoother frames than the steady scene. */
  get smooth() { return !!this.previous||this.ripples.length>0; }
  get diagnostics() { return { images:this.images.size,eveningImages:this.evenings.size,composites:this.sceneLight?1:0, glows:this.glows.size, ripples:this.ripples.length,session:this.environment,lightingReady:!!this.sceneLight,lightingFailed:this.lightingFailed,bitmap:[this.canvas.width,this.canvas.height],box:[this.width,this.height],ratio:this.ratio,tier:this.full?.ready?'full':'base',fullImages:this.full?.images.length??0,paintingWidth:this.shownWidth }; }
  /** Keeps the frame on screen, at screen size, to crossfade from. */
  private hold():void {
    this.previous = document.createElement('canvas');
    this.previous.width = this.canvas.width; this.previous.height = this.canvas.height;
    this.previous.getContext('2d')!.drawImage(this.canvas,0,0);
    this.changedAt = 0;
  }
  setEdition(next: Edition): void {
    if(this.ready && this.motion) this.hold();
    this.sceneLight?.dispose();this.sceneLight=undefined;this.releaseFull();this.shownWidth=0;
    this.changedAt = 0; this.edition = next; this.ripples = []; this.environment=undefined;this.drawn=undefined;this.load(next.scene); this.layout(); this.considerFull();
  }
  retry(): void {
    if(this.lightingFailed){this.evenings.delete(this.edition.scene);this.eveningFailures.delete(eveningImage(this.edition));this.loadEvening(this.edition.scene);}
    if(!this.ready){this.images.delete(this.edition.scene);this.failures.delete(arrivalImage(this.edition));this.load(this.edition.scene);}
    this.drawn=undefined;
  }
  private changed():void {this.drawn=undefined;this.onChange?.();}
  private prepareLight():void {
    const arrival=this.arrival,evening=this.evening;
    if(!this.sceneLight&&arrival?.naturalWidth&&evening?.naturalWidth) {
      this.sceneLight=new SceneLight(this.edition.scene,arrival,evening);
      if(this.full?.ready&&this.full.key===this.pair)this.sceneLight.upgrade(this.full.images[0],this.full.images[1]);
    }
    this.considerFull();
  }
  /** A big screen gets the full tier once base is on screen. The arrival and evening load and
   * decode together, and the compositor takes them at its next update. Clips stay on base. */
  private considerFull():void {
    const key=this.pair;
    if(this.size||this.full?.key===key||this.fullFailed.has(key)||!this.ready||!this.evening?.naturalWidth)return;
    if(!wantsFullTier(this.iw*this.ratio,tierDevice()))return;
    this.releaseFull();
    const names=[arrivalImage(this.edition),eveningImage(this.edition)];
    const entry={key,images:names.map(()=>new Image()),ready:false};let waiting=names.length;
    // Base is enough, so a full tier that fails is dropped without a word.
    const fail=()=>{if(this.full!==entry)return;this.fullFailed.add(key);this.releaseFull();};
    this.full=entry;
    entry.images.forEach((image,i)=>{
      image.decoding='async';
      // A full tier that arrives after the place has changed finds itself released, and is dropped.
      image.onload=()=>{image.decode().then(()=>{
        if(this.full!==entry||--waiting)return;
        entry.ready=true;this.sceneLight?.upgrade(entry.images[0],entry.images[1]);this.changed();
      },fail);};
      loadPainting(image,names[i],fail,'full');
    });
  }
  private releaseFull():void {
    this.full?.images.forEach(image=>{image.onload=null;image.onerror=null;});this.full=undefined;
  }
  /** Loads the current edition's evening for its place, replacing another state's painting rather than adding one. */
  private loadEvening(id:SceneId):void {
    const source=eveningImage(this.edition),cached=this.evenings.get(id);
    if(cached?.source===source)return;
    if(cached){cached.image.onload=null;cached.image.onerror=null;}
    const image=new Image();image.decoding='async';
    image.onload=()=>{this.prepareLight();this.changed();};
    this.evenings.set(id,{source,image});
    loadPainting(image,source,()=>{this.eveningFailures.add(source);this.changed();});
  }
  private load(id: SceneId): void {
    // The evening painting waits for the arrival painting, so a slow connection
    // spends its bandwidth on the picture that appears first.
    const source=arrivalImage(this.edition),cached=this.images.get(id);
    if (cached?.source===source) {if(cached.image.complete&&cached.image.naturalWidth)this.loadEvening(id);this.prepareLight();return;}
    // Another state's painting for this place is replaced, not kept beside it.
    if(cached){cached.image.onload=null;cached.image.onerror=null;}
    const image = new Image(); image.decoding = 'async';
    image.onload = () => { if(source===arrivalImage(this.edition)){this.layout();this.loadEvening(id);}this.prepareLight();this.changed(); };
    this.images.set(id,{source,image});
    loadPainting(image,source,()=>{this.failures.add(source);this.changed();});
  }
  /** Size the bitmap to the canvas's current CSS box. A no-op while nothing changed, so
   * observers and per-frame checks never clear a frame or interrupt a crossfade. */
  resize(): void {
    // Every caller wants the next still picture redrawn, including after a lost context.
    this.drawn=undefined;
    const box = this.size ?? this.canvas.getBoundingClientRect(), width = Math.max(1,box.width), height = Math.max(1,box.height);
    // The canvas may sit in the small window, on another display.
    const ratio = this.size?.ratio ?? Math.min((this.canvas.ownerDocument.defaultView??window).devicePixelRatio || 1,2,2560/width);
    const bitmapWidth = Math.round(width*ratio), bitmapHeight = Math.round(height*ratio);
    const sameBitmap = bitmapWidth===this.canvas.width && bitmapHeight===this.canvas.height;
    if(sameBitmap && width===this.width && height===this.height && ratio===this.ratio) return;
    this.width = width; this.height = height; this.ratio = ratio;
    // Assigning canvas.width clears the bitmap even when unchanged, so only a real change touches it.
    if(!sameBitmap) { this.canvas.width = bitmapWidth; this.canvas.height = bitmapHeight; this.previous = null; }
    this.layout();this.considerFull();
  }
  /** The bitmap must never be shown through a box of another shape; a stale size squashes the painting. A clip's detached canvas has no box. */
  private fits(): boolean {
    return !!this.size || Math.abs(this.canvas.clientWidth-this.width)<=1 && Math.abs(this.canvas.clientHeight-this.height)<=1;
  }
  private layout(): void {
    const image = this.arrival, aspect = image?.naturalWidth ? image.naturalWidth/image.naturalHeight : 16/9;
    const anchor = this.pan ?? frameAnchor(this.edition.scene,coverShown(this.width,this.height,aspect),this.environment?.elapsed??0,this.environment?.planned??[],this.travels);
    ({iw:this.iw,ih:this.ih,ox:this.ox,oy:this.oy}=coverLayout(this.width,this.height,aspect,anchor));
  }
  point(u:number,v:number) { return { x:this.ox+u*this.iw, y:this.oy+v*this.ih }; }
  /** Moves a cover crop across the painting (0 left edge, 1 right edge); undefined restores the place's own framing. */
  setPan(value?:number):void { this.pan=value; this.layout(); }
  private waterPath(): void {
    const ctx = this.ctx; ctx.beginPath();
    SCENES[this.edition.scene].water.forEach(([u,v],i)=>{ const p=this.point(u,v); if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y); });
    ctx.closePath();
  }
  ripple(x:number,y:number,time:number): boolean {
    if(!this.motion || !this.ready) return false;
    const u=(x-this.ox)/this.iw,v=(y-this.oy)/this.ih, poly=SCENES[this.edition.scene].water;
    // Polygon containment keeps interactions inside the actual illustrated shoreline.
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
      const [xi,yi]=poly[i],[xj,yj]=poly[j];
      if(((yi>v)!==(yj>v)) && u<(xj-xi)*(v-yi)/(yj-yi)+xi) inside=!inside;
    }
    if(inside) { this.ripples.push({u,v,born:time}); this.ripples=this.ripples.slice(-12); }
    return inside;
  }
  private glow(color:string):HTMLCanvasElement {
    const saved=this.glows.get(color);if(saved)return saved;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=80;
    const ctx=canvas.getContext('2d')!, g=ctx.createRadialGradient(40,40,0,40,40,40);
    g.addColorStop(0,color+'b0');g.addColorStop(.25,color+'40');g.addColorStop(1,color+'00');
    ctx.fillStyle=g;ctx.fillRect(0,0,80,80);this.glows.set(color,canvas);return canvas;
  }
  draw(time:number,now=performance.now(),session?:SessionState):void {
    if(!this.fits())this.resize();
    if(session&&(!this.environment||this.motion))this.environment=session;
    // A narrow view's frame follows the listening time just taken, so Still holds it with the light.
    this.layout();
    if(!this.motion) {
      const shown=[this.edition.scene,this.edition.seed,time,this.environment?.elapsed,this.ready,this.failed,!!this.sceneLight,!!this.full?.ready,this.width,this.height,this.ratio,this.ox].join('|');
      if(shown===this.drawn)return;
      this.drawn=shown;
    } else this.drawn=undefined;
    const ctx=this.ctx,{scene,warmth,seed}=this.edition,image=this.arrival;
    const intensity=this.edition.intensity*(this.environment?.weather??1);
    const painting=image&&this.ready?this.sceneLight?.frame(this.environment?.elapsed??0)??image:undefined;
    const [pw,ph]=painting instanceof HTMLImageElement?[painting.naturalWidth,painting.naturalHeight]:[painting?.width??0,painting?.height??0];
    // A change of tier is crossfaded from the last frame, as a change of place is.
    if(pw&&this.shownWidth&&pw!==this.shownWidth&&this.motion&&!this.previous)this.hold();
    if(pw)this.shownWidth=pw;
    ctx.setTransform(this.ratio,0,0,this.ratio,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    ctx.fillStyle=SCENES[scene].color;ctx.fillRect(0,0,this.width,this.height);
    if(painting) {
      ctx.drawImage(painting,this.ox,this.oy,this.iw,this.ih);
      // First-load checks time the moment a painting first appears.
      if(!this.painted){this.painted=true;if(!this.size)performance.mark('motes:painting');}
      if(SCENES[scene].water.length) {
        ctx.save();this.waterPath();ctx.clip();
        const strip=Math.ceil(ph/135),start=scene==='coast'?.38:.60;
        for(let y=Math.floor(ph*start);y<ph;y+=strip) {
          const h=Math.min(strip,ph-y),v=y/ph;
          const shift=(Math.sin(v*92+time*.58)*1.2+Math.sin(v*149-time*.37)*.7)*(scene==='coast'?1.5:1);
          ctx.drawImage(painting,0,y,pw,h,this.ox+shift,this.oy+v*this.ih,this.iw,h/ph*this.ih+.6);
        }
        this.water(time,intensity);ctx.restore();
      }
      // Very slow cloud shadow and warm/cool variation, always subordinate to the painting.
      if(!this.sceneLight&&scene!=='meadow') {
        ctx.fillStyle=warmth>.5?'#ffb575':'#557cb3';ctx.globalCompositeOperation='soft-light';
        ctx.globalAlpha=.035+warmth*.035+Math.sin(time*.012+seed%13)*.018;ctx.fillRect(0,0,this.width,this.height);
      }
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
      if(this.environment) {
        const space={width:this.width,height:this.height,iw:this.iw,point:(u:number,v:number)=>this.point(u,v)};
        drawSessionEffects(ctx,scene,this.environment,time,space,!!this.sceneLight);
      }
      this.lights(time);
    }
    if(scene==='rain')this.rain(time,intensity);
    if(scene==='snow')this.snow(time,intensity);
    if(scene==='meadow')this.meadow(time);
    if(!this.environment&&(scene==='coast'||scene==='meadow'))this.birds(time);
    if(scene==='coast'||scene==='snow')this.steam(time);
    if(this.previous) {
      if(!this.motion) this.previous=null;
      else {
        if(this.ready && !this.changedAt) this.changedAt=now;
        const blend=this.changedAt?Math.min(1,(now-this.changedAt)/1600):0;
        ctx.globalAlpha=1-blend;ctx.drawImage(this.previous,0,0,this.width,this.height);ctx.globalAlpha=1;
        if(blend===1)this.previous=null;
      }
    }
  }
  private water(time:number,intensity:number):void {
    const ctx=this.ctx,{scene,seed}=this.edition;
    const evening=sceneLightAt(scene,this.environment?.elapsed??0).water;
    ctx.lineWidth=.6;ctx.strokeStyle=scene==='rain'?'#bcecff':`rgb(${Math.round(255-54*evening)},${Math.round(227-4*evening)},${Math.round(174+72*evening)})`;
    if(scene==='rain')for(let i=0;i<30*intensity;i++) {
      const p=this.point(.2+noise(seed+i)*.57,.66+noise(i+82)*.34),age=(time*.39+noise(i+21))%1;
      ctx.globalAlpha=(1-age)*.22;ctx.beginPath();ctx.ellipse(p.x,p.y,2+age*17,1+age*4,0,0,TAU);ctx.stroke();
    }
    this.ripples=this.ripples.filter(r=>time-r.born<6);
    for(const r of this.ripples) {
      const p=this.point(r.u,r.v),age=time-r.born;
      for(let i=0;i<3;i++) {ctx.globalAlpha=(1-age/6)*(.32-i*.07);ctx.beginPath();ctx.ellipse(p.x,p.y,8+age*22+i*10,3+age*5+i*2,0,0,TAU);ctx.stroke();}
    }
    ctx.globalAlpha=1;
  }
  private rain(time:number,intensity:number):void {
    const ctx=this.ctx,{seed,wind}=this.edition;ctx.save();ctx.strokeStyle='#c6e1ff';ctx.lineCap='round';
    const n=Math.min(230,this.width/6)*intensity, gust=Math.sin(time*.035)*.5;
    for(let i=0;i<n;i++) {
      const depth=.2+noise(i+55)*.8,travel=(noise(i+seed)+time*(.10+depth*.17))%1;
      const x=noise(i+401)*this.width-travel*(wind*65+gust*12),y=travel*(this.height+120)-60;
      ctx.globalAlpha=.06+depth*.20;ctx.lineWidth=.45+depth*.7;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+wind*4,y+9+depth*23);ctx.stroke();
    }ctx.restore();
  }
  private snow(time:number,intensity:number):void {
    const ctx=this.ctx,{seed,wind}=this.edition;ctx.save();ctx.fillStyle='#e0e8ff';
    for(let i=0;i<Math.min(170,this.width/7)*intensity;i++) {
      const depth=.2+noise(i+61)*.8,fall=(noise(seed+i)+time*(.012+depth*.024))%1;
      const x=((noise(i+532)+Math.sin(time*.09+i)*.02+fall*wind*.22+1)%1)*this.width,y=fall*(this.height+30)-15;
      ctx.globalAlpha=.18+depth*.55;ctx.beginPath();ctx.ellipse(x,y,.6+depth*1.8,.8+depth*1.6,0,0,TAU);ctx.fill();
    }ctx.restore();
  }
  private meadow(time:number):void {
    const ctx=this.ctx,{seed,intensity}=this.edition;ctx.save();ctx.globalCompositeOperation='screen';
    const daylight=1-meadowLightAt(this.environment?.elapsed??0).clearing;
    for(let i=0;i<32*intensity;i++) {
      const x=((noise(seed+i)+time*.002)%1)*this.width+Math.sin(time*.21+i)*15,y=noise(i+80)*this.height+Math.sin(time*.16+i)*12;
      const size=1+noise(i+170)*3;ctx.globalAlpha=(.18+Math.pow(Math.max(0,Math.sin(time*.3+i)),2)*.4)*daylight;
      ctx.drawImage(this.glow('#ffe7a0'),x-size,y-size,size*2,size*2);
    }
    ctx.globalCompositeOperation='source-over';
    for(let i=0;i<(this.environment?0:4);i++) {
      const p=this.point(.27+noise(i+seed)*.46+Math.sin(time*.055+i)*.035,.51+noise(i+84)*.25+Math.cos(time*.08+i)*.025),wing=.2+Math.abs(Math.sin(time*3+i))*.8;
      ctx.globalAlpha=.7;ctx.fillStyle=i%2?'#fff1ac':'#ffd788';
      for(const side of [-1,1]){ctx.beginPath();ctx.ellipse(p.x+side*2*wing,p.y,2.5*wing,2.2,-side*.4,0,TAU);ctx.fill();}
    }ctx.restore();
  }
  private birds(time:number):void {
    const ctx=this.ctx,cycle=(time+this.edition.seed%130)%130;
    if(cycle>26)return;
    ctx.save();ctx.lineWidth=.85;ctx.strokeStyle=this.edition.scene==='coast'?'#223148':'#34515a';
    for(let i=0;i<5;i++) {
      const progress=cycle/26, p=this.point(-.08+progress*1.22-i*.012,.23+Math.sin(progress*3)*.035+i*.009);
      const size=2+noise(i+33)*2,wing=Math.sin(time*3.2-i)*size;
      ctx.globalAlpha=Math.min(1,cycle,26-cycle)*.6;ctx.beginPath();ctx.moveTo(p.x-size,p.y-wing);ctx.quadraticCurveTo(p.x-size*.4,p.y-1,p.x,p.y);ctx.quadraticCurveTo(p.x+size*.4,p.y-1,p.x+size,p.y-wing);ctx.stroke();
    }ctx.restore();
  }
  private lights(time:number):void {
    const ctx=this.ctx,scene=this.edition.scene;ctx.save();ctx.globalCompositeOperation='screen';
    const lamps=sceneLightAt(scene,this.environment?.elapsed??0).lamps;
    const spots:Record<SceneId,readonly Point[]>={rain:[[.312,.321]],meadow:[],snow:[[.208,.326],[.341,.375]],coast:[[.061,.452],[.451,.72]]};
    for(const [u,v] of spots[scene]) {
      const p=this.point(u,v),size=this.iw*(scene==='meadow'?.014:.033);
      ctx.globalAlpha=.12+lamps*.12+(Math.sin(time*.63+u*10)+Math.sin(time*.21))* .025;
      ctx.drawImage(this.glow('#ffd0a0'),p.x-size,p.y-size,size*2,size*2);
    }
    ctx.restore();
  }
  private steam(time:number):void {
    const ctx=this.ctx,spot=this.edition.scene==='coast'?[.084,.587]:[.13,.525];
    ctx.save();ctx.strokeStyle='#fff0dd';ctx.lineWidth=1.1;
    for(let i=0;i<3;i++) {
      const age=(time*.13+i/3)%1,p=this.point(spot[0],spot[1]-age*.048);
      ctx.globalAlpha=Math.sin(age*Math.PI)*.10;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.bezierCurveTo(p.x-7,p.y-8,p.x+9,p.y-15,p.x+Math.sin(time*.5+i)*7,p.y-25);ctx.stroke();
    }ctx.restore();
  }
  dispose():void {
    this.observer?.disconnect();this.observer=undefined;
    this.images.forEach(({image})=>{image.onload=null;image.onerror=null;});this.images.clear();this.glows.clear();this.previous=null;
    this.evenings.forEach(({image})=>{image.onload=null;image.onerror=null;});this.evenings.clear();
    this.sceneLight?.dispose();this.sceneLight=undefined;this.releaseFull();this.drawn=undefined;this.onChange=undefined;
  }
}
