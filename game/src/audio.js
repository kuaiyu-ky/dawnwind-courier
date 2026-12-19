// Synthesised sound: engine hum, wind, ring chimes, thuds. No audio files.
// The context is created on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch follows airspeed.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine = [ctx.createOscillator(), ctx.createOscillator()];
    engine[0].type = 'sawtooth';
    engine[1].type = 'triangle';
    engine[0].frequency.value = 72;
    engine[1].frequency.value = 36;
    engine[0].connect(filter);
    engine[1].connect(filter);
    filter.connect(engineGain).connect(master);
    engine.forEach((o) => o.start());
    engine.filter = filter;

    // Wind: looped filtered noise, louder the faster you fly.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
      data[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    band.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(master);
    noise.start();
    return true;
  }

  function tone(freq, at, dur, type = 'sine', gain = 0.16) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    unlock: ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    /** Continuous flight sound, called every frame while playing. */
    flight(speedRatio, boosting, active) {
      if (!ctx || !engine) return;
      const t = ctx.currentTime;
      const base = 58 + speedRatio * 74 + (boosting ? 16 : 0);
      engine[0].frequency.setTargetAtTime(base, t, 0.08);
      engine[1].frequency.setTargetAtTime(base / 2, t, 0.08);
      engine.filter.frequency.setTargetAtTime(320 + speedRatio * 700, t, 0.1);
      engineGain.gain.setTargetAtTime(active ? 0.055 + speedRatio * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(active ? speedRatio * speedRatio * 0.16 : 0, t, 0.15);
    },
    /** Ring chime: a rising arpeggio, brighter for a centred pass. */
    ring(combo, perfect) {
      if (!ensure()) return;
      const t = ctx.currentTime;
      const root = 523.25 * Math.pow(2, Math.min(combo, 8) / 12);
      [1, 1.25, 1.5, 2].forEach((m, i) => tone(root * m, t + i * 0.07, 0.5, 'sine', 0.14));
      if (perfect) tone(root * 3, t + 0.3, 0.7, 'triangle', 0.12);
      // Airy whoosh as the hoop sweeps past.
      const len = ctx.sampleRate * 0.35;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(500, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(perfect ? 0.22 : 0.14, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      src.connect(bp).connect(g).connect(master);
      src.start(t);
    },
    miss() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      tone(220, t, 0.28, 'triangle', 0.12);
      tone(174, t + 0.12, 0.34, 'triangle', 0.12);
    },
    thud() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(96, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.32);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.45);
    },
    stall() {
      if (!ctx) return;
      tone(880, ctx.currentTime, 0.12, 'square', 0.035);
    },
    click() {
      if (!ensure()) return;
      tone(660, ctx.currentTime, 0.09, 'triangle', 0.1);
    },
    fanfare() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
        tone(f, t + i * 0.16, 0.85, 'triangle', 0.15));
    },
  };
}
