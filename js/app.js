// Stomp and Boogie: Shredded Rug Edition (Version 2) — Main Application Controller
import {
  GAME_TITLE,
  BODY_TYPES,
  HAIRSTYLES,
  HAIR_COLORS,
  SKIN_TONES,
  COSTUMES,
  HATS,
  ACCESSORIES,
  RUG_COLORS,
  STAGES,
  MOVES,
  MOVE_LIST,
  DIFFICULTIES,
  CUE_SPEED_PRESETS,
  QUALITY_PRESETS,
  STICKERS,
  SONG_VISUALS
} from "./data.js";
import { loadState, saveState, unlockSticker } from "./storage.js";
import { AudioEngine } from "./audio.js";
import { MotionTracker } from "./tracker.js";
import { Dancer3DScene } from "./dancer3d.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = loadState();
const audio = new AudioEngine(state.settings);
const tracker = new MotionTracker();
tracker.setProfile(state.floorProfile);

let manifest = null;
let selectedSlug = null;
let selectedDiff = "bunny";
let activeScreen = "splash";
let toastTimer = null;

// 3D Scene instances (lazy-created, paused when hidden)
const scenes = {
  intro: null,
  menu: null,
  backstage: null,
  play: null
};

// Gameplay runtime state
let game = null;
let gameRaf = null;
let floorRaf = null;
let calibState = null;

function activePlayer() {
  return state.players[state.activePlayer];
}

function showToast(msg, ms = 2400) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), ms);
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function ensureScene(key, hostSel, opts = {}) {
  if (!scenes[key]) {
    const host = $(hostSel);
    if (!host) return null;
    scenes[key] = new Dancer3DScene(host, {
      quality: state.settings.graphicsQuality,
      targetFps: state.settings.targetFps || "auto",
      profile: activePlayer(),
      stageId: activePlayer().stage,
      ...opts
    });
  } else {
    scenes[key].applyQuality(state.settings.graphicsQuality);
    scenes[key].setTargetFps(state.settings.targetFps || "auto");
    scenes[key].setProfile(activePlayer());
  }
  return scenes[key];
}

function setAllScenesVisibility(activeKey) {
  for (const [k, sc] of Object.entries(scenes)) {
    if (sc) sc.setVisible(k === activeKey);
  }
}

function applyQualityEverywhere(qId) {
  if (!QUALITY_PRESETS[qId]) return;
  state.settings.graphicsQuality = qId;
  saveState(state);
  $("#menu-quality-label").textContent = QUALITY_PRESETS[qId].name.split(" ")[0];
  for (const sc of Object.values(scenes)) {
    if (sc) sc.applyQuality(qId);
  }
  renderParentQualityGrid();
}

function showScreen(name) {
  if (activeScreen === "songs" && name !== "songs") {
    audio.stopPreview();
  }
  if (activeScreen === "floor" && name !== "floor") {
    stopFloorLoop();
    cancelCalibration();
  }
  if (activeScreen === "play" && name !== "play") {
    stopGameplayLoop();
  }

  activeScreen = name;
  $$(".screen").forEach((s) => s.classList.remove("active"));
  const target = $(`#screen-${name}`);
  if (target) target.classList.add("active");

  if (name === "intro") {
    const sc = ensureScene("intro", "#intro-3d-host", { interactive: false });
    if (sc) sc.autoSpin = true;
    setAllScenesVisibility("intro");
  } else if (name === "menu") {
    refreshMenuUI();
    ensureScene("menu", "#menu-3d-host", { interactive: false });
    setAllScenesVisibility("menu");
  } else if (name === "backstage") {
    refreshBackstageUI();
    ensureScene("backstage", "#backstage-3d-host", { interactive: true });
    setAllScenesVisibility("backstage");
  } else if (name === "songs") {
    setAllScenesVisibility(null);
    renderSongPicker();
  } else if (name === "floor") {
    setAllScenesVisibility(null);
    enterFloorSetup();
  } else if (name === "stickers") {
    setAllScenesVisibility(null);
    renderStickers();
  } else if (name === "play") {
    const sc = ensureScene("play", "#play-3d-host", { interactive: false });
    if (sc && game?.stageId) sc.setStage(game.stageId, activePlayer().rugColor);
    setAllScenesVisibility("play");
  } else {
    setAllScenesVisibility(null);
  }
}

// ============================================================
// MAIN MENU
// ============================================================
function refreshMenuUI() {
  const p = activePlayer();
  $$(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.player === state.activePlayer));
  $("#menu-stars-count").textContent = String(p.totalStars || 0);
  $("#menu-stickers-count").textContent = String((p.stickers || []).length);
  const qName = QUALITY_PRESETS[state.settings.graphicsQuality]?.name || "High";
  $("#menu-quality-label").textContent = qName.split(" ")[0];
  $("#btn-menu-mute").textContent = state.settings.muted ? "🔇" : "🔊";

  const body = BODY_TYPES.find((b) => b.id === p.bodyType) || BODY_TYPES[0];
  const outfit = COSTUMES.find((c) => c.id === p.costume) || COSTUMES[0];
  const hair = HAIRSTYLES.find((h) => h.id === p.hairstyle) || HAIRSTYLES[0];
  $("#menu-dancer-summary").textContent = `${p.name} • ${body.name} • ${hair.name} • ${outfit.name}`;
}

// ============================================================
// SONG PICKER
// ============================================================
async function loadManifest() {
  try {
    const res = await fetch("assets/beatmaps/manifest.json");
    manifest = await res.json();
    if (manifest?.tracks?.length && !selectedSlug) {
      selectedSlug = manifest.tracks[0].slug;
    }
  } catch (err) {
    console.error("Failed to load beatmaps manifest:", err);
    manifest = { tracks: [] };
  }
}

function renderSongPicker() {
  const listEl = $("#song-list");
  listEl.innerHTML = "";
  const tracks = manifest?.tracks || [];
  const p = activePlayer();

  for (const tr of tracks) {
    const vis = SONG_VISUALS[tr.slug] || { icon: "🎵", vibe: "Dance", color: "#FFB703" };
    const best = p.songBest?.[tr.slug];
    const row = document.createElement("button");
    row.className = "song-row" + (tr.slug === selectedSlug ? " selected" : "");
    row.dataset.slug = tr.slug;
    row.innerHTML = `
      <div class="song-row-left">
        <div class="song-row-icon" style="border: 2px solid ${vis.color}">${vis.icon}</div>
        <div class="song-row-info">
          <div class="song-row-title">${tr.title}</div>
          <div class="song-row-sub">${Math.round(tr.bpm)} BPM &bull; ${fmtTime(tr.duration_sec)} &bull; ${vis.vibe}</div>
        </div>
      </div>
      <div class="song-row-right">
        <span class="badge ${best ? "badge-gold" : ""}">${best ? "⭐".repeat(best.stars) : "New"}</span>
      </div>
    `;
    row.addEventListener("click", () => selectSong(tr.slug, true));
    listEl.appendChild(row);
  }

  renderDifficultyPicker();
  if (selectedSlug) selectSong(selectedSlug, false);
}

