/**
 * TermX Dash Studio — Live Web Audio V8 Engine, Turbo Spool, BOV & Relay Sound Engine
 * ====================================================================================
 * Pure Web Audio API synthesis (zero audio files required!):
 *  - Cammed V8 firing-order exhaust rumble (sawtooth + sub-octave + chop LFO at idle)
 *  - Turbocharger compressor spool whine rising above 0 PSI boost
 *  - Blow-Off Valve (BOV) flutter/pssshhh when throttle lifts off boost
 *  - 2-Step / Transbrake ignition-cut pop bursts
 *  - Authentic mechanical turn-signal relay click-clack ("tick... tock...")
 */
class V8SoundSynth {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.subOsc = null;
    this.exhaustFilter = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.noiseBuf = null;
    this.prevBoost = 0;
    this.prevTps = 0;
    this.prevBlink = 0;
    this.lastBovMs = 0;
    this.lastPopMs = 0;
  }

  _initContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // Lowpass exhaust resonator
    this.exhaustFilter = this.ctx.createBiquadFilter();
    this.exhaustFilter.type = "lowpass";
    this.exhaustFilter.frequency.value = 260;
    this.exhaustFilter.Q.value = 3.2;
    this.exhaustFilter.connect(this.master);

    // V8 exhaust oscillators (slightly detuned harmonics for throaty V8 burble)
    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = "sawtooth";
    this.osc1.frequency.value = 55;
    const g1 = this.ctx.createGain();
    g1.gain.value = 0.34;
    this.osc1.connect(g1).connect(this.exhaustFilter);

    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = "triangle";
    this.osc2.frequency.value = 82.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.28;
    this.osc2.connect(g2).connect(this.exhaustFilter);

    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = "sawtooth";
    this.subOsc.frequency.value = 27.5;
    const gSub = this.ctx.createGain();
    gSub.gain.value = 0.42;
    this.subOsc.connect(gSub).connect(this.exhaustFilter);

    // Turbocharger spool whistle
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = "sine";
    this.turboOsc.frequency.value = 1600;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0.0;
    this.turboOsc.connect(this.turboGain).connect(this.master);

    // Reusable white noise buffer for BOV flutter & 2-step pops
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.osc1.start();
    this.osc2.start();
    this.subOsc.start();
    this.turboOsc.start();
  }

  toggle() {
    this._initContext();
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.enabled ? 0.16 : 0.0, now, 0.06);
    return this.enabled;
  }

  _playBovFlutter(boostAmt) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2400 + boostAmt * 70, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.42);
    bp.Q.value = 4.5;

    const env = this.ctx.createGain();
    // Stutututu flutter envelope!
    env.gain.setValueAtTime(0.01, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.04);
    env.gain.linearRampToValueAtTime(0.08, now + 0.11);
    env.gain.linearRampToValueAtTime(0.24, now + 0.17);
    env.gain.linearRampToValueAtTime(0.05, now + 0.25);
    env.gain.linearRampToValueAtTime(0.14, now + 0.31);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    src.connect(bp).connect(env).connect(this.master);
    src.start(now);
    src.stop(now + 0.48);
  }

  _play2StepPop() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 650;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.42, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(lp).connect(env).connect(this.master);
    src.start(now);
    src.stop(now + 0.06);
  }

  _playRelayClick(highTone) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "square";
    o.frequency.value = highTone ? 1150 : 820;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    o.connect(g).connect(this.master);
    o.start(now);
    o.stop(now + 0.018);
  }

  update(sim) {
    if (!this.enabled || !this.ctx) return;
    const v = sim.values;
    const now = this.ctx.currentTime;
    const ms = performance.now();

    const rpm = Math.max(500, v.rpm || 850);
    const tps = v.tps || 0;
    const boost = v.boost_psi || 0;

    // V8 firing frequency = RPM / 15 Hz (4 pulses per rev)
    const baseHz = Math.max(24, (rpm / 60) * 2.0);
    // Big cam chop lope at idle (< 1150 RPM)
    const camChop = rpm < 1200 ? Math.sin(ms * 0.042) * 3.8 : 0;
    this.osc1.frequency.setTargetAtTime(baseHz + camChop, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseHz * 1.498 + camChop * 0.7, now, 0.03);
    this.subOsc.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03);

    // Exhaust filter opens up aggressively under throttle / WOT!
    const cutoff = 180 + (rpm / 7500) * 650 + (tps / 100) * 520;
    this.exhaustFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

    // Turbo spool whine above 0 PSI boost
    if (boost > 0.5) {
      const turboHz = 1800 + boost * 165;
      const turboVol = Math.min(0.14, (boost / 22) * 0.14);
      this.turboOsc.frequency.setTargetAtTime(turboHz, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turboVol, now, 0.05);
    } else {
      this.turboGain.gain.setTargetAtTime(0.0, now, 0.06);
    }

    // Trigger BOV flutter when lifting throttle from boost!
    if (this.prevBoost > 6.0 && tps < 20 && this.prevTps > 50 && ms - this.lastBovMs > 900) {
      this.lastBovMs = ms;
      this._playBovFlutter(this.prevBoost);
    }
    this.prevBoost = boost;
    this.prevTps = tps;

    // 2-Step / Transbrake exhaust pops
    if (v.launch_ctrl > 0.5 && ms - this.lastPopMs > 110) {
      this.lastPopMs = ms;
      this._play2StepPop();
    }

    // Mechanical turn-signal flasher relay tick-tock!
    const blinkNow = v.turn_left > 0.5 || v.turn_right > 0.5 ? 1 : 0;
    if (blinkNow !== this.prevBlink) {
      this._playRelayClick(blinkNow === 1);
      this.prevBlink = blinkNow;
    }
  }
}

window.V8SoundSynth = V8SoundSynth;
