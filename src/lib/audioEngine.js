export const SAMPLE_RATE = 44_100

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function lerp(a, b, mix) {
  return a + (b - a) * mix
}

function midiToFrequency(note) {
  return 440 * 2 ** ((note - 69) / 12)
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

function oscillatorSample(kind, phase) {
  const cycle = phase - Math.floor(phase)

  if (kind === 'sine') {
    return Math.sin(Math.PI * 2 * cycle)
  }

  if (kind === 'triangle') {
    return 1 - 4 * Math.abs(cycle - 0.5)
  }

  if (kind === 'square') {
    return cycle < 0.5 ? 1 : -1
  }

  return cycle * 2 - 1
}

function saturate(value, drive) {
  const amount = Math.max(1.01, 1 + drive * 5)
  return Math.tanh(value * amount) / Math.tanh(amount)
}

function envelopeAt(index, total, envelope) {
  const timeMs = (index / SAMPLE_RATE) * 1_000
  const durationMs = (total / SAMPLE_RATE) * 1_000
  const attack = Math.max(envelope.attackMs, 1)
  const decay = Math.max(envelope.decayMs, 1)
  const release = Math.max(envelope.releaseMs, 1)
  const sustainStart = Math.min(durationMs, attack + decay)
  const releaseStart = Math.max(sustainStart, durationMs - release)

  if (timeMs < attack) {
    return timeMs / attack
  }

  if (timeMs < sustainStart) {
    return 1 - (1 - envelope.sustain) * ((timeMs - attack) / decay)
  }

  if (timeMs < releaseStart) {
    return envelope.sustain
  }

  if (timeMs < durationMs) {
    return envelope.sustain * (1 - (timeMs - releaseStart) / release)
  }

  return 0
}

function makeFilterState() {
  return {
    low: 0,
    band: 0,
  }
}

function filterStep(input, cutoff, resonance, state) {
  state.low += cutoff * state.band
  const high = input - state.low - resonance * state.band
  state.band += cutoff * high

  return {
    low: state.low,
    band: state.band,
    high,
  }
}

function applyFilter(samples, patch) {
  const output = new Float32Array(samples.length)
  const state = makeFilterState()

  for (let index = 0; index < samples.length; index += 1) {
    const env = envelopeAt(index, samples.length, patch.envelope)
    const lfo = Math.sin((index / SAMPLE_RATE) * Math.PI * 2 * (0.22 + patch.motion.wobble * 1.3))
    const cutoff =
      0.015 +
      patch.filter.cutoff * 0.38 +
      patch.filter.envAmount * env * 0.12 +
      patch.motion.wobble * lfo * 0.03
    const resonance = clamp(1.7 - patch.filter.resonance * 1.45, 0.14, 1.9)
    const filtered = filterStep(samples[index], clamp(cutoff, 0.01, 0.48), resonance, state)

    if (patch.filter.mode === 'highpass') {
      output[index] = filtered.high
    } else if (patch.filter.mode === 'bandpass') {
      output[index] = filtered.band * (1 + patch.filter.resonance * 0.5)
    } else {
      output[index] = filtered.low
    }
  }

  return output
}

function sampleAt(samples, position) {
  if (position <= 0) {
    return samples[0] ?? 0
  }

  if (position >= samples.length - 1) {
    return samples[samples.length - 1] ?? 0
  }

  const left = Math.floor(position)
  const mix = position - left
  return lerp(samples[left], samples[left + 1], mix)
}

function applyChorus(samples, patch) {
  if (patch.fx.chorusMix <= 0.001 || patch.fx.chorusDepth <= 0.001) {
    return samples
  }

  const output = new Float32Array(samples.length)
  const rateA = 0.18 + patch.motion.drift * 0.9
  const rateB = 0.27 + patch.motion.wobble * 1.2
  const depthSamples = 4 + patch.fx.chorusDepth * 36
  const baseDelay = 10 + patch.fx.chorusDepth * 18

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SAMPLE_RATE
    const delayA = baseDelay + Math.sin(time * Math.PI * 2 * rateA) * depthSamples
    const delayB = baseDelay * 1.3 + Math.sin(time * Math.PI * 2 * rateB + 1.4) * depthSamples * 0.8
    const wet =
      sampleAt(samples, index - delayA) * 0.55 +
      sampleAt(samples, index - delayB) * 0.45

    output[index] = lerp(samples[index], wet, patch.fx.chorusMix)
  }

  return output
}