function renderDifficultyPicker() {
  const wrap = $("#difficulty-picker");
  wrap.innerHTML = "";
  for (const diff of Object.values(DIFFICULTIES)) {
    const btn = document.createElement("button");
    btn.className = "diff-btn" + (diff.id === selectedDiff ? " active" : "");
    btn.dataset.diff = diff.id;
    btn.innerHTML = `
      <span class="diff-icon">${diff.icon}</span>
      <span class="diff-name">${diff.name}</span>
      <span class="diff-ages">${diff.ages}</span>
    `;
    btn.addEventListener("click", () => {
      selectedDiff = diff.id;
      audio.playClick();
      renderDifficultyPicker();
    });
    wrap.appendChild(btn);
  }
}

function selectSong(slug, playPreview = false) {
  selectedSlug = slug;
  $$(".song-row").forEach((r) => r.classList.toggle("selected", r.dataset.slug === slug));
  const tr = (manifest?.tracks || []).find((t) => t.slug === slug);
  if (!tr) return;
  const vis = SONG_VISUALS[tr.slug] || { icon: "🎵", vibe: "Dance", color: "#FFB703" };
  const best = activePlayer().songBest?.[tr.slug];

  $("#detail-song-icon").textContent = vis.icon;
  $("#detail-song-title").textContent = tr.title;
  $("#detail-song-artist").textContent = `Duration: ${fmtTime(tr.duration_sec)} • ${tr.beat_count} beats`;
  $("#detail-song-bpm").textContent = `${Math.round(tr.bpm)} BPM`;
  $("#detail-song-vibe").textContent = vis.vibe;
  $("#detail-song-best").textContent = best ? `Best: ${best.score} (${best.stars}⭐)` : "Best: Not played yet";

  if (playPreview) {
    const url = `assets/audio/${encodeURIComponent(tr.filename)}`;
    const startSec = tr.preview_window?.start_sec ?? 30;
    audio.schedulePreview(url, startSec, 10);
    $("#preview-status").textContent = `🎧 Playing 10s chorus preview: ${tr.title}`;
  }
}

// ============================================================
// BACKSTAGE 3D DRESS-UP (MALE/FEMALE + 8 HAIRSTYLES)
// ============================================================
function refreshBackstageUI() {
  const p = activePlayer();
  $("#backstage-player-badge").textContent = p.name;

  // Male / Female body selector
  const bodyBar = $("#body-type-bar");
  bodyBar.innerHTML = "";
  for (const b of BODY_TYPES) {
    const btn = document.createElement("button");
    btn.className = "body-type-btn" + (p.bodyType === b.id ? " active" : "");
    btn.dataset.bodyType = b.id;
    btn.innerHTML = `<span>${b.icon}</span><span>${b.name}</span>`;
    btn.addEventListener("click", () => {
      p.bodyType = b.id;
      audio.playClick();
      saveState(state);
      unlockSticker(state, "dress-up-star");
      refreshBackstageUI();
      scenes.backstage?.setProfile(p);
    });
    bodyBar.appendChild(btn);
  }

  // 8 Hairstyles
  const hairGrid = $("#grid-hairstyles");
  hairGrid.innerHTML = "";
  for (const h of HAIRSTYLES) {
    const btn = document.createElement("button");
    btn.className = "opt-card" + (p.hairstyle === h.id ? " active" : "");
    btn.dataset.hairstyle = h.id;
    btn.innerHTML = `<span class="opt-icon">${h.icon}</span><span>${h.name}</span>`;
    btn.addEventListener("click", () => {
      p.hairstyle = h.id;
      audio.playClick();
      saveState(state);
      unlockSticker(state, "dress-up-star");
      refreshBackstageUI();
      scenes.backstage?.setProfile(p);
    });
    hairGrid.appendChild(btn);
  }

  // Hair colors
  renderSwatches("#grid-hair-colors", HAIR_COLORS, p.hairColor, (id) => {
    p.hairColor = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  }, "hex");

  // Skin tones
  renderSwatches("#grid-skin-tones", SKIN_TONES, p.skin, (id) => {
    p.skin = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  }, "fill");

  // Costumes
  renderOptionCards("#grid-costumes", COSTUMES, p.costume, (id) => {
    p.costume = id;
    saveState(state);
    unlockSticker(state, "dress-up-star");
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  });

  // Hats
  renderOptionCards("#grid-hats", HATS, p.hat, (id) => {
    p.hat = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  });

  // Accessories
  renderOptionCards("#grid-accessories", ACCESSORIES, p.accessory, (id) => {
    p.accessory = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  });

  // 3D Stages
  renderOptionCards("#grid-stages", STAGES, p.stage, (id) => {
    p.stage = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  });

  // Rug Glow Colors
  renderSwatches("#grid-rug-colors", RUG_COLORS, p.rugColor, (id) => {
    p.rugColor = id;
    saveState(state);
    refreshBackstageUI();
    scenes.backstage?.setProfile(p);
  }, "hex");
}

function renderOptionCards(sel, list, currentId, onPick) {
  const wrap = $(sel);
  wrap.innerHTML = "";
  for (const item of list) {
    const btn = document.createElement("button");
    btn.className = "opt-card" + (currentId === item.id ? " active" : "");
    btn.innerHTML = `<span class="opt-icon">${item.icon}</span><span>${item.name}</span>`;
    btn.addEventListener("click", () => {
      audio.playClick();
      onPick(item.id);
    });
    wrap.appendChild(btn);
  }
}

function renderSwatches(sel, list, currentId, onPick, colorProp) {
  const wrap = $(sel);
  wrap.innerHTML = "";
  for (const item of list) {
    const btn = document.createElement("button");
    btn.className = "swatch-btn" + (currentId === item.id ? " active" : "");
    btn.innerHTML = `<span class="swatch-dot" style="background:${item[colorProp]}"></span><span>${item.name}</span>`;
    btn.addEventListener("click", () => {
      audio.playClick();
      onPick(item.id);
    });
    wrap.appendChild(btn);
  }
}

// ============================================================
// FLOOR SETUP — NATIVE 16:9 WEBCAM + REAL DRAGGABLE BOX + 3-STEP CALIBRATION
// ============================================================
async function enterFloorSetup() {
  syncFloorBoxUI();
  $("#slider-sens").value = String(state.floorProfile.sensitivity || 1.0);
  $("#lbl-sens").textContent = `${Number(state.floorProfile.sensitivity || 1.0).toFixed(1)}×`;

  await refreshCameraList();
  const ok = await tracker.start(state.floorProfile.deviceId || "", $("#floor-video"));
  updateCameraStatusUI(ok);
  startFloorLoop();
}

