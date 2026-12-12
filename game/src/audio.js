// Tiny WebAudio synth: every sound is generated, no audio files ship.
// A soft footstep, a gem chime, a key arpeggio, a trap sting, a warden
// alarm, and the portal's rising chord when a level is cleared.
export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  step() { this.tone(140 + Math.random() * 40, 0.07, 'triangle', 0.045); }
  bump() { this.tone(90, 0.12, 'square', 0.05, 0, 60); }
  gem() { this.tone(1180, 0.16, 'sine', 0.1); this.tone(1760, 0.22, 'sine', 0.07, 0.06); }
  key() { [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.1, i * 0.08)); }
  crumb() { this.tone(520, 0.08, 'sine', 0.06); }
  dash() { this.tone(320, 0.18, 'sawtooth', 0.05, 0, 720); }
  breakWall() { this.tone(120, 0.3, 'square', 0.14, 0, 45); this.tone(70, 0.4, 'triangle', 0.12, 0.03, 40); }
  trap() { this.tone(880, 0.25, 'sawtooth', 0.11, 0, 220); }
  alarm() { this.tone(740, 0.14, 'square', 0.07); this.tone(740, 0.14, 'square', 0.07, 0.18); }
  hurt() { this.tone(300, 0.3, 'sawtooth', 0.12, 0, 110); }
  locked() { this.tone(210, 0.16, 'square', 0.08); this.tone(185, 0.2, 'square', 0.08, 0.14); }
  portal() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.11, i * 0.1)); }
  fanfare() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.12, i * 0.13)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.11, i * 0.16)); }
}
