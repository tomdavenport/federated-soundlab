import { startTransition, useDeferredValue, useEffect, useEffectEvent, useRef, useState } from 'react'
import EnvelopeEditor from './components/EnvelopeEditor.jsx'
import LcdReadout from './components/LcdReadout.jsx'
import Meter from './components/Meter.jsx'
import Panel from './components/Panel.jsx'
import SegmentedControl from './components/SegmentedControl.jsx'
import SliderRow from './components/SliderRow.jsx'
import {
  BUILTIN_PRESETS,
  FAMILY_LABELS,
  FAMILY_ORDER,
  FILTER_OPTIONS,
  OSCILLATOR_OPTIONS,
  clonePatch,
  createEmptyPatch,
  getBuiltInPresetsByFamily,
  mutatePatch,
  normalizePatch,
} from './data/presets.js'
import {
  SAMPLE_RATE,
  buildRenderModel,
  createPreviewBuffer,
  encodeMonoWav,
} from './lib/audioEngine.js'
import {
  clearRecoveryPatch,
  importSavedPatches,
  readRecoveryPatch,
  readSavedPatches,
  removeSavedPatch,
  upsertSavedPatch,
  writeRecoveryPatch,
} from './lib/patchStorage.js'
import './App.css'

const KEYBOARD_NOTE_MAP = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
}

const CONTROL_HINTS = {
  note: 'Root note for audition and export. The tracker can transpose later, so this is your source pitch.',
  duration: 'Base render duration before any tail, trim, or fades are applied.',
  tone: 'Main tonal brightness. Higher values open the filter and expose more upper harmonics.',
  noise: 'Adds noise content into the source. Useful for hats, snares, impacts, and gritty textures.',
  drive: 'Soft saturation after filtering. Increases density and perceived loudness.',
  transient: 'Pushes the front edge of the sound. Useful for click, attack, and punch.',
  body: 'Controls the sustained weight and tonal mass after the initial transient.',
  tail: 'Extra rendered tail after the main body. Useful for FX, pads, and reverberant hits.',
  spectrum: 'Spectrum view. It shows where the energy is distributed across low to high frequencies.',
  centroid: 'Spectral centroid. A rough brightness estimate: lower means darker, higher means brighter.',
  envAmount: 'How much the envelope opens or closes the filter over time.',
  fmRatio: 'Modulator-to-carrier pitch ratio for FM color. Integer-ish values sound more harmonic.',
  click: 'A short high-frequency onset layer. Useful for kicks, claps, hats, and definition.',
  wobble: 'Slow cyclic modulation inside the engine. Useful for movement in basses, pads, and FX.',
  trim: 'Cuts time off the start or end before export. Use this to tighten the rendered file.',
  loop: 'Loop preview repeats the rendered sound with a short gap. Useful for tonal iteration without machine-gun playback.',
}

const HELP_SECTIONS = [
  {
    title: 'Workflow',
    lines: [
      'Pick a family and preset, shape the sound, preview it, then export a mono WAV.',
      'The tracker can transpose imported samples, so one well-chosen source note is usually enough.',
      'The main screen is for the core loop. Batch export, compare, MIDI, and bank tools live under Utilities.',
    ],
  },
  {
    title: 'Main Screen',
    lines: [
      'The waveform is the main monitor. The overlay shows the current rendered envelope against the actual output.',
      'The right monitor tile can switch between level, spectrum, and envelope views.',
      'Quick controls are macros. Open the drawers only when you need source, filter, or FX detail.',
    ],
  },
  {
    title: 'Audition',
    lines: [
      'Press SPACE to preview the current patch.',
      'Use A W S E D F T G Y H U J K for quick keyboard note audition.',
      'Loop preview repeats with a family-aware gap so short drums do not machine-gun continuously.',
    ],
  },
]

const BROWSER_SOURCE_OPTIONS = [
  { id: 'all', label: 'ALL' },
  { id: 'builtin', label: 'ROM' },
  { id: 'saved', label: 'USR' },
]

const MONITOR_OPTIONS = [
  { id: 'level', label: 'LEVEL' },
  { id: 'spectrum', label: 'SPEC' },
  { id: 'envelope', label: 'ENV' },
]

function noteLabel(note) {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  const octave = Math.floor(note / 12) - 1
  return `${names[((note % 12) + 12) % 12]}${octave}`
}

function formatMilliseconds(value) {
  return `${(value / 1000).toFixed(2)}S`
}

function formatPercentage(value) {
  return `${Math.round(value * 100)}%`
}

function formatCentroid(value) {
  if (!Number.isFinite(value) || value <= 0) {
    return '0HZ'
  }

  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}KHZ`
  }

  return `${Math.round(value)}HZ`
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function sanitizeFilename(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function stamp() {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function logLine(message) {
  return `${stamp()} // ${message}`
}

function makePatchId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `user-${crypto.randomUUID()}`
  }

  return `user-${Date.now()}`
}

function parseTags(value) {
  return [...new Set(
    value
      .split(',')
      .map((tag) => tag.trim().toUpperCase())
      .filter(Boolean),
  )].slice(0, 8)
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = filename
  anchor.click()

  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1_000)
}

function buildExportName(patch, options = {}) {
  const timestamp = options.timestamp ?? Date.now()
  const variation = options.variation ?? 'main'
  const template = patch.output.filenameTemplate || '{family}-{name}-{note}-{variation}-{timestamp}'
  const tokens = {
    family: patch.family,
    name: slugify(patch.name) || 'patch',
    note: noteLabel(patch.rootNote).toLowerCase(),
    subtype: slugify(patch.subtype) || patch.family,
    variation: slugify(variation) || 'main',
    timestamp: String(timestamp),
  }

  const rendered = template.replace(/\{(\w+)\}/g, (_, token) => tokens[token] ?? token)
  return `${sanitizeFilename(rendered) || 'export'}.wav`
}

function patchSourceLabel(origin) {
  if (origin === 'saved') {
    return 'USER'
  }

  if (origin === 'recovery') {
    return 'AUTO'
  }

  if (origin === 'compare') {
    return 'A/B'
  }

  if (origin === 'mutated') {
    return 'MUT'
  }

  if (origin === 'history') {
    return 'HIS'
  }

  if (origin === 'scratch') {
    return 'NEW'
  }

  return 'BANK'
}

function matchesPatchSearch(patch, query, favoritesOnly) {
  if (favoritesOnly && !patch.favorite) {
    return false
  }

  if (!query) {
    return true
  }

  const haystack = `${patch.name} ${patch.subtype} ${(patch.tags ?? []).join(' ')}`.toLowerCase()
  return haystack.includes(query)
}

function findBuiltInById(id) {
  return BUILTIN_PRESETS.find((preset) => preset.id === id) ?? null
}

function PatchList({ items, selectedId, onSelect, emptyLabel }) {
  if (items.length === 0) {
    return <div className="patch-list__empty">{emptyLabel}</div>
  }

  return (
    <div className="patch-list">
      {items.map((item) => {
        const patch = item.patch ?? item

        return (
          <button
            key={item.id}
            type="button"
            className={`patch-list__item${selectedId === item.id ? ' patch-list__item--active' : ''}`}
            onClick={() => onSelect(item)}
          >
            <span className="patch-list__stack">
              <span className="patch-list__name">{patch.name}</span>
              <span className="patch-list__meta">
                {(item.builtIn ? 'ROM' : 'USR')}
                {' / '}
                {patch.subtype.toUpperCase()}
                {patch.tags?.length ? ` / ${patch.tags.slice(0, 2).join(' ')}` : ''}
              </span>
            </span>
            <span className="patch-list__flag">{patch.favorite ? 'FAV' : item.builtIn ? 'ROM' : 'USR'}</span>
          </button>
        )
      })}
    </div>
  )
}

