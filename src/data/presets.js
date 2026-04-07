export const PATCH_VERSION = 2

export const FAMILY_ORDER = ['drums', 'bass', 'melody', 'pad', 'fx']

export const FAMILY_LABELS = {
  drums: 'DRUMS',
  bass: 'BASS',
  melody: 'MELODY',
  pad: 'PAD',
  fx: 'FX',
}

export const OSCILLATOR_OPTIONS = [
  { id: 'sine', label: 'SIN' },
  { id: 'triangle', label: 'TRI' },
  { id: 'saw', label: 'SAW' },
  { id: 'square', label: 'PUL' },
]

export const FILTER_OPTIONS = [
  { id: 'lowpass', label: 'LP' },
  { id: 'bandpass', label: 'BP' },
  { id: 'highpass', label: 'HP' },
]

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function createPrng(seed) {
  let state = (seed >>> 0) || 1

  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

function numericSeed(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value >>> 0
  }

  if (typeof value === 'string') {
    let hash = 0

    for (let index = 0; index < value.length; index += 1) {
      hash = Math.imul(31, hash) + value.charCodeAt(index)
      hash |= 0
    }

    return hash >>> 0
  }

  return Date.now() >>> 0
}

const FAMILY_BASES = {
  drums: {
    rootNote: 48,
    durationMs: 420,
    tags: ['DRUM'],
    source: {
      oscA: 'sine',
      oscB: 'triangle',
      detuneCents: 4,
      noise: 0.18,
      subLevel: 0.28,
      mix: 0.66,
      clickLevel: 0.36,
      clickTone: 0.62,
      fmAmount: 0.04,
      fmRatio: 1.5,
      unison: 1,
    },
    filter: {
      mode: 'lowpass',
      cutoff: 0.46,
      resonance: 0.18,
      envAmount: 0.18,
    },
    envelope: {
      attackMs: 1,
      decayMs: 160,
      sustain: 0.12,
      releaseMs: 90,
    },
    motion: {
      transient: 0.74,
      body: 0.52,
      pitchSweep: 0.58,
      punch: 0.52,
      drift: 0.08,
      wobble: 0.02,
    },
    fx: {
      drive: 0.28,
      chorusMix: 0,
      chorusDepth: 0,
      delayMix: 0,
      delayTimeMs: 80,
      reverbMix: 0.05,
      tailMs: 120,
    },
    output: {
      gainDb: -2,
      normalize: true,
      trimStartMs: 0,
      trimEndMs: 0,
      fadeInMs: 0,
      fadeOutMs: 10,
      filenameTemplate: '{family}-{name}-{note}-{variation}-{timestamp}',
    },
  },
  bass: {
    rootNote: 36,
    durationMs: 820,
    tags: ['BASS'],
    source: {
      oscA: 'saw',
      oscB: 'square',
      detuneCents: 14,
      noise: 0.04,
      subLevel: 0.38,
      mix: 0.58,
      clickLevel: 0.04,
      clickTone: 0.42,
      fmAmount: 0.12,
      fmRatio: 2,
      unison: 2,
    },
    filter: {
      mode: 'lowpass',
      cutoff: 0.38,
      resonance: 0.26,
      envAmount: 0.26,
    },
    envelope: {
      attackMs: 4,
      decayMs: 220,
      sustain: 0.62,
      releaseMs: 160,
    },
    motion: {
      transient: 0.36,
      body: 0.78,
      pitchSweep: 0.14,
      punch: 0.22,
      drift: 0.12,
      wobble: 0.14,
    },
    fx: {
      drive: 0.22,
      chorusMix: 0.04,
      chorusDepth: 0.05,
      delayMix: 0,
      delayTimeMs: 90,
      reverbMix: 0.03,
      tailMs: 110,
    },
    output: {
      gainDb: -3,
      normalize: true,
      trimStartMs: 0,
      trimEndMs: 0,
      fadeInMs: 0,
      fadeOutMs: 14,
      filenameTemplate: '{family}-{name}-{note}-{variation}-{timestamp}',
    },
  },
  melody: {
    rootNote: 69,
    durationMs: 920,
    tags: ['MELODY'],
    source: {
      oscA: 'triangle',
      oscB: 'saw',
      detuneCents: 10,
      noise: 0.06,
      subLevel: 0.06,
      mix: 0.58,
      clickLevel: 0.08,
      clickTone: 0.68,
      fmAmount: 0.08,
      fmRatio: 3,
      unison: 2,
    },
    filter: {
      mode: 'bandpass',
      cutoff: 0.58,
      resonance: 0.34,
      envAmount: 0.28,
    },
    envelope: {
      attackMs: 3,
      decayMs: 190,
      sustain: 0.3,
      releaseMs: 220,
    },
    motion: {
      transient: 0.52,
      body: 0.46,
      pitchSweep: 0.08,
      punch: 0.2,
      drift: 0.18,
      wobble: 0.12,
    },
    fx: {
      drive: 0.12,
      chorusMix: 0.08,
      chorusDepth: 0.08,
      delayMix: 0.14,
      delayTimeMs: 180,
      reverbMix: 0.1,
      tailMs: 240,
    },
    output: {
      gainDb: -4,
      normalize: true,
      trimStartMs: 0,
      trimEndMs: 0,
      fadeInMs: 0,
      fadeOutMs: 22,
      filenameTemplate: '{family}-{name}-{note}-{variation}-{timestamp}',
    },
  },
  pad: {
    rootNote: 57,
    durationMs: 2200,
    tags: ['PAD'],
    source: {
      oscA: 'saw',
      oscB: 'triangle',
      detuneCents: 18,
      noise: 0.05,
      subLevel: 0.16,
      mix: 0.5,
      clickLevel: 0,
      clickTone: 0.3,
      fmAmount: 0.05,
      fmRatio: 2,
      unison: 4,
    },
    filter: {
      mode: 'lowpass',
      cutoff: 0.54,
      resonance: 0.22,
      envAmount: 0.18,
    },
    envelope: {
      attackMs: 180,
      decayMs: 420,
      sustain: 0.72,
      releaseMs: 640,
    },
    motion: {
      transient: 0.12,
      body: 0.88,
      pitchSweep: 0.02,
      punch: 0.06,
      drift: 0.28,
      wobble: 0.26,
    },
    fx: {
      drive: 0.08,
      chorusMix: 0.24,
      chorusDepth: 0.24,
      delayMix: 0.08,
      delayTimeMs: 210,
      reverbMix: 0.18,
      tailMs: 420,
    },
    output: {
      gainDb: -6,
      normalize: true,
      trimStartMs: 0,
      trimEndMs: 0,
      fadeInMs: 0,
      fadeOutMs: 30,
      filenameTemplate: '{family}-{name}-{note}-{variation}-{timestamp}',
    },
  },
  fx: {
    rootNote: 48,
    durationMs: 1800,
    tags: ['FX'],
    source: {
      oscA: 'sine',
      oscB: 'triangle',
      detuneCents: 8,
      noise: 0.3,
      subLevel: 0.12,
      mix: 0.52,
      clickLevel: 0.14,
      clickTone: 0.78,
      fmAmount: 0.1,
      fmRatio: 4,
      unison: 2,
    },
    filter: {
      mode: 'highpass',
      cutoff: 0.62,
      resonance: 0.22,
      envAmount: 0.24,
    },
    envelope: {
      attackMs: 18,
      decayMs: 420,
      sustain: 0.58,
      releaseMs: 320,
    },
    motion: {
      transient: 0.42,
      body: 0.54,
      pitchSweep: 0.46,
      punch: 0.4,
      drift: 0.2,
      wobble: 0.22,
    },
    fx: {
      drive: 0.18,
      chorusMix: 0.06,
      chorusDepth: 0.08,
      delayMix: 0.1,
      delayTimeMs: 160,
      reverbMix: 0.14,
      tailMs: 360,
    },
    output: {
      gainDb: -4,
      normalize: true,
      trimStartMs: 0,
      trimEndMs: 0,
      fadeInMs: 0,
      fadeOutMs: 26,
      filenameTemplate: '{family}-{name}-{note}-{variation}-{timestamp}',
    },
  },
}

