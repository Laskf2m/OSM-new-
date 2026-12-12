// Sons sintetizados com Web Audio (sem arquivos): apito, gol (torcida), cartão, vitória e clique.
// Liga/desliga e volume nas Configurações (preferências no localStorage).
import { loadPrefs } from './save';

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  const prefs = loadPrefs();
  if (!prefs.sound) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function master(c: AudioContext, gain: number): GainNode {
  const g = c.createGain();
  g.gain.value = gain * loadPrefs().volume;
  g.connect(c.destination);
  return g;
}

function tone(c: AudioContext, out: AudioNode, freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 1, slideTo?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(c: AudioContext, out: AudioNode, start: number, dur: number, vol: number, freq: number) {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.7;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(out);
  src.start(start);
  src.stop(start + dur);
}

/** apito: 1 curto (início/reinício), 2 (intervalo), 3 (fim) */
export function whistle(times = 1): void {
  const c = ac();
  if (!c) return;
  const out = master(c, 0.25);
  const t = c.currentTime;
  for (let i = 0; i < times; i++) {
    const s = t + i * 0.32;
    const long = i === times - 1 && times > 1;
    tone(c, out, 2900, s, long ? 0.45 : 0.22, 'sine', 0.7);
    tone(c, out, 3150, s, long ? 0.45 : 0.22, 'sine', 0.35);
  }
}

/** gol: explosão da torcida (do seu time mais forte) */
export function goal(mine: boolean): void {
  const c = ac();
  if (!c) return;
  const out = master(c, mine ? 0.5 : 0.25);
  const t = c.currentTime;
  noise(c, out, t, mine ? 2.4 : 1.4, 0.9, 900);
  noise(c, out, t + 0.05, mine ? 2.2 : 1.2, 0.5, 2200);
  if (mine) { tone(c, out, 523, t + 0.1, 0.25, 'triangle', 0.3); tone(c, out, 659, t + 0.3, 0.25, 'triangle', 0.3); tone(c, out, 784, t + 0.5, 0.5, 'triangle', 0.3); }
}

export function card(red: boolean): void {
  const c = ac();
  if (!c) return;
  const out = master(c, 0.2);
  tone(c, out, red ? 220 : 440, c.currentTime, 0.18, 'square', 0.4);
}

/** fim de jogo: vitória sobe, derrota desce */
export function result(kind: 'V' | 'E' | 'D'): void {
  const c = ac();
  if (!c) return;
  const out = master(c, 0.22);
  const t = c.currentTime;
  const notes = kind === 'V' ? [523, 659, 784, 1047] : kind === 'E' ? [523, 523] : [392, 330, 262];
  notes.forEach((f, i) => tone(c, out, f, t + i * 0.13, 0.3, 'triangle', 0.5));
}

/** sucesso curto (treino, compra) */
export function ding(ok = true): void {
  const c = ac();
  if (!c) return;
  const out = master(c, 0.15);
  const t = c.currentTime;
  if (ok) { tone(c, out, 880, t, 0.12, 'sine', 0.6); tone(c, out, 1320, t + 0.08, 0.2, 'sine', 0.5); }
  else tone(c, out, 300, t, 0.2, 'sawtooth', 0.25, 200);
}
