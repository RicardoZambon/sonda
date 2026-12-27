// Soft sounds made in the browser. No files.
let ctx: AudioContext | null = null, on = true, hum: GainNode | null = null
export function enable(v: boolean) { on = v; if (hum && ctx) hum.gain.setTargetAtTime(v ? 0.018 : 0, ctx.currentTime, 0.4) }
/** Browsers allow sound only after a touch or a key. */
export function wake() {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return }
  try {
    ctx = new AudioContext(); hum = ctx.createGain(); hum.gain.value = on ? 0.018 : 0
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220
    for (const [hz, d] of [[55, 0], [82.5, 4], [110.4, -3]]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.detune.value = d; o.connect(f); o.start() }
    f.connect(hum); hum.connect(ctx.destination)
  } catch { ctx = null }
}
const TUNE = { good: [[392, 0], [523.3, 0.12], [659.3, 0.24]], alarm: [[311.1, 0], [277.2, 0.2], [311.1, 0.4]], bell: [[587.3, 0], [440, 0.18]], tap: [[330, 0]] } as const
export function play(k: keyof typeof TUNE) {
  if (!ctx || !on) return
  for (const [hz, at] of TUNE[k]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
    o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k === 'tap' ? 0.03 : 0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + (k === 'tap' ? 0.12 : 0.7))
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.8)
  }
}
