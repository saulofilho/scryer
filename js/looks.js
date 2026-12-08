// Starting points, each after a Sleepy Circuits video pack the look was studied from.
// A value is either a base number or [base, mod source, amount].
// Anything not listed goes back to its default.

export const LOOKS = {
  'goopy': {
    note: 'after Goopy Gradients (particlesintowaves): melting RGB contour bands',
    gens: ['goo', 'blob'],
    selects: { blend: 'mix', mirror: 'off' },
    params: {
      feedback: 0.9, zoom: 0.15, rotate: 0.05, hue: 0.2, warp: 0.3,
      smear: 0.6, bands: 0.5, tear: [0.05, 'bass', 0.3], inject: 0.15,
    },
  },
  'moving inward': {
    note: 'after Moving Inward (Mystic Circuits): mirrored shapes, stepped rainbow trails',
    gens: ['diamonds', 'rings'],
    selects: { blend: 'lighten', mirror: 'mirror x' },
    params: {
      feedback: 0.45, zoom: [0.45, 'bass', 0.2], rotate: 0, drift: 0, hue: 0.12,
      warp: 0, smear: 0, bands: 0, steps: 0.7, split: 0.3, inject: 0.8, key: 0.15,
    },
  },
  'red green blue': {
    note: 'after Red Green Blue (Kid Kadian): thin neon lines, channels pulled apart',
    gens: ['neon', 'spectrum'],
    selects: { blend: 'lighten', mirror: 'mirror x' },
    params: {
      feedback: 0.62, zoom: 0.2, rotate: 0, drift: 0, hue: 0, warp: 0,
      smear: 0, bands: 0, split: [0.6, 'bass', 0.2], inject: 0.9, key: 0.25,
    },
  },
  'de-synced': {
    note: 'after De-Synced (mute.fx): analog video losing its sync',
    gens: ['blob', 'static'],
    selects: { blend: 'mix', mirror: 'off' },
    params: {
      feedback: 0.5, zoom: 0, rotate: 0, drift: 0, hue: 0, warp: 0, smear: 0.1,
      bands: 0, tear: 0.6, inject: 0.5, xfade: 0.3, desync: [0.6, 'level', 0.3],
    },
  },
  'organized noise': {
    note: 'after Organized Noise (particlesintowaves): 1-bit noise fields',
    gens: ['static', 'scope'],
    selects: { blend: 'mix', mirror: 'off' },
    params: {
      feedback: 0.35, zoom: 0.05, rotate: 0, drift: 0, hue: 0, warp: 0, smear: 0.4,
      bands: 0, tear: 0.3, inject: 0.8, scaleA: [0.6, 'lfo1', 0.3], lfo1rate: 0.1,
    },
  },
};