function mergePatch(base, overrides) {
  return {
    version: PATCH_VERSION,
    id: overrides.id,
    name: overrides.name,
    family: overrides.family,
    subtype: overrides.subtype,
    rootNote: overrides.rootNote ?? base.rootNote,
    durationMs: overrides.durationMs ?? base.durationMs,
    tags: [...new Set([...(base.tags ?? []), ...(overrides.tags ?? [])])],
    favorite: overrides.favorite ?? false,
    seed: overrides.seed ?? numericSeed(overrides.id ?? overrides.name ?? Date.now()),
    mutationIndex: overrides.mutationIndex ?? 0,
    source: {
      ...base.source,
      ...(overrides.source ?? {}),
    },
    filter: {
      ...base.filter,
      ...(overrides.filter ?? {}),
    },
    envelope: {
      ...base.envelope,
      ...(overrides.envelope ?? {}),
    },
    motion: {
      ...base.motion,
      ...(overrides.motion ?? {}),
    },
    fx: {
      ...base.fx,
      ...(overrides.fx ?? {}),
    },
    output: {
      ...base.output,
      ...(overrides.output ?? {}),
    },
  }
}

function makePreset(overrides) {
  return {
    id: overrides.id,
    name: overrides.name,
    family: overrides.family,
    subtype: overrides.subtype,
    builtIn: true,
    patch: mergePatch(FAMILY_BASES[overrides.family], overrides),
  }
}

