// Synthesised sound: no audio files, no network. A WebAudio engine hum
// whose pitch follows the player's speed, a filtered-noise skid, a countdown
// beep and a little finish fanfare. Everything is built from oscillators,
// so the game stays a handful of static files.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    started: false,
  };
}

// Must be called from a user gesture (a click or a keypress) — browsers
// refuse audio before one.
export function ensureAudio(a) {
  if (a.ctx) {
    if (a.ctx.state === 'suspended') a.ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  a.ctx = new AC();
  // Engine: two detuned sawtooths through a lowpass, quiet under the game.
  a.engineOsc = a.ctx.createOscillator();
  a.engineOsc.type = 'sawtooth';
  a.engineOsc.frequency.value = 55;
  const osc2 = a.ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.value = 55 * 1.005;
  a.engineGain = a.ctx.createGain();
  a.engineGain.gain.value = 0.0;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  a.engineOsc.connect(filter);
  osc2.connect(filter);
  filter.connect(a.engineGain);
  a.engineGain.connect(a.ctx.destination);
  a.engineOsc.start();
  osc2.start();
  a.engineOsc2 = osc2;
  // Skid: looped white noise through a bandpass.
  const len = a.ctx.sampleRate * 1;
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  a.skidSrc = a.ctx.createBufferSource();
  a.skidSrc.buffer = buf;
  a.skidSrc.loop = true;
  const band = a.ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1100;
  band.Q.value = 0.8;
  a.skidGain = a.ctx.createGain();
  a.skidGain.gain.value = 0.0;
  a.skidSrc.connect(band);
  band.connect(a.skidGain);
  a.skidGain.connect(a.ctx.destination);
  a.skidSrc.start();
  a.started = true;
}

// Called every frame while racing: engine pitch follows speed, skid noise
// follows drifting, both fade to nothing on the menus.
export function updateAudio(a, speed, topSpeed, drifting, racing) {
  if (!a.ctx || a.muted) {
    if (a.engineGain) a.engineGain.gain.value = 0;
    if (a.skidGain) a.skidGain.gain.value = 0;
    return;
  }
  const t = a.ctx.currentTime;
  const ratio = Math.min(1, speed / Math.max(1, topSpeed));
  const target = racing ? 0.028 + ratio * 0.05 : 0;
  a.engineGain.gain.setTargetAtTime(target, t, 0.08);
  const freq = 52 + ratio * 165;
  a.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
  a.engineOsc2.frequency.setTargetAtTime(freq * 1.005, t, 0.05);
  a.skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.06);
}

export function beep(a, freq, dur, when, type) {
  if (!a.ctx || a.muted) return;
  const t = a.ctx.currentTime + (when || 0);
  const osc = a.ctx.createOscillator();
  osc.type = type || 'square';
  osc.frequency.value = freq;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(a.ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function countdownBeeps(a, step) {
  // step 3,2,1: low beep; step 0 (GO): high beep.
  if (step === 0) beep(a, 880, 0.35, 0, 'square');
  else beep(a, 440, 0.18, 0, 'square');
}

export function finishFanfare(a) {
  if (!a.ctx || a.muted) return;
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => beep(a, n, 0.28, i * 0.12, 'triangle'));
}

export function toggleMute(a) {
  a.muted = !a.muted;
  if (a.muted) updateAudio(a, 0, 1, false, false);
  return a.muted;
}
