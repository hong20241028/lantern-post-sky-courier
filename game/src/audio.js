// Synthesized sound: engine hum, wind, ring chimes, touchdown thud.
// No audio files; everything is WebAudio oscillators and filtered noise.

let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(lowpass).connect(engineGain).connect(ctx.destination);
    engine.start();

    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
  } catch { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
  if (windGain) windGain.gain.value = 0;
}
export const isMuted = () => muted;

/** Called every frame while flying. */
export function updateEngine(throttle, speed, flying) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.015 + throttle * 0.05 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.05, speed * 0.0007) : 0, t, 0.15);
}

function tone(freq, dur, gain, type = 'sine', when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export const sfx = {
  ring: () => { tone(880, 0.35, 0.12); tone(1318, 0.5, 0.1, 'sine', 0.09); tone(1760, 0.6, 0.06, 'sine', 0.18); },
  liftoff: () => tone(392, 0.4, 0.06, 'triangle', 0, 587),
  touchdown: (sink) => tone(90, 0.25, Math.min(0.22, 0.06 + sink * 0.025), 'sine', 0, 45),
  crash: () => { tone(140, 0.8, 0.2, 'sawtooth', 0, 38); tone(70, 1, 0.18, 'square', 0.05, 30); },
  finished: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 0.09, 'triangle', i * 0.13)),
  click: () => tone(660, 0.08, 0.05, 'triangle'),
  stall: () => tone(1174, 0.16, 0.045, 'square'),
};