async function refreshCameraList() {
  const cams = await tracker.listCameras();
  const sel = $("#select-camera");
  sel.innerHTML = "";
  if (!cams.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Default / No Webcam Detected";
    sel.appendChild(opt);
    return;
  }
  for (const c of cams) {
    const opt = document.createElement("option");
    opt.value = c.deviceId;
    opt.textContent = c.label;
    if (c.deviceId === state.floorProfile.deviceId) opt.selected = true;
    sel.appendChild(opt);
  }
}

function updateCameraStatusUI(ok) {
  const badge = $("#floor-cam-status");
  const banner = $("#floor-no-cam-banner");
  const zoomSlider = $("#slider-zoom");
  const zoomLbl = $("#zoom-val-label");

  if (ok) {
    badge.textContent = "Camera: Live 16:9";
    badge.classList.add("badge-gold");
    banner.classList.add("hidden");
    const zc = tracker.getZoomCapabilities();
    if (zc) {
      zoomSlider.disabled = false;
      zoomSlider.min = String(zc.min);
      zoomSlider.max = String(zc.max);
      zoomSlider.step = String(zc.step);
      zoomSlider.value = String(zc.value);
      zoomLbl.textContent = `${Number(zc.value).toFixed(1)}× (Widest: ${zc.min}×)`;
    } else {
      zoomSlider.disabled = true;
      zoomLbl.textContent = "Fixed Wide Lens (16:9)";
    }
  } else {
    badge.textContent = "Camera: Standby (Keyboard Ready)";
    badge.classList.remove("badge-gold");
    banner.classList.remove("hidden");
    $("#floor-no-cam-msg").textContent = tracker.errorMsg || "Plug in your Logitech webcam or drag the yellow rug box handles below.";
    zoomSlider.disabled = true;
    zoomLbl.textContent = "Connect Webcam";
  }
}

function clampFloorBox(fp) {
  fp.w = Math.max(0.2, Math.min(0.96, fp.w));
  fp.h = Math.max(0.2, Math.min(0.96, fp.h));
  fp.x = Math.max(0.02, Math.min(0.98 - fp.w, fp.x));
  fp.y = Math.max(0.02, Math.min(0.98 - fp.h, fp.y));
}

function syncFloorBoxUI() {
  const fp = state.floorProfile;
  clampFloorBox(fp);
  tracker.setProfile(fp);

  const box = $("#rug-box-overlay");
  box.style.left = `${(fp.x * 100).toFixed(2)}%`;
  box.style.top = `${(fp.y * 100).toFixed(2)}%`;
  box.style.width = `${(fp.w * 100).toFixed(2)}%`;
  box.style.height = `${(fp.h * 100).toFixed(2)}%`;

  const wp = Math.round(fp.w * 100);
  const hp = Math.round(fp.h * 100);
  $("#rug-box-readout").textContent = `RUG ZONE: ${wp}% × ${hp}%`;
  $("#slider-box-w").value = String(wp);
  $("#lbl-box-w").textContent = `${wp}%`;
  $("#slider-box-h").value = String(hp);
  $("#lbl-box-h").textContent = `${hp}%`;
}

// REAL 8-handle + drag-center pointer dragging for the yellow rug box!
function initDraggableRugBox() {
  const overlay = $("#rug-box-overlay");
  const frame = $("#floor-aspect-frame");
  let drag = null;

  overlay.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".rug-handle")?.dataset.handle || "move";
    const rect = frame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    e.preventDefault();
    overlay.setPointerCapture?.(e.pointerId);
    drag = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      rectW: rect.width,
      rectH: rect.height,
      orig: { ...state.floorProfile }
    };
  });

  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / drag.rectW;
    const dy = (e.clientY - drag.startY) / drag.rectH;
    const fp = state.floorProfile;
    const o = drag.orig;
    const h = drag.handle;

    if (h === "move") {
      fp.x = o.x + dx;
      fp.y = o.y + dy;
    } else {
      let left = o.x;
      let right = o.x + o.w;
      let top = o.y;
      let bottom = o.y + o.h;

      if (h.includes("w")) left = Math.min(right - 0.2, Math.max(0.02, o.x + dx));
      if (h.includes("e")) right = Math.max(left + 0.2, Math.min(0.98, o.x + o.w + dx));
      if (h.includes("n")) top = Math.min(bottom - 0.2, Math.max(0.02, o.y + dy));
      if (h.includes("s")) bottom = Math.max(top + 0.2, Math.min(0.98, o.y + o.h + dy));

      fp.x = left;
      fp.y = top;
      fp.w = right - left;
      fp.h = bottom - top;
    }
    syncFloorBoxUI();
  });

  window.addEventListener("pointerup", () => {
    drag = null;
  });
}

// Working 3-Step Auto Rug Calibration that genuinely resizes & centers the yellow box from live bounds!
function startCalibration() {
  cancelCalibration();
  const overlay = $("#rug-box-overlay");
  overlay.classList.add("calibrating");
  calibState = {
    step: 1,
    stepStart: performance.now(),
    cxSum: 0,
    cySum: 0,
    samples: 0,
    minX: 1,
    maxX: 0,
    minY: 1,
    maxY: 0
  };
  $("#btn-start-calib").textContent = "⏳ Calibrating Step 1/3…";
  $("#calib-status-text").textContent = "Step 1/3 (2.5s): Stand in the center of your rug and WAVE or CLAP!";
}

function cancelCalibration() {
  calibState = null;
  $("#rug-box-overlay")?.classList.remove("calibrating");
  const btn = $("#btn-start-calib");
  if (btn) btn.textContent = "🎯 Start 3-Step Calibration";
}

