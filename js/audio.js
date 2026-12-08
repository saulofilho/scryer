// Audio in: mic or a file → analyser → spectrum, waveform and four 0..1 bands.

export class AudioIn {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.dest = null; // feeds the recorder
    this.node = null;
    this.stream = null;
    this.el = null;
    this.fft = new Uint8Array(512);
    this.wave = new Uint8Array(512).fill(128);
    this.bands = { bass: 0, mid: 0, high: 0, level: 0 };
    this.floor = { bass: null, mid: null, high: null, level: null };
    this.peak = { bass: 0.05, mid: 0.05, high: 0.05, level: 0.05 };
    this.active = false;
    this.label = 'off';
  }

  async ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.55;
      this.dest = this.ctx.createMediaStreamDestination();
    }
    await this.ctx.resume();
  }

  async mic() {
    await this.ensure();
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.node = this.ctx.createMediaStreamSource(this.stream);
    this.node.connect(this.analyser);
    this.node.connect(this.dest); // not to the speakers: no howl
    this.active = true;
    this.label = 'mic';
  }

  async file(f) {
    await this.ensure();
    this.stop();
    const el = document.createElement('audio');
    el.src = URL.createObjectURL(f);
    el.loop = true;
    this.el = el;
    this.node = this.ctx.createMediaElementSource(el);
    this.node.connect(this.analyser);
    this.node.connect(this.ctx.destination);
    this.node.connect(this.dest);
    await el.play();
    this.active = true;
    this.label = f.name;
  }

  stop() {
    if (this.node) { this.node.disconnect(); this.node = null; }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    if (this.el) { this.el.pause(); URL.revokeObjectURL(this.el.src); this.el = null; }
    this.active = false;
    this.label = 'off';
    this.fft.fill(0);
    this.wave.fill(128);
  }

  tracks() {
    return this.active && this.dest ? this.dest.stream.getAudioTracks() : [];
  }

  update() {
    if (!this.active) {
      for (const k in this.bands) this.bands[k] *= 0.9;
      return;
    }
    const a = this.analyser;
    a.getByteFrequencyData(this.fft);
    a.getByteTimeDomainData(this.wave);
    const hz = this.ctx.sampleRate / a.fftSize;
    const band = (lo, hi) => {
      const i0 = Math.max(1, Math.round(lo / hz));
      const i1 = Math.max(i0 + 1, Math.round(hi / hz));
      let s = 0;
      for (let i = i0; i < i1; i++) s += this.fft[i];
      return s / (i1 - i0) / 255;
    };
    let rms = 0;
    for (const w of this.wave) { const x = (w - 128) / 128; rms += x * x; }
    const raw = {
      bass: band(30, 150),
      mid: band(150, 2000),
      high: band(2000, 10000),
      level: Math.sqrt(rms / this.wave.length),
    };
    // Auto-ranging: a floor that drops at once and rises slowly, a peak that
    // jumps at once and falls slowly. Any input level ends up using 0..1.
    for (const k in raw) {
      const r = raw[k];
      let fl = this.floor[k] ?? r;
      fl = r < fl ? r : fl + (r - fl) * 0.004;
      this.floor[k] = fl;
      this.peak[k] = Math.max(r, this.peak[k] * 0.997, fl + 0.05);
      const n = Math.pow(Math.min(1, Math.max(0, (r - fl) / (this.peak[k] - fl))), 1.3);
      const b = this.bands[k];
      this.bands[k] = n > b ? b + (n - b) * 0.7 : b + (n - b) * 0.18;
    }
  }
}