function applyDelay(samples, patch) {
  if (patch.fx.delayMix <= 0.001) {
    return samples
  }

  const output = Float32Array.from(samples)
  const delaySamples = Math.max(1, Math.floor((patch.fx.delayTimeMs / 1_000) * SAMPLE_RATE))
  const feedback = 0.28 + patch.motion.body * 0.18

  for (let tap = 1; tap <= 3; tap += 1) {
    const gain = patch.fx.delayMix * feedback ** (tap - 1)
    const offset = delaySamples * tap

    for (let index = offset; index < output.length; index += 1) {
      output[index] += output[index - offset] * gain * 0.5
    }
  }

  return output
}

function applyReverb(samples, patch) {
  if (patch.fx.reverbMix <= 0.001) {
    return samples
  }

  const output = Float32Array.from(samples)
  const taps = [0.013, 0.021, 0.034, 0.055, 0.089]

  taps.forEach((seconds, tapIndex) => {
    const offset = Math.floor(seconds * SAMPLE_RATE)
    const gain = patch.fx.reverbMix * 0.55 ** tapIndex

    for (let index = offset; index < output.length; index += 1) {
      output[index] += samples[index - offset] * gain
    }
  })

  return output
}

function applyTrimAndFade(samples, patch) {
  const trimStart = Math.floor((patch.output.trimStartMs / 1_000) * SAMPLE_RATE)
  const trimEnd = Math.floor((patch.output.trimEndMs / 1_000) * SAMPLE_RATE)
  const start = clamp(trimStart, 0, Math.max(0, samples.length - 1))
  const end = clamp(samples.length - trimEnd, start + 1, samples.length)
  const output = samples.slice(start, end)
  const fadeIn = Math.floor((patch.output.fadeInMs / 1_000) * SAMPLE_RATE)
  const fadeOut = Math.floor((patch.output.fadeOutMs / 1_000) * SAMPLE_RATE)

  for (let index = 0; index < output.length; index += 1) {
    let amplitude = 1

    if (fadeIn > 0 && index < fadeIn) {
      amplitude *= index / fadeIn
    }

    if (fadeOut > 0 && index > output.length - fadeOut) {
      amplitude *= (output.length - index) / fadeOut
    }

    output[index] *= clamp(amplitude, 0, 1)
  }

  return output
}

function applyOutput(samples, patch) {
  let peak = 0.000001

  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]))
  }

  const outputGain = 10 ** (patch.output.gainDb / 20)
  const target = patch.output.normalize ? 0.92 / peak : 1
  const output = new Float32Array(samples.length)

  for (let index = 0; index < samples.length; index += 1) {
    output[index] = clamp(samples[index] * target * outputGain, -1, 1)
  }

  return output
}