function tickCalibration(now) {
  if (!calibState) return;
  const elapsed = (now - calibState.stepStart) / 1000;
  const b = tracker.getActiveMotionBounds();
  const fp = state.floorProfile;

  if (calibState.step === 1) {
    if (b.active) {
      calibState.cxSum += b.cx;
      calibState.cySum += b.cy;
      calibState.samples++;
      const avgX = calibState.cxSum / calibState.samples;
      const avgY = calibState.cySum / calibState.samples;
      fp.x = avgX - fp.w / 2;
      fp.y = avgY - fp.h / 2;
      syncFloorBoxUI();
    }
    if (elapsed >= 2.5) {
      calibState.step = 2;
      calibState.stepStart = now;
      calibState.minX = 1;
      calibState.maxX = 0;
      $("#btn-start-calib").textContent = "⏳ Calibrating Step 2/3…";
      $("#calib-status-text").textContent = "Step 2/3 (3.0s): Reach LEFT & RIGHT to the edges of your rug!";
      audio.playClick();
    }
  } else if (calibState.step === 2) {
    if (b.active) {
      calibState.minX = Math.min(calibState.minX, b.minX);
      calibState.maxX = Math.max(calibState.maxX, b.maxX);
      if (calibState.maxX - calibState.minX > 0.18) {
        fp.x = Math.max(0.02, calibState.minX - 0.05);
        fp.w = Math.min(0.96, calibState.maxX - calibState.minX + 0.10);
        syncFloorBoxUI();
      }
    }
    if (elapsed >= 3.0) {
      calibState.step = 3;
      calibState.stepStart = now;
      calibState.minY = 1;
      calibState.maxY = 0;
      $("#btn-start-calib").textContent = "⏳ Calibrating Step 3/3…";
      $("#calib-status-text").textContent = "Step 3/3 (3.0s): Reach HANDS HIGH & STOMP your feet!";
      audio.playClick();
    }
  } else if (calibState.step === 3) {
    if (b.active) {
      calibState.minY = Math.min(calibState.minY, b.minY);
      calibState.maxY = Math.max(calibState.maxY, b.maxY);
      if (calibState.maxY - calibState.minY > 0.22) {
        fp.y = Math.max(0.02, calibState.minY - 0.05);
        fp.h = Math.min(0.96, calibState.maxY - calibState.minY + 0.10);
        syncFloorBoxUI();
      }
    }
    if (elapsed >= 3.0) {
      fp.calibrated = true;
      cancelCalibration();
      $("#calib-status-text").textContent = "✅ Calibration complete! Fine-tune any yellow handle if needed, then click Save Floor Profile.";
      showToast("Rug calibration complete!");
      audio.playHit("perfect");
    }
  }
}

function startFloorLoop() {
  stopFloorLoop();
  const step = (now) => {
    if (activeScreen !== "floor") return;
    floorRaf = requestAnimationFrame(step);
    const move = tracker.sample(now);
    tracker.drawSkeleton($("#floor-skeleton-canvas"), move);
    if (move && MOVES[move]) {
      $("#floor-live-move").textContent = `${MOVES[move].icon} ${MOVES[move].label}`;
    }
    // Update live zone meters
    for (const z of ["head", "top", "left", "center", "right", "bottom"]) {
      const el = $(`#meter-${z}`);
      if (el) {
        const pct = Math.round(Math.min(1, tracker.zones[z] || 0) * 100);
        el.style.background = `linear-gradient(90deg, #00f5d4 ${pct}%, rgba(255,255,255,0.14) ${pct}%)`;
      }
    }
    tickCalibration(now);
  };
  floorRaf = requestAnimationFrame(step);
}

function stopFloorLoop() {
  if (floorRaf) {
    cancelAnimationFrame(floorRaf);
    floorRaf = null;
  }
}

// ============================================================
// STICKER BOOK
// ============================================================
function renderStickers() {
  const p = activePlayer();
  const unlocked = new Set(p.stickers || []);
  $("#stickers-progress-badge").textContent = `${unlocked.size} / ${STICKERS.length} Unlocked`;
  const grid = $("#stickers-grid");
  grid.innerHTML = "";
  for (const s of STICKERS) {
    const isOpen = unlocked.has(s.id);
    const card = document.createElement("div");
    card.className = "sticker-card " + (isOpen ? "unlocked" : "locked");
    card.innerHTML = `
      <div class="sticker-icon">${isOpen ? s.icon : "🔒"}</div>
      <div class="sticker-name">${s.name}</div>
      <div class="sticker-desc">${s.desc}</div>
      <span class="badge ${isOpen ? "badge-gold" : ""}">${isOpen ? "Unlocked!" : "Locked"}</span>
    `;
    grid.appendChild(card);
  }
}

// ============================================================
// PARENT SETUP MODAL
// ============================================================
function renderParentQualityGrid() {
  const wrap = $("#parent-quality-grid");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (const q of Object.values(QUALITY_PRESETS)) {
    const btn = document.createElement("button");
    btn.className = "opt-card" + (state.settings.graphicsQuality === q.id ? " active" : "");
    btn.innerHTML = `<strong>${q.name}</strong><span class="small-note">${q.desc}</span>`;
    btn.addEventListener("click", () => {
      audio.playClick();
      applyQualityEverywhere(q.id);
    });
    wrap.appendChild(btn);
  }
}

function renderParentFpsGrid() {
  const wrap = $("#parent-fps-grid");
  if (!wrap) return;
  wrap.innerHTML = "";
  const opts = [
    { id: "auto", label: "Auto" },
    { id: 30, label: "30 FPS" },
    { id: 60, label: "60 FPS" },
    { id: 120, label: "120 FPS" }
  ];
  const cur = state.settings.targetFps || "auto";
  for (const o of opts) {
    const btn = document.createElement("button");
    btn.className = "opt-card" + (String(cur) === String(o.id) ? " active" : "");
    btn.dataset.fps = String(o.id);
    btn.innerHTML = `<strong>${o.label}</strong>`;
    btn.addEventListener("click", () => {
      audio.playClick();
      state.settings.targetFps = o.id;
      saveState(state);
      for (const sc of Object.values(scenes)) {
        if (sc) sc.setTargetFps(o.id);
      }
      renderParentFpsGrid();
      showToast(`Target Frame Rate: ${o.label}`);
    });
    wrap.appendChild(btn);
  }
}

function renderParentCueSpeedGrid() {
  const wrap = $("#parent-cue-speed-grid");
  if (!wrap) return;
  wrap.innerHTML = "";
  const cur = Number(state.settings.cueSpeed || 0.85);
  for (const o of CUE_SPEED_PRESETS) {
    const btn = document.createElement("button");
    btn.className = "opt-card" + (Math.abs(cur - o.id) < 0.01 ? " active" : "");
    btn.dataset.cueSpeed = String(o.id);
    btn.innerHTML = `<strong>${o.label}</strong><span class="small-note">${o.tag}</span>`;
    btn.addEventListener("click", () => {
      audio.playClick();
      state.settings.cueSpeed = o.id;
      saveState(state);
      renderParentCueSpeedGrid();
      showToast(`Move-Cue Speed: ${o.label} (${o.tag})`);
    });
    wrap.appendChild(btn);
  }
}

function openParentModal() {
  renderParentQualityGrid();
  renderParentFpsGrid();
  renderParentCueSpeedGrid();
  $("#slider-music-vol").value = String(Math.round((state.settings.musicVolume ?? 0.85) * 100));
  $("#lbl-music-vol").textContent = `${$("#slider-music-vol").value}%`;
  $("#slider-sfx-vol").value = String(Math.round((state.settings.sfxVolume ?? 0.75) * 100));
  $("#lbl-sfx-vol").textContent = `${$("#slider-sfx-vol").value}%`;
  $("#slider-audio-offset").value = String(state.settings.audioOffsetMs || 0);
  $("#lbl-audio-offset").textContent = `${state.settings.audioOffsetMs || 0} ms`;
  $("#modal-parent").classList.remove("hidden");
}