export const BUILTIN_PRESETS = [
  makePreset({
    id: 'builtin-drums-floor-kick',
    name: 'FLOOR KICK',
    family: 'drums',
    subtype: 'kick',
    rootNote: 38,
    durationMs: 520,
    tags: ['KICK', 'LOW'],
    source: { oscA: 'sine', oscB: 'triangle', noise: 0.06, subLevel: 0.38, clickLevel: 0.24 },
    filter: { mode: 'lowpass', cutoff: 0.34, resonance: 0.08, envAmount: 0.24 },
    envelope: { decayMs: 210, sustain: 0.06, releaseMs: 70 },
    motion: { transient: 0.82, body: 0.62, pitchSweep: 0.86, punch: 0.72 },
    fx: { drive: 0.42, reverbMix: 0.02, tailMs: 90 },
  }),
  makePreset({
    id: 'builtin-drums-click-kick',
    name: 'CLICK KICK',
    family: 'drums',
    subtype: 'kick',
    rootNote: 41,
    durationMs: 380,
    tags: ['KICK', 'CLICK'],
    source: { oscA: 'sine', oscB: 'square', noise: 0.12, subLevel: 0.24, clickLevel: 0.48, clickTone: 0.84 },
    filter: { cutoff: 0.42, resonance: 0.12 },
    envelope: { decayMs: 130, releaseMs: 55 },
    motion: { transient: 0.92, body: 0.42, pitchSweep: 0.72, punch: 0.84 },
    fx: { drive: 0.5, tailMs: 70 },
  }),
  makePreset({
    id: 'builtin-drums-soft-kick',
    name: 'SOFT KICK',
    family: 'drums',
    subtype: 'kick',
    rootNote: 36,
    durationMs: 620,
    tags: ['KICK', 'ROUND'],
    source: { oscA: 'sine', oscB: 'triangle', noise: 0.04, subLevel: 0.42, clickLevel: 0.1 },
    filter: { cutoff: 0.28, resonance: 0.05 },
    envelope: { decayMs: 260, releaseMs: 110 },
    motion: { transient: 0.56, body: 0.7, pitchSweep: 0.64, punch: 0.38 },
    fx: { drive: 0.18, tailMs: 120 },
  }),
  makePreset({
    id: 'builtin-drums-steel-snare',
    name: 'STEEL SNARE',
    family: 'drums',
    subtype: 'snare',
    rootNote: 56,
    durationMs: 420,
    tags: ['SNARE', 'BRIGHT'],
    source: { oscA: 'triangle', oscB: 'square', noise: 0.52, subLevel: 0.06, clickLevel: 0.22 },
    filter: { mode: 'highpass', cutoff: 0.64, resonance: 0.24 },
    envelope: { decayMs: 140, releaseMs: 90 },
    motion: { transient: 0.84, body: 0.34, pitchSweep: 0.18, punch: 0.62 },
    fx: { drive: 0.24, reverbMix: 0.07, tailMs: 110 },
  }),
  makePreset({
    id: 'builtin-drums-dust-snare',
    name: 'DUST SNARE',
    family: 'drums',
    subtype: 'snare',
    rootNote: 53,
    durationMs: 500,
    tags: ['SNARE', 'NOISE'],
    source: { oscA: 'triangle', oscB: 'triangle', noise: 0.62, subLevel: 0.02, clickLevel: 0.16 },
    filter: { mode: 'highpass', cutoff: 0.56, resonance: 0.18 },
    envelope: { decayMs: 180, releaseMs: 120 },
    motion: { transient: 0.74, body: 0.42, pitchSweep: 0.1, punch: 0.46 },
    fx: { drive: 0.18, reverbMix: 0.1, tailMs: 140 },
  }),
  makePreset({
    id: 'builtin-drums-tight-hat',
    name: 'TIGHT HAT',
    family: 'drums',
    subtype: 'hat',
    rootNote: 78,
    durationMs: 110,
    tags: ['HAT', 'TIGHT'],
    source: { oscA: 'square', oscB: 'square', noise: 0.82, subLevel: 0, clickLevel: 0.22 },
    filter: { mode: 'highpass', cutoff: 0.84, resonance: 0.12 },
    envelope: { decayMs: 48, sustain: 0.02, releaseMs: 18 },
    motion: { transient: 0.9, body: 0.16, pitchSweep: 0.04, punch: 0.7 },
    fx: { drive: 0.12, tailMs: 25 },
  }),
  makePreset({
    id: 'builtin-drums-open-hat',
    name: 'OPEN HAT',
    family: 'drums',
    subtype: 'hat',
    rootNote: 76,
    durationMs: 460,
    tags: ['HAT', 'OPEN'],
    source: { oscA: 'square', oscB: 'triangle', noise: 0.76, subLevel: 0, clickLevel: 0.14 },
    filter: { mode: 'highpass', cutoff: 0.78, resonance: 0.18 },
    envelope: { decayMs: 120, sustain: 0.1, releaseMs: 90 },
    motion: { transient: 0.76, body: 0.34, pitchSweep: 0.03, punch: 0.48 },
    fx: { drive: 0.14, reverbMix: 0.04, tailMs: 90 },
  }),
  makePreset({
    id: 'builtin-drums-wide-clap',
    name: 'WIDE CLAP',
    family: 'drums',
    subtype: 'clap',
    rootNote: 63,
    durationMs: 340,
    tags: ['CLAP', 'WIDE'],
    source: { oscA: 'triangle', oscB: 'square', noise: 0.7, subLevel: 0, clickLevel: 0.18 },
    filter: { mode: 'highpass', cutoff: 0.68, resonance: 0.2 },
    envelope: { decayMs: 110, releaseMs: 85 },
    motion: { transient: 0.88, body: 0.24, pitchSweep: 0.05, punch: 0.66 },
    fx: { drive: 0.22, reverbMix: 0.08, tailMs: 120 },
  }),
  makePreset({
    id: 'builtin-drums-rim-perc',
    name: 'RIM PERC',
    family: 'drums',
    subtype: 'perc',
    rootNote: 74,
    durationMs: 180,
    tags: ['PERC', 'RIM'],
    source: { oscA: 'triangle', oscB: 'sine', noise: 0.18, subLevel: 0, clickLevel: 0.28 },
    filter: { mode: 'bandpass', cutoff: 0.7, resonance: 0.4 },
    envelope: { decayMs: 70, releaseMs: 22 },
    motion: { transient: 0.94, body: 0.14, pitchSweep: 0.08, punch: 0.76 },
    fx: { drive: 0.15, tailMs: 40 },
  }),
  makePreset({
    id: 'builtin-drums-low-tom',
    name: 'LOW TOM',
    family: 'drums',
    subtype: 'tom',
    rootNote: 43,
    durationMs: 420,
    tags: ['TOM', 'LOW'],
    source: { oscA: 'sine', oscB: 'triangle', noise: 0.1, subLevel: 0.22, clickLevel: 0.12 },
    filter: { mode: 'lowpass', cutoff: 0.36, resonance: 0.12 },
    envelope: { decayMs: 170, releaseMs: 80 },
    motion: { transient: 0.76, body: 0.58, pitchSweep: 0.48, punch: 0.52 },
    fx: { drive: 0.18, tailMs: 70 },
  }),
  makePreset({
    id: 'builtin-bass-sub-pressure',
    name: 'SUB PRESSURE',
    family: 'bass',
    subtype: 'sub',
    rootNote: 33,
    durationMs: 900,
    tags: ['SUB', 'DEEP'],
    source: { oscA: 'sine', oscB: 'triangle', detuneCents: 2, noise: 0.02, subLevel: 0.48, unison: 1 },
    filter: { cutoff: 0.28, resonance: 0.08 },
    envelope: { decayMs: 220, sustain: 0.78, releaseMs: 150 },
    motion: { transient: 0.24, body: 0.92, pitchSweep: 0.06, wobble: 0.02 },
    fx: { drive: 0.16, reverbMix: 0, tailMs: 60 },
  }),
  makePreset({
    id: 'builtin-bass-reese-line',
    name: 'REESE LINE',
    family: 'bass',
    subtype: 'reese',
    rootNote: 36,
    durationMs: 1200,
    tags: ['REESE', 'WIDE'],
    source: { oscA: 'saw', oscB: 'saw', detuneCents: 22, noise: 0.04, subLevel: 0.2, unison: 3 },
    filter: { cutoff: 0.34, resonance: 0.2 },
    envelope: { sustain: 0.74, releaseMs: 210 },
    motion: { transient: 0.34, body: 0.82, pitchSweep: 0.06, wobble: 0.2 },
    fx: { drive: 0.3, chorusMix: 0.08, chorusDepth: 0.1, tailMs: 90 },
  }),
  makePreset({
    id: 'builtin-bass-pulse-stab',
    name: 'PULSE STAB',
    family: 'bass',
    subtype: 'pulse',
    rootNote: 40,
    durationMs: 520,
    tags: ['PULSE', 'STAB'],
    source: { oscA: 'square', oscB: 'triangle', detuneCents: 8, subLevel: 0.14, clickLevel: 0.06 },
    filter: { cutoff: 0.42, resonance: 0.18 },
    envelope: { decayMs: 120, sustain: 0.28, releaseMs: 70 },
    motion: { transient: 0.62, body: 0.42, pitchSweep: 0.14, punch: 0.36 },
    fx: { drive: 0.22, tailMs: 45 },
  }),
  makePreset({
    id: 'builtin-bass-acid-bite',
    name: 'ACID BITE',
    family: 'bass',
    subtype: 'acid',
    rootNote: 43,
    durationMs: 760,
    tags: ['ACID', 'EDGE'],
    source: { oscA: 'saw', oscB: 'square', detuneCents: 10, noise: 0.02, subLevel: 0.12, fmAmount: 0.2 },
    filter: { cutoff: 0.46, resonance: 0.54, envAmount: 0.44 },
    envelope: { attackMs: 2, decayMs: 150, sustain: 0.24, releaseMs: 120 },
    motion: { transient: 0.74, body: 0.34, pitchSweep: 0.18, punch: 0.28 },
    fx: { drive: 0.28, tailMs: 65 },
  }),
  makePreset({
    id: 'builtin-bass-fm-growl',
    name: 'FM GROWL',
    family: 'bass',
    subtype: 'fm',
    rootNote: 38,
    durationMs: 980,
    tags: ['FM', 'GROWL'],
    source: { oscA: 'triangle', oscB: 'square', detuneCents: 12, noise: 0.08, subLevel: 0.18, fmAmount: 0.34, fmRatio: 2.8 },
    filter: { mode: 'bandpass', cutoff: 0.42, resonance: 0.34, envAmount: 0.32 },
    envelope: { sustain: 0.58, releaseMs: 170 },
    motion: { transient: 0.44, body: 0.72, pitchSweep: 0.22, wobble: 0.22 },
    fx: { drive: 0.34, tailMs: 80 },
  }),
  makePreset({
    id: 'builtin-melody-glass-pluck',
    name: 'GLASS PLUCK',
    family: 'melody',
    subtype: 'pluck',
    rootNote: 69,
    durationMs: 720,
    tags: ['PLUCK', 'GLASS'],
    source: { oscA: 'triangle', oscB: 'saw', detuneCents: 10, noise: 0.08, subLevel: 0.04, clickLevel: 0.14 },
    filter: { mode: 'bandpass', cutoff: 0.68, resonance: 0.44, envAmount: 0.36 },
    envelope: { attackMs: 2, decayMs: 180, sustain: 0.22, releaseMs: 150 },
    motion: { transient: 0.68, body: 0.24, pitchSweep: 0.04, punch: 0.18 },
    fx: { drive: 0.08, delayMix: 0.12, reverbMix: 0.08, tailMs: 170 },
  }),
  makePreset({
    id: 'builtin-melody-bright-lead',
    name: 'BRIGHT LEAD',
    family: 'melody',
    subtype: 'lead',
    rootNote: 72,
    durationMs: 980,
    tags: ['LEAD', 'BRIGHT'],
    source: { oscA: 'saw', oscB: 'square', detuneCents: 14, noise: 0.04, subLevel: 0.06, unison: 2 },
    filter: { mode: 'lowpass', cutoff: 0.62, resonance: 0.24, envAmount: 0.24 },
    envelope: { attackMs: 8, decayMs: 160, sustain: 0.56, releaseMs: 210 },
    motion: { transient: 0.36, body: 0.62, pitchSweep: 0.06, drift: 0.22 },
    fx: { drive: 0.14, delayMix: 0.14, reverbMix: 0.08, tailMs: 180 },
  }),
  makePreset({
    id: 'builtin-melody-bell-key',
    name: 'BELL KEY',
    family: 'melody',
    subtype: 'bell',
    rootNote: 76,
    durationMs: 1400,
    tags: ['BELL', 'KEY'],
    source: { oscA: 'sine', oscB: 'triangle', detuneCents: 6, noise: 0.03, subLevel: 0, fmAmount: 0.26, fmRatio: 4 },
    filter: { mode: 'bandpass', cutoff: 0.74, resonance: 0.5, envAmount: 0.38 },
    envelope: { attackMs: 2, decayMs: 320, sustain: 0.18, releaseMs: 260 },
    motion: { transient: 0.82, body: 0.18, pitchSweep: 0.02, punch: 0.12 },
    fx: { drive: 0.06, delayMix: 0.18, reverbMix: 0.14, tailMs: 260 },
  }),
  makePreset({
    id: 'builtin-melody-organ-stab',
    name: 'ORGAN STAB',
    family: 'melody',
    subtype: 'organ',
    rootNote: 64,
    durationMs: 860,
    tags: ['ORGAN', 'STAB'],
    source: { oscA: 'square', oscB: 'triangle', detuneCents: 4, noise: 0.02, subLevel: 0.04, unison: 2 },
    filter: { mode: 'lowpass', cutoff: 0.56, resonance: 0.12 },
    envelope: { attackMs: 4, decayMs: 140, sustain: 0.44, releaseMs: 130 },
    motion: { transient: 0.34, body: 0.6, pitchSweep: 0.02, drift: 0.16 },
    fx: { drive: 0.09, delayMix: 0.08, reverbMix: 0.06, tailMs: 110 },
  }),
  makePreset({
    id: 'builtin-melody-soft-mallet',
    name: 'SOFT MALLET',
    family: 'melody',
    subtype: 'keys',
    rootNote: 67,
    durationMs: 980,
    tags: ['KEYS', 'MALLET'],
    source: { oscA: 'triangle', oscB: 'sine', detuneCents: 5, noise: 0.04, subLevel: 0, fmAmount: 0.12, fmRatio: 3.5 },
    filter: { mode: 'bandpass', cutoff: 0.6, resonance: 0.32, envAmount: 0.28 },
    envelope: { attackMs: 6, decayMs: 220, sustain: 0.32, releaseMs: 190 },
    motion: { transient: 0.58, body: 0.34, pitchSweep: 0.04, drift: 0.1 },
    fx: { drive: 0.06, delayMix: 0.1, reverbMix: 0.1, tailMs: 180 },
  }),
  makePreset({
    id: 'builtin-pad-warm-pad',
    name: 'WARM PAD',
    family: 'pad',
    subtype: 'warm',
    rootNote: 57,
    durationMs: 2400,
    tags: ['PAD', 'WARM'],
    source: { oscA: 'saw', oscB: 'triangle', detuneCents: 18, noise: 0.04, subLevel: 0.12, unison: 4 },
    filter: { cutoff: 0.52, resonance: 0.18, envAmount: 0.14 },
    envelope: { attackMs: 180, decayMs: 420, sustain: 0.76, releaseMs: 620 },
    motion: { transient: 0.08, body: 0.88, pitchSweep: 0.01, drift: 0.28, wobble: 0.24 },
    fx: { drive: 0.05, chorusMix: 0.22, chorusDepth: 0.24, delayMix: 0.06, reverbMix: 0.14, tailMs: 320 },
  }),
  makePreset({
    id: 'builtin-pad-choir-haze',
    name: 'CHOIR HAZE',
    family: 'pad',
    subtype: 'choir',
    rootNote: 60,
    durationMs: 2600,
    tags: ['PAD', 'CHOIR'],
    source: { oscA: 'triangle', oscB: 'saw', detuneCents: 16, noise: 0.08, subLevel: 0.08, unison: 4 },
    filter: { mode: 'bandpass', cutoff: 0.46, resonance: 0.28, envAmount: 0.12 },
    envelope: { attackMs: 260, decayMs: 480, sustain: 0.72, releaseMs: 760 },
    motion: { transient: 0.06, body: 0.86, pitchSweep: 0.01, drift: 0.24, wobble: 0.28 },
    fx: { chorusMix: 0.26, chorusDepth: 0.24, delayMix: 0.08, reverbMix: 0.18, tailMs: 420 },
  }),
  makePreset({
    id: 'builtin-pad-dark-drift',
    name: 'DARK DRIFT',
    family: 'pad',
    subtype: 'dark',
    rootNote: 50,
    durationMs: 3000,
    tags: ['PAD', 'DARK'],
    source: { oscA: 'saw', oscB: 'square', detuneCents: 14, noise: 0.1, subLevel: 0.18, unison: 3 },
    filter: { cutoff: 0.32, resonance: 0.18, envAmount: 0.1 },
    envelope: { attackMs: 320, decayMs: 540, sustain: 0.82, releaseMs: 840 },
    motion: { transient: 0.02, body: 0.94, pitchSweep: 0, drift: 0.34, wobble: 0.3 },
    fx: { drive: 0.1, chorusMix: 0.18, chorusDepth: 0.2, delayMix: 0.05, reverbMix: 0.14, tailMs: 480 },
  }),
  makePreset({
    id: 'builtin-pad-tape-string',
    name: 'TAPE STRING',
    family: 'pad',
    subtype: 'string',
    rootNote: 55,
    durationMs: 2600,
    tags: ['PAD', 'STRING'],
    source: { oscA: 'square', oscB: 'triangle', detuneCents: 12, noise: 0.06, subLevel: 0.12, unison: 4 },
    filter: { cutoff: 0.48, resonance: 0.2, envAmount: 0.16 },
    envelope: { attackMs: 210, decayMs: 460, sustain: 0.7, releaseMs: 680 },
    motion: { transient: 0.04, body: 0.82, pitchSweep: 0.01, drift: 0.28, wobble: 0.22 },
    fx: { drive: 0.07, chorusMix: 0.24, chorusDepth: 0.22, delayMix: 0.04, reverbMix: 0.16, tailMs: 360 },
  }),
  makePreset({
    id: 'builtin-fx-ascent-riser',
    name: 'ASCENT RISER',
    family: 'fx',
    subtype: 'riser',
    rootNote: 48,
    durationMs: 2600,
    tags: ['RISER', 'UP'],
    source: { oscA: 'sine', oscB: 'triangle', detuneCents: 8, noise: 0.42, subLevel: 0, fmAmount: 0.12 },
    filter: { mode: 'highpass', cutoff: 0.68, resonance: 0.18 },
    envelope: { attackMs: 40, decayMs: 520, sustain: 0.9, releaseMs: 180 },
    motion: { transient: 0.18, body: 0.68, pitchSweep: 0.92, wobble: 0.14 },
    fx: { drive: 0.16, delayMix: 0.08, reverbMix: 0.12, tailMs: 320 },
  }),
  makePreset({
    id: 'builtin-fx-drop-impact',
    name: 'DROP IMPACT',
    family: 'fx',
    subtype: 'impact',
    rootNote: 40,
    durationMs: 1400,
    tags: ['IMPACT', 'DROP'],
    source: { oscA: 'sine', oscB: 'square', detuneCents: 6, noise: 0.3, subLevel: 0.22, clickLevel: 0.2 },
    filter: { mode: 'lowpass', cutoff: 0.34, resonance: 0.14 },
    envelope: { attackMs: 2, decayMs: 260, sustain: 0.2, releaseMs: 220 },
    motion: { transient: 0.9, body: 0.52, pitchSweep: 0.58, punch: 0.8 },
    fx: { drive: 0.38, reverbMix: 0.1, tailMs: 260 },
  }),
  makePreset({
    id: 'builtin-fx-down-sweep',
    name: 'DOWN SWEEP',
    family: 'fx',
    subtype: 'downsweep',
    rootNote: 58,
    durationMs: 1900,
    tags: ['SWEEP', 'DOWN'],
    source: { oscA: 'triangle', oscB: 'sine', detuneCents: 4, noise: 0.52, subLevel: 0 },
    filter: { mode: 'highpass', cutoff: 0.58, resonance: 0.18 },
    envelope: { attackMs: 4, decayMs: 360, sustain: 0.58, releaseMs: 240 },
    motion: { transient: 0.26, body: 0.42, pitchSweep: -0.62, wobble: 0.08 },
    fx: { drive: 0.14, reverbMix: 0.1, tailMs: 220 },
  }),
  makePreset({
    id: 'builtin-fx-reverse-swell',
    name: 'REVERSE SWELL',
    family: 'fx',
    subtype: 'reverse',
    rootNote: 62,
    durationMs: 1500,
    tags: ['REVERSE', 'SWELL'],
    source: { oscA: 'sine', oscB: 'triangle', detuneCents: 3, noise: 0.34, subLevel: 0 },
    filter: { mode: 'bandpass', cutoff: 0.64, resonance: 0.26 },
    envelope: { attackMs: 420, decayMs: 220, sustain: 0.42, releaseMs: 100 },
    motion: { transient: 0.12, body: 0.54, pitchSweep: 0.28, punch: 0.2 },
    fx: { drive: 0.08, reverbMix: 0.14, tailMs: 180 },
  }),
  makePreset({
    id: 'builtin-fx-glitch-burst',
    name: 'GLITCH BURST',
    family: 'fx',
    subtype: 'glitch',
    rootNote: 74,
    durationMs: 360,
    tags: ['GLITCH', 'BURST'],
    source: { oscA: 'square', oscB: 'square', detuneCents: 14, noise: 0.68, subLevel: 0, fmAmount: 0.24 },
    filter: { mode: 'bandpass', cutoff: 0.7, resonance: 0.48 },
    envelope: { attackMs: 1, decayMs: 90, sustain: 0.1, releaseMs: 30 },
    motion: { transient: 0.96, body: 0.08, pitchSweep: 0.44, punch: 0.76 },
    fx: { drive: 0.32, delayMix: 0.06, tailMs: 60 },
  }),
  makePreset({
    id: 'builtin-fx-noise-wash',
    name: 'NOISE WASH',
    family: 'fx',
    subtype: 'wash',
    rootNote: 52,
    durationMs: 2400,
    tags: ['WASH', 'NOISE'],
    source: { oscA: 'triangle', oscB: 'saw', detuneCents: 7, noise: 0.86, subLevel: 0, unison: 3 },
    filter: { mode: 'highpass', cutoff: 0.54, resonance: 0.12 },
    envelope: { attackMs: 70, decayMs: 480, sustain: 0.68, releaseMs: 420 },
    motion: { transient: 0.18, body: 0.74, pitchSweep: 0.16, wobble: 0.22 },
    fx: { drive: 0.08, chorusMix: 0.08, chorusDepth: 0.08, delayMix: 0.08, reverbMix: 0.18, tailMs: 460 },
  }),
]

