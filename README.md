# Stomp & Boogie (V3)

A browser dance game in the Just Dance / Dance Central mold: your webcam tracks your body with **MediaPipe pose tracking**, and you dance along to the chart. It runs **fully offline** — no server, no account, no uploads; your camera feed never leaves your machine.

**Menu preview:** https://gregcarlson-dev.github.io/stomp/ (songs and camera tracking need the full local package)

## What's here

- `index.html`, `styles.css`, `js/` — the complete game code (app, audio engine, 3D menu dancer, pose tracker, storage)
- `assets/beatmaps/` — beatmap charts for 10 songs, plus the manifest
- `vendor/` — MediaPipe vision bundle and Three.js, vendored so nothing loads from a CDN
- `PLAY_STOMP_AND_BOOGIE.bat` — Windows launcher (starts a local server and opens the game)
- `README_PLAYTEST.txt` — the original playtest notes
- `V4-SPEC.md` — the V4 design spec: your own mapped body as the character, a first-class neon-skeleton mode, themed skins, height adjustment, 1–4 player co-op and competitive modes, and photo check-in so players' characters never swap mid-song

## What's NOT here — and why the repo copy won't run standalone

This repository is a **source snapshot**. The following files are not included because they are binary assets (and, for the songs, commercial recordings that aren't mine to redistribute):

- The 10 song audio files (`assets/audio/*.mp3`)
- The MediaPipe pose model (`vendor/mediapipe/pose_landmarker_lite.task`)
- The MediaPipe WASM binaries (`vendor/mediapipe/wasm/*.wasm`)

The full playable V3 package (54.8 MB) exists locally with all assets in place.

## Status — read this first

**Playtest pending.** V3 was handed over on December 28, 2026, checksum-verified against the original package, and has since received launcher fixes (correct MIME types for the tracking files, so pose tracking loads) and audio-engine fixes (a broken context-resume call, a mute flag that was never honored, and two nonexistent sound-effect names). Those fixes are in this copy. Camera tracking and sound have **not yet been proven on a real laptop and camera** — a real playtest is the gate, and V4 (see the spec) is designed but not built.

*Designed and directed by Greg Carlson; built with AI agents.*
