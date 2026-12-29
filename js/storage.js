// Persistent LocalStorage State for Stomp and Boogie: Shredded Rug Edition (v3)

const STORAGE_KEY = "stomp_boogie_shredded_rug_v3";
const LEGACY_STORAGE_KEY = "stomp_boogie_shredded_rug_v2";

export function defaultState() {
  return {
    activePlayer: "p1",
    players: {
      p1: {
        name: "Player 1",
        bodyType: "female",
        hairstyle: "ponytail",
        hairColor: "chestnut",
        skin: "warm-ivory",
        costume: "snowflake",
        hat: "none",
        accessory: "wings",
        rugColor: "gold",
        stage: "disco",
        totalStars: 0,
        songsFinished: 0,
        bestStreak: 0,
        stickers: [],
        songBest: {}
      },
      p2: {
        name: "Player 2",
        bodyType: "male",
        hairstyle: "spiky",
        hairColor: "espresso",
        skin: "golden-tan",
        costume: "hero",
        hat: "none",
        accessory: "cape",
        rugColor: "sky",
        stage: "hero",
        totalStars: 0,
        songsFinished: 0,
        bestStreak: 0,
        stickers: [],
        songBest: {}
      }
    },
    floorProfile: {
      x: 0.18,
      y: 0.08,
      w: 0.64,
      h: 0.84,
      sensitivity: 1.0,
      deviceId: "",
      zoom: null,
      calibrated: false
    },
    settings: {
      musicVolume: 0.85,
      sfxVolume: 0.75,
      audioOffsetMs: 0,
      graphicsQuality: "high",
      targetFps: "auto",
      cueSpeed: 0.85,
      showKeyboardStrip: false,
      muted: false
    }
  };
}

export function loadState() {
  const def = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      players: {
        p1: { ...def.players.p1, ...(parsed.players?.p1 || {}) },
        p2: { ...def.players.p2, ...(parsed.players?.p2 || {}) }
      },
      floorProfile: { ...def.floorProfile, ...(parsed.floorProfile || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return def;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function unlockSticker(state, stickerId) {
  const p = state.players[state.activePlayer];
  if (!p) return false;
  if (!p.stickers.includes(stickerId)) {
    p.stickers.push(stickerId);
    saveState(state);
    return true;
  }
  return false;
}
