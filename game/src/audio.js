// Ember Coast Grand Prix — synthesized sound.
// No audio files: every sound is built from WebAudio oscillators and
// filtered noise. Everything is guarded, so the game still runs where
// audio is unavailable (headless screenshots, muted tabs).

export function createAudio() {
  const api = {
    muted: false,
    ctx: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    skidOn: false,
    setMuted(m) {
      this.muted = m;
      if (this.engineGain) this.engineGain.gain.value = m ? 0 : 0.05;
      if (this.skidGain) this.skidGain.gain.value = 0;
    },
    ensure() {
      if (this.ctx) return this.ctx;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        // Engine: two detuned saws through a low-pass, pitch follows speed.
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineOsc2.type = 'sawtooth';
        this.engineOsc2.frequency.value = 82;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 420;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(filt);
        this.engineOsc2.connect(filt);
        filt.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc.start();
        this.engineOsc2.start();
        // Skid: looped white noise through a band-pass.
        const len = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.skidSrc = this.ctx.createBufferSource();
        this.skidSrc.buffer = buf;
        this.skidSrc.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 1.2;
        this.skidGain = this.ctx.createGain();
        this.skidGain.gain.value = 0;
        this.skidSrc.connect(bp);
        bp.connect(this.skidGain);
        this.skidGain.connect(this.ctx.destination);
        this.skidSrc.start();
      } catch {
        this.ctx = null;
      }
      return this.ctx;
    },
    resume() {
      try {
        const ctx = this.ensure();
        if (ctx && ctx.state === 'suspended') void ctx.resume();
      } catch { /* audio is optional */ }
    },
    engine(speed, dt, idle) {
      if (this.muted) return;
      const ctx = this.ensure();
      if (!ctx || !this.engineOsc) return;
      const target = idle ? 0.03 : 0.02 + Math.min(0.06, speed / 620 * 0.06);
      this.engineGain.gain.value += (target - this.engineGain.gain.value) * Math.min(1, dt * 6);
      const f = 52 + speed * 0.22;
      this.engineOsc.frequency.value = f;
      this.engineOsc2.frequency.value = f * 1.5 + 3;
    },
    skid(on) {
      if (this.muted || !this.skidGain) return;
      if (on === this.skidOn) return;
      this.skidOn = on;
      this.skidGain.gain.value = on ? 0.05 : 0;
    },
    tone(freq, dur, type = 'sine', vol = 0.12, when = 0) {
      if (this.muted) return;
      const ctx = this.ensure();
      if (!ctx) return;
      try {
        const t0 = ctx.currentTime + when;
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + dur + 0.02);
      } catch { /* audio is optional */ }
    },
    beep() { this.tone(880, 0.14, 'square', 0.1); },
    go() { this.tone(1320, 0.35, 'square', 0.12); },
    checkpoint() { this.tone(1046, 0.1, 'sine', 0.08); this.tone(1568, 0.14, 'sine', 0.06, 0.08); },
    finish() {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.12, i * 0.13));
    },
  };
  return api;
}