export function clonePatch(patch) {
  return JSON.parse(JSON.stringify(patch))
}

export function normalizePatch(patch, fallbackFamily = 'drums') {
  const family =
    typeof patch?.family === 'string' && FAMILY_ORDER.includes(patch.family) ? patch.family : fallbackFamily
  const base = FAMILY_BASES[family]
  const fallback = BUILTIN_PRESETS.find((preset) => preset.family === family)?.patch ?? mergePatch(base, {
    id: `scratch-${family}`,
    name: `NEW ${FAMILY_LABELS[family]}`,
    family,
    subtype: family,
  })

  const normalized = mergePatch(base, {
    ...fallback,
    ...(patch ?? {}),
    id: patch?.id ?? fallback.id,
    name: typeof patch?.name === 'string' && patch.name.trim() ? patch.name.toUpperCase() : fallback.name,
    family,
    subtype: typeof patch?.subtype === 'string' && patch.subtype ? patch.subtype : fallback.subtype,
    tags: Array.isArray(patch?.tags) ? patch.tags.map((tag) => String(tag).trim().toUpperCase()).filter(Boolean) : fallback.tags,
    favorite: Boolean(patch?.favorite),
    seed: numericSeed(patch?.seed ?? patch?.id ?? patch?.name ?? fallback.seed),
    mutationIndex: Number.isFinite(patch?.mutationIndex) ? patch.mutationIndex : 0,
  })

  normalized.version = PATCH_VERSION
  normalized.output.filenameTemplate =
    typeof normalized.output.filenameTemplate === 'string' && normalized.output.filenameTemplate.trim()
      ? normalized.output.filenameTemplate
      : fallback.output.filenameTemplate

  return normalized
}

