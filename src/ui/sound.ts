// Soft sounds made in the browser. No files.
let ctx: AudioContext | null = null, out: AudioNode | null = null, on = true, hum: GainNode | null = null
export const HUM = 0.014
/** Everything goes through one limiter, so that sounds played together never clip. */
export function mixer(c: BaseAudioContext): AudioNode {
  const m = c.createDynamicsCompressor(); m.threshold.value = -12; m.knee.value = 6; m.ratio.value = 12; m.attack.value = 0.003; m.release.value = 0.2
  // The browser makes a compressed sound louder by itself. This takes it back.
  const g = c.createGain(); g.gain.value = 0.7; m.connect(g); g.connect(c.destination); return m
}
/** The quiet voice of the engine room. */
export function drone(c: BaseAudioContext, to: AudioNode, level: number): GainNode {
  const g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = level; f.type = 'lowpass'; f.frequency.value = 220
  for (const [hz, d] of [[55, 0], [82.5, 4], [110.4, -3]]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.detune.value = d; o.connect(f); o.start() }
  f.connect(g); g.connect(to); return g
}
export const TUNE = { good: [[392, 0], [523.3, 0.12], [659.3, 0.24]], alarm: [[311.1, 0], [277.2, 0.2], [311.1, 0.4]], bell: [[587.3, 0], [440, 0.18]], tap: [[330, 0]] } as const
export type Tune = keyof typeof TUNE
export function tune(c: BaseAudioContext, to: AudioNode, k: Tune, from = c.currentTime) {
  for (const [hz, at] of TUNE[k]) {
    const o = c.createOscillator(), g = c.createGain(), t = from + at
    o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k === 'tap' ? 0.05 : 0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + (k === 'tap' ? 0.12 : 0.7)); g.gain.linearRampToValueAtTime(0, t + (k === 'tap' ? 0.14 : 0.78))
    o.connect(g); g.connect(to); o.start(t); o.stop(t + 0.8)
  }
}
export function enable(v: boolean) { on = v; if (hum && ctx) hum.gain.setTargetAtTime(v ? HUM : 0, ctx.currentTime, 0.4) }
/** Browsers allow sound only after a touch or a key. */
export function wake() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return }
  try { ctx = new AudioContext(); out = mixer(ctx); hum = drone(ctx, out, on ? HUM : 0) } catch { ctx = null }
}
export function play(k: Tune) { if (ctx && out && on) tune(ctx, out, k) }
