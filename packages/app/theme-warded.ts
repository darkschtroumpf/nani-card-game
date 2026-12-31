// ============================================================
// The Warded Man: Sharak Ka — Theme
// ============================================================

export const warded = {
  // Base
  bg: '#0a0a0f',
  bgLight: '#141420',
  bgCard: '#1a1a2a',
  bgWarm: '#1c1410',

  // Text
  text: '#e8e0d4',
  textDim: '#b3a694',
  textDark: '#8a7d6b',

  // Wards
  wardFire: '#ff6b2b',
  wardStone: '#b59a78',
  wardWind: '#5ec4d4',
  wardLight: '#ffd740',
  wardBone: '#d4c4a8',
  wardFrost: '#88ccee',
  wardImpact: '#cc8844',
  wardMind: '#bb66ff',
  wardUnsight: '#93a5b8',

  // Demons
  demonFlame: '#ff4444',
  demonWood: '#6ab55c',
  demonWind: '#7ecfcf',
  demonWater: '#5b9bf0',
  demonRock: '#a08a74',
  demonMind: '#b76bff',

  // Resources
  wood: '#cf9f45',
  ink: '#7ba6e0',
  food: '#84c455',

  // Status
  danger: '#f25764',
  warning: '#ff9800',
  success: '#62c466',
  accent: '#ffd740',

  // Phase — richer backgrounds
  dayBg: '#1e1a14',
  dayBgGradientTop: '#2a2218',
  dayBgGradientBottom: '#14120e',
  nightBg: '#0a0a18',
  nightBgGradientTop: '#0e0e22',
  nightBgGradientBottom: '#060610',
  daySky: '#c4956a',
  nightSky: '#1a1a3a',

  // Atmosphere
  dayAmbient: 'rgba(196, 149, 106, 0.06)',
  nightAmbient: 'rgba(100, 60, 180, 0.04)',
  warmGlow: 'rgba(255, 215, 64, 0.08)',
  coldGlow: 'rgba(80, 120, 200, 0.06)',

  // UI
  border: '#2a2a3a',
  highlight: '#ffd74033',

  // Ward Chain — link visualization
  linkWeak: 'rgba(200, 180, 140, 0.25)',
  linkMedium: 'rgba(255, 215, 64, 0.5)',
  linkStrong: 'rgba(255, 200, 60, 0.9)',

  // Mesh glow
  meshFragile: 'rgba(220, 53, 69, 0.2)',
  meshNormal: 'rgba(200, 180, 140, 0.08)',
  meshReinforced: 'rgba(76, 175, 80, 0.2)',
  meshFortified: 'rgba(255, 215, 64, 0.3)',
} as const;

export const wardedFonts = {
  xs: 12,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 22,
  xxl: 28,
  title: 36,
} as const;

// Ward symbols (Unicode runes / geometric shapes)
export const WARD_SYMBOLS: Record<string, string> = {
  fire: '🔥',
  stone: '🪨',
  wind: '💨',
  light: '✨',
  bone: '💀',
  frost: '❄',
  impact: '💥',
  mind: '🧠',
  unsight: '👁‍🗨',
};

// Demon symbols
export const DEMON_SYMBOLS: Record<string, string> = {
  flame: '🔥',
  wood: '🌿',
  wind: '💨',
  water: '🌊',
  rock: '🪨',
  mind: '👁',
};

// Hero symbols
export const HERO_SYMBOLS: Record<string, string> = {
  arlen: '⚔',
  jardir: '🗡',
  rojer: '🎵',
  leesha: '⚗',
};

export function wardColor(wardType: string): string {
  const colors: Record<string, string> = {
    fire: warded.wardFire,
    stone: warded.wardStone,
    wind: warded.wardWind,
    light: warded.wardLight,
    bone: warded.wardBone,
    frost: warded.wardFrost,
    impact: warded.wardImpact,
    mind: warded.wardMind,
    unsight: warded.wardUnsight,
  };
  return colors[wardType] ?? warded.textDim;
}

export function demonColor(demonType: string): string {
  const colors: Record<string, string> = {
    flame: warded.demonFlame,
    wood: warded.demonWood,
    wind: warded.demonWind,
    water: warded.demonWater,
    rock: warded.demonRock,
    mind: warded.demonMind,
  };
  return colors[demonType] ?? warded.danger;
}

export function resourceColor(res: string): string {
  const colors: Record<string, string> = {
    wood: warded.wood,
    ink: warded.ink,
    food: warded.food,
  };
  return colors[res] ?? warded.textDim;
}

export function linkColor(strength: number): string {
  if (strength >= 3) return warded.linkStrong;
  if (strength >= 2) return warded.linkMedium;
  return warded.linkWeak;
}

export function meshGlowColor(tier: string): string {
  const colors: Record<string, string> = {
    fragile: warded.meshFragile,
    normal: warded.meshNormal,
    reinforced: warded.meshReinforced,
    fortified: warded.meshFortified,
  };
  return colors[tier] ?? warded.meshNormal;
}