function runTvSyncTest() {
  const dot = $("#tv-sync-flash");
  let count = 0;
  const iv = setInterval(() => {
    count++;
    audio.playClick();
    dot.classList.add("flash");
    dot.textContent = `BEAT ${count}/8`;
    setTimeout(() => dot.classList.remove("flash"), 160);
    if (count >= 8) {
      clearInterval(iv);
      setTimeout(() => { dot.textContent = "BEAT"; }, 220);
    }
  }, 500);
}

// ============================================================
// GAMEPLAY ENGINE (BIGGER, TALLER, SLOWER MOVE-CUE HIGHWAY!)
// ============================================================
function buildCueTimeline(beatmap, diffId) {
  const beats = beatmap.beats || [];
  const diff = DIFFICULTIES[diffId] || DIFFICULTIES.bunny;
  // Strict time-based spacing so Move-Cue Highway cards NEVER pack wall-to-wall!
  const minGap = diff.minGapSec || (diffId === "turtle" ? 4.0 : diffId === "bunny" ? 3.0 : 2.1);
  const introPad = diffId === "turtle" ? 2.4 : 2.0;
  const pool = ["up", "left", "right", "clap", "stomp", "sway", "spin"];
  const cues = [];
  let lastMove = null;
  let lastTime = -999;
  for (let i = 0; i < beats.length; i++) {
    const t = beats[i];
    if (t < introPad) continue;
    if (t - lastTime < minGap) continue;
    let moveId = pool[(cues.length * 3 + (i % 5)) % pool.length];
    if (moveId === lastMove) {
      moveId = pool[(pool.indexOf(moveId) + 1) % pool.length];
    }
    lastMove = moveId;
    lastTime = t;
    cues.push({
      id: cues.length,
      time: t,
      move: moveId,
      judged: false,
      result: null,
      el: null
    });
  }
  return cues;
}

function renderKeyStrip() {
  const strip = $("#play-key-strip");
  strip.innerHTML = "";
  for (const m of MOVE_LIST) {
    const btn = document.createElement("button");
    btn.className = "key-pad-btn";
    btn.style.borderColor = m.color;
    btn.textContent = `${m.icon} ${m.shortLabel} (${m.keyHint})`;
    btn.addEventListener("click", () => handlePlayerMove(m.id));
    strip.appendChild(btn);
  }
  strip.classList.toggle("hidden", !state.settings.showKeyboardStrip);
  $("#btn-hud-keys").classList.toggle("active", !!state.settings.showKeyboardStrip);
}

async function startSong(slug) {
  const tr = (manifest?.tracks || []).find((t) => t.slug === slug);
  if (!tr) return;

  const bmRes = await fetch(`assets/beatmaps/${tr.slug}.json`);
  const beatmap = await bmRes.json();
  const vis = SONG_VISUALS[tr.slug] || { suggestedStage: "disco" };
  const diff = DIFFICULTIES[selectedDiff] || DIFFICULTIES.bunny;
  const practice = $("#chk-practice").checked;
  const autoDemo = $("#chk-autodemo").checked;

  const cues = buildCueTimeline(beatmap, diff.id);

  game = {
    track: tr,
    beatmap,
    diff,
    practice,
    autoDemo,
    stageId: activePlayer().stage || vis.suggestedStage || "disco",
    cues,
    paused: false,
    score: 0,
    streak: 0,
    bestStreak: 0,
    perfects: 0,
    greats: 0,
    misses: 0,
    lastBeatIdx: -1,
    finished: false,
    simClock: 0,
    lastFrameMs: performance.now()
  };

  // Clear old cue cards
  $("#highway-cards").innerHTML = "";
  $("#hud-song-title").textContent = tr.title;
  $("#hud-diff-pill").textContent = `${diff.icon} ${diff.name}`;
  $("#hud-mode-pill").textContent = autoDemo ? "🤖 Auto-Demo" : "🐢 0.75× Practice";
  $("#hud-mode-pill").classList.toggle("hidden", !practice && !autoDemo);
  $("#hud-score").textContent = "0";
  $("#hud-streak").textContent = "🔥 0";
  $("#hud-stars").textContent = "☆☆☆☆☆";
  $("#play-feedback").classList.add("hidden");

  renderKeyStrip();
  showScreen("play");

  const syncPlayStatusUI = () => {
    const pip = $("#play-pip");
    const camPill = $("#pill-cam-status");
    const camBtn = $("#btn-enable-cam");
    const modeTag = $("#pip-mode-tag");
    if (tracker.active) {
      tracker.attachVideo($("#play-pip-video"));
      pip.classList.remove("hidden");
      camPill.classList.remove("hidden");
      camPill.textContent = tracker.poseReady ? "📷 Camera Live • Pose AI" : "📷 Camera Live";
      if (modeTag) modeTag.textContent = tracker.poseReady ? "POSE AI" : "MOTION";
      camBtn.classList.add("hidden");
    } else {
      pip.classList.add("hidden");
      camPill.classList.add("hidden");
      camBtn.classList.remove("hidden");
    }
  };
  game.syncPlayStatusUI = syncPlayStatusUI;

  // Start webcam (with 1.2s non-blocking cap) and load song audio in PARALLEL so gameplay starts immediately!
  const audioUrl = `assets/audio/${encodeURIComponent(tr.filename)}`;
  const camPromise = !tracker.active
    ? Promise.race([
        tracker.start(state.floorProfile.deviceId || "", $("#play-pip-video")).catch(() => false),
        new Promise((r) => setTimeout(() => r(false), 1200))
      ])
    : (tracker.attachVideo($("#play-pip-video")), tracker.initPoseLandmarker(), Promise.resolve(true));

  await Promise.all([camPromise, audio.loadSong(audioUrl, practice)]);
  syncPlayStatusUI();
  const played = await audio.playSong();
  const audioPill = $("#pill-audio-status");
  const tapOverlay = $("#tap-music-overlay");
  if (played) {
    audioPill.textContent = "🔊 Audio Live";
    audioPill.classList.remove("warn");
    tapOverlay.classList.add("hidden");
  } else {
    audioPill.textContent = "🔇 Tap for Music";
    audioPill.classList.add("warn");
    tapOverlay.classList.remove("hidden");
  }

  game.lastFrameMs = performance.now();
  startGameplayLoop();
}

function showHitFeedback(word, sub, color) {
  const box = $("#play-feedback");
  $("#play-feedback-word").textContent = word;
  $("#play-feedback-word").style.color = color;
  $("#play-feedback-sub").textContent = sub;
  box.style.borderColor = color;
  box.classList.remove("hidden");
  clearTimeout(box._t);
  box._t = setTimeout(() => box.classList.add("hidden"), 650);
}

