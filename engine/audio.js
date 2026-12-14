/**
 * Retro 8-bit GBA-style Web Audio API synthesizer for VulnQuest.
 * Generates all sound effects procedurally with zero external audio files.
 */

export class SoundEngine {
  constructor(initialMuted = false) {
    this.ctx = null;
    this.muted = Boolean(initialMuted);
  }

  ensureContext() {
    if (this.muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlock();
      this.playUiBlip();
    }
    return this.muted;
  }

  playTone({ freq, endFreq = null, duration = 0.08, type = 'square', gain = 0.08, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const stop = start + duration;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), stop);
    }

    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + Math.min(0.008, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(start);
    osc.stop(stop + 0.01);
  }

  playUiBlip() {
    this.playTone({ freq: 740, endFreq: 980, duration: 0.055, type: 'square', gain: 0.06 });
  }

  playFootstep() {
    this.playTone({ freq: 155, endFreq: 85, duration: 0.035, type: 'triangle', gain: 0.055 });
  }

  playBump() {
    this.playTone({ freq: 110, endFreq: 68, duration: 0.07, type: 'triangle', gain: 0.08 });
  }

  playEncounter() {
    // Classic rapid GBA battle alarm arpeggio
    const notes = [523, 659, 784, 523, 659, 988];
    notes.forEach((freq, i) => {
      this.playTone({ freq, duration: 0.065, type: 'square', gain: 0.075, delay: i * 0.055 });
    });
  }

  playNormalHit() {
    this.playTone({ freq: 340, endFreq: 180, duration: 0.1, type: 'square', gain: 0.08 });
  }

  playSuperEffective() {
    this.playTone({ freq: 440, endFreq: 880, duration: 0.09, type: 'square', gain: 0.085, delay: 0 });
    this.playTone({ freq: 660, endFreq: 1320, duration: 0.14, type: 'square', gain: 0.09, delay: 0.075 });
  }

  playWafWarning() {
    this.playTone({ freq: 240, endFreq: 170, duration: 0.11, type: 'sawtooth', gain: 0.075, delay: 0 });
    this.playTone({ freq: 210, endFreq: 130, duration: 0.14, type: 'sawtooth', gain: 0.08, delay: 0.13 });
  }

  playBallThrow() {
    this.playTone({ freq: 480, endFreq: 960, duration: 0.12, type: 'triangle', gain: 0.075, delay: 0 });
    this.playTone({ freq: 360, endFreq: 280, duration: 0.06, type: 'triangle', gain: 0.05, delay: 0.4 });
    this.playTone({ freq: 360, endFreq: 280, duration: 0.06, type: 'triangle', gain: 0.05, delay: 0.65 });
  }

  playCaptureChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone({
        freq,
        duration: i === notes.length - 1 ? 0.24 : 0.09,
        type: 'square',
        gain: 0.08,
        delay: i * 0.09,
      });
    });
  }

  playVictoryFanfare() {
    const melody = [
      { freq: 523.25, dur: 0.1, delay: 0.0 },
      { freq: 659.25, dur: 0.1, delay: 0.11 },
      { freq: 783.99, dur: 0.1, delay: 0.22 },
      { freq: 1046.5, dur: 0.16, delay: 0.34 },
      { freq: 783.99, dur: 0.11, delay: 0.52 },
      { freq: 1046.5, dur: 0.36, delay: 0.65 },
    ];
    for (const step of melody) {
      this.playTone({ freq: step.freq, duration: step.dur, type: 'square', gain: 0.085, delay: step.delay });
      this.playTone({ freq: step.freq * 0.5, duration: step.dur, type: 'triangle', gain: 0.07, delay: step.delay });
    }
  }
}