function buildToneLayer(patch, length, random, options = {}) {
  const output = new Float32Array(length)
  const baseFrequency = midiToFrequency(patch.rootNote + (options.noteOffset ?? 0))
  const voices = Math.max(1, Math.round(options.unison ?? patch.source.unison ?? 1))
  const driftAmount = patch.motion.drift * 0.008
  const detune = patch.source.detuneCents / 1_200
  const phasesA = Array.from({ length: voices }, () => random())
  const phasesB = Array.from({ length: voices }, () => random())
  const phasesSub = Array.from({ length: voices }, () => random())
  const mix = patch.source.mix

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const env = envelopeAt(index, length, patch.envelope)
    const pitchEnv =
      1 +
      (patch.motion.pitchSweep + (options.pitchSweepOffset ?? 0)) *
        Math.exp(-time * (5 + patch.motion.transient * 12))
    let sample = 0

    for (let voice = 0; voice < voices; voice += 1) {
      const voiceOffset = voices === 1 ? 0 : (voice / (voices - 1) - 0.5) * detune * 1.8
      const wobble = Math.sin(time * Math.PI * 2 * (0.11 + voice * 0.07 + patch.motion.wobble * 0.9))
      const drift = 1 + voiceOffset + wobble * driftAmount
      const modPhase = phasesB[voice] + (baseFrequency * patch.source.fmRatio * drift * time) / 2
      const fm = oscillatorSample('sine', modPhase) * patch.source.fmAmount * baseFrequency * 0.3
      const freqA = Math.max(12, baseFrequency * pitchEnv * drift + fm)
      const freqB = Math.max(12, baseFrequency * pitchEnv * (1 + detune + voiceOffset * 0.4) + fm * 0.5)

      phasesA[voice] += freqA / SAMPLE_RATE
      phasesB[voice] += freqB / SAMPLE_RATE
      phasesSub[voice] += (baseFrequency / 2) / SAMPLE_RATE

      sample +=
        oscillatorSample(patch.source.oscA, phasesA[voice]) * mix +
        oscillatorSample(patch.source.oscB, phasesB[voice]) * (1 - mix) +
        oscillatorSample('sine', phasesSub[voice]) * patch.source.subLevel
    }

    sample /= voices
    sample +=
      (random() * 2 - 1) *
      patch.source.noise *
      (0.25 + patch.motion.transient * 0.4) *
      env

    output[index] = sample * env
  }

  return output
}

function addClick(output, patch, random, decay = 180) {
  const length = Math.min(output.length, Math.floor(0.04 * SAMPLE_RATE))

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const tone =
      Math.sin(
        time *
          Math.PI *
          2 *
          (900 + patch.source.clickTone * 5_000 + patch.motion.transient * 800),
      ) *
      0.5
    const noise = (random() * 2 - 1) * 0.5
    const envelope = Math.exp(-time * decay) * patch.source.clickLevel
    output[index] += (tone + noise) * envelope
  }
}

function renderKick(patch, length, random) {
  const output = new Float32Array(length)
  let phase = random()

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const sweep = (0.9 + patch.motion.pitchSweep + patch.motion.punch * 0.45) * Math.exp(-time * (9 + patch.motion.transient * 24))
    const frequency = 28 + midiToFrequency(patch.rootNote) * 0.52 * sweep
    const amplitude = Math.exp(-time * (5.8 + patch.motion.body * 7.4))
    const sub = Math.sin(time * Math.PI * 2 * frequency * 0.52) * patch.source.subLevel * 0.36
    const knock = oscillatorSample('triangle', phase * 1.03) * 0.18

    phase += frequency / SAMPLE_RATE
    output[index] = (oscillatorSample('sine', phase) * (1.02 + patch.motion.body * 0.4) + knock + sub) * amplitude
  }

  addClick(output, patch, random, 220)
  return output
}

function renderSnare(patch, length, random, clapLike = false) {
  const output = new Float32Array(length)
  let phaseA = random()
  let phaseB = random()

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const toneEnvelope = Math.exp(-time * (10 + patch.motion.body * 10))
    const noiseEnvelope = Math.exp(-time * (14 + patch.motion.transient * 22))
    phaseA += (180 + midiToFrequency(patch.rootNote) * 0.06) / SAMPLE_RATE
    phaseB += (330 + midiToFrequency(patch.rootNote) * 0.09) / SAMPLE_RATE

    let sample =
      oscillatorSample('triangle', phaseA) * 0.28 * toneEnvelope +
      oscillatorSample('sine', phaseB) * 0.12 * toneEnvelope +
      (random() * 2 - 1) * patch.source.noise * noiseEnvelope

    if (clapLike) {
      const pulseOffsets = [0, 0.012, 0.024]
      pulseOffsets.forEach((offset) => {
        if (time > offset) {
          sample += (random() * 2 - 1) * 0.08 * Math.exp(-(time - offset) * 70)
        }
      })
    }

    output[index] = sample
  }

  addClick(output, patch, random, 280)
  return output
}