function computeStars() {
  if (!game || !game.cues.length) return 1;
  const maxPossible = game.cues.length * 100;
  const ratio = game.score / Math.max(1, maxPossible);
  if (ratio >= 0.88) return 5;
  if (ratio >= 0.70) return 4;
  if (ratio >= 0.50) return 3;
  if (ratio >= 0.28) return 2;
  return 1;
}

function updateHudStats() {
  if (!game) return;
  $("#hud-score").textContent = String(game.score);
  $("#hud-streak").textContent = `🔥 ${game.streak}`;
  const stars = computeStars();
  $("#hud-stars").textContent = "⭐".repeat(stars) + "☆".repeat(5 - stars);
}

function handlePlayerMove(moveId) {
  if (!game || game.paused || game.finished) return;
  const nowSec = getEffectiveSongTime();
  const win = game.diff.windowSec;

  // Trigger 3D dancer immediately so player feels instant joyful feedback!
  scenes.play?.triggerMove(moveId, "good");

  // Find closest unjudged matching cue within timing window
  let bestCue = null;
  let bestAbs = Infinity;
  for (const c of game.cues) {
    if (c.judged) continue;
    const d = Math.abs(c.time - nowSec);
    if (d <= win && c.move === moveId && d < bestAbs) {
      bestAbs = d;
      bestCue = c;
    }
  }

  if (bestCue) {
    bestCue.judged = true;
    const isPerfect = bestAbs <= game.diff.perfectSec;
    bestCue.result = isPerfect ? "perfect" : "great";
    if (isPerfect) {
      game.perfects++;
      game.score += 100;
    } else {
      game.greats++;
      game.score += 75;
    }
    game.streak++;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    if (bestCue.el) bestCue.el.classList.add("hit-done");
    audio.playHit(bestCue.result);
    scenes.play?.triggerMove(moveId, bestCue.result);

    const hz = $("#hit-zone-card");
    hz.classList.add("pulse");
    setTimeout(() => hz.classList.remove("pulse"), 180);

    showHitFeedback(
      isPerfect ? "PERFECT!" : "GREAT!",
      isPerfect ? "+100" : "+75",
      isPerfect ? "#FFB703" : "#00F5D4"
    );
    updateHudStats();
  }
}

function getEffectiveSongTime() {
  if (!game) return 0;
  const audioT = audio.getSongTime();
  // Fallback simulation clock if headless browser blocks autoplay
  const base = audioT > 0.01 ? audioT : game.simClock;
  return base + (state.settings.audioOffsetMs || 0) / 1000;
}

function startGameplayLoop() {
  stopGameplayLoop();
  const trackWrap = $("#highway-track-wrap");
  const cardsHost = $("#highway-cards");
  const hitLineX = 68; // matches CSS .highway-hit-line left

  const tick = (nowMs) => {
    if (activeScreen !== "play" || !game) return;
    gameRaf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - game.lastFrameMs) / 1000));
    game.lastFrameMs = nowMs;

    if (game.paused || game.finished) return;
    game.simClock += dt * (game.practice ? 0.75 : 1.0);
    const songT = getEffectiveSongTime();
    const dur = game.track.duration_sec || 120;

    // Progress bar
    const pct = Math.min(100, Math.max(0, (songT / dur) * 100));
    $("#hud-progress-fill").style.width = `${pct.toFixed(1)}%`;
    $("#hud-time").textContent = `${fmtTime(songT)} / ${fmtTime(dur)}`;

    // Pulse 3D rug on beat
    const beats = game.beatmap.beats || [];
    while (game.lastBeatIdx + 1 < beats.length && beats[game.lastBeatIdx + 1] <= songT) {
      game.lastBeatIdx++;
      scenes.play?.pulseBeat();
    }

    // Sync audio badge if playback started
    if (audio.isSongPlaying() && !$("#tap-music-overlay").classList.contains("hidden")) {
      $("#tap-music-overlay").classList.add("hidden");
      $("#pill-audio-status").textContent = "🔊 Audio Live";
      $("#pill-audio-status").classList.remove("warn");
    }

    // Webcam body-pose tracking + continuous live 3D dancer mirroring + neon skeleton overlay
    if (tracker.active) {
      const det = tracker.sample(nowMs);
      tracker.drawSkeleton($("#play-pip-skeleton"), det);
      if (tracker.poseReady && $("#pip-mode-tag")?.textContent !== "POSE AI") {
        game.syncPlayStatusUI?.();
      }
      scenes.play?.setLivePose(game.autoDemo ? null : tracker.getLivePose());
      if (det && !game.autoDemo) {
        $("#pip-detect-label").textContent = MOVES[det]?.shortLabel || "LIVE";
        handlePlayerMove(det);
      }
    } else {
      scenes.play?.setLivePose(null);
    }

    // Render sliding Move-Cue Highway cards with Cue Speed setting & generous non-overlapping spacing!
    const cueSpeed = Number(state.settings.cueSpeed || 0.85);
    const lead = game.diff.leadSec / Math.max(0.5, Math.min(1.5, cueSpeed));
    const wrapW = trackWrap.clientWidth || 800;
    const travelPx = Math.max(200, wrapW - hitLineX + 80);

    let currentCue = null;
    let nextCue = null;

    for (const c of game.cues) {
      const dtCue = c.time - songT;

      // Auto-Demo hits right on the beat
      if (game.autoDemo && !c.judged && Math.abs(dtCue) <= 0.06) {
        handlePlayerMove(c.move);
      }

      // Mark missed once past timing window
      if (!c.judged && dtCue < -game.diff.windowSec) {
        c.judged = true;
        c.result = "miss";
        game.misses++;
        game.streak = 0;
        if (c.el) c.el.classList.add("hit-done");
        updateHudStats();
      }

      // Track current & up-next for the giant left callout cards
      if (!c.judged && dtCue >= -game.diff.windowSec) {
        if (!currentCue) currentCue = c;
        else if (!nextCue) nextCue = c;
      }

      const visible = !c.judged && dtCue <= lead && dtCue >= -0.22;
      if (visible) {
        if (!c.el) {
          const m = MOVES[c.move];
          const el = document.createElement("div");
          el.className = "cue-card";
          el.style.setProperty("--cue-color", m.color);
          el.innerHTML = `
            <div class="cue-card-svg">${m.svg}</div>
            <div class="cue-card-label">${m.shortLabel}</div>
          `;
          cardsHost.appendChild(el);
          c.el = el;
        }
        const x = hitLineX + (dtCue / lead) * travelPx;
        c.el.style.left = `${x.toFixed(1)}px`;
        c.el.classList.toggle("active-window", !c.judged && Math.abs(dtCue) <= game.diff.windowSec);
      } else if (c.el) {
        c.el.remove();
        c.el = null;
      }
    }

    // Update "DO IT NOW!" & "UP NEXT" callout cards
    if (currentCue) {
      const m = MOVES[currentCue.move];
      $("#hit-zone-svg").innerHTML = m.svg;
      $("#hit-zone-svg").style.color = m.color;
      $("#hit-zone-label").textContent = m.shortLabel;
      $("#hit-zone-card").style.borderColor = m.color;
    } else {
      $("#hit-zone-label").textContent = "GROOVE!";
    }

    if (nextCue) {
      const m2 = MOVES[nextCue.move];
      $("#up-next-svg").innerHTML = m2.svg;
      $("#up-next-svg").style.color = m2.color;
      $("#up-next-label").textContent = m2.shortLabel;
    } else {
      $("#up-next-svg").innerHTML = "";
      $("#up-next-label").textContent = "FINISH!";
    }

    // Finish song when complete
    if (songT >= dur - 0.15) {
      finishSong();
    }
  };
  gameRaf = requestAnimationFrame(tick);
}