function MenuModal({ title, meta, onClose, children }) {
  return (
    <div className="menu-modal" onClick={onClose}>
      <div className="menu-modal__backdrop" />
      <section
        className="menu-modal__panel"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="menu-modal__header">
          <span className="menu-modal__title">{title}</span>
          {meta ? <span className="menu-modal__meta">{meta}</span> : null}
          <button type="button" className="menu-modal__close" onClick={onClose}>
            X
          </button>
        </header>
        <div className="menu-modal__body">{children}</div>
      </section>
    </div>
  )
}

function App() {
  const [bootRecovery] = useState(() => readRecoveryPatch())
  const [savedPatches, setSavedPatches] = useState(() => readSavedPatches())
  const [currentPatch, setCurrentPatch] = useState(() =>
    clonePatch(bootRecovery ?? createEmptyPatch('drums')),
  )
  const [activeFamily, setActiveFamily] = useState(() => (bootRecovery?.family ?? 'drums'))
  const [selectedBuiltInId, setSelectedBuiltInId] = useState(() =>
    bootRecovery ? null : getBuiltInPresetsByFamily('drums')[0]?.id ?? null,
  )
  const [selectedSavedId, setSelectedSavedId] = useState(() =>
    bootRecovery && savedPatches.some((patch) => patch.id === bootRecovery.id) ? bootRecovery.id : null,
  )
  const [patchOrigin, setPatchOrigin] = useState(() => (bootRecovery ? 'recovery' : 'builtin'))
  const [renderModel, setRenderModel] = useState(() =>
    buildRenderModel(bootRecovery ?? createEmptyPatch('drums')),
  )
  const [peakHold, setPeakHold] = useState(() => renderModel.peak)
  const [lastExportName, setLastExportName] = useState('NONE')
  const [logEntries, setLogEntries] = useState(() => [
    logLine(bootRecovery ? 'AUTOSAVE RECOVERY RESTORED' : 'SYSTEM READY'),
    logLine('MONO EXPORT TARGET / 44.1KHZ / 16-BIT'),
    logLine('TRACKER FAMILY BANK LOADED'),
  ])
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [lastPreviewNote, setLastPreviewNote] = useState(() => (bootRecovery?.rootNote ?? 48))
  const [searchQuery, setSearchQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [browserSourceMode, setBrowserSourceMode] = useState('all')
  const [monitorMode, setMonitorMode] = useState('level')
  const [overlayPanel, setOverlayPanel] = useState(null)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })
  const [compareSlots, setCompareSlots] = useState({ A: null, B: null })
  const [midiStatus, setMidiStatus] = useState('MIDI OFF')
  const [loopPreview, setLoopPreview] = useState(false)
  const [batchSettings, setBatchSettings] = useState(() => ({
    noteFrom: clamp((bootRecovery?.rootNote ?? 48) - 12, 24, 84),
    noteTo: clamp((bootRecovery?.rootNote ?? 48) + 12, 24, 84),
    step: 1,
    variations: 4,
    mutate: true,
    normalize: true,
  }))

  const deferredPatch = useDeferredValue(currentPatch)
  const audioContextRef = useRef(null)
  const sourceRef = useRef(null)
  const fileInputRef = useRef(null)
  const historyRef = useRef({ past: [], future: [] })
  const midiAccessRef = useRef(null)
  const mutationSeedRef = useRef(1)
  const loopTimerRef = useRef(null)
  const currentPatchRef = useRef(currentPatch)

  const familyBuiltIns = getBuiltInPresetsByFamily(activeFamily).filter((preset) =>
    matchesPatchSearch(preset.patch, searchQuery.trim().toLowerCase(), favoritesOnly),
  )
  const familySaved = savedPatches
    .filter((patch) => patch.family === activeFamily)
    .filter((patch) => matchesPatchSearch(patch, searchQuery.trim().toLowerCase(), favoritesOnly))
  const browserItems = [
    ...(browserSourceMode !== 'saved'
      ? familyBuiltIns.map((preset) => ({ ...preset, builtIn: true }))
      : []),
    ...(browserSourceMode !== 'builtin'
      ? familySaved.map((patch) => ({ id: patch.id, patch, builtIn: false }))
      : []),
  ]
  const selectedBrowserId = selectedSavedId ?? selectedBuiltInId

  function pushLog(message) {
    setLogEntries((current) => [logLine(message), ...current].slice(0, 6))
  }

  function toggleOverlay(panel) {
    setOverlayPanel((current) => (current === panel ? null : panel))
  }

  function closeOverlay() {
    setOverlayPanel(null)
  }

  function loopGapMsForPatch(patch) {
    if (patch.family === 'drums') {
      return Math.max(260, Math.min(700, patch.durationMs * 1.25))
    }

    if (patch.family === 'bass') {
      return 220
    }

    if (patch.family === 'pad') {
      return 420
    }

    if (patch.family === 'fx') {
      return 360
    }

    return 280
  }

  function syncHistoryState() {
    setHistoryState({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    })
  }

  function ensureAudioContext() {
    if (audioContextRef.current) {
      return audioContextRef.current
    }

    const Context = window.AudioContext || window.webkitAudioContext

    if (!Context) {
      return null
    }

    audioContextRef.current = new Context()
    return audioContextRef.current
  }

  function stopPreview() {
    if (loopTimerRef.current) {
      window.clearTimeout(loopTimerRef.current)
      loopTimerRef.current = null
    }

    if (sourceRef.current) {
      try {
        sourceRef.current.stop()
      } catch {
        // noop
      }

      sourceRef.current.disconnect()
      sourceRef.current = null
    }

    setIsPreviewing(false)
  }

  function replacePatch(nextPatch, options = {}) {
    const normalized = normalizePatch(clonePatch(nextPatch), nextPatch.family)

    if (options.recordHistory !== false) {
      historyRef.current.past.push(clonePatch(currentPatch))

      if (historyRef.current.past.length > 120) {
        historyRef.current.past.shift()
      }

      historyRef.current.future = []
      syncHistoryState()
    }

    if (options.stopPreview) {
      stopPreview()
    }

    startTransition(() => {
      setCurrentPatch(normalized)
      setActiveFamily(normalized.family)

      if (options.selectedBuiltInId !== undefined) {
        setSelectedBuiltInId(options.selectedBuiltInId)
      }

      if (options.selectedSavedId !== undefined) {
        setSelectedSavedId(options.selectedSavedId)
      }

      if (options.patchOrigin !== undefined) {
        setPatchOrigin(options.patchOrigin)
      }
    })

    if (options.log) {
      pushLog(options.log)
    }
  }

  function updatePatch(mutator, options = {}) {
    const nextPatch = clonePatch(currentPatch)
    mutator(nextPatch)
    replacePatch(nextPatch, options)
  }

  function createNewPatch() {
    const nextPatch = createEmptyPatch(activeFamily)
    replacePatch(nextPatch, {
      selectedBuiltInId: findBuiltInById(nextPatch.id)?.id ?? null,
      selectedSavedId: null,
      patchOrigin: 'scratch',
      stopPreview: true,
      log: `NEW PATCH / ${FAMILY_LABELS[activeFamily]}`,
    })
  }

  function selectFamily(family) {
    const preset = getBuiltInPresetsByFamily(family)[0] ?? createEmptyPatch(family)
    const nextPatch = preset.patch ?? preset

    replacePatch(nextPatch, {
      selectedBuiltInId: preset.id ?? nextPatch.id ?? null,
      selectedSavedId: null,
      patchOrigin: 'builtin',
      stopPreview: true,
      log: `FAMILY SELECT / ${FAMILY_LABELS[family]}`,
    })
  }

  function loadBuiltInPreset(preset) {
    replacePatch(preset.patch, {
      selectedBuiltInId: preset.id,
      selectedSavedId: null,
      patchOrigin: 'builtin',
      stopPreview: true,
      log: `PRESET LOADED / ${preset.name}`,
    })
  }

  function loadSavedPatch(patch) {
    replacePatch(patch, {
      selectedBuiltInId: null,
      selectedSavedId: patch.id,
      patchOrigin: 'saved',
      stopPreview: true,
      log: `PATCH LOADED / ${patch.name}`,
    })
  }

  function loadBrowserItem(item) {
    if (item.builtIn) {
      loadBuiltInPreset(item)
      return
    }

    loadSavedPatch(item.patch)
  }

  function savePatch() {
    const patchId = selectedSavedId ?? (savedPatches.some((patch) => patch.id === currentPatch.id) ? currentPatch.id : makePatchId())
    const nextPatch = normalizePatch(
      {
        ...clonePatch(currentPatch),
        id: patchId,
      },
      currentPatch.family,
    )
    const nextSaved = upsertSavedPatch(savedPatches, nextPatch)

    setSavedPatches(nextSaved)
    setSelectedSavedId(patchId)
    setSelectedBuiltInId(null)
    setPatchOrigin('saved')
    setCurrentPatch(nextPatch)
    pushLog(`PATCH SAVED / ${nextPatch.name}`)
  }

  function duplicatePatch() {
    const duplicate = normalizePatch(
      {
        ...clonePatch(currentPatch),
        id: makePatchId(),
        name: `${currentPatch.name} COPY`.slice(0, 32),
      },
      currentPatch.family,
    )
    const nextSaved = upsertSavedPatch(savedPatches, duplicate)

    setSavedPatches(nextSaved)
    setSelectedSavedId(duplicate.id)
    setSelectedBuiltInId(null)
    setPatchOrigin('saved')
    setCurrentPatch(duplicate)
    pushLog(`PATCH DUPLICATED / ${duplicate.name}`)
  }

  function deleteCurrentPatch() {
    if (!selectedSavedId) {
      return
    }

    const nextSaved = removeSavedPatch(savedPatches, selectedSavedId)
    setSavedPatches(nextSaved)
    setSelectedSavedId(null)
    createNewPatch()
    pushLog('SAVED PATCH REMOVED')
  }

  function undo() {
    const previous = historyRef.current.past.pop()

    if (!previous) {
      return
    }

    historyRef.current.future.push(clonePatch(currentPatch))
    syncHistoryState()

    const builtIn = BUILTIN_PRESETS.find((preset) => preset.patch.id === previous.id)
    const saved = savedPatches.find((patch) => patch.id === previous.id)

    replacePatch(previous, {
      recordHistory: false,
      selectedBuiltInId: builtIn?.id ?? null,
      selectedSavedId: saved?.id ?? null,
      patchOrigin: saved ? 'saved' : builtIn ? 'builtin' : 'history',
      stopPreview: true,
      log: 'UNDO',
    })
  }

  function redo() {
    const next = historyRef.current.future.pop()

    if (!next) {
      return
    }

    historyRef.current.past.push(clonePatch(currentPatch))
    syncHistoryState()

    const builtIn = BUILTIN_PRESETS.find((preset) => preset.patch.id === next.id)
    const saved = savedPatches.find((patch) => patch.id === next.id)

    replacePatch(next, {
      recordHistory: false,
      selectedBuiltInId: builtIn?.id ?? null,
      selectedSavedId: saved?.id ?? null,
      patchOrigin: saved ? 'saved' : builtIn ? 'builtin' : 'history',
      stopPreview: true,
      log: 'REDO',
    })
  }

  function mutateCurrent() {
    const mutationSeed = currentPatch.seed + mutationSeedRef.current * 101
    mutationSeedRef.current += 1

    const nextPatch = mutatePatch(currentPatch, {
      seed: mutationSeed,
      amount: 0.16,
      shiftNote: currentPatch.family !== 'drums',
    })

    replacePatch(nextPatch, {
      selectedBuiltInId,
      selectedSavedId,
      patchOrigin: 'mutated',
      log: `MUTATE / ${nextPatch.name}`,
    })
  }

  function setCompareSlot(slot) {
    setCompareSlots((current) => ({
      ...current,
      [slot]: clonePatch(currentPatch),
    }))
    pushLog(`COMPARE STORE / SLOT ${slot}`)
  }

  function loadCompareSlot(slot) {
    const nextPatch = compareSlots[slot]

    if (!nextPatch) {
      return
    }

    replacePatch(nextPatch, {
      selectedBuiltInId: null,
      selectedSavedId: null,
      patchOrigin: 'compare',
      stopPreview: true,
      log: `COMPARE LOAD / SLOT ${slot}`,
    })
  }

  function previewPatch(patch = currentPatch, reason = 'PREVIEW', options = {}) {
    const context = ensureAudioContext()

    if (!context) {
      pushLog('AUDIO CONTEXT UNAVAILABLE')
      return
    }

    stopPreview()
    context.resume().catch(() => {})

    const immediateModel = buildRenderModel(patch)
    const buffer = createPreviewBuffer(context, immediateModel.samples, immediateModel.sampleRate)
    const source = context.createBufferSource()

    setRenderModel(immediateModel)
    setPeakHold((current) => Math.max(current * 0.9, immediateModel.peak))
    source.buffer = buffer
    source.connect(context.destination)
    source.onended = () => {
      if (sourceRef.current === source) {
        source.disconnect()
        sourceRef.current = null
        setIsPreviewing(false)

        if (loopPreview && options.allowLoop !== false) {
          loopTimerRef.current = window.setTimeout(() => {
            loopTimerRef.current = null
            previewPatch(currentPatchRef.current, 'LOOP', {
              ...options,
              silent: true,
            })
          }, loopGapMsForPatch(patch))
        }
      }
    }
    source.start()
    sourceRef.current = source
    setIsPreviewing(true)
    setLastPreviewNote(patch.rootNote)

    if (!options.silent) {
      pushLog(`${reason} / ${patch.name} / ${noteLabel(patch.rootNote)}`)
    }
  }

  function exportPatchFile(patch, options = {}) {
    const exportPatch = normalizePatch(
      {
        ...clonePatch(patch),
        output: {
          ...patch.output,
          normalize: options.normalize ?? patch.output.normalize,
        },
      },
      patch.family,
    )
    const render = buildRenderModel(exportPatch)
    const filename = buildExportName(exportPatch, {
      timestamp: options.timestamp,
      variation: options.variation,
    })
    const blob = encodeMonoWav(render.samples, SAMPLE_RATE)

    downloadBlob(blob, filename)

    if (options.updateModel !== false) {
      setRenderModel(render)
      setPeakHold((current) => Math.max(current * 0.9, render.peak))
    }

    setLastExportName(filename)
    return filename
  }

  function exportCurrentPatch() {
    const filename = exportPatchFile(currentPatch, {
      variation: 'main',
    })
    pushLog(`EXPORT COMPLETE / ${filename}`)
  }

  async function exportBatch() {
    const low = Math.min(batchSettings.noteFrom, batchSettings.noteTo)
    const high = Math.max(batchSettings.noteFrom, batchSettings.noteTo)
    let exported = 0
    let finalName = 'NONE'

    for (let note = low; note <= high; note += Math.max(1, batchSettings.step)) {
      for (let variation = 0; variation < batchSettings.variations; variation += 1) {
        let nextPatch = normalizePatch(
          {
            ...clonePatch(currentPatch),
            rootNote: note,
          },
          currentPatch.family,
        )

        if (batchSettings.mutate && variation > 0) {
          nextPatch = mutatePatch(nextPatch, {
            seed: currentPatch.seed + note * 41 + variation * 197,
            amount: 0.14,
            shiftNote: false,
          })
          nextPatch.rootNote = note
        }

        const filename = exportPatchFile(nextPatch, {
          variation: `${variation === 0 ? 'base' : `v${String(variation).padStart(2, '0')}`}`,
          normalize: batchSettings.normalize,
          timestamp: Date.now() + exported,
          updateModel: exported === 0,
        })

        finalName = filename
        exported += 1
        await new Promise((resolve) => {
          window.setTimeout(resolve, 50)
        })
      }
    }

    setLastExportName(finalName)
    pushLog(`BATCH EXPORT / ${exported} FILES`)
  }

  function exportBank() {
    const payload = {
      exportedAt: new Date().toISOString(),
      patchCount: savedPatches.length,
      patches: savedPatches,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })

    downloadBlob(blob, `federated-soundlab-bank-${Date.now()}.json`)
    pushLog(`BANK EXPORT / ${savedPatches.length} PATCHES`)
  }

  async function importBankFile(file) {
    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const importedArray = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.patches) ? parsed.patches : []
      const normalizedImported = importedArray.map((patch) =>
        normalizePatch(
          {
            ...patch,
            id: patch?.id ?? makePatchId(),
          },
          patch?.family,
        ),
      )
      const nextSaved = importSavedPatches(savedPatches, normalizedImported)

      setSavedPatches(nextSaved)
      pushLog(`BANK IMPORT / ${normalizedImported.length} PATCHES`)
    } catch {
      pushLog('BANK IMPORT FAILED')
    }
  }

  function connectMidi() {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      setMidiStatus('MIDI UNSUPPORTED')
      pushLog('MIDI NOT AVAILABLE')
      return
    }

    navigator
      .requestMIDIAccess()
      .then((access) => {
        midiAccessRef.current = access
        let connected = 0

        access.inputs.forEach((input) => {
          input.onmidimessage = (event) => {
            const [status, note, velocity] = event.data
            const command = status & 0xf0

            if (command === 0x90 && velocity > 0) {
              previewPatch(
                {
                  ...clonePatch(currentPatch),
                  rootNote: clamp(note, 24, 96),
                },
                'MIDI',
              )
            }
          }
          connected += 1
        })

        setMidiStatus(connected > 0 ? `MIDI ${connected} IN` : 'MIDI READY')
        pushLog(connected > 0 ? `MIDI CONNECT / ${connected} INPUTS` : 'MIDI READY / NO INPUTS')
      })
      .catch(() => {
        setMidiStatus('MIDI BLOCKED')
        pushLog('MIDI ACCESS BLOCKED')
      })
  }

  const handleShortcuts = useEffectEvent((event) => {
    const target = event.target
    const isTextField =
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement && target.type !== 'range')

    if (event.key === 'Escape' && overlayPanel) {
      event.preventDefault()
      closeOverlay()
      return
    }

    if (isTextField) {
      return
    }

    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      const mapped = KEYBOARD_NOTE_MAP[event.key.toLowerCase()]

      if (mapped !== undefined && !event.repeat) {
        event.preventDefault()
        previewPatch(
          {
            ...clonePatch(currentPatch),
            rootNote: clamp(currentPatch.rootNote + mapped, 24, 96),
          },
          'AUDITION',
        )
        return
      }
    }

    if (event.code === 'Space') {
      event.preventDefault()
      previewPatch()
      return
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      savePatch()
      return
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') {
      event.preventDefault()
      exportCurrentPatch()
      return
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault()
      undo()
      return
    }

    if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) {
      event.preventDefault()
      redo()
    }
  })

  useEffect(() => {
    setRenderModel(buildRenderModel(deferredPatch))
  }, [deferredPatch])

  useEffect(() => {
    currentPatchRef.current = currentPatch
  }, [currentPatch])

  useEffect(() => {
    writeRecoveryPatch(currentPatch)
  }, [currentPatch])

  useEffect(() => {
    setPeakHold((current) => Math.max(current * 0.94, renderModel.peak))
  }, [renderModel.peak])

  useEffect(() => {
    window.addEventListener('keydown', handleShortcuts, true)

    return () => {
      window.removeEventListener('keydown', handleShortcuts, true)
    }
  }, [])

  useEffect(() => {
    return () => {
      stopPreview()
      audioContextRef.current?.close().catch(() => {})

      if (midiAccessRef.current) {
        midiAccessRef.current.inputs.forEach((input) => {
          input.onmidimessage = null
        })
      }
    }
  }, [])

  return (
    <div className="lab-shell">
      <div className="lab-shell__scanlines" aria-hidden="true" />

      <input
        ref={fileInputRef}
        className="hidden-input"
        type="file"
        accept="application/json"
        onChange={(event) => {
          const file = event.target.files?.[0]
          importBankFile(file)
          event.target.value = ''
        }}
      />

      <header className="topbar">
        <div className="topbar__group topbar__group--menu">
          <span className="topbar__brand">FEDERATED SOUNDLAB</span>
          <span className="topbar__divider" aria-hidden="true" />
          <button
            type="button"
            className={`topbar__button${overlayPanel === 'patch' ? ' topbar__button--active' : ''}`}
            onClick={() => toggleOverlay('patch')}
          >
            PATCH
          </button>
          <button
            type="button"
            className={`topbar__button${overlayPanel === 'edit' ? ' topbar__button--active' : ''}`}
            onClick={() => toggleOverlay('edit')}
          >
            EDIT
          </button>
          <button
            type="button"
            className={`topbar__button${overlayPanel === 'utilities' ? ' topbar__button--active' : ''}`}
            onClick={() => toggleOverlay('utilities')}
          >
            UTILITIES
          </button>
          <button
            type="button"
            className={`topbar__button${overlayPanel === 'help' ? ' topbar__button--active' : ''}`}
            onClick={() => toggleOverlay('help')}
          >
            HELP
          </button>
        </div>

        <div className="topbar__group topbar__group--status">
          <LcdReadout label="PATCH" value={currentPatch.name} wide description="Current patch name." />
          <LcdReadout label="FAM" value={FAMILY_LABELS[currentPatch.family]} description="Current sound family." />
          <LcdReadout label="TYPE" value={currentPatch.subtype.toUpperCase()} description="Current preset subtype." />
          <LcdReadout label="NOTE" value={noteLabel(lastPreviewNote)} description={CONTROL_HINTS.note} />
          <LcdReadout label="DUR" value={formatMilliseconds(renderModel.durationMs)} description={CONTROL_HINTS.duration} />
          <LcdReadout label="PEAK" value={formatPercentage(renderModel.peak)} description="Highest sample peak in the rendered export." />
        </div>
      </header>

      <main className="workspace">
        <aside className="workspace__left">
          <Panel title="PATCH BANK" meta={`${browserItems.length} VISIBLE`}>
            <div className="browser-toolbar">
              <label className="meta-input browser-toolbar__search">
                <span className="meta-input__label">SEARCH</span>
                <input
                  className="meta-input__field"
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </label>
              <button
                type="button"
                className={`action-button${favoritesOnly ? ' action-button--primary' : ''}`}
                onClick={() => setFavoritesOnly((current) => !current)}
              >
                FAV ONLY
              </button>
            </div>

            <div className="family-tabs">
              {FAMILY_ORDER.map((family) => (
                <button
                  key={family}
                  type="button"
                  className={`family-tabs__button${activeFamily === family ? ' family-tabs__button--active' : ''}`}
                  onClick={() => selectFamily(family)}
                >
                  {FAMILY_LABELS[family]}
                </button>
              ))}
            </div>

            <div className="browser-source-tabs">
              {BROWSER_SOURCE_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`family-tabs__button${browserSourceMode === option.id ? ' family-tabs__button--active' : ''}`}
                  onClick={() => setBrowserSourceMode(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <PatchList
              items={browserItems}
              selectedId={selectedBrowserId}
              onSelect={loadBrowserItem}
              emptyLabel="NO MATCHING PATCHES"
            />
          </Panel>
        </aside>

        <section className="workspace__center">
          <Panel title="SOUND ENGINE" meta={`${patchSourceLabel(patchOrigin)} / ${currentPatch.subtype.toUpperCase()}`}>
            <div className="editor">
              <div className="patch-strip">
                <label className="meta-input patch-strip__name">
                  <span className="meta-input__label">NAME</span>
                  <input
                    className="meta-input__field"
                    type="text"
                    value={currentPatch.name}
                    onChange={(event) => updatePatch((patch) => { patch.name = event.target.value.toUpperCase() })}
                  />
                </label>
                <SliderRow
                  label="ROOT NOTE"
                  description={CONTROL_HINTS.note}
                  value={currentPatch.rootNote}
                  min={24}
                  max={84}
                  display={noteLabel(currentPatch.rootNote)}
                  onChange={(value) => updatePatch((patch) => { patch.rootNote = value })}
                />
                <SliderRow
                  label="DURATION"
                  description={CONTROL_HINTS.duration}
                  value={currentPatch.durationMs}
                  min={80}
                  max={4_000}
                  step={10}
                  display={formatMilliseconds(currentPatch.durationMs)}
                  onChange={(value) => updatePatch((patch) => { patch.durationMs = value })}
                />
              </div>

              <div className="display-panel display-panel--focus">
                <svg
                  className="display-panel__scope"
                  viewBox="0 0 620 110"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="Rendered waveform preview"
                >
                  {Array.from({ length: 11 }, (_, index) => (
                    <line
                      key={`wv-${index}`}
                      className="display-panel__gridline"
                      x1={(index / 10) * 620}
                      x2={(index / 10) * 620}
                      y1="0"
                      y2="110"
                    />
                  ))}
                  {Array.from({ length: 5 }, (_, index) => (
                    <line
                      key={`wh-${index}`}
                      className="display-panel__gridline"
                      x1="0"
                      x2="620"
                      y1={(index / 4) * 110}
                      y2={(index / 4) * 110}
                    />
                  ))}
                  <g className="display-panel__overlay" transform="scale(1, 1.6667)">
                    <path className="display-panel__envelope" d={renderModel.envelopePath} />
                  </g>
                  <path className="display-panel__wave display-panel__wave--glow" d={renderModel.waveformPath} />
                  <path className="display-panel__wave" d={renderModel.waveformPath} />
                </svg>

                <div className="monitor-panel">
                  <div className="monitor-panel__header">
                    <span className="mini-display__label">MONITOR</span>
                    <div className="monitor-panel__tabs">
                      {MONITOR_OPTIONS.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          className={`monitor-panel__tab${monitorMode === option.id ? ' monitor-panel__tab--active' : ''}`}
                          onClick={() => setMonitorMode(option.id)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {monitorMode === 'level' ? (
                    <div className="monitor-panel__bars" title="Level trace over time. This is a compact energy view, not the frequency spectrum.">
                      {renderModel.meterBars.slice(0, 24).map((height, index) => (
                        <span
                          key={`meter-${index}`}
                          className={`display-panel__bar${index % 8 === 0 ? ' display-panel__bar--accent' : ''}`}
                          style={{ height: `${height}%` }}
                        />
                      ))}
                    </div>
                  ) : null}

                  {monitorMode === 'spectrum' ? (
                    <div className="monitor-panel__bars" title={CONTROL_HINTS.spectrum}>
                      {renderModel.spectrumBars.map((value, index) => (
                        <span
                          key={`spec-${index}`}
                          className={`spectrum-display__bar${index % 6 === 0 ? ' spectrum-display__bar--accent' : ''}`}
                          style={{ height: `${value}%` }}
                        />
                      ))}
                    </div>
                  ) : null}

                  {monitorMode === 'envelope' ? (
                    <svg
                      className="monitor-panel__scope"
                      viewBox="0 0 620 66"
                      preserveAspectRatio="none"
                      role="img"
                      aria-label="Envelope overview"
                    >
                      <path className="mini-display__path mini-display__path--glow" d={renderModel.envelopePath} />
                      <path className="mini-display__path" d={renderModel.envelopePath} />
                    </svg>
                  ) : null}
                </div>
              </div>

              <EnvelopeEditor
                patch={currentPatch}
                onChange={(changes) =>
                  updatePatch((patch) => {
                    Object.assign(patch.envelope, changes)
                  })
                }
              />

              <Panel title="QUICK" meta="MACRO CONTROLS" className="inner-panel">
                <div className="control-grid">
                  <SliderRow
                    label="TONE"
                    description={CONTROL_HINTS.tone}
                    value={Math.round(currentPatch.filter.cutoff * 100)}
                    min={0}
                    max={100}
                    display={formatPercentage(currentPatch.filter.cutoff)}
                    onChange={(value) => updatePatch((patch) => { patch.filter.cutoff = value / 100 })}
                  />
                  <SliderRow
                    label="NOISE"
                    description={CONTROL_HINTS.noise}
                    value={Math.round(currentPatch.source.noise * 100)}
                    min={0}
                    max={100}
                    display={formatPercentage(currentPatch.source.noise)}
                    onChange={(value) => updatePatch((patch) => { patch.source.noise = value / 100 })}
                  />
                  <SliderRow
                    label="DRIVE"
                    description={CONTROL_HINTS.drive}
                    value={Math.round(currentPatch.fx.drive * 100)}
                    min={0}
                    max={100}
                    display={formatPercentage(currentPatch.fx.drive)}
                    onChange={(value) => updatePatch((patch) => { patch.fx.drive = value / 100 })}
                  />
                  <SliderRow
                    label="TRANSIENT"
                    description={CONTROL_HINTS.transient}
                    value={Math.round(currentPatch.motion.transient * 100)}
                    min={0}
                    max={100}
                    display={formatPercentage(currentPatch.motion.transient)}
                    onChange={(value) => updatePatch((patch) => { patch.motion.transient = value / 100 })}
                  />
                  <SliderRow
                    label="BODY"
                    description={CONTROL_HINTS.body}
                    value={Math.round(currentPatch.motion.body * 100)}
                    min={0}
                    max={100}
                    display={formatPercentage(currentPatch.motion.body)}
                    onChange={(value) => updatePatch((patch) => { patch.motion.body = value / 100 })}
                  />
                  <SliderRow
                    label="TAIL"
                    description={CONTROL_HINTS.tail}
                    value={currentPatch.fx.tailMs}
                    min={0}
                    max={1_800}
                    step={10}
                    display={formatMilliseconds(currentPatch.fx.tailMs)}
                    onChange={(value) => updatePatch((patch) => { patch.fx.tailMs = value })}
                  />
                </div>
              </Panel>

              <details className="drawer" open>
                <summary className="drawer__summary">SOURCE</summary>
                <div className="drawer__body">
                  <SegmentedControl
                    label="OSC A"
                    description="Primary oscillator waveform."
                    value={currentPatch.source.oscA}
                    options={OSCILLATOR_OPTIONS}
                    onChange={(value) => updatePatch((patch) => { patch.source.oscA = value })}
                  />
                  <SegmentedControl
                    label="OSC B"
                    description="Secondary oscillator waveform."
                    value={currentPatch.source.oscB}
                    options={OSCILLATOR_OPTIONS}
                    onChange={(value) => updatePatch((patch) => { patch.source.oscB = value })}
                  />
                  <div className="control-grid">
                    <SliderRow
                      label="DETUNE"
                      value={currentPatch.source.detuneCents}
                      min={0}
                      max={36}
                      display={`${currentPatch.source.detuneCents}CT`}
                      onChange={(value) => updatePatch((patch) => { patch.source.detuneCents = value })}
                    />
                    <SliderRow
                      label="BLEND"
                      value={Math.round(currentPatch.source.mix * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.source.mix)}
                      onChange={(value) => updatePatch((patch) => { patch.source.mix = value / 100 })}
                    />
                    <SliderRow
                      label="SUB"
                      value={Math.round(currentPatch.source.subLevel * 100)}
                      min={0}
                      max={60}
                      display={formatPercentage(currentPatch.source.subLevel)}
                      onChange={(value) => updatePatch((patch) => { patch.source.subLevel = value / 100 })}
                    />
                    <SliderRow
                      label="CLICK"
                      description={CONTROL_HINTS.click}
                      value={Math.round(currentPatch.source.clickLevel * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.source.clickLevel)}
                      onChange={(value) => updatePatch((patch) => { patch.source.clickLevel = value / 100 })}
                    />
                    <SliderRow
                      label="CLICK TONE"
                      description="Brightness of the click layer."
                      value={Math.round(currentPatch.source.clickTone * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.source.clickTone)}
                      onChange={(value) => updatePatch((patch) => { patch.source.clickTone = value / 100 })}
                    />
                    <SliderRow
                      label="FM AMT"
                      value={Math.round(currentPatch.source.fmAmount * 100)}
                      min={0}
                      max={60}
                      display={formatPercentage(currentPatch.source.fmAmount)}
                      onChange={(value) => updatePatch((patch) => { patch.source.fmAmount = value / 100 })}
                    />
                    <SliderRow
                      label="FM RATIO"
                      description={CONTROL_HINTS.fmRatio}
                      value={Math.round(currentPatch.source.fmRatio * 10)}
                      min={10}
                      max={60}
                      display={`${currentPatch.source.fmRatio.toFixed(1)}X`}
                      onChange={(value) => updatePatch((patch) => { patch.source.fmRatio = value / 10 })}
                    />
                    <SliderRow
                      label="UNISON"
                      value={currentPatch.source.unison}
                      min={1}
                      max={6}
                      display={`${currentPatch.source.unison}V`}
                      onChange={(value) => updatePatch((patch) => { patch.source.unison = value })}
                    />
                  </div>
                </div>
              </details>

              <details className="drawer">
                <summary className="drawer__summary">FILTER</summary>
                <div className="drawer__body">
                  <SegmentedControl
                    label="MODE"
                    description="Filter mode."
                    value={currentPatch.filter.mode}
                    options={FILTER_OPTIONS}
                    onChange={(value) => updatePatch((patch) => { patch.filter.mode = value })}
                  />
                  <div className="control-grid">
                    <SliderRow
                      label="CUTOFF"
                      value={Math.round(currentPatch.filter.cutoff * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.filter.cutoff)}
                      onChange={(value) => updatePatch((patch) => { patch.filter.cutoff = value / 100 })}
                    />
                    <SliderRow
                      label="RESONANCE"
                      value={Math.round(currentPatch.filter.resonance * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.filter.resonance)}
                      onChange={(value) => updatePatch((patch) => { patch.filter.resonance = value / 100 })}
                    />
                    <SliderRow
                      label="ENV AMT"
                      description={CONTROL_HINTS.envAmount}
                      value={Math.round(currentPatch.filter.envAmount * 100)}
                      min={0}
                      max={80}
                      display={formatPercentage(currentPatch.filter.envAmount)}
                      onChange={(value) => updatePatch((patch) => { patch.filter.envAmount = value / 100 })}
                    />
                    <SliderRow
                      label="WOBBLE"
                      description={CONTROL_HINTS.wobble}
                      value={Math.round(currentPatch.motion.wobble * 100)}
                      min={0}
                      max={50}
                      display={formatPercentage(currentPatch.motion.wobble)}
                      onChange={(value) => updatePatch((patch) => { patch.motion.wobble = value / 100 })}
                    />
                  </div>
                </div>
              </details>

              <details className="drawer">
                <summary className="drawer__summary">ENVELOPE</summary>
                <div className="drawer__body">
                  <div className="control-grid">
                    <SliderRow
                      label="ATTACK"
                      value={currentPatch.envelope.attackMs}
                      min={1}
                      max={900}
                      display={`${currentPatch.envelope.attackMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.envelope.attackMs = value })}
                    />
                    <SliderRow
                      label="DECAY"
                      value={currentPatch.envelope.decayMs}
                      min={10}
                      max={1_600}
                      display={`${currentPatch.envelope.decayMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.envelope.decayMs = value })}
                    />
                    <SliderRow
                      label="SUSTAIN"
                      value={Math.round(currentPatch.envelope.sustain * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.envelope.sustain)}
                      onChange={(value) => updatePatch((patch) => { patch.envelope.sustain = value / 100 })}
                    />
                    <SliderRow
                      label="RELEASE"
                      value={currentPatch.envelope.releaseMs}
                      min={10}
                      max={1_600}
                      display={`${currentPatch.envelope.releaseMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.envelope.releaseMs = value })}
                    />
                    <SliderRow
                      label="PUNCH"
                      value={Math.round(currentPatch.motion.punch * 100)}
                      min={0}
                      max={100}
                      display={formatPercentage(currentPatch.motion.punch)}
                      onChange={(value) => updatePatch((patch) => { patch.motion.punch = value / 100 })}
                    />
                    <SliderRow
                      label="DRIFT"
                      value={Math.round(currentPatch.motion.drift * 100)}
                      min={0}
                      max={50}
                      display={formatPercentage(currentPatch.motion.drift)}
                      onChange={(value) => updatePatch((patch) => { patch.motion.drift = value / 100 })}
                    />
                  </div>
                </div>
              </details>

              <details className="drawer">
                <summary className="drawer__summary">FX / OUTPUT</summary>
                <div className="drawer__body">
                  <SegmentedControl
                    label="NORM"
                    value={currentPatch.output.normalize ? 'on' : 'off'}
                    options={[
                      { id: 'on', label: 'ON' },
                      { id: 'off', label: 'OFF' },
                    ]}
                    onChange={(value) => updatePatch((patch) => { patch.output.normalize = value === 'on' })}
                  />
                  <div className="control-grid">
                    <SliderRow
                      label="CHORUS MIX"
                      value={Math.round(currentPatch.fx.chorusMix * 100)}
                      min={0}
                      max={50}
                      display={formatPercentage(currentPatch.fx.chorusMix)}
                      onChange={(value) => updatePatch((patch) => { patch.fx.chorusMix = value / 100 })}
                    />
                    <SliderRow
                      label="CHORUS DEPTH"
                      value={Math.round(currentPatch.fx.chorusDepth * 100)}
                      min={0}
                      max={50}
                      display={formatPercentage(currentPatch.fx.chorusDepth)}
                      onChange={(value) => updatePatch((patch) => { patch.fx.chorusDepth = value / 100 })}
                    />
                    <SliderRow
                      label="DELAY MIX"
                      value={Math.round(currentPatch.fx.delayMix * 100)}
                      min={0}
                      max={35}
                      display={formatPercentage(currentPatch.fx.delayMix)}
                      onChange={(value) => updatePatch((patch) => { patch.fx.delayMix = value / 100 })}
                    />
                    <SliderRow
                      label="DELAY TIME"
                      value={currentPatch.fx.delayTimeMs}
                      min={30}
                      max={420}
                      display={`${currentPatch.fx.delayTimeMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.fx.delayTimeMs = value })}
                    />
                    <SliderRow
                      label="REVERB MIX"
                      value={Math.round(currentPatch.fx.reverbMix * 100)}
                      min={0}
                      max={40}
                      display={formatPercentage(currentPatch.fx.reverbMix)}
                      onChange={(value) => updatePatch((patch) => { patch.fx.reverbMix = value / 100 })}
                    />
                    <SliderRow
                      label="OUTPUT"
                      value={Math.round((currentPatch.output.gainDb + 18) * 2)}
                      min={0}
                      max={48}
                      display={`${currentPatch.output.gainDb}DB`}
                      onChange={(value) => updatePatch((patch) => { patch.output.gainDb = Math.round(value / 2 - 18) })}
                    />
                    <SliderRow
                      label="TRIM IN"
                      description={CONTROL_HINTS.trim}
                      value={currentPatch.output.trimStartMs}
                      min={0}
                      max={800}
                      display={`${currentPatch.output.trimStartMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.output.trimStartMs = value })}
                    />
                    <SliderRow
                      label="TRIM OUT"
                      description={CONTROL_HINTS.trim}
                      value={currentPatch.output.trimEndMs}
                      min={0}
                      max={800}
                      display={`${currentPatch.output.trimEndMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.output.trimEndMs = value })}
                    />
                    <SliderRow
                      label="FADE IN"
                      value={currentPatch.output.fadeInMs}
                      min={0}
                      max={240}
                      display={`${currentPatch.output.fadeInMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.output.fadeInMs = value })}
                    />
                    <SliderRow
                      label="FADE OUT"
                      value={currentPatch.output.fadeOutMs}
                      min={0}
                      max={420}
                      display={`${currentPatch.output.fadeOutMs}MS`}
                      onChange={(value) => updatePatch((patch) => { patch.output.fadeOutMs = value })}
                    />
                  </div>

                  <label className="meta-input meta-input--tight">
                    <span className="meta-input__label">FILENAME TEMPLATE</span>
                    <input
                      className="meta-input__field"
                      type="text"
                      value={currentPatch.output.filenameTemplate}
                      onChange={(event) => updatePatch((patch) => { patch.output.filenameTemplate = event.target.value })}
                    />
                  </label>
                </div>
              </details>
            </div>
          </Panel>
        </section>

        <aside className="workspace__right">
          <Panel title="PATCH" meta="META">
            <div className="meta-stack">
              <label className="meta-input">
                <span className="meta-input__label">TAGS</span>
                <input
                  className="meta-input__field"
                  type="text"
                  value={currentPatch.tags.join(', ')}
                  onChange={(event) => updatePatch((patch) => { patch.tags = parseTags(event.target.value) })}
                />
              </label>

              <div className="meta-actions">
                <button
                  type="button"
                  className={`action-button${currentPatch.favorite ? ' action-button--primary' : ''}`}
                  onClick={() => updatePatch((patch) => { patch.favorite = !patch.favorite })}
                >
                  {currentPatch.favorite ? 'FAVORITE ON' : 'FAVORITE OFF'}
                </button>
                <button type="button" className="action-button" onClick={() => toggleOverlay('patch')}>
                  PATCH MENU
                </button>
              </div>

              <div className="meta-row">
                <span className="meta-row__label">FAMILY</span>
                <span className="meta-row__value">{FAMILY_LABELS[currentPatch.family]}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">SUBTYPE</span>
                <span className="meta-row__value">{currentPatch.subtype.toUpperCase()}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">SOURCE</span>
                <span className="meta-row__value">{patchSourceLabel(patchOrigin)}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">SEED</span>
                <span className="meta-row__value">{currentPatch.seed}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">MUTATION</span>
                <span className="meta-row__value">{currentPatch.mutationIndex}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">MIDI</span>
                <span className="meta-row__value">{midiStatus}</span>
              </div>
            </div>
          </Panel>

          <Panel title="SESSION" meta="STATUS">
            <div className="meter-stack">
              <Meter label="PEAK" value={renderModel.peak} description="Highest rendered sample level." />
              <Meter label="RMS" value={Math.min(1, renderModel.rms * 1.6)} description="Average energy over the full render." />
              <Meter label="HOLD" value={peakHold} description="Peak hold meter for repeated auditioning." />
            </div>

            <div className="meta-stack">
              <div className="meta-row">
                <span className="meta-row__label">LAST NOTE</span>
                <span className="meta-row__value">{noteLabel(lastPreviewNote)}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">CENTROID</span>
                <span className="meta-row__value" title={CONTROL_HINTS.centroid}>{formatCentroid(renderModel.spectralCentroid)}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">KEYS</span>
                <span className="meta-row__value meta-row__value--wrap">A W S E D F T G Y H U J K</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">LAST EXPORT</span>
                <span className="meta-row__value meta-row__value--wrap">{lastExportName}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">PREVIEW</span>
                <span className="meta-row__value">{isPreviewing ? 'RUNNING' : 'STOPPED'}</span>
              </div>
              <div className="meta-row">
                <span className="meta-row__label">LOOP GAP</span>
                <span className="meta-row__value">{loopPreview ? `${loopGapMsForPatch(currentPatch)}MS` : 'OFF'}</span>
              </div>
            </div>
          </Panel>
        </aside>
      </main>

      <section className="transportbar">
        <div className="transportbar__group">
          <button type="button" className="action-button action-button--primary" onClick={() => previewPatch()}>
            PREVIEW [SPACE]
          </button>
          <button type="button" className="action-button" onClick={stopPreview}>
            STOP
          </button>
          <button
            type="button"
            className={`action-button${loopPreview ? ' action-button--primary' : ''}`}
            title={CONTROL_HINTS.loop}
            onClick={() => setLoopPreview((current) => !current)}
          >
            LOOP {loopPreview ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="action-button" onClick={savePatch}>
            SAVE [CTRL+S]
          </button>
          <button type="button" className="action-button" onClick={exportCurrentPatch}>
            EXPORT [CTRL+E]
          </button>
        </div>

        <div className="transportbar__group transportbar__group--status">
          <LcdReadout label="ROOT" value={noteLabel(currentPatch.rootNote)} description={CONTROL_HINTS.note} />
          <LcdReadout label="DUR" value={formatMilliseconds(renderModel.durationMs)} description={CONTROL_HINTS.duration} />
          <LcdReadout label="LOOP" value={loopPreview ? 'ON' : 'OFF'} description={CONTROL_HINTS.loop} />
          <LcdReadout label="MIDI" value={midiStatus} wide description="Current MIDI connection state." />
        </div>
      </section>

      {overlayPanel === 'patch' ? (
        <MenuModal title="PATCH" meta={`${currentPatch.name} / ${patchSourceLabel(patchOrigin)}`} onClose={closeOverlay}>
          <div className="menu-modal__stack">
            <div className="toggle-grid">
              <button type="button" className="action-button action-button--primary" onClick={() => { createNewPatch(); closeOverlay() }}>
                NEW
              </button>
              <button type="button" className="action-button" onClick={() => { savePatch(); closeOverlay() }}>
                SAVE
              </button>
              <button type="button" className="action-button" onClick={() => { duplicatePatch(); closeOverlay() }}>
                DUPLICATE
              </button>
              <button type="button" className="action-button" onClick={() => { exportCurrentPatch(); closeOverlay() }}>
                EXPORT WAV
              </button>
              <button
                type="button"
                className="action-button"
                onClick={() => { deleteCurrentPatch(); closeOverlay() }}
                disabled={!selectedSavedId}
              >
                DELETE
              </button>
              <button
                type="button"
                className={`action-button${currentPatch.favorite ? ' action-button--primary' : ''}`}
                onClick={() => {
                  updatePatch((patch) => { patch.favorite = !patch.favorite })
                  closeOverlay()
                }}
              >
                {currentPatch.favorite ? 'FAVORITE ON' : 'FAVORITE OFF'}
              </button>
              <button type="button" className="action-button" onClick={closeOverlay}>
                CLOSE
              </button>
            </div>

            <div className="meta-row">
              <span className="meta-row__label">FAMILY</span>
              <span className="meta-row__value">{FAMILY_LABELS[currentPatch.family]}</span>
            </div>
            <div className="meta-row">
              <span className="meta-row__label">TYPE</span>
              <span className="meta-row__value">{currentPatch.subtype.toUpperCase()}</span>
            </div>
            <div className="meta-row">
              <span className="meta-row__label">SOURCE</span>
              <span className="meta-row__value">{patchSourceLabel(patchOrigin)}</span>
            </div>
            <div className="meta-row">
              <span className="meta-row__label">LAST EXPORT</span>
              <span className="meta-row__value meta-row__value--wrap">{lastExportName}</span>
            </div>
          </div>
        </MenuModal>
      ) : null}

      {overlayPanel === 'edit' ? (
        <MenuModal title="EDIT" meta="UNDO / MUTATE / COMPARE" onClose={closeOverlay}>
          <div className="menu-modal__stack">
            <div className="toggle-grid">
              <button type="button" className="action-button" onClick={() => { undo(); closeOverlay() }} disabled={!historyState.canUndo}>
                UNDO
              </button>
              <button type="button" className="action-button" onClick={() => { redo(); closeOverlay() }} disabled={!historyState.canRedo}>
                REDO
              </button>
              <button type="button" className="action-button action-button--primary" onClick={() => { mutateCurrent(); closeOverlay() }}>
                MUTATE
              </button>
              <button type="button" className="action-button" onClick={closeOverlay}>
                CLOSE
              </button>
            </div>

            <div className="compare-grid">
              <div className="compare-card">
                <div className="browser-section__title">SLOT A</div>
                <div className="compare-card__name">{compareSlots.A?.name ?? 'EMPTY'}</div>
                <div className="compare-card__actions">
                  <button type="button" className="action-button" onClick={() => setCompareSlot('A')}>
                    STORE
                  </button>
                  <button type="button" className="action-button" onClick={() => { loadCompareSlot('A'); closeOverlay() }} disabled={!compareSlots.A}>
                    LOAD
                  </button>
                </div>
              </div>

              <div className="compare-card">
                <div className="browser-section__title">SLOT B</div>
                <div className="compare-card__name">{compareSlots.B?.name ?? 'EMPTY'}</div>
                <div className="compare-card__actions">
                  <button type="button" className="action-button" onClick={() => setCompareSlot('B')}>
                    STORE
                  </button>
                  <button type="button" className="action-button" onClick={() => { loadCompareSlot('B'); closeOverlay() }} disabled={!compareSlots.B}>
                    LOAD
                  </button>
                </div>
              </div>
            </div>
          </div>
        </MenuModal>
      ) : null}

      {overlayPanel === 'utilities' ? (
        <MenuModal title="UTILITIES" meta="BATCH / MIDI / BANK" onClose={closeOverlay}>
          <div className="menu-modal__stack">
            <div className="toggle-grid">
              <button type="button" className="action-button" onClick={() => { connectMidi(); closeOverlay() }}>
                CONNECT MIDI
              </button>
              <button type="button" className="action-button" onClick={() => { fileInputRef.current?.click(); closeOverlay() }}>
                IMPORT BANK
              </button>
              <button type="button" className="action-button" onClick={() => { exportBank(); closeOverlay() }}>
                EXPORT BANK
              </button>
              <button
                type="button"
                className="action-button"
                onClick={() => {
                  clearRecoveryPatch()
                  pushLog('RECOVERY CLEARED')
                  closeOverlay()
                }}
              >
                CLEAR REC
              </button>
            </div>

            <div className="help-copy">
              Batch export is optional. The tracker can transpose a single import, so this is mainly for deliberate variation packs or fixed-note resampling.
            </div>

            <div className="control-grid">
              <SliderRow
                label="NOTE FROM"
                description="Lowest note to render in the batch."
                value={batchSettings.noteFrom}
                min={24}
                max={84}
                display={noteLabel(batchSettings.noteFrom)}
                onChange={(value) => setBatchSettings((current) => ({ ...current, noteFrom: value }))}
              />
              <SliderRow
                label="NOTE TO"
                description="Highest note to render in the batch."
                value={batchSettings.noteTo}
                min={24}
                max={84}
                display={noteLabel(batchSettings.noteTo)}
                onChange={(value) => setBatchSettings((current) => ({ ...current, noteTo: value }))}
              />
              <SliderRow
                label="STEP"
                description="Semitone step between rendered notes."
                value={batchSettings.step}
                min={1}
                max={12}
                display={`${batchSettings.step} ST`}
                onChange={(value) => setBatchSettings((current) => ({ ...current, step: value }))}
              />
              <SliderRow
                label="VARIATIONS"
                description="How many variation renders to make per note."
                value={batchSettings.variations}
                min={1}
                max={8}
                display={`${batchSettings.variations}X`}
                onChange={(value) => setBatchSettings((current) => ({ ...current, variations: value }))}
              />
            </div>

            <div className="toggle-grid">
              <button
                type="button"
                className={`action-button${batchSettings.mutate ? ' action-button--primary' : ''}`}
                onClick={() => setBatchSettings((current) => ({ ...current, mutate: !current.mutate }))}
              >
                MUTATE {batchSettings.mutate ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`action-button${batchSettings.normalize ? ' action-button--primary' : ''}`}
                onClick={() => setBatchSettings((current) => ({ ...current, normalize: !current.normalize }))}
              >
                NORMALIZE {batchSettings.normalize ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="meta-row">
              <span className="meta-row__label">FILE COUNT</span>
              <span className="meta-row__value">
                {(Math.floor(Math.abs(batchSettings.noteTo - batchSettings.noteFrom) / Math.max(1, batchSettings.step)) + 1) *
                  batchSettings.variations}
              </span>
            </div>

            <button type="button" className="action-button action-button--primary" onClick={exportBatch}>
              EXPORT BATCH
            </button>
          </div>
        </MenuModal>
      ) : null}

      {overlayPanel === 'help' ? (
        <MenuModal title="HELP" meta="WORKFLOW / TERMS" onClose={closeOverlay}>
          <div className="help-grid">
            {HELP_SECTIONS.map((section) => (
              <section key={section.title} className="help-card">
                <div className="browser-section__title">{section.title}</div>
                {section.lines.map((line) => (
                  <p key={line} className="help-copy">
                    {line}
                  </p>
                ))}
              </section>
            ))}

            <section className="help-card">
              <div className="browser-section__title">Terms</div>
              <p className="help-copy"><strong>SPECTRUM:</strong> {CONTROL_HINTS.spectrum}</p>
              <p className="help-copy"><strong>CENTROID:</strong> {CONTROL_HINTS.centroid}</p>
              <p className="help-copy"><strong>ENV AMT:</strong> {CONTROL_HINTS.envAmount}</p>
              <p className="help-copy"><strong>FM RATIO:</strong> {CONTROL_HINTS.fmRatio}</p>
              <p className="help-copy"><strong>TRIM:</strong> {CONTROL_HINTS.trim}</p>
            </section>
          </div>
        </MenuModal>
      ) : null}

      <footer className="statusbar">
        <span className="statusbar__cell statusbar__cell--wide">{logEntries[0] ?? 'READY'}</span>
        <span className="statusbar__cell">PATCHES {savedPatches.length}</span>
        <span className="statusbar__cell">EXPORT {lastExportName}</span>
      </footer>
    </div>
  )
}

export default App
