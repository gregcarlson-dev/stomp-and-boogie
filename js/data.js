// Stomp and Boogie: Shredded Rug Edition (Version 3) — Canonical Game Data (100% IP-Clean Original Themes)

export const GAME_TITLE = "Stomp and Boogie: Shredded Rug Edition";
export const GAME_VERSION = "v3.0";

export const BODY_TYPES = [
  { id: "female", name: "Girl / Female", icon: "💃", desc: "Graceful silhouette & expressive style" },
  { id: "male", name: "Boy / Male", icon: "🕺", desc: "Athletic build & energetic style" }
];

export const HAIRSTYLES = [
  { id: "ponytail", name: "High Ponytail", icon: "🎀" },
  { id: "spiky", name: "Spiky Crop", icon: "⚡" },
  { id: "curly", name: "Curly Puff", icon: "☁️" },
  { id: "pigtails", name: "Twin Pigtails", icon: "🌟" },
  { id: "bob", name: "Sleek Bob", icon: "✨" },
  { id: "long", name: "Long Flowing", icon: "🌊" },
  { id: "buns", name: "Braided Buns", icon: "🍩" },
  { id: "sidepart", name: "Classic Side-Part", icon: "🎵" }
];

export const HAIR_COLORS = [
  { id: "midnight", name: "Midnight", hex: "#1E1B24" },
  { id: "espresso", name: "Espresso", hex: "#4A2C1D" },
  { id: "chestnut", name: "Chestnut", hex: "#7C4728" },
  { id: "blonde", name: "Golden", hex: "#E6B84C" },
  { id: "auburn", name: "Auburn", hex: "#C94B2B" },
  { id: "berry", name: "Berry Pop", hex: "#D93B8E" }
];

export const SKIN_TONES = [
  { id: "warm-ivory", name: "Peach", fill: "#FFD5B0", shade: "#E5AF84" },
  { id: "golden-tan", name: "Honey", fill: "#F1C27D", shade: "#D49B54" },
  { id: "caramel", name: "Caramel", fill: "#D9915B", shade: "#B8713E" },
  { id: "chestnut", name: "Chestnut", fill: "#A56037", shade: "#824523" },
  { id: "espresso", name: "Espresso", fill: "#6B3A1E", shade: "#4E2712" },
  { id: "cool-berry", name: "Berry Fun", fill: "#FF9EB5", shade: "#E06C88" }
];

export const COSTUMES = [
  {
    id: "snowflake",
    name: "Snowflake Queen",
    themeLabel: "Crystal Winter Hall",
    icon: "❄️",
    primary: "#56CFE1",
    secondary: "#E0FBFC",
    accent: "#7400B8",
    boots: "#4EA8DE",
    style: "tunic-sparkle"
  },
  {
    id: "hero",
    name: "Backyard Hero",
    themeLabel: "Cape & Mask Squad",
    icon: "⚡",
    primary: "#E63946",
    secondary: "#FFB703",
    accent: "#1D3557",
    boots: "#FFB703",
    style: "hero-suit"
  },
  {
    id: "wacky",
    name: "Wacky Stomp",
    themeLabel: "Wacky Stomp Squad",
    icon: "🦖",
    primary: "#52D673",
    secondary: "#FF6B35",
    accent: "#22577A",
    boots: "#FF6B35",
    style: "overalls"
  },
  {
    id: "treehouse",
    name: "Treehouse Explorer",
    themeLabel: "Enchanted Treehouse",
    icon: "🌲",
    primary: "#52B788",
    secondary: "#F4A261",
    accent: "#2D6A4F",
    boots: "#8D5524",
    style: "explorer"
  },
  {
    id: "tiki",
    name: "Tiki Beach Surfer",
    themeLabel: "Sunny Beach Boardwalk",
    icon: "🌺",
    primary: "#FF758F",
    secondary: "#00BBF9",
    accent: "#FEE440",
    boots: "#00BBF9",
    style: "tropical"
  },
  {
    id: "disco",
    name: "Starlight Disco",
    themeLabel: "Starlight Arena",
    icon: "🪩",
    primary: "#9B5DE5",
    secondary: "#FEE440",
    accent: "#F15BB5",
    boots: "#FEE440",
    style: "disco"
  }
];

export const HATS = [
  { id: "none", name: "No Hat (Show Hair)", icon: "💇" },
  { id: "tiara", name: "Crystal Tiara", icon: "👑" },
  { id: "mask", name: "Hero Mask", icon: "🦸" },
  { id: "dino", name: "Dino Hood", icon: "🦕" },
  { id: "safari", name: "Explorer Hat", icon: "🤠" },
  { id: "flower", name: "Flower Crown", icon: "🌸" },
  { id: "helmet", name: "Stomp Helmet", icon: "🏎️" }
];

