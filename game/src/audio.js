// audio.js — tiny WebAudio synth: no audio files, no network.
// A blip for a scan, a chime for a chart, a low swell for a relic,
// and a soft engine hum while thrusting. Created only after a key
// press or click, so it never blocks load or a screenshot.
export function createAudio() {
  return { ctx: null, hum: null, humGain: null, enabled: true };
}

export function ensureAudio(audio) {
  if (audio.ctx || !audio.enabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      audio.enabled = false;
      return;
    }
    audio.ctx = new Ctx();
    audio.humGain = audio.ctx.createGain();
    audio.humGain.gain.value = 0;
    audio.humGain.connect(audio.ctx.destination);
    audio.hum = audio.ctx.createOscillator();
    audio.hum.type = 'sawtooth';
    audio.hum.frequency.value = 52;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    audio.hum.connect(filter);
    filter.connect(audio.humGain);
    audio.hum.start();
  } catch {
    audio.enabled = false;
  }
}

function blip(audio, freq, seconds, type, gainValue, slideTo) {
  if (!audio.ctx) return;
  try {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audio.ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audio.ctx.currentTime + seconds);
    gain.gain.setValueAtTime(gainValue, audio.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    osc.stop(audio.ctx.currentTime + seconds);
  } catch {
    // Sound is garnish; a failed blip never breaks the game.
  }
}

export function playScanSound(audio) {
  ensureAudio(audio);
  blip(audio, 880, 0.5, 'sine', 0.12, 220);
}

export function playChartSound(audio) {
  ensureAudio(audio);
  blip(audio, 523, 0.18, 'triangle', 0.14);
  setTimeout(() => blip(audio, 784, 0.3, 'triangle', 0.14), 140);
}

export function playRelicSound(audio) {
  ensureAudio(audio);
  blip(audio, 392, 0.4, 'sine', 0.12, 1180);
  setTimeout(() => blip(audio, 587, 0.5, 'sine', 0.1, 1568), 200);
}

export function setEngineHum(audio, thrusting) {
  if (!audio.ctx || !audio.humGain) return;
  try {
    audio.humGain.gain.setTargetAtTime(thrusting ? 0.045 : 0, audio.ctx.currentTime, 0.08);
  } catch {
    // Ignore.
  }
}
