import type { Instrument, ScoreEvent } from '../composer';
import type { SoundGraph } from '../sound';
import { synthEcho } from './effects';

export interface SynthVoice {
  source: AudioScheduledSourceNode; auxiliary: AudioScheduledSourceNode[];
  gain: GainNode; nodes: AudioNode[]; end: number;
}

type Tonal = 'pad' | 'arp' | 'lead' | 'synth-chord' | 'synth-bass';
/** How a tonal voice is built: levels of its oscillators, seconds of its envelope, hertz of its filter. */
interface Timbre {
  wave: OscillatorType; detune: number; body: number;
  amplitude: number; attack: number; release: number;
  /** What is left of the peak by the end of the written note. */
  sustain: number;
  q: number;
  /** Where the filter starts and where it moves to, by the event's brightness (0–1). */
  cutoff: (brightness: number) => [from: number, to: number];
}
const mellow = (brightness: number): [number, number] => { const open = 1500 + brightness * 2400; return [open, open * .65]; };
const TIMBRES: Record<Tonal, Timbre> = {
  pad: { wave: 'sawtooth', detune: -8, body: .6, amplitude: .11, attack: .65, release: 2.4, sustain: .85, q: .5,
    cutoff: brightness => { const open = 1000 + brightness * 1900; return [open * .6, open]; } },
  arp: { wave: 'square', detune: 0, body: 1, amplitude: .12, attack: .005, release: .2, sustain: .25, q: .85,
    cutoff: brightness => [1600 + brightness * 3400, 700] },
  lead: { wave: 'sawtooth', detune: -7, body: .7, amplitude: .14, attack: .03, release: .48, sustain: .78, q: .5, cutoff: mellow },
  'synth-chord': { wave: 'sawtooth', detune: -7, body: .7, amplitude: .1, attack: .012, release: .24, sustain: .78, q: .5, cutoff: mellow },
  'synth-bass': { wave: 'sawtooth', detune: 0, body: 1, amplitude: .28, attack: .004, release: .035, sustain: .65, q: 1.1,
    cutoff: brightness => [650 + brightness * 1500, 200 + brightness * 160] },
};
const isTonal = (instrument: Instrument): instrument is Tonal => instrument in TIMBRES;

/** Every source is returned to the shared lifecycle owner, including detuned partners. */
export function synthVoice(graph: SoundGraph, event: ScoreEvent, time: number, secondsPerBeat: number): SynthVoice | undefined {
  const kind = event.instrument;
  if (!isTonal(kind) && kind !== 'synth-kick' && kind !== 'synth-snare' && kind !== 'synth-hat') return;
  const { context } = graph, gain = context.createGain();
  const nodes: AudioNode[] = [gain], auxiliary: AudioScheduledSourceNode[] = [];
  const duration = event.duration * secondsPerBeat;
  // Match the lofi listening level and retain the 18 dB ambience margin in quiet after-hours openings.
  const velocity = event.velocity * 1.45;
  const pluck = kind === 'arp' || kind === 'synth-chord' || kind === 'lead';
  // Every node of a scheduled voice costs CPU from scheduling until it ends. A centred voice
  // without an echo send skips its panner: the bus up-mixes the mono voice, so its envelope
  // carries the panner's equal-power level instead.
  const centred = event.pan === 0 && !pluck, level = centred ? Math.SQRT1_2 : 1;
  const route = (destination: AudioNode) => {
    if (centred) { gain.connect(destination); return; }
    const pan = context.createStereoPanner(); pan.pan.value = event.pan;
    gain.connect(pan); pan.connect(destination); nodes.push(pan);
  };
  const frequency = 440 * 2 ** ((event.note - 69) / 12);
  let source: AudioScheduledSourceNode, end: number;
  if (kind === 'synth-snare' || kind === 'synth-hat') {
    const noise = context.createBufferSource(), filter = context.createBiquadFilter();
    noise.buffer = graph.drumBuffers.get(kind)!;
    filter.type = kind === 'synth-hat' ? 'highpass' : 'bandpass';
    filter.frequency.value = kind === 'synth-hat' ? 6200 : 1900; filter.Q.value = .65;
    noise.connect(filter); filter.connect(gain); route(kind === 'synth-snare' ? graph.synthSnare : graph.drums); nodes.push(noise, filter);
    gain.gain.value = level * velocity * (kind === 'synth-hat' ? .2 : .65);
    source = noise; end = time + .32;
  } else {
    const oscillator = context.createOscillator(); source = oscillator; nodes.push(oscillator);
    if (kind === 'synth-kick') {
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(130, time);
      oscillator.frequency.exponentialRampToValueAtTime(49, time + .075);
      oscillator.connect(gain); route(graph.drums);
      gain.gain.setValueAtTime(0, time); gain.gain.linearRampToValueAtTime(level * velocity * .48, time + .004);
      gain.gain.exponentialRampToValueAtTime(level * .0001, time + .27); end = time + .3;
    } else {
      const filter = context.createBiquadFilter(); filter.type = 'lowpass'; nodes.push(filter);
      const timbre = TIMBRES[kind];
      oscillator.type = timbre.wave; oscillator.frequency.value = frequency; oscillator.detune.value = timbre.detune;
      // Oscillators at the same level share one mix.
      const mix = (amount: number, destination: AudioNode = filter): AudioNode => {
        if (amount === 1) return destination;
        const node = context.createGain(); node.gain.value = amount; node.connect(destination); nodes.push(node);
        return node;
      };
      const body = mix(timbre.body);
      oscillator.connect(body); filter.connect(gain);
      route(kind === 'synth-bass' ? graph.bass : graph.synth);
      const partner = (type: OscillatorType, detune: number, destination: AudioNode, pitch = frequency) => {
        const oscillator = context.createOscillator();
        oscillator.type = type; oscillator.frequency.value = pitch; oscillator.detune.value = detune;
        oscillator.connect(destination); nodes.push(oscillator); auxiliary.push(oscillator);
      };
      if (kind === 'pad') {
        const soft = mix(.25);
        partner('sawtooth', 8, body); partner('triangle', -3, soft); partner('triangle', 3, soft);
      } else if (kind === 'lead' || kind === 'synth-chord') {
        partner('sawtooth', 7, body); partner('triangle', 0, mix(.3));
      } else if (kind === 'synth-bass') {
        partner('sine', 0, mix(.32, gain), event.note >= 40 ? frequency / 2 : frequency);
      }
      const { attack } = timbre, amplitude = velocity * timbre.amplitude;
      const dryEnd = time + duration + timbre.release + .02;
      end = dryEnd;
      // Plucks repeat through their tempo's shared echo; a stop fades the echo with the notes.
      if (pluck) gain.connect(synthEcho(context, graph.synthEchoes, graph.synth, secondsPerBeat, dryEnd));
      const [from, to] = timbre.cutoff(Math.max(0, Math.min(1, event.brightness ?? .65)));
      filter.Q.value = timbre.q;
      filter.frequency.setValueAtTime(from, time);
      filter.frequency.exponentialRampToValueAtTime(to, time + Math.max(attack, duration * .65));
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(level * amplitude, time + Math.min(attack, duration * .4));
      gain.gain.exponentialRampToValueAtTime(level * Math.max(.0002, amplitude * timbre.sustain), time + duration);
      gain.gain.exponentialRampToValueAtTime(level * .0001, dryEnd - .01);
      // Arrive at true silence as the voice ends.
      gain.gain.setValueAtTime(0, dryEnd);
    }
  }
  return { source, auxiliary, gain, nodes, end };
}