function renderHat(patch, length, random, open = false) {
  const output = new Float32Array(length)
  const frequencies = [2_300, 3_100, 4_100, 5_700, 7_200, 8_600]
  const phases = frequencies.map(() => random())

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const decay = Math.exp(-time * (open ? 13 : 52))
    let metallic = 0

    frequencies.forEach((frequency, frequencyIndex) => {
      phases[frequencyIndex] += (frequency + patch.filter.cutoff * 2_800) / SAMPLE_RATE
      metallic += oscillatorSample('square', phases[frequencyIndex])
    })

    metallic /= frequencies.length
    const noise = (random() * 2 - 1) * patch.source.noise
    output[index] = (metallic * 0.45 + noise * 0.65) * decay
  }

  addClick(output, patch, random, 420)
  return output
}

function renderPerc(patch, length, random, tomLike = false) {
  const output = new Float32Array(length)
  let phase = random()

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const glide = tomLike ? 1 - time * 0.9 : 1
    const frequency = midiToFrequency(patch.rootNote) * 0.48 * Math.max(0.4, glide)
    const envelope = Math.exp(-time * (10 + patch.motion.transient * 18))
    phase += frequency / SAMPLE_RATE
    const tone = oscillatorSample(tomLike ? 'sine' : 'triangle', phase)
    const noise = (random() * 2 - 1) * patch.source.noise * 0.16
    output[index] = (tone + noise) * envelope
  }

  addClick(output, patch, random, 240)
  return output
}

function renderBass(patch, length, random) {
  const output = buildToneLayer(patch, length, random, {
    unison: patch.subtype === 'reese' ? Math.max(3, patch.source.unison) : patch.source.unison,
    pitchSweepOffset: patch.subtype === 'acid' ? 0.12 : 0,
  })

  for (let index = 0; index < output.length; index += 1) {
    const time = index / SAMPLE_RATE

    if (patch.subtype === 'acid') {
      output[index] += oscillatorSample('saw', time * midiToFrequency(patch.rootNote) * 0.7) * 0.08
    }

    if (patch.subtype === 'fm') {
      output[index] *= 1 + Math.sin(time * Math.PI * 2 * (2.2 + patch.motion.wobble * 5)) * 0.26
    }

    if (patch.subtype === 'reese') {
      output[index] += Math.sin(time * Math.PI * 2 * (0.35 + patch.motion.wobble * 0.8)) * 0.04
    }
  }

  addClick(output, patch, random, 380)
  return output
}

function renderMelody(patch, length, random) {
  const output = buildToneLayer(patch, length, random)

  for (let index = 0; index < output.length; index += 1) {
    const time = index / SAMPLE_RATE

    if (patch.subtype === 'bell') {
      output[index] += Math.sin(time * Math.PI * 2 * midiToFrequency(patch.rootNote) * 2.72) * 0.1 * Math.exp(-time * 4.4)
    }

    if (patch.subtype === 'organ') {
      output[index] += Math.sin(time * Math.PI * 2 * midiToFrequency(patch.rootNote) * 2) * 0.08
    }

    if (patch.subtype === 'keys') {
      output[index] += Math.sin(time * Math.PI * 2 * midiToFrequency(patch.rootNote) * 3.01) * 0.06 * Math.exp(-time * 6)
    }
  }

  addClick(output, patch, random, 420)
  return output
}

function renderPad(patch, length, random) {
  const output = buildToneLayer(patch, length, random, {
    unison: Math.max(3, patch.source.unison),
  })
  const fifth = buildToneLayer(patch, length, random, {
    unison: Math.max(2, patch.source.unison - 1),
    noteOffset: 7,
  })

  for (let index = 0; index < output.length; index += 1) {
    const slow = Math.sin((index / SAMPLE_RATE) * Math.PI * 2 * (0.08 + patch.motion.wobble * 0.35))
    output[index] = output[index] * (0.9 + slow * 0.08) + fifth[index] * 0.18
  }

  return output
}

