# Federated Soundlab

Federated Soundlab is a browser-based sound design workstation for building tracker-ready one-shots, tonal hits, pads, basses, and FX.

It is built with React and Vite and focuses on a fast loop of:

- load a preset
- shape the sound
- preview it in the browser
- export a mono WAV for tracker use

![Federated Soundlab screenshot](docs/soundlab-screenshot.png)

## Inspiration and Credit

This project is directly inspired by the visual language of the tracker interface at [federatedindustrial.com/tracker](https://federatedindustrial.com/tracker), part of **Federated Industrial — Sentinel**.

All credit for the original tracker aesthetic, UI language, amber terminal palette, and overall design inspiration belongs to **Federated Industrial**.

This repository is an unofficial fan-made companion tool. It is not affiliated with, endorsed by, or a copy of Federated Industrial's tracker.

## What This App Does

- Designs single sounds for tracker workflows
- Covers five sound families: `drums`, `bass`, `melody`, `pad`, and `fx`
- Ships with a built-in preset bank
- Supports custom patch save/load/delete
- Includes autosave recovery, undo/redo, duplicate, and A/B compare slots
- Supports keyboard and MIDI audition
- Exports mono `44.1 kHz / 16-bit WAV`
- Includes optional batch export for variation workflows

## Interface Notes

- The app is a sound designer, not a sequencer
- Export is intentionally mono by default for tracker-style sample workflows
- The tracker can usually transpose imported samples later, so one well-chosen source note is often enough
- Generated sample packs are intentionally not bundled in this repo; the app is meant to create fresh exports, not ship as a sample library

## Local Development

### Requirements

- Node.js 20+
- npm

### Install

```bash
npm install
```

### Run

```bash
npm run dev
```

Open the local Vite URL, usually `http://localhost:5173`.

### Production Build

```bash
npm run build
npm run preview
```

## Verification

```bash
npm run lint
npm run build
```

## Keyboard Shortcuts

- `Space`: preview current patch
- `Ctrl+S`: save current patch
- `Ctrl+E`: export current patch
- `A W S E D F T G Y H U J K`: keyboard note audition

## Project Structure

```text
src/
  components/    UI controls and editors
  data/          preset bank and patch model
  lib/           audio render, WAV export, storage helpers
```

## Export Output

Exports are rendered as mono `44.1 kHz / 16-bit PCM WAV` files.

The default workflow is:

1. choose a family and preset
2. adjust the patch
3. preview it
4. export the result

## Status

This is an actively iterated prototype. The UI and engine are functional, but the project is still being refined.
