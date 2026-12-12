export type Sound = 'swing' | 'hit' | 'block' | 'arte' | 'arcane' | 'land' | 'nope' | 'target' | 'victory' | 'defeat' | 'cast' | 'break' | 'heal';

/** Every sound is synthesized with Web Audio, so there are no audio files to ship. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  constructor(private muted: () => boolean) {}

  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
    } catch {
      /* no audio */
    }
  }

  play(kind: Sound, intensity = 1): void {
    const ac = this.ctx;
    if (!ac || this.muted()) return;
    try {
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime;
      switch (kind) {
        case 'swing': this.noise(t, 0.09, 2000 + Math.random() * 800, 0.07, 0.8); break;
        case 'hit': this.noise(t, 0.13, 800, 0.4 * intensity, 1.2); this.tone(t, 0.15, 170 * intensity, 45, 0.45); break;
        case 'block': this.noise(t, 0.06, 3400, 0.25, 4); this.tone(t, 0.06, 1000, 760, 0.06, 'square'); break;
        case 'arte': this.tone(t, 0.2, 440, 880, 0.07, 'triangle'); break;
        case 'arcane': this.tone(t, 0.55, 220, 990, 0.07, 'sawtooth'); this.noise(t, 0.45, 500, 0.18, 0.6); break;
        case 'cast': this.tone(t, 0.25, 660, 1320, 0.05, 'sine'); this.noise(t, 0.2, 4200, 0.06, 0.5); break;
        case 'break': this.tone(t, 0.18, 900, 300, 0.07, 'square'); this.noise(t, 0.15, 2600, 0.2, 2); break;
        case 'heal': [784, 988, 1175].forEach((hz, i) => this.tone(t + i * 0.05, 0.22, hz, hz, 0.04, 'sine')); break;
        case 'land': this.noise(t, 0.06, 260, 0.15, 1); break;
        case 'target': this.tone(t, 0.05, 1300, 1500, 0.04, 'triangle'); break;
        case 'victory': [523, 659, 784, 1047].forEach((hz, i) => this.tone(t + i * 0.11, 0.3, hz, hz, 0.06, 'triangle')); break;
        case 'defeat': this.tone(t, 0.9, 330, 110, 0.08, 'sawtooth'); this.noise(t, 0.5, 300, 0.2, 0.7); break;
        case 'nope': this.tone(t, 0.12, 220, 160, 0.05, 'square'); break;
      }
    } catch {
      /* ignore audio errors */
    }
  }

  private noise(t: number, dur: number, freq: number, vol: number, q: number): void {
    const ac = this.ctx!;
    if (!this.noiseBuf) {
      this.noiseBuf = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = this.noiseBuf;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(ac.destination);
    src.start(t);
    src.stop(t + dur);
  }

  private tone(t: number, dur: number, f0: number, f1: number, vol: number, type: OscillatorType = 'sine'): void {
    const ac = this.ctx!;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur);
  }
}
