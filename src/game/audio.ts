import type { GameEvent } from './types';

const MELODY: (number | null)[] = [
  0, null, 2, null, 4, 3, 2, null, 0, null, 2, 4, 5, 4, 3, null,
  2, null, 3, 4, 5, null, 4, 3, 2, null, 0, 2, 3, 2, 0, null,
];
const SCALE = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99]; // D 调五声音阶
const BASS = [146.83, 146.83, 164.81, 164.81, 130.81, 130.81, 146.83, 146.83];

/**
 * 纯 Web Audio 合成的声音系统：不依赖任何外部音频文件，可静音并记住偏好。
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicNext = 0;
  private musicStep = 0;
  private musicOn = false;
  private lastPlayed = new Map<string, number>();

  constructor() {
    try {
      this.muted = localStorage.getItem('diaoyu_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get unlocked(): boolean {
    return !!this.ctx;
  }

  /** 必须由用户手势触发一次。 */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.34;
      this.musicBus.connect(this.master);
      // 预生成白噪声
      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      if (ctx.state === 'suspended') void ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('diaoyu_muted', muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, now, 0.03);
    }
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private throttle(key: string, ms: number): boolean {
    const t = performance.now();
    const last = this.lastPlayed.get(key) ?? -99999;
    if (t - last < ms) return true;
    this.lastPlayed.set(key, t);
    return false;
  }

  // ============================ 基础合成器 ============================

  private pluck(freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'triangle', bus = this.sfxBus): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.04);
  }

  private slide(freqA: number, freqB: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', bus = this.sfxBus): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.04);
  }

  private noise(at: number, dur: number, vol: number, filter: BiquadFilterType, freq: number, q = 0.8, bus = this.sfxBus): void {
    const ctx = this.ctx;
    if (!ctx || !bus || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, at);
    f.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f);
    f.connect(gain);
    gain.connect(bus);
    src.start(at);
    src.stop(at + dur + 0.03);
  }

  private drum(at: number, vol = 0.2, low = 100, dur = 0.24, bus = this.sfxBus): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    this.slide(low * 1.35, low * 0.45, at, dur, vol, 'sine', bus);
    this.noise(at, Math.min(0.09, dur), vol * 0.32, 'lowpass', 650, 0.6, bus);
  }

  private horn(freq: number, at: number, dur: number, vol: number, bus = this.sfxBus): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    for (const detune of [-5, 4]) {
      const osc = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, at);
      osc.detune.setValueAtTime(detune, at);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(520, at);
      f.frequency.linearRampToValueAtTime(900, at + 0.2);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), at + 0.12);
      gain.gain.setValueAtTime(Math.max(0.0002, vol), at + dur - 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(f);
      f.connect(gain);
      gain.connect(bus);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }

  // ============================ 界面与战斗音效 ============================

  playUi(kind: 'click' | 'start' | 'open' | 'close' | 'error' | 'star' = 'click'): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    switch (kind) {
      case 'click':
        this.pluck(760, t, 0.09, 0.06, 'triangle');
        break;
      case 'start':
        this.drum(t, 0.24, 92, 0.32);
        this.pluck(392, t + 0.06, 0.22, 0.09, 'triangle');
        this.pluck(587.33, t + 0.16, 0.28, 0.09, 'triangle');
        this.pluck(783.99, t + 0.27, 0.42, 0.08, 'triangle');
        break;
      case 'open':
        this.pluck(523.25, t, 0.15, 0.05);
        this.pluck(659.25, t + 0.05, 0.16, 0.05);
        break;
      case 'close':
        this.pluck(523.25, t, 0.12, 0.05);
        this.pluck(392, t + 0.05, 0.15, 0.05);
        break;
      case 'error':
        this.slide(220, 180, t, 0.14, 0.06, 'triangle');
        this.slide(190, 150, t + 0.08, 0.14, 0.05, 'triangle');
        break;
      case 'star':
        this.pluck(880, t, 0.25, 0.07, 'sine');
        this.pluck(1318.5, t + 0.09, 0.35, 0.06, 'sine');
        break;
    }
  }

  handleEvents(events: GameEvent[]): void {
    if (!this.ctx) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'shot':
          if (ev.kind === 'bolt') {
            if (!this.throttle('bolt', 55)) {
              const t = this.now() + 0.01;
              this.noise(t, 0.06, 0.035, 'highpass', 1700, 0.7);
              this.pluck(680, t, 0.07, 0.035, 'triangle');
            }
          } else if (ev.kind === 'heavy') {
            if (!this.throttle('heavy', 80)) {
              const t = this.now() + 0.01;
              this.slide(320, 160, t, 0.12, 0.07, 'triangle');
              this.noise(t, 0.1, 0.04, 'highpass', 900, 0.7);
            }
          } else if (ev.kind === 'stone') {
            if (!this.throttle('stone', 120)) {
              const t = this.now() + 0.01;
              this.slide(160, 85, t, 0.16, 0.06, 'triangle');
              this.noise(t + 0.04, 0.12, 0.025, 'bandpass', 420, 1);
            }
          } else if (ev.kind === 'firepot') {
            if (!this.throttle('firethrow', 120)) {
              const t = this.now() + 0.01;
              this.noise(t, 0.16, 0.04, 'bandpass', 900, 0.9);
              this.slide(430, 240, t, 0.14, 0.035, 'sine');
            }
          }
          break;
        case 'impact': {
          const t = this.now() + 0.01;
          if (ev.kind === 'stone') {
            if (!this.throttle('stonehit', 90)) {
              this.drum(t, 0.16, 82, 0.26);
              this.noise(t, 0.2, 0.09, 'lowpass', 420, 0.8);
            }
          } else if (ev.kind === 'firepot') {
            if (!this.throttle('firehit', 110)) {
              this.noise(t, 0.3, 0.075, 'bandpass', 760, 0.7);
              this.noise(t + 0.04, 0.22, 0.04, 'highpass', 2400, 0.8);
            }
          } else if (ev.kind === 'heavy') {
            if (!this.throttle('heavyhit', 80)) {
              this.slide(190, 70, t, 0.11, 0.08, 'square');
              this.noise(t, 0.07, 0.04, 'highpass', 2600, 0.8);
            }
          } else if (ev.kind === 'bolt') {
            // 弩箭入肉的短促“笃”声，与命中事件同一帧触发
            if (!this.throttle('bolthit', 45)) {
              this.noise(t, 0.035, 0.022, 'highpass', 2100, 0.8);
              this.pluck(820, t, 0.055, 0.022, 'triangle');
            }
          }
          break;
        }
        case 'death':
          if (ev.boss) {
            const t = this.now() + 0.02;
            this.drum(t, 0.4, 70, 0.6);
            this.horn(146.83, t + 0.1, 1.2, 0.1);
            this.noise(t + 0.1, 0.9, 0.18, 'lowpass', 500, 0.7);
            [0, 2, 4, 5, 7].forEach((n, i) => this.pluck(SCALE[n] * 2, t + 0.35 + i * 0.11, 0.5, 0.08, 'triangle'));
          } else if (!this.throttle('death', 65)) {
            const t = this.now() + 0.01;
            this.pluck(988, t, 0.12, 0.045, 'sine');
            this.pluck(1318.5, t + 0.05, 0.16, 0.04, 'sine');
          }
          break;
        case 'gateHit': {
          const t = this.now() + 0.01;
          this.drum(t, ev.boss ? 0.42 : 0.24, ev.boss ? 58 : 76, ev.boss ? 0.55 : 0.3);
          this.noise(t, 0.22, 0.12, 'lowpass', 300, 0.7);
          this.slide(300, 180, t + 0.03, 0.2, 0.06, 'sawtooth');
          break;
        }
        case 'deploy': {
          const t = this.now() + 0.01;
          this.pluck(523.25, t, 0.14, 0.07);
          this.pluck(659.25, t + 0.06, 0.16, 0.065);
          this.pluck(783.99, t + 0.12, 0.22, 0.06);
          break;
        }
        case 'upgrade': {
          const t = this.now() + 0.01;
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.pluck(f, t + i * 0.055, 0.24 - i * 0.02, 0.07));
          break;
        }
        case 'sell':
          this.pluck(587.33, this.now() + 0.01, 0.14, 0.055);
          this.pluck(440, this.now() + 0.07, 0.18, 0.05);
          break;
        case 'warcry': {
          const t = this.now() + 0.01;
          this.drum(t, 0.36, 72, 0.4);
          this.drum(t + 0.2, 0.34, 72, 0.4);
          this.drum(t + 0.4, 0.4, 64, 0.55);
          this.horn(146.83, t + 0.18, 1.0, 0.09);
          this.horn(220, t + 0.3, 1.2, 0.075);
          this.noise(t, 0.5, 0.06, 'highpass', 1600, 0.7);
          break;
        }
        case 'waveStart': {
          const t = this.now() + 0.01;
          if (ev.boss) {
            this.horn(110, t, 1.6, 0.12);
            this.horn(164.81, t + 0.25, 1.5, 0.09);
            this.drum(t, 0.3, 64, 0.45);
            this.drum(t + 0.35, 0.26, 64, 0.4);
          } else {
            this.pluck(196, t, 0.7, 0.12, 'triangle');
            this.pluck(293.66, t + 0.02, 0.55, 0.06, 'sine');
            this.drum(t, 0.14, 86, 0.22);
          }
          break;
        }
        case 'bossSpawn': {
          const t = this.now() + 0.02;
          this.horn(73.42, t, 1.8, 0.13);
          this.horn(110, t + 0.15, 1.6, 0.09);
          this.drum(t, 0.32, 60, 0.5);
          this.noise(t, 0.8, 0.08, 'lowpass', 260, 0.6);
          break;
        }
        case 'bossEnrage': {
          const t = this.now() + 0.01;
          this.horn(92.5, t, 1.0, 0.12);
          this.noise(t, 0.7, 0.13, 'lowpass', 320, 0.7);
          this.drum(t, 0.32, 58, 0.45);
          break;
        }
        case 'enemyShot':
          // 弓骑手放冷箭：轻而短的弓弦声（落点与击晕在箭飞行结束时结算）
          if (!this.throttle('enemyshot', 70)) {
            const t = this.now() + 0.02;
            this.noise(t, 0.06, 0.03, 'highpass', 1500, 0.7);
            this.pluck(520, t, 0.08, 0.028, 'triangle');
          }
          break;
        case 'stun':
          if (!this.throttle('stun', 130)) {
            const t = this.now() + 0.02;
            this.slide(540, 330, t, 0.2, ev.defenderId ? 0.045 : 0.035, 'sine');
          }
          break;
        case 'combo':
          this.pluck(1174.66, this.now() + 0.01, 0.2, 0.05, 'sine');
          this.pluck(1567.98, this.now() + 0.07, 0.24, 0.045, 'sine');
          break;
        case 'healPulse': {
          const t = this.now() + 0.01;
          this.pluck(659.25, t, 0.3, 0.03, 'sine');
          this.pluck(783.99, t + 0.1, 0.3, 0.03, 'sine');
          break;
        }
        case 'victory': {
          const t = this.now() + 0.15;
          this.drum(t, 0.36, 74, 0.45);
          const notes = [293.66, 392, 440, 587.33, 659.25, 783.99, 880, 1174.66];
          notes.forEach((f, i) => {
            this.pluck(f, t + 0.15 + i * 0.1, 0.45, 0.075, i % 2 === 0 ? 'triangle' : 'sine');
            this.pluck(f * 0.5, t + 0.15 + i * 0.1, 0.5, 0.04, 'sine');
          });
          this.horn(146.83, t + 0.55, 1.4, 0.07);
          break;
        }
        case 'defeat': {
          const t = this.now() + 0.08;
          this.horn(110, t, 1.0, 0.09);
          this.horn(82.41, t + 0.4, 1.4, 0.09);
          this.pluck(293.66, t, 0.5, 0.06);
          this.pluck(220, t + 0.3, 0.6, 0.06);
          this.pluck(164.81, t + 0.65, 0.9, 0.06);
          this.drum(t, 0.24, 62, 0.5);
          break;
        }
        default:
          break;
      }
    }
  }

  // ============================ 背景音乐 ============================

  startMusic(): void {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.musicStep = 0;
    this.musicNext = this.ctx.currentTime + 0.12;
    this.scheduleMusic();
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 110);
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer != null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn || !this.musicBus) return;
    const stepDur = 0.25; // 60 BPM，八分音符律动；听感舒缓
    let guard = 0;
    while (this.musicNext < ctx.currentTime + 0.4 && guard++ < 16) {
      this.scheduleMusicStep(this.musicStep, this.musicNext);
      this.musicStep = (this.musicStep + 1) % 32;
      this.musicNext += stepDur;
    }
  }

  private scheduleMusicStep(step: number, at: number): void {
    if (!this.musicBus) return;
    const melody = MELODY[step];
    if (melody != null) {
      const f = SCALE[melody];
      this.pluck(f, at, 0.5, 0.13, 'triangle', this.musicBus);
      this.pluck(f * 2, at + 0.012, 0.3, 0.035, 'sine', this.musicBus);
    }
    // 低音
    if (step % 8 === 0) {
      const bass = BASS[(step / 8) % BASS.length];
      this.pluck(bass, at, 1.4, 0.11, 'sine', this.musicBus);
      this.pluck(bass * 0.5, at, 1.6, 0.08, 'sine', this.musicBus);
    }
    // 战鼓节奏
    if (step % 8 === 0) this.drum(at, 0.2, 86, 0.28, this.musicBus);
    if (step % 8 === 4) this.drum(at, 0.13, 96, 0.2, this.musicBus);
    if (step % 8 === 6) this.drum(at, 0.07, 120, 0.14, this.musicBus);
    if (step % 16 === 14) this.noise(at, 0.08, 0.025, 'highpass', 3000, 0.8, this.musicBus);
    // 每 16 步一次木质梆子
    if (step % 16 === 0) this.pluck(1174.66, at, 0.12, 0.04, 'sine', this.musicBus);
  }
}