export function createEmptyPatch(family) {
  const preset = BUILTIN_PRESETS.find((item) => item.family === family)
  return normalizePatch(clonePatch(preset?.patch), family)
}

export function getBuiltInPresetsByFamily(family) {
  return BUILTIN_PRESETS.filter((preset) => preset.family === family)
}

const MUTATION_RULES = {
  all: [
    ['durationMs', 80, 4_000, 0.08],
    ['rootNote', 24, 84, 0.03],
    ['source.noise', 0, 1, 0.16],
    ['source.mix', 0, 1, 0.12],
    ['source.detuneCents', 0, 36, 0.14],
    ['source.subLevel', 0, 0.6, 0.1],
    ['source.clickLevel', 0, 1, 0.16],
    ['source.clickTone', 0, 1, 0.16],
    ['source.fmAmount', 0, 0.6, 0.18],
    ['filter.cutoff', 0.02, 0.98, 0.16],
    ['filter.resonance', 0, 0.92, 0.14],
    ['filter.envAmount', 0, 0.8, 0.14],
    ['envelope.attackMs', 1, 900, 0.12],
    ['envelope.decayMs', 10, 1_600, 0.12],
    ['envelope.sustain', 0, 1, 0.18],
    ['envelope.releaseMs', 10, 1_600, 0.12],
    ['motion.transient', 0, 1, 0.18],
    ['motion.body', 0, 1, 0.18],
    ['motion.pitchSweep', -1, 1, 0.18],
    ['motion.punch', 0, 1, 0.16],
    ['motion.drift', 0, 0.5, 0.14],
    ['motion.wobble', 0, 0.5, 0.14],
    ['fx.drive', 0, 1, 0.14],
    ['fx.chorusMix', 0, 0.5, 0.12],
    ['fx.chorusDepth', 0, 0.5, 0.14],
    ['fx.delayMix', 0, 0.35, 0.14],
    ['fx.delayTimeMs', 30, 420, 0.16],
    ['fx.reverbMix', 0, 0.4, 0.12],
    ['fx.tailMs', 0, 1_800, 0.12],
    ['output.gainDb', -18, 6, 0.16],
    ['output.fadeInMs', 0, 240, 0.16],
    ['output.fadeOutMs', 0, 420, 0.16],
  ],
  drums: [
    ['durationMs', 60, 1_200, 0.16],
    ['motion.pitchSweep', -0.2, 1, 0.2],
    ['source.clickLevel', 0, 0.9, 0.24],
  ],
  bass: [
    ['source.fmAmount', 0, 0.42, 0.2],
    ['motion.wobble', 0, 0.34, 0.18],
    ['filter.cutoff', 0.06, 0.62, 0.18],
  ],
  melody: [
    ['fx.delayMix', 0, 0.24, 0.2],
    ['source.fmRatio', 1, 6, 0.16],
    ['filter.resonance', 0, 0.6, 0.18],
  ],
  pad: [
    ['fx.chorusMix', 0.06, 0.4, 0.18],
    ['fx.chorusDepth', 0.08, 0.4, 0.18],
    ['motion.drift', 0.08, 0.4, 0.18],
  ],
  fx: [
    ['motion.pitchSweep', -1, 1, 0.26],
    ['source.noise', 0.18, 1, 0.18],
    ['fx.reverbMix', 0, 0.28, 0.18],
  ],
}