function renderFx(patch, length, random) {
  const output = new Float32Array(length)
  let phase = random()

  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE
    const progress = index / Math.max(1, length - 1)
    let sweep = patch.motion.pitchSweep

    if (patch.subtype === 'downsweep') {
      sweep = -Math.abs(patch.motion.pitchSweep)
    }

    const pitch = midiToFrequency(patch.rootNote) * (1 + sweep * progress * 2.5)
    phase += Math.max(24, pitch) / SAMPLE_RATE
    const tone =
      oscillatorSample(patch.source.oscA, phase) * (0.22 + patch.motion.body * 0.32) +
      oscillatorSample('triangle', phase * (1 + patch.source.detuneCents / 1_200)) * 0.1
    const noise = (random() * 2 - 1) * patch.source.noise

    let amplitude = 1

    if (patch.subtype === 'reverse') {
      amplitude = progress ** 1.7
    } else if (patch.subtype === 'impact') {
      amplitude = Math.exp(-time * 5.2)
    } else if (patch.subtype === 'glitch') {
      amplitude = Math.exp(-time * 14) * (Math.sin(time * 140) > 0 ? 1 : 0.18)
    } else if (patch.subtype === 'wash') {
      amplitude = 0.45 + Math.sin(time * 1.6) * 0.2
    } else {
      amplitude = 0.18 + progress ** 1.35
    }

    output[index] = (tone + noise) * amplitude
  }

  if (patch.subtype === 'impact') {
    const kickLength = Math.min(length, Math.floor(0.38 * SAMPLE_RATE))
    const kick = renderKick(
      {
        ...patch,
        rootNote: patch.rootNote - 10,
      },
      kickLength,
      random,
    )

    for (let index = 0; index < kick.length; index += 1) {
      output[index] += kick[index] * 0.82
    }
  }

  addClick(output, patch, random, 180)
  return output
}

function renderBody(patch, length, random) {
  if (patch.family === 'drums') {
    if (patch.subtype === 'kick') {
      return renderKick(patch, length, random)
    }

    if (patch.subtype === 'snare') {
      return renderSnare(patch, length, random)
    }

    if (patch.subtype === 'hat') {
      return renderHat(patch, length, random, patch.durationMs > 220)
    }

    if (patch.subtype === 'clap') {
      return renderSnare(patch, length, random, true)
    }

    return renderPerc(patch, length, random, patch.subtype === 'tom')
  }

  if (patch.family === 'bass') {
    return renderBass(patch, length, random)
  }

  if (patch.family === 'melody') {
    return renderMelody(patch, length, random)
  }

  if (patch.family === 'pad') {
    return renderPad(patch, length, random)
  }

  return renderFx(patch, length, random)
}

export function renderPatch(patch, sampleRate = SAMPLE_RATE) {
  const totalMs = clamp(patch.durationMs + patch.fx.tailMs, 60, 8_000)
  const length = Math.max(1, Math.floor((totalMs / 1_000) * sampleRate))
  const random = createPrng(numericSeed(patch.seed) + numericSeed(patch.name))
  const body = renderBody(patch, length, random)
  const filtered = applyFilter(body, patch)
  const chorused = applyChorus(filtered, patch)
  const driven = Float32Array.from(chorused, (value) => saturate(value, patch.fx.drive))
  const delayed = applyDelay(driven, patch)
  const reverbed = applyReverb(delayed, patch)
  const trimmed = applyTrimAndFade(reverbed, patch)
  return applyOutput(trimmed, patch)
}

function computePeak(samples) {
  let peak = 0

  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]))
  }

  return peak
}

function computeRms(samples) {
  let total = 0

  for (let index = 0; index < samples.length; index += 1) {
    total += samples[index] * samples[index]
  }

  return Math.sqrt(total / Math.max(samples.length, 1))
}

function buildWaveformPath(samples, width = 620, height = 110) {
  const center = height / 2
  const points = 160
  const bucketSize = Math.max(1, Math.floor(samples.length / points))
  let path = ''

  for (let point = 0; point < points; point += 1) {
    const start = point * bucketSize
    const end = Math.min(samples.length, start + bucketSize)
    let strongestSample = 0
    let strongestLevel = 0

    for (let index = start; index < end; index += 1) {
      const level = Math.abs(samples[index])

      if (level > strongestLevel) {
        strongestLevel = level
        strongestSample = samples[index]
      }
    }

    const x = (point / (points - 1)) * width
    const y = center - strongestSample * (height * 0.46)
    path += `${point === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `
  }

  return path.trim()
}