export const ACCESSORIES = [
  { id: "none", name: "No Prop", icon: "🚫" },
  { id: "cape", name: "Hero Cape", icon: "🧣" },
  { id: "wings", name: "Sparkle Wings", icon: "🦋" },
  { id: "shades", name: "Star Shades", icon: "🕶️" },
  { id: "wand", name: "Star Wand", icon: "🪄" },
  { id: "bands", name: "Groove Bands", icon: "🌈" }
];

export const RUG_COLORS = [
  { id: "gold", name: "Sunny Gold", hex: "#FFB703" },
  { id: "sky", name: "Electric Sky", hex: "#00B4D8" },
  { id: "pink", name: "Berry Pop", hex: "#FF4D8D" },
  { id: "lime", name: "Stomp Lime", hex: "#52D636" },
  { id: "coral", name: "Sunset Coral", hex: "#FB5607" },
  { id: "violet", name: "Starlight Purple", hex: "#9B5DE5" }
];

export const STAGES = [
  {
    id: "disco",
    name: "Starlight Arena",
    icon: "🪩",
    skyTop: "#140B38",
    skyBottom: "#3D186E",
    floorColor: "#24114A",
    spotA: "#FFB703",
    spotB: "#F15BB5",
    accent: "#00F5D4",
    fog: "#1B0F42"
  },
  {
    id: "winter",
    name: "Crystal Winter Hall",
    icon: "❄️",
    skyTop: "#092142",
    skyBottom: "#1E6AA3",
    floorColor: "#143D59",
    spotA: "#90E0EF",
    spotB: "#C77DFF",
    accent: "#CAF0F8",
    fog: "#0E2D54"
  },
  {
    id: "tiki",
    name: "Sunny Beach Boardwalk",
    icon: "🌴",
    skyTop: "#173257",
    skyBottom: "#F48C42",
    floorColor: "#5C3A21",
    spotA: "#FEE440",
    spotB: "#00BBF9",
    accent: "#FF758F",
    fog: "#243B5C"
  },
  {
    id: "neon",
    name: "Neon Disco Club",
    icon: "⚡",
    skyTop: "#09061A",
    skyBottom: "#250B47",
    floorColor: "#120A2B",
    spotA: "#00F5D4",
    spotB: "#FF006E",
    accent: "#FEE440",
    fog: "#0E0824"
  },
  {
    id: "treehouse",
    name: "Enchanted Treehouse",
    icon: "🌳",
    skyTop: "#102E21",
    skyBottom: "#3B8B63",
    floorColor: "#3D2B1F",
    spotA: "#FFE66D",
    spotB: "#80ED99",
    accent: "#F4A261",
    fog: "#173C2B"
  },
  {
    id: "hero",
    name: "Rooftop Hero Squad",
    icon: "🏙️",
    skyTop: "#201333",
    skyBottom: "#D65B45",
    floorColor: "#2D223D",
    spotA: "#FFD166",
    spotB: "#EF476F",
    accent: "#06D6A0",
    fog: "#28193B"
  },
  {
    id: "wacky",
    name: "Wacky Stomp Arena",
    icon: "🌋",
    skyTop: "#1F123B",
    skyBottom: "#B8293D",
    floorColor: "#2E173D",
    spotA: "#FCBF49",
    spotB: "#80ED99",
    accent: "#FF006E",
    fog: "#26143D"
  }
];