function readPath(object, path) {
  return path.split('.').reduce((value, segment) => value?.[segment], object)
}

function writePath(object, path, nextValue) {
  const segments = path.split('.')
  const last = segments.pop()
  let cursor = object

  segments.forEach((segment) => {
    cursor = cursor[segment]
  })

  cursor[last] = nextValue
}

function jitterValue(value, min, max, amount, random) {
  const span = max - min
  const nextValue = value + (random() * 2 - 1) * span * amount

  if (Number.isInteger(value) && Number.isInteger(min) && Number.isInteger(max)) {
    return Math.round(clamp(nextValue, min, max))
  }

  return clamp(nextValue, min, max)
}

export function mutatePatch(patch, options = {}) {
  const normalized = normalizePatch(clonePatch(patch), patch?.family)
  const amount = clamp(options.amount ?? 0.16, 0.04, 0.4)
  const random = createPrng(numericSeed(options.seed ?? normalized.seed + normalized.mutationIndex + 1))
  const nextPatch = clonePatch(normalized)
  const rules = [...MUTATION_RULES.all, ...(MUTATION_RULES[normalized.family] ?? [])]
  const passes = Math.max(4, Math.round(7 + amount * 18))

  for (let pass = 0; pass < passes; pass += 1) {
    const rule = rules[Math.floor(random() * rules.length)]
    const [path, min, max, intensity] = rule
    const currentValue = readPath(nextPatch, path)

    if (typeof currentValue === 'number') {
      writePath(nextPatch, path, jitterValue(currentValue, min, max, intensity * amount * 3, random))
    }
  }

  if (options.shiftNote) {
    nextPatch.rootNote = clamp(
      nextPatch.rootNote + Math.round((random() * 2 - 1) * 4),
      24,
      84,
    )
  }

  nextPatch.seed = numericSeed((options.seed ?? normalized.seed) + 17)
  nextPatch.mutationIndex = (normalized.mutationIndex ?? 0) + 1
  return normalizePatch(nextPatch, nextPatch.family)
}
