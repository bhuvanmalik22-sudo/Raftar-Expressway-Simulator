class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.85; // 0..1 user volume slider
    this.masterGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.driftGain = null;
    this.driftFilter = null;
    this.nitroGain = null;
    this.nitroFilter = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.echoDelay = null;
    this.echoFeedback = null;
    this.echoWetGain = null;
    this.noiseBuffer = null;
    this.running = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.45 * this.volume;
    this.masterGain.connect(this.ctx.destination);

    // Tunnel Echo Bus (activated inside Dwarka Underpass Tunnel)
    this.echoDelay = this.ctx.createDelay(0.5);
    this.echoDelay.delayTime.value = 0.135;
    this.echoFeedback = this.ctx.createGain();
    this.echoFeedback.gain.value = 0.34;
    this.echoWetGain = this.ctx.createGain();
    this.echoWetGain.gain.value = 0;

    this.echoDelay.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    this.echoDelay.connect(this.echoWetGain);
    this.echoWetGain.connect(this.masterGain);

    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyMasterGain();
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterGain();
  }

  applyMasterGain() {
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : 0.45 * this.volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
  }

  startEngine() {
    this.init();
    if (!this.ctx || this.running) return;
    this.running = true;

    const now = this.ctx.currentTime;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc1.frequency.setValueAtTime(65, now);
    this.engineOsc2.frequency.setValueAtTime(130, now);

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(420, now);
    this.engineFilter.Q.value = 2.5;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.001, now);

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    if (this.echoDelay) this.engineGain.connect(this.echoDelay);

    this.engineOsc1.start(now);
    this.engineOsc2.start(now);

    // Drift tire screech loop
    const driftNoise = this.ctx.createBufferSource();
    driftNoise.buffer = this.noiseBuffer;
    driftNoise.loop = true;

    this.driftFilter = this.ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1450;
    this.driftFilter.Q.value = 4.2;

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.setValueAtTime(0, now);

    driftNoise.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.masterGain);
    driftNoise.start(now);
    this._driftSrc = driftNoise;

    // Nitro jet roar loop
    const nitroNoise = this.ctx.createBufferSource();
    nitroNoise.buffer = this.noiseBuffer;
    nitroNoise.loop = true;

    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 600;
    this.nitroFilter.Q.value = 1.4;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.setValueAtTime(0, now);

    nitroNoise.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.masterGain);
    nitroNoise.start(now);
    this._nitroSrc = nitroNoise;

    // Police Siren oscillator
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.setValueAtTime(680, now);
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.setValueAtTime(0, now);
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    if (this.echoDelay) this.sirenGain.connect(this.echoDelay);
    this.sirenOsc.start(now);
  }

  stopEngine() {
    if (!this.running) return;
    this.running = false;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this._driftSrc?.stop();
      this._nitroSrc?.stop();
      this.sirenOsc?.stop();
    } catch {
      // Ignore already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this._driftSrc = null;
    this._nitroSrc = null;
    this.sirenOsc = null;
  }

  updateContinuous({ speedRatio, rpmNorm: explicitRpm, isDrifting, nitroStage, isAirborne, tunnelFactor = 0 }) {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;

    const clamped = Math.max(0, Math.min(1.4, Math.abs(speedRatio)));
    const gear = Math.min(6, Math.max(1, Math.floor(clamped * 5.2) + 1));
    const gearSpan = 1 / 5.2;
    const gearProgress = (clamped - (gear - 1) * gearSpan) / gearSpan;
    const rpmNorm = explicitRpm !== undefined
      ? Math.max(0.18, Math.min(1.12, explicitRpm))
      : Math.max(0.15, Math.min(1.1, 0.25 + gearProgress * 0.75));

    const nitroPitchBoost =
      nitroStage === 'shockwave' ? 1.38 : nitroStage === 'perfect' ? 1.24 : nitroStage === 'yellow' ? 1.14 : 1.0;
    const baseFreq = (52 + rpmNorm * 118 + clamped * 40) * nitroPitchBoost;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(320 + rpmNorm * 980 + (nitroStage ? 600 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + rpmNorm * 0.07 + clamped * 0.04, now, 0.05);

    if (this.echoWetGain) {
      this.echoWetGain.gain.setTargetAtTime(tunnelFactor * 0.36, now, 0.08);
    }

    const driftVol = isDrifting && !isAirborne && clamped > 0.2 ? 0.095 : 0;
    this.driftGain.gain.setTargetAtTime(driftVol, now, 0.04);
    this.driftFilter.frequency.setTargetAtTime(1250 + clamped * 650, now, 0.05);

    let nitroVol = 0;
    let nitroFreq = 500;
    if (nitroStage === 'yellow') {
      nitroVol = 0.12;
      nitroFreq = 650;
    } else if (nitroStage === 'perfect') {
      nitroVol = 0.16;
      nitroFreq = 980;
    } else if (nitroStage === 'shockwave') {
      nitroVol = 0.24;
      nitroFreq = 1350;
    }
    this.nitroGain.gain.setTargetAtTime(nitroVol, now, 0.04);
    this.nitroFilter.frequency.setTargetAtTime(nitroFreq, now, 0.05);
  }

  updateSiren(active, timeSec) {
    if (!this.ctx || !this.running || !this.sirenGain || !this.sirenOsc) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    // Wail + hi-lo police siren modulation
    const freq = 760 + Math.sin(timeSec * 6.5) * 210;
    this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.03);
    this.sirenGain.gain.setTargetAtTime(0.075, now, 0.06);
  }

  playNitroIgnite(stage) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = stage === 'shockwave' ? 'sawtooth' : 'triangle';

    const startFreq = stage === 'shockwave' ? 160 : stage === 'perfect' ? 280 : 210;
    const endFreq = stage === 'shockwave' ? 880 : stage === 'perfect' ? 740 : 480;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);

    if (stage === 'shockwave') {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.48);
      subGain.gain.setValueAtTime(0.45, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      sub.connect(subGain);
      subGain.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.52);
    }
  }

  playPickup(isLarge = false) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isLarge ? [587.33, 880, 1174.66] : [523.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.14, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.17);
    });
  }

  playKnockdown() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.45);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.5);
    }

    const punch = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(140, now);
    punch.frequency.exponentialRampToValueAtTime(32, now + 0.35);
    punchGain.gain.setValueAtTime(0.5, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    punch.connect(punchGain);
    punchGain.connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.4);
  }

  playPropSmash() {
    this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  playStunt(type = 'spin') {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(type === 'barrel' ? 280 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(type === 'barrel' ? 920 : 620, now + 0.25);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playCountdownBeep(isGo = false) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.18));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.45 : 0.2));
  }

  playBusted() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [320, 240, 160].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.22, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.28);
    });
  }

  playUiClick() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.05);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playSunroofMotor(opening = true) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 190 : 240, now);
    osc.frequency.linearRampToValueAtTime(opening ? 255 : 175, now + 0.34);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playHorn() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Dual-tone car horn (400 Hz + 500 Hz)
    for (const freq of [400, 500]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.setTargetAtTime(0.001, now + 0.24, 0.04);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  playFastagBeep() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [1380, 1860].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);
      gain.gain.setValueAtTime(0.16, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.1);
    });
  }

  playFinishFanfare(won) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 493.88, 587.33];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.16, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.46);
    });
  }
}

export const soundEngine = new SoundEngine();
