/**
 * Lightweight procedural Web Audio synthesizer for atmospheric meteor entry.
 * Synthesizes hushed night air, soft plasma sizzle streaks, and distant low-end
 * airburst booms with zero external audio assets.
 */
export class MeteorSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private windGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.startAmbientWind();
    } else {
      this.stopAmbientWind();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Soft pink-ish filtered noise approximation
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 1.4));
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private startAmbientWind(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.windSource) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.025, ctx.currentTime + 1.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.windSource = src;
    this.windGain = gain;
  }

  private stopAmbientWind(): void {
    if (this.windGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.windGain.gain.cancelScheduledValues(now);
        this.windGain.gain.setTargetAtTime(0.0001, now, 0.15);
      } catch {
        // Ignore stopped node scheduling errors
      }
    }
    if (this.windSource) {
      const src = this.windSource;
      this.windSource = null;
      this.windGain = null;
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Ignore already stopped source
        }
      }, 450);
    }
  }

  /**
   * Play a subtle high-altitude electrophonic whoosh/sizzle when a meteor launches.
   */
  public playMeteorLaunch(massGrams: number, speedKms: number, panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.18, Math.log10(massGrams + 1) / 2.4));
    const speedRatio = Math.min(1.4, Math.max(0.5, speedKms / 50));
    const duration = 0.28 + (1.2 - speedRatio * 0.4) * (0.25 + intensity * 0.35);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startFreq = 1600 * speedRatio + Math.random() * 600;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(240 + intensity * 180, now + duration);
    filter.Q.value = 1.6 + speedRatio * 0.8;

    const gain = ctx.createGain();
    const peak = 0.018 + intensity * 0.038;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, panX * 1.6 - 0.8));
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    src.start(now);
    src.stop(now + duration + 0.05);
  }

  /**
   * Play a distant resonant atmospheric boom when a heavy bolide fragments.
   */
  public playAirburst(intensity: number, panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    // Distant sub thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86 + clamped * 24, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.55 + clamped * 0.45);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.045 + clamped * 0.09, now + 0.025);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65 + clamped * 0.55);

    // Crackle burst layer
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(950 + clamped * 900, now);
    lowpass.frequency.exponentialRampToValueAtTime(140, now + 0.75 + clamped * 0.5);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.03 + clamped * 0.05, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8 + clamped * 0.6);

    const masterOut =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (masterOut) {
      masterOut.pan.value = Math.max(-0.85, Math.min(0.85, panX * 1.6 - 0.8));
      masterOut.connect(ctx.destination);
    }
    const target = masterOut ?? ctx.destination;

    osc.connect(oscGain);
    oscGain.connect(target);
    noise.connect(lowpass);
    lowpass.connect(nGain);
    nGain.connect(target);

    osc.start(now);
    osc.stop(now + 1.3);
    noise.start(now);
    noise.stop(now + 1.4);
  }

  /**
   * Play a crisp metallic crunch when a shooting star glances off armor.
   */
  public playFighterHit(panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    const target = this.createPanner(ctx, panX);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Play a punchy aerial detonation sound when an enemy fighter is destroyed.
   */
  public playFighterExplosion(scale: number, panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const s = Math.max(0.4, Math.min(1.3, scale));

    // Punchy low impact boom
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125 * s, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.42 + s * 0.25);

    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass';
    oscFilter.frequency.setValueAtTime(320, now);
    oscFilter.frequency.exponentialRampToValueAtTime(75, now + 0.45);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.085 * s, now + 0.014);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55 + s * 0.25);

    // Fireball roar
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.setValueAtTime(1900, now);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.72 + s * 0.3);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.095 * s, now + 0.018);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8 + s * 0.32);

    const target = this.createPanner(ctx, panX);
    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(target);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(target);

    osc.start(now);
    osc.stop(now + 0.9);
    noise.start(now);
    noise.stop(now + 1.2);
  }

  /**
   * Play a sleek, soft plasma cannon bolt sound when the player fighter fires.
   */
  public playPlayerShot(panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = 920 + Math.random() * 140;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    const target = this.createPanner(ctx, panX);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Play a resonant shield thud when the player fighter absorbs an enemy bolt.
   */
  public playPlayerHit(panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    const target = this.createPanner(ctx, panX);
    osc.connect(lp);
    lp.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /**
   * Play a crisp harmonic confirmation chime when buying an upgrade.
   */
  public playUpgrade(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.055, now + idx * 0.06 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.22);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  }

  /**
   * Play a luminous ascending chord when advancing to the next combat level.
   */
  public playLevelUp(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /**
   * Play a crisp high-voltage electric arc crack followed by rolling atmospheric thunder.
   */
  public playLightningStrike(panX: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const target = this.createPanner(ctx, panX);

    // Sharp electric discharge snap
    const snap = ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3600, now);
    hp.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    hp.Q.value = 1.4;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.0001, now);
    snapGain.gain.linearRampToValueAtTime(0.14, now + 0.005);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    snap.connect(hp);
    hp.connect(snapGain);
    snapGain.connect(target);
    snap.start(now);
    snap.stop(now + 0.28);

    // High-voltage frequency sweep crackle
    const zOsc = ctx.createOscillator();
    zOsc.type = 'sawtooth';
    zOsc.frequency.setValueAtTime(1420, now);
    zOsc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
    const zGain = ctx.createGain();
    zGain.gain.setValueAtTime(0.0001, now);
    zGain.gain.linearRampToValueAtTime(0.045, now + 0.006);
    zGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    zOsc.connect(zGain);
    zGain.connect(target);
    zOsc.start(now);
    zOsc.stop(now + 0.2);

    // Distant rolling thunder tail
    const roll = ctx.createBufferSource();
    roll.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now + 0.05);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.95);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.0001, now);
    rGain.gain.linearRampToValueAtTime(0.095, now + 0.06);
    rGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    roll.connect(lp);
    lp.connect(rGain);
    rGain.connect(target);
    roll.start(now + 0.03);
    roll.stop(now + 1.1);
  }

  private createPanner(ctx: AudioContext, panX: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, panX * 1.6 - 0.8));
      panner.connect(ctx.destination);
      return panner;
    }
    return ctx.destination;
  }

  public dispose(): void {
    this.stopAmbientWind();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