function stopGameplayLoop() {
  if (gameRaf) {
    cancelAnimationFrame(gameRaf);
    gameRaf = null;
  }
  audio.stopSong();
}

function pauseGameplay() {
  if (!game || game.paused || game.finished) return;
  game.paused = true;
  audio.pauseSong();
  $("#pause-song-name").textContent = game.track.title;
  $("#modal-pause").classList.remove("hidden");
}

function resumeGameplay() {
  if (!game || !game.paused) return;
  game.paused = false;
  $("#modal-pause").classList.add("hidden");
  game.lastFrameMs = performance.now();
  audio.playSong();
}

function finishSong() {
  if (!game || game.finished) return;
  game.finished = true;
  stopGameplayLoop();

  const p = activePlayer();
  const stars = computeStars();
  const totalJudged = Math.max(1, game.perfects + game.greats + game.misses);
  const acc = Math.round(((game.perfects + game.greats) / totalJudged) * 100);

  p.songsFinished = (p.songsFinished || 0) + 1;
  p.bestStreak = Math.max(p.bestStreak || 0, game.bestStreak);
  const prevBest = p.songBest?.[game.track.slug];
  if (!prevBest || game.score > prevBest.score) {
    p.songBest = p.songBest || {};
    p.songBest[game.track.slug] = { score: game.score, stars, acc };
  }
  p.totalStars = Object.values(p.songBest || {}).reduce((sum, x) => sum + (x.stars || 0), 0);

  const newlyUnlocked = [];
  if (unlockSticker(state, "first-dance")) newlyUnlocked.push("First Boogie");
  if (stars === 5 && unlockSticker(state, "five-star")) newlyUnlocked.push("5-Star Superstar");
  if (game.bestStreak >= 10 && unlockSticker(state, "stomp-streak")) newlyUnlocked.push("10-Stomp Streak");
  if (unlockSticker(state, `speed-${game.diff.id}`)) newlyUnlocked.push(`${game.diff.name} Badge`);
  saveState(state);

  $("#res-song-title").textContent = game.track.title;
  $("#res-stars").textContent = "⭐".repeat(stars) + "☆".repeat(5 - stars);
  $("#res-score").textContent = String(game.score);
  $("#res-acc").textContent = `${acc}%`;
  $("#res-streak").textContent = String(game.bestStreak);
  $("#res-hits").textContent = `${game.perfects} / ${game.greats}`;

  const banner = $("#res-new-stickers");
  if (newlyUnlocked.length) {
    banner.textContent = `🎉 New Stickers Unlocked: ${newlyUnlocked.join(", ")}!`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  audio.playVictory();
  showScreen("results");
}

// ============================================================
// EVENT WIRING & BOOTSTRAP
// ============================================================
function bindEvents() {
  // Splash auto-advance
  const splashTimeout = setTimeout(() => {
    if (activeScreen === "splash") showScreen("intro");
  }, 1900);
  $("#btn-splash-skip").addEventListener("click", () => {
    clearTimeout(splashTimeout);
    showScreen("intro");
  });

  // Intro
  $("#btn-intro-start").addEventListener("click", () => {
    audio.playClick();
    showScreen("menu");
  });
  $("#btn-intro-fullscreen").addEventListener("click", toggleFullscreen);

  // Back buttons
  $$("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => {
      audio.playClick();
      showScreen(btn.dataset.back);
    });
  });

  // Main Menu
  $$(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activePlayer = btn.dataset.player;
      saveState(state);
      audio.playClick();
      refreshMenuUI();
      scenes.menu?.setProfile(activePlayer());
    });
  });

  $("#btn-menu-quality").addEventListener("click", () => {
    const order = ["high", "balanced", "laptop"];
    const next = order[(order.indexOf(state.settings.graphicsQuality) + 1) % order.length];
    applyQualityEverywhere(next);
    showToast(`Graphics Quality: ${QUALITY_PRESETS[next].name}`);
  });

  $("#btn-menu-mute").addEventListener("click", () => {
    state.settings.muted = !state.settings.muted;
    audio.applyVolumes();
    saveState(state);
    refreshMenuUI();
  });

  $("#btn-menu-fullscreen").addEventListener("click", toggleFullscreen);
  $("#btn-songs-fullscreen").addEventListener("click", toggleFullscreen);
  $("#btn-floor-fullscreen").addEventListener("click", toggleFullscreen);
  $("#btn-hud-fullscreen").addEventListener("click", toggleFullscreen);
  $("#btn-menu-parent").addEventListener("click", openParentModal);

  $("#btn-go-songs").addEventListener("click", () => { audio.playClick(); showScreen("songs"); });
  $("#btn-go-backstage").addEventListener("click", () => { audio.playClick(); showScreen("backstage"); });
  $("#btn-go-floor").addEventListener("click", () => { audio.playClick(); showScreen("floor"); });
  $("#btn-go-stickers").addEventListener("click", () => { audio.playClick(); showScreen("stickers"); });

  // Song Picker
  $("#btn-preview-toggle").addEventListener("click", () => {
    if (selectedSlug) selectSong(selectedSlug, true);
  });
  $("#btn-start-song").addEventListener("click", () => {
    audio.unlock();
    if (selectedSlug) startSong(selectedSlug);
  });

  $("#btn-enable-cam").addEventListener("click", async () => {
    audio.playClick();
    const ok = await tracker.start(state.floorProfile.deviceId || "", $("#play-pip-video"));
    game?.syncPlayStatusUI?.();
    showToast(ok ? "📷 Camera Live! Pose tracking active." : "No webcam detected — keyboard keys ready.");
  });

  $("#btn-tap-music").addEventListener("click", async () => {
    audio.unlock();
    const ok = await audio.playSong();
    if (ok) {
      $("#tap-music-overlay").classList.add("hidden");
      $("#pill-audio-status").textContent = "🔊 Audio Live";
      $("#pill-audio-status").classList.remove("warn");
      if (game) game.simClock = audio.getSongTime() || game.simClock;
    }
  });

  // Backstage Tabs & Pose Tests
  $$("#backstage-tabs .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      $$("#backstage-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
      $$("#screen-backstage .tab-panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === tab));
      audio.playClick();
    });
  });

  $$("[data-test-move]").forEach((btn) => {
    btn.addEventListener("click", () => {
      scenes.backstage?.triggerMove(btn.dataset.testMove, "perfect");
      audio.playHit("perfect");
    });
  });

  $("#btn-toggle-autospin").addEventListener("click", (e) => {
    if (!scenes.backstage) return;
    scenes.backstage.autoSpin = !scenes.backstage.autoSpin;
    e.currentTarget.classList.toggle("active", scenes.backstage.autoSpin);
  });

  $("#btn-backstage-save").addEventListener("click", () => {
    saveState(state);
    unlockSticker(state, "dress-up-star");
    showToast("3D Dancer look saved!");
    showScreen("menu");
  });

  // Floor Setup Controls
  initDraggableRugBox();

  $("#select-camera").addEventListener("change", async (e) => {
    state.floorProfile.deviceId = e.target.value;
    const ok = await tracker.start(state.floorProfile.deviceId, $("#floor-video"));
    updateCameraStatusUI(ok);
  });

  $("#btn-refresh-cams").addEventListener("click", async () => {
    await refreshCameraList();
    showToast("Camera list refreshed");
  });

  $("#slider-zoom").addEventListener("input", async (e) => {
    const val = Number(e.target.value);
    const ok = await tracker.setZoom(val);
    if (ok) {
      state.floorProfile.zoom = val;
      $("#zoom-val-label").textContent = `${val.toFixed(1)}×`;
    }
  });

  $("#slider-box-w").addEventListener("input", (e) => {
    const newW = Number(e.target.value) / 100;
    const cx = state.floorProfile.x + state.floorProfile.w / 2;
    state.floorProfile.w = newW;
    state.floorProfile.x = cx - newW / 2;
    syncFloorBoxUI();
  });

  $("#slider-box-h").addEventListener("input", (e) => {
    const newH = Number(e.target.value) / 100;
    const cy = state.floorProfile.y + state.floorProfile.h / 2;
    state.floorProfile.h = newH;
    state.floorProfile.y = cy - newH / 2;
    syncFloorBoxUI();
  });

  $("#slider-sens").addEventListener("input", (e) => {
    state.floorProfile.sensitivity = Number(e.target.value);
    $("#lbl-sens").textContent = `${state.floorProfile.sensitivity.toFixed(1)}×`;
    tracker.setProfile(state.floorProfile);
  });

  $("#btn-start-calib").addEventListener("click", startCalibration);
  $("#btn-reset-box").addEventListener("click", () => {
    state.floorProfile.x = 0.18;
    state.floorProfile.y = 0.08;
    state.floorProfile.w = 0.64;
    state.floorProfile.h = 0.84;
    syncFloorBoxUI();
    showToast("Rug box reset to default");
  });

  $("#btn-save-floor").addEventListener("click", () => {
    state.floorProfile.calibrated = true;
    saveState(state);
    unlockSticker(state, "rug-master");
    showToast("Floor profile saved!");
    showScreen("menu");
  });

  // Gameplay HUD & Pause
  $("#btn-hud-keys").addEventListener("click", () => {
    state.settings.showKeyboardStrip = !state.settings.showKeyboardStrip;
    saveState(state);
    renderKeyStrip();
    scenes.play?.resize();
  });

  $("#btn-hud-pause").addEventListener("click", pauseGameplay);
  $("#btn-pause-resume").addEventListener("click", resumeGameplay);
  $("#btn-pause-restart").addEventListener("click", () => {
    $("#modal-pause").classList.add("hidden");
    if (game) startSong(game.track.slug);
  });
  $("#btn-pause-slowmo").addEventListener("click", () => {
    if (!game) return;
    game.practice = !game.practice;
    audio.setSlowMo(game.practice);
    $("#hud-mode-pill").textContent = "🐢 0.75× Practice";
    $("#hud-mode-pill").classList.toggle("hidden", !game.practice);
    showToast(game.practice ? "Practice 0.75× Slow-Mo ON" : "Normal 1.0× Speed");
  });
  $("#btn-pause-quit").addEventListener("click", () => {
    $("#modal-pause").classList.add("hidden");
    stopGameplayLoop();
    showScreen("songs");
  });

  // Results
  $("#btn-res-replay").addEventListener("click", () => {
    if (game) startSong(game.track.slug);
  });
  $("#btn-res-songs").addEventListener("click", () => showScreen("songs"));
  $("#btn-res-menu").addEventListener("click", () => showScreen("menu"));

  // Parent Setup Modal
  $("#btn-parent-close").addEventListener("click", () => $("#modal-parent").classList.add("hidden"));
  $("#slider-music-vol").addEventListener("input", (e) => {
    state.settings.musicVolume = Number(e.target.value) / 100;
    $("#lbl-music-vol").textContent = `${e.target.value}%`;
    audio.applyVolumes();
    saveState(state);
  });
  $("#slider-sfx-vol").addEventListener("input", (e) => {
    state.settings.sfxVolume = Number(e.target.value) / 100;
    $("#lbl-sfx-vol").textContent = `${e.target.value}%`;
    audio.applyVolumes();
    saveState(state);
  });
  $("#slider-audio-offset").addEventListener("input", (e) => {
    state.settings.audioOffsetMs = Number(e.target.value);
    $("#lbl-audio-offset").textContent = `${state.settings.audioOffsetMs} ms`;
    saveState(state);
  });
  $("#btn-tv-sync-test").addEventListener("click", runTvSyncTest);

  // Global Keyboard Controls
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) {
      toggleFullscreen();
      return;
    }
    if (activeScreen === "play") {
      if (e.code === "Escape" || e.code === "KeyP") {
        if (game?.paused) resumeGameplay();
        else pauseGameplay();
        return;
      }
      for (const m of MOVE_LIST) {
        if (m.keys.includes(e.code)) {
          e.preventDefault();
          handlePlayerMove(m.id);
          return;
        }
      }
    }
  });
}

// Expose tiny debug hook for automated QA verification
window.__STOMP_V2__ = window.__STOMP_V3__ = {
  tracker,
  getState: () => state,
  getGame: () => game,
  finishSongNow: () => finishSong(),
  showScreen
};

async function init() {
  document.title = GAME_TITLE;
  await loadManifest();
  bindEvents();
  refreshMenuUI();
}

init();