function buildEnvelopePath(samples, width = 620, height = 66) {
  const points = 112
  const bucketSize = Math.max(1, Math.floor(samples.length / points))
  let path = ''

  for (let point = 0; point < points; point += 1) {
    const start = point * bucketSize
    const end = Math.min(samples.length, start + bucketSize)
    let peak = 0

    for (let index = start; index < end; index += 1) {
      peak = Math.max(peak, Math.abs(samples[index]))
    }

    const x = (point / (points - 1)) * width
    const y = height - peak * (height * 0.92)
    path += `${point === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `
  }

  return path.trim()
}

function magnitudeAtFrequency(samples, frequency) {
  const count = Math.min(samples.length, 4_096)
  const normalizedFrequency = frequency / SAMPLE_RATE
  const coeff = 2 * Math.cos(2 * Math.PI * normalizedFrequency)
  let s0 = 0
  let s1 = 0
  let s2 = 0

  for (let index = 0; index < count; index += 1) {
    s0 = samples[index] + coeff * s1 - s2
    s2 = s1
    s1 = s0
  }

  return Math.sqrt(s1 * s1 + s2 * s2 - coeff * s1 * s2) / Math.max(1, count)
}

function buildSpectrum(samples, count = 24) {
  const bars = []
  const minimum = 40
  const maximum = 8_000
  let weighted = 0
  let total = 0

  for (let bucket = 0; bucket < count; bucket += 1) {
    const ratio = bucket / Math.max(1, count - 1)
    const frequency = minimum * (maximum / minimum) ** ratio
    const magnitude = magnitudeAtFrequency(samples, frequency)
    const normalized = clamp(magnitude * 24, 0.04, 1)

    weighted += normalized * frequency
    total += normalized
    bars.push(Math.round(normalized * 100))
  }

  return {
    bars,
    centroid: total > 0 ? weighted / total : 0,
  }
}

function buildMeterBars(samples, count = 32) {
  const bars = []
  const bucketSize = Math.max(1, Math.floor(samples.length / count))

  for (let bucket = 0; bucket < count; bucket += 1) {
    const start = bucket * bucketSize
    const end = Math.min(samples.length, start + bucketSize)
    let energy = 0

    for (let index = start; index < end; index += 1) {
      energy += Math.abs(samples[index])
    }

    bars.push(clamp((energy / Math.max(1, end - start)) * 180, 6, 100))
  }

  return bars
}

export function buildRenderModel(patch) {
  const samples = renderPatch(patch, SAMPLE_RATE)
  const peak = computePeak(samples)
  const rms = computeRms(samples)
  const spectrum = buildSpectrum(samples)

  return {
    sampleRate: SAMPLE_RATE,
    samples,
    durationMs: Math.round((samples.length / SAMPLE_RATE) * 1_000),
    peak,
    rms,
    waveformPath: buildWaveformPath(samples),
    envelopePath: buildEnvelopePath(samples),
    meterBars: buildMeterBars(samples),
    spectrumBars: spectrum.bars,
    spectralCentroid: spectrum.centroid,
  }
}

export function createPreviewBuffer(context, samples, sampleRate = SAMPLE_RATE) {
  const buffer = context.createBuffer(2, samples.length, sampleRate)
  buffer.copyToChannel(samples, 0)
  buffer.copyToChannel(samples, 1)
  return buffer
}

export function encodeMonoWav(samples, sampleRate = SAMPLE_RATE) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)

  function writeString(offset, value) {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  let offset = 44

  for (let index = 0; index < samples.length; index += 1) {
    view.setInt16(offset, Math.round(clamp(samples[index], -1, 1) * 32_767), true)
    offset += 2
  }

  return new Blob([buffer], { type: 'audio/wav' })
}
