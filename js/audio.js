// WebAudio Groove Synth, SFX, Voice Cheers & Real MP3 Track/Preview Engine

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.menuTimer = null;
    this.menuStep = 0;
    this.menuPlaying = false;

    // Dedicated HTML5 Audio elements for song playback and 10s chorus preview
    this.songAudio = new Audio();
    this.songAudio.preload = "auto";
    this.songAudio.preservesPitch = true;
    this.songAudio.mozPreservesPitch = true;
    this.songAudio.webkitPreservesPitch = true;

    this.previewAudio = new Audio();
    this.previewAudio.preload = "auto";
    this.previewFadeRaf = null;
    this.previewEndSec = 0;
    this.previewDebounce = null;
    this.activePreviewSlug = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  applyVolumes() {
    const mv = this.settings.muted ? 0 : Math.max(0, Math.min(1, this.settings.musicVolume ?? 0.85));
    this.songAudio.volume = mv;
    if (!this.previewFadeRaf) {
      this.previewAudio.volume = mv * 0.85;
    }
  }

  // Upbeat funky synthesized menu groove (kids-friendly marimba + bass + claps)
  startMenuGroove() {
    if (this.settings.menuMusicMuted || this.settings.muted || this.menuPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.menuPlaying = true;
    const bpm = 114;
    const stepMs = (60 / bpm / 2) * 1000; // 8th notes
    const bassNotes = [130.81, 0, 130.81, 164.81, 196.0, 0, 174.61, 164.81, 146.83, 0, 146.83, 174.61, 196.0, 0, 220.0, 196.0];
    const leadNotes = [523.25, 0, 659.25, 587.33, 523.25, 659.25, 783.99, 0, 698.46, 0, 659.25, 587.33, 523.25, 0, 392.0, 0];

    const tick = () => {
      if (!this.menuPlaying || this.settings.menuMusicMuted) return;
      if (ctx.state !== "running") return;
      const vol = (this.settings.muted ? 0 : (this.settings.musicVolume ?? 0.85)) * 0.14;
      if (vol <= 0.002) return;
      const now = ctx.currentTime;
      const idx = this.menuStep % 16;

      // Soft kick on 0, 4, 8, 12
      if (idx % 4 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        g.gain.setValueAtTime(vol * 1.4, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
      }

      // Warm bass note
      const bn = bassNotes[idx];
      if (bn > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(bn, now);
        g.gain.setValueAtTime(vol * 0.9, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // Bouncy marimba lead
      const ln = leadNotes[idx];
      if (ln > 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(ln, now);
        g.gain.setValueAtTime(vol * 0.65, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      }

      this.menuStep++;
    };

    tick();
    this.menuTimer = setInterval(tick, stepMs);
  }

  stopMenuGroove() {
    this.menuPlaying = false;
    if (this.menuTimer) {
      clearInterval(this.menuTimer);
      this.menuTimer = null;
    }
  }

  // Crisp synthesized SFX
  playSfx(type) {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;
    const vol = (this.settings.sfxVolume ?? 0.8) * 0.25;
    if (vol <= 0.002) return;
    const now = ctx.currentTime;

    const tone = (freqStart, freqEnd, dur, wave = "triangle", delay = 0, gainMul = 1) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + dur);
      }
      g.gain.setValueAtTime(vol * gainMul, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    if (type === "tick") {
      tone(640, 820, 0.05, "triangle", 0, 0.6);
    } else if (type === "select") {
      tone(520, 780, 0.09, "triangle", 0, 0.9);
      tone(780, 1040, 0.11, "sine", 0.06, 0.8);
    } else if (type === "poof") {
      tone(340, 680, 0.12, "sine", 0, 0.85);
      tone(680, 960, 0.10, "triangle", 0.05, 0.7);
    } else if (type === "hit") {
      tone(523.25, 659.25, 0.08, "triangle", 0, 0.85);
      tone(783.99, 1046.5, 0.11, "sine", 0.04, 0.75);
    } else if (type === "perfect") {
      tone(587.33, 587.33, 0.07, "triangle", 0, 0.9);
      tone(880, 880, 0.08, "sine", 0.05, 0.9);
      tone(1174.66, 1318.5, 0.14, "sine", 0.1, 0.95);
    } else if (type === "encourage") {
      tone(392, 440, 0.09, "sine", 0, 0.55);
    } else if (type === "star") {
      tone(523.25, 523.25, 0.09, "triangle", 0, 1.0);
      tone(659.25, 659.25, 0.09, "triangle", 0.08, 1.0);
      tone(783.99, 1046.5, 0.22, "sine", 0.16, 1.1);
    } else if (type === "countdown") {
      tone(440, 440, 0.1, "triangle", 0, 0.8);
    } else if (type === "go") {
      tone(659.25, 987.77, 0.22, "triangle", 0, 1.0);
    } else if (type === "metro") {
      tone(900, 700, 0.045, "sine", 0, 0.8);
    }
  }

  speak(_text) {
    // Robotic browser speechSynthesis intentionally disabled by default in v2;
    // crisp WebAudio musical chimes handle feedback cleanly until bundled AI voice clips arrive.
    return;
  }

  // Guitar Hero 10-second Chorus Preview with 200ms debounce & smooth fade-in / fade-out
  playPreview(track) {
    if (!track || !track.audio_url) return;
    if (this.previewDebounce) clearTimeout(this.previewDebounce);
    this.activePreviewSlug = track.slug;

    this.previewDebounce = setTimeout(() => {
      this.stopMenuGroove();
      this.stopPreview(false);

      const startSec = track.preview_window?.start_sec ?? 0;
      const endSec = track.preview_window?.end_sec ?? (startSec + 10);
      this.previewEndSec = endSec;

      const audio = this.previewAudio;
      audio.src = track.audio_url;
      audio.volume = 0;

      const beginAtWindow = () => {
        try {
          audio.currentTime = startSec;
        } catch {
          // Will seek once metadata ready
        }
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
        this._runPreviewFadeLoop(startSec, endSec);
      };

      audio.onloadedmetadata = () => {
        audio.onloadedmetadata = null;
        beginAtWindow();
      };
      audio.load();
    }, 180);
  }

  _runPreviewFadeLoop(startSec, endSec) {
    if (this.previewFadeRaf) cancelAnimationFrame(this.previewFadeRaf);
    const maxVol = Math.max(0, Math.min(1, (this.settings.musicVolume ?? 0.85) * 0.85));
    const step = () => {
      const a = this.previewAudio;
      if (a.paused) {
        this.previewFadeRaf = null;
        return;
      }
      const t = a.currentTime;
      const elapsed = t - startSec;
      const remaining = endSec - t;
      if (remaining <= 0) {
        // Loop preview smoothly back to start of 10s chorus window
        a.currentTime = startSec;
      }
      let mult = 1;
      if (elapsed < 0.7) mult = Math.max(0, elapsed / 0.7);
      else if (remaining < 0.9) mult = Math.max(0, remaining / 0.9);
      a.volume = Math.max(0, Math.min(1, maxVol * mult));
      this.previewFadeRaf = requestAnimationFrame(step);
    };
    this.previewFadeRaf = requestAnimationFrame(step);
  }

  stopPreview(clearDebounce = true) {
    if (clearDebounce && this.previewDebounce) {
      clearTimeout(this.previewDebounce);
      this.previewDebounce = null;
    }
    if (this.previewFadeRaf) {
      cancelAnimationFrame(this.previewFadeRaf);
      this.previewFadeRaf = null;
    }
    try {
      this.previewAudio.pause();
    } catch {}
  }

  // Main Song Playback
  async loadSong(audioUrl, slowMo = false) {
    this.stopPreview();
    this.stopMenuGroove();
    const a = this.songAudio;
    a.pause();
    a.src = audioUrl;
    a.currentTime = 0;
    a.playbackRate = slowMo ? 0.75 : 1.0;
    a.preservesPitch = true;
    a.volume = Math.max(0, Math.min(1, this.settings.musicVolume ?? 0.85));
    a.load();
    await new Promise((resolve) => {
      const done = () => {
        a.removeEventListener("canplay", done);
        a.removeEventListener("loadedmetadata", done);
        a.removeEventListener("error", done);
        resolve();
      };
      a.addEventListener("canplay", done);
      a.addEventListener("loadedmetadata", done);
      a.addEventListener("error", done);
      setTimeout(done, 1500);
    });
  }

  setSlowMo(enabled) {
    this.songAudio.playbackRate = enabled ? 0.75 : 1.0;
    this.songAudio.preservesPitch = true;
  }

  unlock() {
    try {
      this.ensureContext();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    } catch {}
  }

  async playSong() {
    this.unlock();
    this.applyVolumes();
    try {
      const p = this.songAudio.play();
      if (p && typeof p.then === "function") {
        await p;
      }
      return !this.songAudio.paused;
    } catch {
      return false;
    }
  }

  isSongPlaying() {
    return !this.songAudio.paused && !this.songAudio.ended && this.songAudio.readyState >= 2;
  }

  pauseSong() {
    this.songAudio.pause();
  }

  stopSong() {
    this.songAudio.pause();
    try {
      this.songAudio.currentTime = 0;
    } catch {}
  }

  getSongTime() {
    return this.songAudio.currentTime || 0;
  }

  playClick() {
    this.playSfx("click");
  }

  playHit(quality = "good") {
    this.playSfx(quality === "perfect" ? "perfect" : "hit");
  }

  playVictory() {
    this.playSfx("star");
  }

  schedulePreview(url, startSec = 30, durSec = 10) {
    this.stopPreview(true);
    this.previewDebounce = setTimeout(() => {
      const a = this.previewAudio;
      a.pause();
      a.src = url;
      a.volume = 0;
      a.load();
      const onReady = () => {
        a.removeEventListener("loadedmetadata", onReady);
        const dur = a.duration || 120;
        const s = Math.max(0, Math.min(dur - 5, startSec));
        const e = Math.min(dur - 0.2, s + durSec);
        try { a.currentTime = s; } catch {}
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
        this._runPreviewFadeLoop(s, e);
      };
      a.addEventListener("loadedmetadata", onReady);
    }, 120);
  }
}
