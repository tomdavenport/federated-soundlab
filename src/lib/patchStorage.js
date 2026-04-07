import { normalizePatch } from '../data/presets.js'

const STORAGE_KEY_V2 = 'federated-soundlab.patches.v2'
const STORAGE_KEY_V1 = 'federated-soundlab.patches.v1'
const RECOVERY_KEY = 'federated-soundlab.recovery.v2'

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function parsePatches(raw) {
  try {
    const parsed = JSON.parse(raw)

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .map((patch) => normalizePatch(patch, patch?.family))
      .filter((patch) => Boolean(patch?.id && patch?.name))
  } catch {
    return []
  }
}

export function readSavedPatches() {
  if (!canUseStorage()) {
    return []
  }

  const v2 = window.localStorage.getItem(STORAGE_KEY_V2)

  if (v2) {
    return parsePatches(v2)
  }

  const v1 = window.localStorage.getItem(STORAGE_KEY_V1)

  if (!v1) {
    return []
  }

  const migrated = parsePatches(v1)
  writeSavedPatches(migrated)
  return migrated
}

export function writeSavedPatches(patches) {
  if (!canUseStorage()) {
    return
  }

  const normalized = patches.map((patch) => normalizePatch(patch, patch?.family))
  window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(normalized))
}

export function upsertSavedPatch(patches, patch) {
  const nextPatch = normalizePatch(patch, patch?.family)
  const next = [...patches]
  const index = next.findIndex((item) => item.id === nextPatch.id)

  if (index === -1) {
    next.unshift(nextPatch)
  } else {
    next[index] = nextPatch
  }

  writeSavedPatches(next)
  return next
}

export function removeSavedPatch(patches, patchId) {
  const next = patches.filter((patch) => patch.id !== patchId)
  writeSavedPatches(next)
  return next
}

export function importSavedPatches(currentPatches, importedPatches) {
  const map = new Map(currentPatches.map((patch) => [patch.id, normalizePatch(patch, patch.family)]))

  importedPatches
    .map((patch) => normalizePatch(patch, patch?.family))
    .forEach((patch) => {
      map.set(patch.id, patch)
    })

  const next = [...map.values()]
  writeSavedPatches(next)
  return next
}

export function readRecoveryPatch() {
  if (!canUseStorage()) {
    return null
  }

  const raw = window.localStorage.getItem(RECOVERY_KEY)

  if (!raw) {
    return null
  }

  try {
    return normalizePatch(JSON.parse(raw))
  } catch {
    return null
  }
}

export function writeRecoveryPatch(patch) {
  if (!canUseStorage()) {
    return
  }

  window.localStorage.setItem(RECOVERY_KEY, JSON.stringify(normalizePatch(patch, patch?.family)))
}

export function clearRecoveryPatch() {
  if (!canUseStorage()) {
    return
  }

  window.localStorage.removeItem(RECOVERY_KEY)
}