// Bold high-contrast custom SVG silhouettes for 6-10 ft TV readability
export const MOVE_SVGS = {
  up: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="24" r="9.5" fill="currentColor"/>
    <rect x="31" y="35" width="18" height="20" rx="8" fill="currentColor"/>
    <path d="M16 14L31 36M64 14L49 36" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M35 54L30 72M45 54L50 72" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M16 4L16 12M11 8L16 3L21 8M64 4L64 12M59 8L64 3L69 8" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  left: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="48" cy="20" r="9.5" fill="currentColor"/>
    <rect x="39" y="31" width="18" height="22" rx="8" fill="currentColor"/>
    <path d="M12 36H41M56 36L67 48" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M43 52L34 72M53 52L61 72" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M22 25L9 36L22 47" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  right: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="32" cy="20" r="9.5" fill="currentColor"/>
    <rect x="23" y="31" width="18" height="22" rx="8" fill="currentColor"/>
    <path d="M39 36H68M24 36L13 48" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M27 52L19 72M37 52L46 72" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M58 25L71 36L58 47" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  clap: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="18" r="9" fill="currentColor"/>
    <rect x="31" y="29" width="18" height="23" rx="8" fill="currentColor"/>
    <path d="M18 42L35 37M62 42L45 37" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M35 51L30 72M45 51L50 72" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M40 28V20M31 30L25 24M49 30L55 24" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  stomp: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="38" cy="16" r="9" fill="currentColor"/>
    <rect x="29" y="27" width="18" height="21" rx="8" fill="currentColor"/>
    <path d="M18 38L30 32M58 38L46 32" stroke="currentColor" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M33 47L26 70M43 47L55 56L52 68" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M14 74H66M59 54V66M54 62L59 67L64 62" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  spin: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="18" r="9" fill="currentColor"/>
    <rect x="31" y="29" width="18" height="22" rx="8" fill="currentColor"/>
    <path d="M14 35H66" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M35 50L30 71M45 50L50 71" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M16 54C10 47 16 40 30 39M64 52C70 59 62 65 44 65M24 35L30 39L24 44M50 61L44 65L50 69" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  sway: `<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="22" r="11" fill="currentColor"/>
    <rect x="31" y="35" width="18" height="20" rx="8" fill="currentColor"/>
    <path d="M22 45L31 39M58 45L49 39M35 54L30 72M45 54L50 72" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    <path d="M10 22H22M15 15L8 22L15 29M70 22H58M65 15L72 22L65 29" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
};

export const MOVES = {
  up: {
    id: "up",
    label: "HANDS UP!",
    shortLabel: "UP",
    icon: "🙌",
    svg: MOVE_SVGS.up,
    color: "#FFB703",
    bgTint: "rgba(255, 183, 3, 0.22)",
    keyHint: "↑ / W",
    keys: ["ArrowUp", "KeyW"],
    zone: "top",
    cheer: "Reach high!"
  },
  left: {
    id: "left",
    label: "POINT LEFT!",
    shortLabel: "LEFT",
    icon: "👈",
    svg: MOVE_SVGS.left,
    color: "#00B4D8",
    bgTint: "rgba(0, 180, 216, 0.22)",
    keyHint: "← / A",
    keys: ["ArrowLeft", "KeyA"],
    zone: "left",
    cheer: "Point left!"
  },
  right: {
    id: "right",
    label: "POINT RIGHT!",
    shortLabel: "RIGHT",
    icon: "👉",
    svg: MOVE_SVGS.right,
    color: "#FB5607",
    bgTint: "rgba(251, 86, 7, 0.22)",
    keyHint: "→ / D",
    keys: ["ArrowRight", "KeyD"],
    zone: "right",
    cheer: "Point right!"
  },
  clap: {
    id: "clap",
    label: "BIG CLAP!",
    shortLabel: "CLAP",
    icon: "👏",
    svg: MOVE_SVGS.clap,
    color: "#FF4D8D",
    bgTint: "rgba(255, 77, 141, 0.22)",
    keyHint: "SPACE",
    keys: ["Space"],
    zone: "center",
    cheer: "Clap it out!"
  },
  stomp: {
    id: "stomp",
    label: "STOMP!",
    shortLabel: "STOMP",
    icon: "🦶",
    svg: MOVE_SVGS.stomp,
    color: "#52D636",
    bgTint: "rgba(82, 214, 54, 0.22)",
    keyHint: "↓ / S",
    keys: ["ArrowDown", "KeyS"],
    zone: "bottom",
    cheer: "Shred that rug!"
  },
  spin: {
    id: "spin",
    label: "STAR SPIN!",
    shortLabel: "SPIN",
    icon: "⭐",
    svg: MOVE_SVGS.spin,
    color: "#C77DFF",
    bgTint: "rgba(199, 125, 255, 0.24)",
    keyHint: "SHIFT / E",
    keys: ["ShiftLeft", "ShiftRight", "KeyE"],
    zone: "full",
    cheer: "Spin like a star!"
  },
  sway: {
    id: "sway",
    label: "HEAD SWAY!",
    shortLabel: "SWAY",
    icon: "🎶",
    svg: MOVE_SVGS.sway,
    color: "#00F5D4",
    bgTint: "rgba(0, 245, 212, 0.22)",
    keyHint: "Q / H",
    keys: ["KeyQ", "KeyH"],
    zone: "head",
    cheer: "Groove your head!"
  }
};

export const MOVE_LIST = Object.values(MOVES);

// Slower, calmer lookahead windows & generous spacing for 6-10 ft living-room TV readability
export const DIFFICULTIES = {
  turtle: {
    id: "turtle",
    name: "Turtle",
    icon: "🐢",
    ages: "Ages 2–4",
    desc: "Big spaced-out moves (1 every ~4s), extra-calm scroll & wide timing!",
    windowSec: 0.62,
    perfectSec: 0.28,
    leadSec: 5.6,
    minGapSec: 4.0,
    color: "#52B788"
  },
  bunny: {
    id: "bunny",
    name: "Bunny",
    icon: "🐰",
    ages: "Ages 5–7",
    desc: "Bouncy dance rhythm (~3s spacing), relaxed scroll & generous timing!",
    windowSec: 0.46,
    perfectSec: 0.20,
    leadSec: 4.6,
    minGapSec: 3.0,
    color: "#FFB703"
  },
  cheetah: {
    id: "cheetah",
    name: "Cheetah",
    icon: "🐆",
    ages: "Ages 8–10+",
    desc: "Energetic beat party (~2.1s spacing) for big kids & parents!",
    windowSec: 0.32,
    perfectSec: 0.14,
    leadSec: 3.7,
    minGapSec: 2.1,
    color: "#FF006E"
  }
};

export const CUE_SPEED_PRESETS = [
  { id: 0.65, label: "Extra Calm", tag: "0.65×" },
  { id: 0.85, label: "Calm", tag: "0.85×" },
  { id: 1.0, label: "Normal", tag: "1.0×" },
  { id: 1.25, label: "Fast", tag: "1.25×" }
];

export const QUALITY_PRESETS = {
  high: {
    id: "high",
    name: "High",
    desc: "Full shadows, spotlights, reflections & particles",
    pixelRatioCap: 2.0,
    shadows: true,
    shadowSize: 1024,
    particles: 1.0,
    spotCones: true
  },
  balanced: {
    id: "balanced",
    name: "Balanced",
    desc: "Crisp 3D lighting & smooth shadows for laptops",
    pixelRatioCap: 1.5,
    shadows: true,
    shadowSize: 512,
    particles: 0.7,
    spotCones: true
  },
  laptop: {
    id: "laptop",
    name: "Laptop (Max FPS)",
    desc: "Fastest 60fps mode for older laptops on 55\" TVs",
    pixelRatioCap: 1.0,
    shadows: false,
    shadowSize: 256,
    particles: 0.4,
    spotCones: false
  }
};

export const STICKERS = [
  { id: "first-dance", name: "First Boogie", icon: "🎵", desc: "Finish your first dance song!", reward: "Starlight Bragging Rights" },
  { id: "five-star", name: "5-Star Superstar", icon: "🌟", desc: "Earn all 5 gold stars on a song!", reward: "Golden Rug Trophy" },
  { id: "stomp-streak", name: "10-Stomp Streak", icon: "🔥", desc: "Hit 10 dance moves in a row!", reward: "On-Fire Rug Badge" },
  { id: "dress-up-star", name: "Backstage Stylist", icon: "💇", desc: "Customize your 3D dancer & hairstyle!", reward: "Fashion Star Sticker" },
  { id: "rug-master", name: "Shredded Rug Pro", icon: "🟩", desc: "Calibrate your living-room dance floor!", reward: "Floor Calibration Seal" },
  { id: "speed-turtle", name: "Turtle Groover", icon: "🐢", desc: "Finish a song on Turtle speed!", reward: "Turtle Groove Stamp" },
  { id: "speed-bunny", name: "Bunny Hopper", icon: "🐰", desc: "Finish a song on Bunny speed!", reward: "Bunny Hop Stamp" },
  { id: "speed-cheetah", name: "Cheetah Legend", icon: "🐆", desc: "Finish a song on Cheetah speed!", reward: "Cheetah Lightning Stamp" }
];

export const SONG_VISUALS = {
  "happy": { color: "#FFB703", icon: "☀️", vibe: "Feel-Good Funk", suggestedStage: "disco" },
  "hot-wings": { color: "#FB5607", icon: "🦜", vibe: "Carnival Party", suggestedStage: "tiki" },
  "hawaiian-roller-coaster-ride": { color: "#00BBF9", icon: "🏄", vibe: "Surf Boardwalk", suggestedStage: "tiki" },
  "almost-there": { color: "#52B788", icon: "🎷", vibe: "Swinging Jazz", suggestedStage: "treehouse" },
  "let-it-go": { color: "#4EA8DE", icon: "❄️", vibe: "Crystal Anthem", suggestedStage: "winter" },
  "into-the-unknown": { color: "#7209B7", icon: "🌌", vibe: "Aurora Quest", suggestedStage: "winter" },
  "we-dont-talk-about-bruno": { color: "#F77F00", icon: "🦋", vibe: "Mystery Groove", suggestedStage: "wacky" },
  "un-poco-loco": { color: "#FF006E", icon: "🎸", vibe: "Fiesta Bounce", suggestedStage: "wacky" },
  "zero-to-hero": { color: "#E63946", icon: "⚡", vibe: "Hero Victory", suggestedStage: "hero" },
  "dance-the-night": { color: "#F15BB5", icon: "🪩", vibe: "Sparkle Disco", suggestedStage: "neon" }
};
