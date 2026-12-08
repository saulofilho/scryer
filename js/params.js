// Parameters and the modulation matrix: value = base + amount × source × range.

export const MOD_SOURCES = ['none', 'bass', 'mid', 'high', 'level', 'lfo1', 'lfo2'];
export const LFO_SHAPES = ['sine', 'tri', 'saw', 'square', 'random'];

export const GROUPS = [
  ['loop', 'Loop'],
  ['mix', 'Mix'],
  ['out', 'Output'],
  ['A', 'Channel A'],
  ['B', 'Channel B'],
  ['lfo', 'LFOs'],
];

export const PARAMS = [
  { id: 'feedback', label: 'Feedback', group: 'loop', min: 0, max: 1, def: 0.85 },
  { id: 'zoom', label: 'Zoom', group: 'loop', min: -1, max: 1, def: 0.25 },
  { id: 'rotate', label: 'Rotate', group: 'loop', min: -1, max: 1, def: 0.1 },
  { id: 'drift', label: 'Drift', group: 'loop', min: 0, max: 1, def: 0.2 },
  { id: 'hue', label: 'Hue shift', group: 'loop', min: -1, max: 1, def: 0.15 },
  { id: 'warp', label: 'Warp', group: 'loop', min: 0, max: 1, def: 0.1 },
  { id: 'smear', label: 'Smear', group: 'loop', min: -1, max: 1, def: 0.3 },
  { id: 'bands', label: 'Bands', group: 'loop', min: 0, max: 1, def: 0.2 },
  { id: 'tear', label: 'Tear', group: 'loop', min: 0, max: 1, def: 0 },
  { id: 'split', label: 'RGB split', group: 'loop', min: -1, max: 1, def: 0 },
  { id: 'steps', label: 'Steps', group: 'loop', min: 0, max: 1, def: 0 },
  { id: 'inject', label: 'Inject', group: 'mix', min: 0, max: 1, def: 0.2 },
  { id: 'key', label: 'Luma key', group: 'mix', min: 0, max: 1, def: 0 },
  { id: 'xfade', label: 'A ↔ B', group: 'mix', min: 0, max: 1, def: 0 },
  { id: 'desync', label: 'Desync', group: 'out', min: 0, max: 1, def: 0 },
  { id: 'speedA', label: 'Speed', group: 'A', min: 0, max: 3, def: 1 },
  { id: 'scaleA', label: 'Scale', group: 'A', min: 0.2, max: 3, def: 1 },
  { id: 'speedB', label: 'Speed', group: 'B', min: 0, max: 3, def: 1 },
  { id: 'scaleB', label: 'Scale', group: 'B', min: 0.2, max: 3, def: 1 },
  { id: 'lfo1rate', label: 'LFO 1 rate', group: 'lfo', min: 0.01, max: 4, def: 0.25 },
  { id: 'lfo2rate', label: 'LFO 2 rate', group: 'lfo', min: 0.01, max: 4, def: 0.07 },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function lfoValue(shape, ph, sh) {
  const f = ph % 1;
  switch (shape) {
    case 'tri': return 1 - Math.abs(f * 2 - 1);
    case 'saw': return f;
    case 'square': return f < 0.5 ? 1 : 0;
    case 'random': return sh;
    default: return 0.5 + 0.5 * Math.sin(f * Math.PI * 2);
  }
}

export class Mods {
  constructor() {
    this.state = {};
    this.values = {};
    for (const p of PARAMS) {
      this.state[p.id] = { base: p.def, src: 'none', amt: 0 };
      this.values[p.id] = p.def;
    }
    this.lfos = [
      { ph: 0, sh: Math.random(), shape: 'sine' },
      { ph: 0.3, sh: Math.random(), shape: 'tri' },
    ];
    this.src = Object.fromEntries(MOD_SOURCES.map((s) => [s, 0]));
  }

  update(dt, bands) {
    Object.assign(this.src, bands);
    this.lfos.forEach((L, i) => {
      const prev = L.ph;
      L.ph += this.values[`lfo${i + 1}rate`] * dt;
      if (Math.floor(L.ph) !== Math.floor(prev)) L.sh = Math.random();
      this.src[`lfo${i + 1}`] = lfoValue(L.shape, L.ph, L.sh);
    });
    for (const p of PARAMS) {
      const s = this.state[p.id];
      const v = s.base + s.amt * (this.src[s.src] || 0) * (p.max - p.min);
      this.values[p.id] = clamp(v, p.min, p.max);
    }
  }
}
