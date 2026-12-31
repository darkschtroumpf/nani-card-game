// ============================================================
// The Warded Man: Sharak Ka — Game Engine
// ============================================================

import type {
  GameState, Location, LocationId, WardType, WardSlot,
  DemonCard, DemonAtLocation, DemonType, DemonSurgeType,
  Hero, HeroId, ResourceStockpile, ResourceType, LogEntry,
  Difficulty, WardCombo, TripleWardCombo, SongType, Consumable, ThreatLevel,
  MeshAnalysis, MeshTier, LinkConnection, ChapterScore,
} from './types';
import {
  LOCATIONS, ADJACENCY, WARD_COSTS, WARD_COMBOS, TRIPLE_WARD_COMBOS,
  WARD_LINK_PROFILES, MESH_TIERS,
  DEMON_TYPES, DEMONS_PER_WAVE, QUICK_MODE_SURGES, CAMPAIGN_SURGES,
  QUICK_MODE_STARTING_WARDS, HEROES, SWARM_THRESHOLD,
  HORDE_FORMATION_NIGHTS, SONGS, CONSUMABLE_RECIPES,
  TERRAIN_DEMON_AFFINITY, WARD_TYPES,
  STONE_DEFENSE, BULWARK_DEFENSE, COMBO_PASSIVE_DEFENSE, EXPECTED_WARD_VALUE,
  DAWN_POP_RECOVERY, QUICK_MODE_CHAPTER, QUICK_MODE_NIGHTS, MAX_WARD_POWER, MAX_DEMONS_PER_WAVE,
  MIND_DEMON_CHAPTER, FINAL_BOSS_BONUS,
} from './constants';
import { DEMON_LABELS, RESOURCE_LABELS, SURGE_LABELS, runeOf } from './labels';

// ============================================================
// Helpers
// ============================================================

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function addLog(state: GameState, message: string, important = false) {
  state.log.push({ phase: state.phase, message, important });
}

function getLocation(state: GameState, id: LocationId): Location {
  return state.locations.find(l => l.id === id)!;
}

function getAdjacentIds(locationId: LocationId): LocationId[] {
  return ADJACENCY[locationId] ?? [];
}

/** Adjacent alive locations only (not fallen, not hidden) */
function getAliveAdjacentIds(locationId: LocationId, state: GameState): LocationId[] {
  return getAdjacentIds(locationId).filter(id => {
    const loc = state.locations.find(l => l.id === id);
    return loc && !loc.fallen && loc.maxPopulation > 0;
  });
}

// ============================================================
// Ward Chain — Mesh Analysis & Directional Combos
// ============================================================

/** Analyze the ward chain at a location. Returns connections, mesh strength, and tier. */
export function analyzeMesh(loc: Location): MeshAnalysis {
  const connections: LinkConnection[] = [];
  const filledSlots = loc.wards
    .map((ws, i) => ({ ws, i }))
    .filter(({ ws }) => ws.ward !== null);

  // Check each consecutive pair of filled slots
  for (let idx = 0; idx < filledSlots.length - 1; idx++) {
    const left = filledSlots[idx];
    const right = filledSlots[idx + 1];
    // Only adjacent slots form connections (no gaps)
    if (right.i !== left.i + 1) continue;
    const leftProfile = WARD_LINK_PROFILES[left.ws.ward!];
    const rightProfile = WARD_LINK_PROFILES[right.ws.ward!];
    const strength = Math.min(leftProfile.rightLinks, rightProfile.leftLinks);
    connections.push({
      leftSlot: left.i,
      rightSlot: right.i,
      leftWard: left.ws.ward!,
      rightWard: right.ws.ward!,
      strength,
    });
  }

  const meshStrength = connections.reduce((sum, c) => sum + c.strength, 0);
  const tier = getMeshTier(meshStrength);
  return { connections, meshStrength, tier };
}

function getMeshTier(strength: number): MeshTier {
  for (const t of MESH_TIERS) {
    if (strength >= t.min && strength <= t.max) return t.tier;
  }
  return 'normal';
}

/** Trio actif : trois runes dans l'ordre exact, si le chapitre l'autorise. */
export function getTripleCombo(loc: Location, state: GameState): TripleWardCombo | null {
  if (state.maxComboSize < 3) return null;
  const ordered = loc.wards.map(ws => ws.ward).filter(Boolean);
  if (ordered.length !== 3) return null;
  const mesh = analyzeMesh(loc);
  return TRIPLE_WARD_COMBOS.find(tc =>
    tc.unlockedAtChapter <= state.chapter
    && mesh.meshStrength >= tc.minTotalMesh
    && tc.wards.every((w, i) => ordered[i] === w)) ?? null;
}

/** Find the best directional combo at a location, respecting chapter unlock and bond strength. */
function getDirectionalCombo(loc: Location, state: GameState): WardCombo | TripleWardCombo | null {
  const mesh = analyzeMesh(loc);
  const orderedWards = loc.wards.filter(ws => ws.ward).map(ws => ws.ward!);
  if (orderedWards.length < 2) return null;

  const triple = getTripleCombo(loc, state);
  if (triple) return triple;

  // Check dual combos — scan adjacent pairs, return the best (highest bond)
  let bestCombo: WardCombo | null = null;
  let bestBond = 0;

  for (const conn of mesh.connections) {
    for (const combo of WARD_COMBOS) {
      if (combo.unlockedAtChapter > state.chapter) continue;
      if (conn.leftWard === combo.wards[0] && conn.rightWard === combo.wards[1]) {
        if (conn.strength >= combo.minBondStrength && conn.strength > bestBond) {
          bestCombo = combo;
          bestBond = conn.strength;
        }
      }
    }
  }

  return bestCombo;
}

/** Get ALL active directional combos at a location (multiple pairs can each trigger a combo). */
export function getAllDirectionalCombos(loc: Location, state: GameState): WardCombo[] {
  const mesh = analyzeMesh(loc);
  const combos: WardCombo[] = [];

  for (const conn of mesh.connections) {
    for (const combo of WARD_COMBOS) {
      if (combo.unlockedAtChapter > state.chapter) continue;
      if (conn.leftWard === combo.wards[0] && conn.rightWard === combo.wards[1]) {
        if (conn.strength >= combo.minBondStrength) {
          combos.push(combo);
          break; // one combo per connection
        }
      }
    }
  }

  return combos;
}

function wardedLocationCount(state: GameState): number {
  return state.locations.filter(l => !l.fallen && l.wards.some(ws => ws.ward)).length;
}

// ============================================================
// Game Creation
// ============================================================

export function createGame(heroId: HeroId, mode: 'quick' | 'campaign', difficulty: Difficulty = 'midnight'): GameState {
  const heroTemplate = HEROES.find(h => h.id === heroId)!;

  const locations: Location[] = LOCATIONS.map(l => ({
    id: l.id,
    name: l.name,
    position: l.position,
    terrain: l.terrain,
    population: l.startPop,
    maxPopulation: l.startPop,
    primaryResource: l.primaryResource,
    secondaryFoodTurn: l.secondaryFoodTurn,
    wards: [{ ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false }, { ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false }, { ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false }],
    fallen: false,
    fallenNightsAgo: 0,
    stockpile: { wood: 0, ink: 0, food: 0 },
  }));

  // Pre-place wards for Quick Mode
  if (mode === 'quick') {
    for (const sw of QUICK_MODE_STARTING_WARDS) {
      const loc = locations.find(l => l.id === sw.locationId)!;
      loc.wards[0] = { ward: sw.ward, isTemporary: false, durability: 4, xp: 0, enhanced: false };
    }
  }

  const hero: Hero = {
    id: heroId,
    name: heroTemplate.name,
    title: heroTemplate.title,
    hp: heroTemplate.hp,
    maxHp: heroTemplate.hp,
    ap: heroTemplate.ap,
    level: 1,
    wardPowerBonus: 0,
    arlenCharge: heroId === 'arlen' ? 1 : undefined,
    jardir_warriors: heroId === 'jardir' ? [] : undefined,
    rojer_songs: heroId === 'rojer' ? [null, null, null] : undefined,
    leesha_consumables: heroId === 'leesha' ? [] : undefined,
  };

  // Night number depends on difficulty
  const nightNumber = difficulty === 'new_moon' ? 2 : difficulty === 'waning' ? 3 : difficulty === 'midnight' ? 4 : 1;

  const state: GameState = {
    phase: 'day',
    nightNumber: mode === 'quick' ? nightNumber : 1,
    waveNumber: 0,
    turnNumber: 1,
    locations,
    adjacency: ADJACENCY,
    hero,
    presenceLocation: 'cutters_hollow',
    currentSurge: null,
    demonsAtLocations: {
      desert_spear: [], cutters_hollow: [], lakton: [], miln: [],
    },
    activationsRemaining: 0,
    activationsUsedAt: [],
    heroWaveAbilityUsed: false,
    presenceMoveUsed: false,
    wardReserves: [],
    mode,
    chapter: mode === 'quick' ? QUICK_MODE_CHAPTER : 1,
    // Ward chain progression
    availableWards: mode === 'quick' ? [...WARD_TYPES] : ['stone', 'wind'],
    maxComboSize: mode === 'quick' ? 3 : 2,
    fireCanKill: mode === 'quick',
    talentEffects: { apBonus: 0, presenceDefense: 0, resourceBonus: 0, healDawn: 0, wardPower: 0 },
    campaignModifiers: { extraDemonsPerWave: 0, demonStrengthBonus: 0, apModifier: 0 },
    stats: { demonsKilled: 0, activationsUsed: 0, wardsCrafted: 0 },
    wardUsageStats: { fire: 0, stone: 0, wind: 0, light: 0, bone: 0, frost: 0, impact: 0, mind: 0, unsight: 0 },
    maxNights: mode === 'quick' ? QUICK_MODE_NIGHTS[difficulty] : 3,
    minStandingLocations: mode === 'quick' ? (difficulty === 'endless' ? 1 : 3) : 1,
    gameOver: false,
    victory: false,
    defeatReason: null,
    log: [],
  };

  // Distribute starting resources
  distributeStartingResources(state);

  addLog(state, `${hero.name} se prépare pour la nuit ${state.nightNumber}.`, true);
  return state;
}

function distributeStartingResources(state: GameState) {
  // Each location gets 2 of its primary resource + 1 food for food producers
  for (const loc of state.locations) {
    const primary = loc.primaryResource;
    loc.stockpile[primary] = 4;
  }
  // Lakton gets extra food
  getLocation(state, 'lakton').stockpile.food = 4;
}

// ============================================================
// Day Phase
// ============================================================

export function processDawn(state: GameState): void {
  produceResources(state);
  wearWardsAtDawn(state);

  // Hero dawn heal (base 2 + talent bonus)
  const dawnHeal = 2 + state.talentEffects.healDawn;
  state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + dawnHeal);

  resetHeroForDay(state);
  addLog(state, 'Aube : ressources produites, runes temporaires effacées.');
}

/** Premier matin d'une partie : récolte initiale, sans user les runes déjà posées. */
export function processFirstDawn(state: GameState): void {
  produceResources(state);
  resetHeroForDay(state);
}

function resetHeroForDay(state: GameState): void {
  state.hero.ap = HEROES.find(h => h.id === state.hero.id)!.ap + state.talentEffects.apBonus;
  state.surgeOfWillUsed = 0;
}

function produceResources(state: GameState): void {
  // Each location produces 1 of its primary resource
  for (const loc of state.locations) {
    if (loc.fallen) continue;
    loc.stockpile[loc.primaryResource] = Math.min(6, loc.stockpile[loc.primaryResource] + 1);

    // Secondary food production
    if (loc.secondaryFoodTurn === 'odd' && state.turnNumber % 2 === 1) {
      loc.stockpile.food = Math.min(6, loc.stockpile.food + 1);
    } else if (loc.secondaryFoodTurn === 'even' && state.turnNumber % 2 === 0) {
      loc.stockpile.food = Math.min(6, loc.stockpile.food + 1);
    }

    // Lakton always produces food
    if (loc.id === 'lakton') {
      loc.stockpile.food = Math.min(6, loc.stockpile.food + 1);
    }

    // Les blessés légers se relèvent
    healPop(loc, DAWN_POP_RECOVERY);

    // Bone ward dawn heal
    for (const ws of loc.wards) {
      if (ws.ward === 'bone' && !ws.isTemporary) {
        loc.population = Math.min(loc.maxPopulation, loc.population + 1);
      }
    }
  }

}

function wearWardsAtDawn(state: GameState): void {
  // Ward durability degradation — fragile mesh = extra wear
  for (const loc of state.locations) {
    if (loc.fallen) continue;
    const mesh = analyzeMesh(loc);
    for (const ws of loc.wards) {
      if (!ws.ward || ws.isTemporary) continue;
      // Normal: -1 durability per night. Fragile: -2. Reinforced/Fortified: 0.
      let wear = 1;
      if (mesh.tier === 'fragile') wear = 2;
      if (mesh.tier === 'reinforced' || mesh.tier === 'fortified') wear = 0;
      ws.durability = Math.max(0, ws.durability - wear);
      if (ws.durability <= 0) {
        addLog(state, `${loc.name} : ${runeOf(ws.ward)} brisée.`, true);
        ws.ward = null;
        ws.xp = 0;
        ws.enhanced = false;
      }
    }
  }

  // Remove temporary wards
  for (const loc of state.locations) {
    for (let i = 0; i < loc.wards.length; i++) {
      if (loc.wards[i].isTemporary) {
        loc.wards[i] = { ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false };
      }
    }
  }

}

// --- Day Actions ---

export function canCraftWard(state: GameState, wardType: WardType): boolean {
  const cost = WARD_COSTS[wardType];
  // Check if any location has enough resources
  for (const loc of state.locations) {
    if (loc.fallen) continue;
    if (loc.stockpile.wood >= cost.wood && loc.stockpile.ink >= cost.ink && loc.stockpile.food >= cost.food) {
      return true;
    }
  }
  return false;
}

export function craftWard(state: GameState, wardType: WardType, fromLocationId: LocationId): boolean {
  if (state.hero.ap <= 0) return false;
  if (!state.availableWards.includes(wardType)) return false;
  const cost = WARD_COSTS[wardType];
  const loc = getLocation(state, fromLocationId);
  if (loc.fallen) return false;
  if (loc.stockpile.wood < cost.wood || loc.stockpile.ink < cost.ink || loc.stockpile.food < cost.food) return false;

  loc.stockpile.wood -= cost.wood;
  loc.stockpile.ink -= cost.ink;
  loc.stockpile.food -= cost.food;
  state.wardReserves.push(wardType);
  state.hero.ap--;
  state.stats.wardsCrafted++;

  addLog(state, `${loc.name} : ${runeOf(wardType)} forgée (${state.wardReserves.length} en réserve).`);
  return true;
}

export function fortifyLocation(state: GameState, wardType: WardType, targetLocationId: LocationId): boolean {
  if (state.hero.ap <= 0) return false;
  const idx = state.wardReserves.indexOf(wardType);
  if (idx < 0) return false;
  const loc = getLocation(state, targetLocationId);
  if (loc.fallen) return false;

  // Find empty slot
  const slotIdx = loc.wards.findIndex(w => !w.ward);
  if (slotIdx < 0) return false; // both slots full

  loc.wards[slotIdx] = { ward: wardType, isTemporary: false, durability: 4, xp: 0, enhanced: false };
  state.wardReserves.splice(idx, 1);
  state.hero.ap--;

  const mesh = analyzeMesh(loc);
  const combo = getDirectionalCombo(loc, state);
  const comboText = combo ? `, combo ${combo.name}` : '';
  const meshLabel = MESH_TIERS.find(t => t.tier === mesh.tier)?.label ?? '';
  addLog(state, `${loc.name} : ${runeOf(wardType)} posée${comboText} (maillage ${meshLabel.toLowerCase()}).`, !!combo);
  return true;
}

export function gather(state: GameState, locationId: LocationId): boolean {
  if (state.hero.ap <= 0) return false;
  const loc = getLocation(state, locationId);
  if (loc.fallen) return false;

  const gatherAmount = 2 + (state.talentEffects?.resourceBonus ?? 0);
  loc.stockpile[loc.primaryResource] = Math.min(6, loc.stockpile[loc.primaryResource] + gatherAmount);
  state.hero.ap--;

  addLog(state, `${loc.name} : récolte, +${gatherAmount} ${RESOURCE_LABELS[loc.primaryResource]}.`);
  return true;
}

// ============================================================
// Night Phase
// ============================================================

export function startNight(state: GameState): void {
  state.phase = 'night';
  state.waveNumber = 0;
  state.presenceMoveUsed = false;

  // Reset hero-specific state
  if (state.hero.id === 'arlen') {
    state.hero.arlenCharge = 1;
  }
  if (state.hero.id === 'rojer') {
    state.symphonyActive = false;
  }

  // Draw surge (campaign can force a specific surge)
  if (state.campaignModifiers?.forcedSurge) {
    state.currentSurge = state.campaignModifiers.forcedSurge;
    state.campaignModifiers.forcedSurge = undefined;
  } else {
    const firstNight = state.mode === 'campaign' && state.chapter === 1 && state.turnNumber === 1;
    const surgePool: DemonSurgeType[] = firstNight ? ['night_of_courage'] : state.mode === 'quick' ? QUICK_MODE_SURGES : CAMPAIGN_SURGES;
    state.currentSurge = surgePool[Math.floor(Math.random() * surgePool.length)];
  }

  addLog(state, `Nuit ${state.turnNumber} : les ténèbres s'éveillent.`, true);
  if (state.currentSurge !== 'night_of_courage') {
    const surge = SURGE_LABELS[state.currentSurge];
    addLog(state, `${surge.name} : ${surge.effect}`, true);
  } else {
    addLog(state, 'Nuit calme.');
  }
}

export function movePresence(state: GameState, newLocationId: LocationId): boolean {
  if (state.presenceMoveUsed) return false;
  const loc = getLocation(state, newLocationId);
  if (loc.fallen) return false;

  state.presenceLocation = newLocationId;
  state.presenceMoveUsed = true;

  addLog(state, `${state.hero.name} rejoint ${loc.name}.`);
  return true;
}

export function startWave(state: GameState): void {
  state.waveNumber++;
  state.activationsRemaining = wardedLocationCount(state);
  state.activationsUsedAt = [];
  state.heroWaveAbilityUsed = false;
  state.nightRepairUsed = false;
  state.horaInkGained = false;
  state.mindProtection = 0;
  state.hero.ap = 2; // Night AP for hero abilities

  // Clear demons from living locations (previous wave's demons are resolved)
  for (const locId of Object.keys(state.demonsAtLocations) as LocationId[]) {
    const loc = getLocation(state, locId);
    if (!loc.fallen) {
      state.demonsAtLocations[locId] = [];
    }
  }

  // Spawn demons
  spawnDemons(state);

  addLog(state, `Vague ${state.waveNumber} : ${getTotalDemonCount(state)} démons surgissent.`, true);
}

/** Démons par vague : fixé par le chapitre en campagne, par le numéro de nuit sinon. */
function demonsPerWave(state: GameState): number {
  if (state.chapterDemons) return state.chapterDemons + (state.turnNumber >= state.maxNights ? 1 : 0);
  const night = state.nightNumber;
  return DEMONS_PER_WAVE[night] ?? Math.min(MAX_DEMONS_PER_WAVE, DEMONS_PER_WAVE[12] + Math.floor((night - 12) / 2));
}

function spawnDemons(state: GameState): void {
  const baseCount = demonsPerWave(state);
  let count = baseCount;

  // Surge modifiers
  if (state.currentSurge === 'swarming_dark') count += 2;
  if (state.currentSurge === 'rising_tide') count += 1;

  // Campaign modifiers
  if (state.campaignModifiers?.extraDemonsPerWave) count += state.campaignModifiers.extraDemonsPerWave;

  // Adaptive demons: find most-used ward type → spawn resistant demons
  const mostUsedWard = Object.entries(state.wardUsageStats)
    .sort(([, a], [, b]) => b - a)[0];
  const adaptiveType: DemonType | null = mostUsedWard && mostUsedWard[1] >= 3
    ? ({ fire: 'flame', stone: 'rock', wind: 'wind', light: 'mind', bone: 'water' } as Record<string, DemonType>)[mostUsedWard[0]] ?? null
    : null;

  // Terrain-based demon spawning — each location attracts demons matching its terrain
  const living = state.locations.filter(l => !l.fallen && l.maxPopulation > 0);
  if (living.length === 0) return; // no valid locations
  // Les espèces se dévoilent avec la nuit et, en campagne, avec le chapitre
  const availableChapter = state.mode === 'campaign' ? Math.max(state.nightNumber, state.chapter) : state.nightNumber;
  // Ensure minimum demons per wave (at least 1 per living location)
  count = Math.max(count, living.length);

  let mindSpawned = false;
  const mindChance = state.finalBoss && state.turnNumber >= state.maxNights && state.waveNumber === 3 ? 1
    : availableChapter >= MIND_DEMON_CHAPTER ? 0.2 : 0;

  for (let i = 0; i < count; i++) {
    // Pick target location (spread evenly with slight randomness)
    const target = living[i % living.length];
    const targetId = target.id;

    // Pick demon type: 25% chance adaptive, 75% terrain-based
    const affinity = TERRAIN_DEMON_AFFINITY[target.terrain] ?? TERRAIN_DEMON_AFFINITY.plains;
    const useAdaptive = adaptiveType && Math.random() < 0.25;
    const pool = useAdaptive ? [adaptiveType!] : (Math.random() < 0.7 ? affinity.primary : affinity.secondary);
    // Filter by what's available at this chapter/night
    const available = pool.filter(dt => DEMON_TYPES.find(d => d.type === dt && d.introducedChapter <= availableChapter));
    let demonType: DemonType = available.length > 0
      ? available[Math.floor(Math.random() * available.length)]
      : 'flame'; // fallback to flame (most common)
    // Un seul démon de l'esprit par vague, toujours attiré par le héros
    if (demonType === 'mind' && mindSpawned) demonType = 'flame';
    if (i === 0 && !mindSpawned && Math.random() < mindChance) demonType = 'mind';
    if (demonType === 'mind') mindSpawned = true;
    const demonDef = DEMON_TYPES.find(d => d.type === demonType)!;

    let strength = demonDef.baseStrength;
    if (state.currentSurge === 'blood_moon') strength += 1;
    if (state.campaignModifiers?.demonStrengthBonus) strength += state.campaignModifiers.demonStrengthBonus;
    strength += state.chapterStrength ?? 0;
    if (demonType === 'mind' && mindChance === 1) strength += FINAL_BOSS_BONUS;
    strength = Math.max(1, strength);

    // Mind demons always target hero presence
    const finalTarget = demonType === 'mind' ? state.presenceLocation : targetId;

    // Wind demons: spawn 2 but spread across locations
    if (demonType === 'wind') {
      const windStr = Math.max(1, 1 + (state.currentSurge === 'blood_moon' ? 1 : 0) + (state.campaignModifiers?.demonStrengthBonus ?? 0) + (state.chapterStrength ?? 0));
      const windLocs = shuffle(living.map(l => l.id));
      for (let w = 0; w < 2; w++) {
        const wTarget = windLocs[w % windLocs.length];
        state.demonsAtLocations[wTarget].push({
          demon: { type: 'wind', strength: windStr, targetLocation: wTarget, isLocked: false, isBoss: false, isPrinceUpgraded: false },
          currentStrength: windStr, swarmed: false, revealed: false,
        });
      }
      continue;
    }

    state.demonsAtLocations[finalTarget].push({
      demon: { type: demonType, strength, targetLocation: finalTarget, isLocked: demonDef.isLocked, isBoss: demonDef.isBoss, isPrinceUpgraded: false },
      currentStrength: strength, swarmed: false, revealed: false,
    });
  }

  // Coreling Prince: upgrade 1 random demon +2 str
  if (state.currentSurge === 'coreling_prince') {
    const allDemons = Object.values(state.demonsAtLocations).flat();
    if (allDemons.length > 0) {
      const target = allDemons[Math.floor(Math.random() * allDemons.length)];
      target.currentStrength += 2;
      target.demon.isPrinceUpgraded = true;
    }
  }

  // Mist Shroud: 2 random demons swap target locations
  if (state.currentSurge === 'mist_shroud') {
    const allDemonEntries: { locId: LocationId; idx: number }[] = [];
    for (const locId of Object.keys(state.demonsAtLocations) as LocationId[]) {
      state.demonsAtLocations[locId].forEach((_, idx) => allDemonEntries.push({ locId, idx }));
    }
    for (let swaps = 0; swaps < 2 && allDemonEntries.length >= 2; swaps++) {
      const aIdx = Math.floor(Math.random() * allDemonEntries.length);
      const a = allDemonEntries[aIdx];
      allDemonEntries.splice(aIdx, 1);
      const bIdx = Math.floor(Math.random() * allDemonEntries.length);
      const b = allDemonEntries[bIdx];
      allDemonEntries.splice(bIdx, 1);
      if (a.locId !== b.locId) {
        const demonA = state.demonsAtLocations[a.locId][a.idx];
        const demonB = state.demonsAtLocations[b.locId][b.idx];
        state.demonsAtLocations[a.locId][a.idx] = demonB;
        state.demonsAtLocations[b.locId][b.idx] = demonA;
        addLog(state, `Linceul de brume : ${DEMON_LABELS[demonA.demon.type]} et ${DEMON_LABELS[demonB.demon.type]} échangent leurs cibles.`);
      }
    }
  }

  // Demon Frenzy: demons from fallen locations attack adjacent
  if (state.currentSurge === 'demon_frenzy') {
    for (const loc of state.locations) {
      if (loc.fallen && loc.maxPopulation > 0) { // un lieu masqué par le chapitre n'est pas un lieu tombé
        const adjIds = getAdjacentIds(loc.id);
        const aliveAdj = adjIds.filter(a => {
          const al = getLocation(state, a);
          return al && !al.fallen && al.maxPopulation > 0;
        });
        if (aliveAdj.length > 0) {
          const targetId = aliveAdj[Math.floor(Math.random() * aliveAdj.length)];
          // Spawn 2 extra flame demons at the adjacent location
          for (let f = 0; f < 2; f++) {
            state.demonsAtLocations[targetId].push({
              demon: { type: 'flame', strength: 3, targetLocation: targetId, isLocked: false, isBoss: false, isPrinceUpgraded: false },
              currentStrength: 3, swarmed: false, revealed: false,
            });
          }
          addLog(state, `Frénésie : ${loc.name} envoie des renforts vers ${getLocation(state, targetId).name}.`);
        }
      }
    }
  }

  // Apply Swarm
  for (const locId of Object.keys(state.demonsAtLocations) as LocationId[]) {
    const demons = state.demonsAtLocations[locId];
    if (demons.length >= SWARM_THRESHOLD) {
      for (const d of demons) {
        d.currentStrength += 1;
        d.swarmed = true;
      }
      addLog(state, `${getLocation(state, locId).name} : nuée de ${demons.length} démons, +1 force chacun.`, true);
    }
  }

  // Demon Magnet: 1 demon per wave redirected to each fallen location from adjacent
  // (only real fallen locations, not hidden ones)
  for (const loc of state.locations) {
    if (!loc.fallen || loc.maxPopulation === 0) continue;
    const adjacentIds = getAdjacentIds(loc.id);
    for (const adjId of adjacentIds) {
      const adjDemons = state.demonsAtLocations[adjId];
      const nonLocked = adjDemons.findIndex(d => !d.demon.isLocked && !d.demon.isBoss);
      if (nonLocked >= 0) {
        const [redirected] = adjDemons.splice(nonLocked, 1);
        state.demonsAtLocations[loc.id].push(redirected);
        break; // only 1 per fallen location
      }
    }
  }
}


function getWardDefense(loc: Location, state?: GameState): number {
  let def = 0;
  for (const ws of loc.wards) {
    if (ws.ward === 'stone') def += STONE_DEFENSE;
  }
  const mesh = analyzeMesh(loc);
  if (mesh.tier === 'reinforced') def += 1;
  if (mesh.tier === 'fortified') def += 2;
  if (state) {
    for (const combo of getAllDirectionalCombos(loc, state)) def += COMBO_PASSIVE_DEFENSE[combo.name] ?? 0;
    const triple = getTripleCombo(loc, state);
    if (triple) def += COMBO_PASSIVE_DEFENSE[triple.name] ?? 0;
  }
  return def;
}

function getTotalDemonCount(state: GameState): number {
  return Object.values(state.demonsAtLocations).reduce((sum, arr) => sum + arr.length, 0);
}

// ============================================================
// Demon helpers — tout déplacement et tout dégât passe par ici
// ============================================================

function strongestOf(demons: DemonAtLocation[]): DemonAtLocation {
  return demons.reduce((a, b) => a.currentStrength >= b.currentStrength ? a : b);
}

function isMovable(d: DemonAtLocation): boolean {
  return !d.demon.isLocked && !d.demon.isBoss && !d.repelled;
}

/** Lieu voisin encore debout qui compte le moins de démons, ou null s'il n'y en a aucun. */
function leastCrowdedNeighbour(state: GameState, locId: LocationId): LocationId | null {
  const adj = getAliveAdjacentIds(locId, state);
  if (adj.length === 0) return null;
  return adj.reduce((best, a) =>
    state.demonsAtLocations[a].length < state.demonsAtLocations[best].length ? a : best, adj[0]);
}

/** Déplace un démon vers un lieu voisin. Renvoie le nom d'arrivée, ou null si c'est impossible. */
function pushDemonAway(state: GameState, locId: LocationId, d: DemonAtLocation): string | null {
  const target = leastCrowdedNeighbour(state, locId);
  const idx = state.demonsAtLocations[locId].indexOf(d);
  if (!target || idx < 0) return null;
  state.demonsAtLocations[locId].splice(idx, 1);
  state.demonsAtLocations[target].push(d);
  d.repelled = true; // deux runes de Vent voisines ne se renvoient pas le même démon
  return getLocation(state, target).name;
}

/** Repousse jusqu'à `max` démons déplaçables. Renvoie le nombre réellement déplacé. */
function redirectDemons(state: GameState, locId: LocationId, max: number, source: string, events: string[], allowWind = true): number {
  const candidates = state.demonsAtLocations[locId]
    .filter(d => isMovable(d) && (allowWind || d.demon.type !== 'wind'))
    .slice(0, max);
  let moved = 0;
  for (const d of candidates) {
    const dest = pushDemonAway(state, locId, d);
    if (!dest) break;
    moved++;
    events.push(`${source} : ${DEMON_LABELS[d.demon.type]} repoussé vers ${dest}.`);
  }
  return moved;
}

/**
 * Dégâts infligés par une rune. Avant la découverte des runes de combat
 * (`fireCanKill`), une rune affaiblit un démon mais ne peut pas le tuer.
 * Renvoie true si le démon est détruit.
 */
function wardHit(state: GameState, locId: LocationId, d: DemonAtLocation, dmg: number, events: string[], verb = 'détruit'): boolean {
  d.currentStrength -= dmg;
  if (!state.fireCanKill) d.currentStrength = Math.max(1, d.currentStrength);
  if (d.currentStrength > 0) return false;
  const list = state.demonsAtLocations[locId];
  const idx = list.indexOf(d);
  if (idx >= 0) list.splice(idx, 1);
  events.push(`${getLocation(state, locId).name} : ${DEMON_LABELS[d.demon.type]} ${verb} !`);
  onDemonKilled(state, locId);
  return true;
}

function wardHitAll(state: GameState, locId: LocationId, dmg: number, events: string[], verb = 'détruit'): number {
  let kills = 0;
  for (const d of [...state.demonsAtLocations[locId]]) if (wardHit(state, locId, d, dmg, events, verb)) kills++;
  return kills;
}

function wardHitStrongest(state: GameState, locId: LocationId, dmg: number, source: string, events: string[]): DemonAtLocation | null {
  const demons = state.demonsAtLocations[locId];
  if (demons.length === 0) return null;
  const target = strongestOf(demons);
  events.push(`${source} : -${dmg} force pour un ${DEMON_LABELS[target.demon.type]}.`);
  return wardHit(state, locId, target, dmg, events) ? null : target;
}

function weaken(d: DemonAtLocation, amount: number) {
  d.currentStrength = Math.max(Math.min(1, d.currentStrength), d.currentStrength - amount);
}

function healPop(loc: Location, amount: number): number {
  const healed = Math.max(0, Math.min(amount, loc.maxPopulation - loc.population));
  loc.population += healed;
  return healed;
}

// ============================================================
// Ward Passives (resolve automatically each wave after spawn)
// ============================================================

export function resolveWardPassives(state: GameState): string[] {
  const events: string[] = [];

  if (state.currentSurge === 'warding_blight') {
    events.push('Runes voilées : les effets passifs des runes sont coupés cette nuit.');
    return events;
  }

  for (const loc of state.locations) {
    if (loc.fallen) continue;
    const demons = state.demonsAtLocations[loc.id];
    if (!demons) continue;
    const isPresence = state.presenceLocation === loc.id;
    const presenceBonus = isPresence ? 1 : 0;

    const mesh = analyzeMesh(loc);
    const comboNames = new Set(getAllDirectionalCombos(loc, state).map(c => c.name));
    const triple = getTripleCombo(loc, state)?.name;
    const meshBonus = mesh.tier === 'fortified' || mesh.tier === 'reinforced' ? 1 : 0;

    const applyFireDamage = (d: DemonAtLocation, dmg: number, locId: LocationId): void => {
      const killed = wardHit(state, locId, d, dmg * (d.demon.type === 'wood' ? 2 : 1), events, 'détruit par le Feu');
      if (!killed) return;
      if (comboNames.has('Phare')) {
        loc.stockpile[loc.primaryResource] = Math.min(6, loc.stockpile[loc.primaryResource] + 1);
      }
      if (comboNames.has('Bûcher') && healPop(loc, 1) > 0) events.push(`${loc.name} : le Bûcher soigne 1 habitant.`);
    };

    for (const ws of loc.wards) {
      if (!ws.ward) continue;

      switch (ws.ward) {
        case 'fire': {
          if (demons.length === 0) break;
          if (!state.fireCanKill) {
            const target = strongestOf(demons);
            weaken(target, 1);
            events.push(`${loc.name} : la chaleur affaiblit un ${DEMON_LABELS[target.demon.type]}.`);
          } else {
            let fireDmg = 1 + meshBonus + presenceBonus;
            if (comboNames.has('Magma')) fireDmg += 1;
            if (comboNames.has('Forge')) fireDmg += 1;
            if (comboNames.has('Soufflet')) fireDmg += 2;
            if (comboNames.has('Volcan')) fireDmg += 2;
            events.push(`${loc.name} : le Feu brûle ${demons.length} démon(s), -${fireDmg} force chacun.`);
            for (const d of [...demons]) applyFireDamage(d, fireDmg, loc.id);
          }
          break;
        }

        case 'stone': {
          events.push(`${loc.name} : rune de Pierre, +${STONE_DEFENSE} défense.`);
          break;
        }

        case 'wind': {
          if (comboNames.has('Soufflet')) break; // le Soufflet nourrit le feu au lieu de repousser
          const count = 1 + (comboNames.has('Déviation') ? 1 : 0) + (triple === 'Grand Sanctuaire' ? 1 : 0);
          const moved = redirectDemons(state, loc.id, count, loc.name, events, false);
          if (moved > 0 && comboNames.has('Renouveau') && healPop(loc, 1) > 0) {
            events.push(`${loc.name} : le Renouveau soigne 1 habitant.`);
          }
          break;
        }

        case 'light': {
          for (const d of demons) d.revealed = true;
          if (demons.length > 0) events.push(`${loc.name} : la Lumière révèle ${demons.length} démon(s).`);
          break;
        }

        case 'bone': {
          if (comboNames.has('Sanctuaire') && healPop(loc, 1) > 0) {
            events.push(`${loc.name} : le Sanctuaire soigne 1 habitant (${loc.population}/${loc.maxPopulation}).`);
          }
          if (comboNames.has('Consécration') && isPresence) {
            state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + 1);
            events.push(`${loc.name} : la Consécration soigne 1 PV au héros.`);
          }
          break;
        }

        case 'frost': {
          if (demons.length === 0) break;
          const target = strongestOf(demons);
          weaken(target, 1);
          events.push(`${loc.name} : le Givre affaiblit un ${DEMON_LABELS[target.demon.type]}.`);
          break;
        }

        case 'impact': {
          redirectDemons(state, loc.id, 1, `${loc.name}, Impact`, events);
          break;
        }

        case 'mind': {
          if (isPresence) state.mindProtection = (state.mindProtection ?? 0) + 1;
          break;
        }

        case 'unsight': {
          if (Math.random() < 0.25) redirectDemons(state, loc.id, 1, `${loc.name}, Voile`, events);
          break;
        }
      }
    }

    // --- Passifs de combos ---
    if (demons.length > 0) {
      if (['Sentinelle', 'Révélation', 'Aurore', 'Tempête'].some(n => comboNames.has(n)) || triple === 'Lumière Divine' || triple === 'Nexus') {
        for (const d of demons) d.revealed = true;
      }
      if (comboNames.has('Brume') || comboNames.has('Permafrost')) {
        for (const d of demons) weaken(d, 1);
        events.push(`${loc.name} : le froid affaiblit tous les démons (-1 force).`);
      }
      if (comboNames.has('Aurore')) weaken(strongestOf(demons), 1);
      if (comboNames.has('Séisme')) redirectDemons(state, loc.id, 1, `${loc.name}, Séisme`, events);
      if (triple === 'Cataclysme' || triple === 'Lumière Divine' || triple === 'Bastion Éternel') wardHitAll(state, loc.id, 2, events);
      if (triple === 'Nexus') {
        wardHitAll(state, loc.id, 1, events);
        for (const adjId of getAliveAdjacentIds(loc.id, state)) wardHitAll(state, adjId, 1, events);
      }
    }
    if (comboNames.has('Sérénité') && isPresence) state.mindProtection = (state.mindProtection ?? 0) + 1;
    if (comboNames.has('Résonance') && state.hero.hp < state.hero.maxHp) {
      state.hero.hp++;
      events.push(`${loc.name} : la Résonance soigne 1 PV au héros.`);
    }
    if (triple === 'Lumière Divine' || triple === 'Grand Sanctuaire' || triple === 'Bastion Éternel') {
      if (healPop(loc, 1) > 0) events.push(`${loc.name} : ${triple} soigne 1 habitant.`);
    }
    if (comboNames.has('Inferno')) {
      for (const adjId of getAliveAdjacentIds(loc.id, state)) {
        for (const d of [...state.demonsAtLocations[adjId]]) applyFireDamage(d, 1, adjId);
      }
    }
  }

  return events;
}

// ============================================================
// Arlen: Warded Flesh (Day Action — place temp ward)
// ============================================================

export function arlenWardedFlesh(state: GameState, wardType: WardType, targetLocationId: LocationId): boolean {
  if (state.hero.id !== 'arlen') return false;
  if (state.hero.ap <= 0) return false;

  const loc = getLocation(state, targetLocationId);
  if (loc.fallen) return false;

  // Find a slot (prefer empty, or use temp slot)
  const emptySlot = loc.wards.findIndex(w => !w.ward);
  if (emptySlot >= 0) {
    loc.wards[emptySlot] = { ward: wardType, isTemporary: true, durability: 1, xp: 0, enhanced: false };
  } else {
    // Both slots full — can't place temp ward
    return false;
  }

  state.hero.ap--;
  addLog(state, `Chair runée : ${runeOf(wardType)} temporaire (${loc.name}).`);
  return true;
}

// ============================================================
// Ward Repair (restore durability)
// ============================================================

export function repairWard(state: GameState, locationId: LocationId, slotIndex: number): boolean {
  if (state.phase !== 'day' || state.hero.ap <= 0) return false;
  const loc = getLocation(state, locationId);
  if (loc.fallen) return false;
  const ws = loc.wards[slotIndex];
  if (!ws || !ws.ward || ws.isTemporary) return false;
  if (ws.durability >= 4) return false; // already full

  ws.durability = Math.min(4, ws.durability + 2);
  state.hero.ap--;
  addLog(state, `${loc.name} : ${runeOf(ws.ward)} réparée (${ws.durability}/4).`);
  return true;
}

/** Emergency repair: costs 1 AP (night). 1 per wave limit. */
export function emergencyRepairWard(state: GameState, locationId: LocationId, slotIndex: number): string | null {
  const loc = getLocation(state, locationId);
  if (!loc || loc.fallen) return 'Lieu indisponible.';
  const ws = loc.wards[slotIndex];
  if (!ws || !ws.ward || ws.isTemporary) return 'Pas de rune ici.';
  if (ws.durability >= 4) return 'Rune déjà intacte.';

  // Night: only at presence, 1 per wave
  if (state.phase === 'night') {
    if (locationId !== state.presenceLocation) return 'Trop loin — présence requise.';
    if (state.nightRepairUsed) return 'Déjà réparé cette vague.';
    if (state.hero.ap <= 0) return 'Pas assez de PA (coût : 1).';
  }
  // Day: only when 0 AP (costs 1 HP instead)
  if (state.phase === 'day' && state.hero.ap > 0) return 'Utilise d\'abord tes PA.';
  if (state.phase === 'day' && state.hero.hp <= 1) return 'Pas assez de PV (coût : 1).';

  ws.durability = 4;
  if (state.phase === 'night') {
    state.hero.ap--;
    state.nightRepairUsed = true;
    addLog(state, `Réparation d'urgence : ${runeOf(ws.ward)} (-1 PA).`, true);
  } else {
    state.hero.hp--;
    addLog(state, `Réparation d'urgence : ${runeOf(ws.ward)} (-1 PV).`, true);
  }
  return null; // success
}

/** Swap a placed ward with one from reserves, costs 1 HP when no AP. */
export function emergencySwapReserve(state: GameState, locationId: LocationId, slotIndex: number, reserveIndex: number): string | null {
  if (state.hero.ap > 0) return 'Utilise d\'abord tes PA.';
  const loc = getLocation(state, locationId);
  if (!loc || loc.fallen) return 'Lieu indisponible.';
  const ws = loc.wards[slotIndex];
  if (!ws) return 'Emplacement invalide.';
  if (reserveIndex < 0 || reserveIndex >= state.wardReserves.length) return 'Réserve invalide.';
  if (state.hero.hp <= 1) return 'Pas assez de PV.';

  // Swap: old ward goes to reserve, reserve ward goes to slot
  const oldWard = ws.ward;
  const newWard = state.wardReserves[reserveIndex];
  ws.ward = newWard;
  ws.durability = 4;
  ws.xp = 0;
  ws.enhanced = false;
  state.wardReserves.splice(reserveIndex, 1);
  if (oldWard) state.wardReserves.push(oldWard);
  state.hero.hp -= 1;
  addLog(state, `Échange d'urgence : ${runeOf(newWard)} posée, ${loc.name} (-1 PV).`);
  return null;
}

// ============================================================
// Ward Management (remove / swap)
// ============================================================

export function removeWard(state: GameState, locationId: LocationId, slotIndex: number): boolean {
  if (state.phase !== 'day') return false;
  const loc = getLocation(state, locationId);
  if (loc.fallen) return false;
  const ws = loc.wards[slotIndex];
  if (!ws || !ws.ward) return false;
  if (ws.isTemporary) return false; // can't recover temp wards

  // Return ward to reserves
  const removed = ws.ward;
  state.wardReserves.push(removed);
  loc.wards[slotIndex] = { ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false };
  addLog(state, `${loc.name} : ${runeOf(removed)} remise en réserve.`);
  return true;
}

export function swapWards(state: GameState, locationId: LocationId, slotA: number, slotB: number): boolean {
  if (state.phase !== 'day') return false;
  const loc = getLocation(state, locationId);
  if (loc.fallen) return false;
  if (slotA === slotB) return false;
  if (slotA < 0 || slotA >= loc.wards.length || slotB < 0 || slotB >= loc.wards.length) return false;

  const temp = loc.wards[slotA];
  loc.wards[slotA] = loc.wards[slotB];
  loc.wards[slotB] = temp;
  const mesh = analyzeMesh(loc);
  const meshLabel = MESH_TIERS.find(t => t.tier === mesh.tier)?.label ?? '';
  addLog(state, `${loc.name} : runes interverties (maillage ${meshLabel.toLowerCase()}).`);
  return true;
}

/** Reorder wards at a location (drag-and-drop). Free action (0 AP). */
export function reorderWards(state: GameState, locationId: LocationId, newOrder: number[]): boolean {
  if (state.phase !== 'day') return false;
  const loc = getLocation(state, locationId);
  if (loc.fallen) return false;
  if (newOrder.length !== loc.wards.length) return false;
  // Validate permutation
  const sorted = [...newOrder].sort();
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== i) return false;
  }
  const reordered = newOrder.map(i => loc.wards[i]);
  loc.wards = reordered;
  const mesh = analyzeMesh(loc);
  const meshLabel = MESH_TIERS.find(t => t.tier === mesh.tier)?.label ?? '';
  addLog(state, `${loc.name} : runes réordonnées (maillage ${meshLabel.toLowerCase()}).`);
  return true;
}

// ============================================================
// Ward Activation
// ============================================================

export function activateWard(state: GameState, locationId: LocationId, useCombo: boolean): string[] {
  if (state.activationsRemaining <= 0) return ['Plus d\'activations disponibles.'];
  const loc = getLocation(state, locationId);
  if (loc.fallen) return ['Lieu tombé.'];
  if (!loc.wards.some(ws => ws.ward)) return ['Pas de rune ici.'];

  const events: string[] = [];
  const isPresence = state.presenceLocation === locationId;
  const presenceBonus = isPresence ? 1 : 0;

  if (useCombo) {
    const combo = getDirectionalCombo(loc, state);
    if (combo) {
      events.push(`${loc.name} : combo ${combo.name}, ${combo.activeName} !`);
      applyComboActive(state, locationId, combo, presenceBonus, events);
    } else {
      // No combo available — fallback to individual ward actives
      for (const ws of loc.wards) {
        if (!ws.ward) continue;
        events.push(`${loc.name} : ${runeOf(ws.ward)} activée.`);
        applyWardActive(state, locationId, ws.ward, presenceBonus, events);
      }
    }
  } else {
    // Activate each individual ward
    for (const ws of loc.wards) {
      if (!ws.ward) continue;
      events.push(`${loc.name} : ${runeOf(ws.ward)} activée.`);
      applyWardActive(state, locationId, ws.ward, presenceBonus, events);
    }
  }

  state.activationsRemaining--;
  state.stats.activationsUsed++;
  state.activationsUsedAt.push(locationId);

  // Ward XP gain + evolution check
  for (const ws of loc.wards) {
    if (ws.ward && !ws.isTemporary) {
      ws.xp++;
      state.wardUsageStats[ws.ward] = (state.wardUsageStats[ws.ward] ?? 0) + 1;
      if (ws.xp >= 3 && !ws.enhanced) {
        ws.enhanced = true;
        events.push(`${loc.name} : ${runeOf(ws.ward)} AMÉLIORÉE (effet actif +1).`);
        addLog(state, `${loc.name} : ${runeOf(ws.ward)} améliorée.`, true);
      }
    }
  }

  return events;
}

function applyWardActive(state: GameState, locId: LocationId, ward: WardType, presenceBonus: number, events: string[]) {
  const demons = state.demonsAtLocations[locId];
  const loc = getLocation(state, locId);
  const enhancedBonus = loc.wards.some(ws => ws.ward === ward && ws.enhanced) ? 1 : 0;
  const bonus = presenceBonus + (state.hero.wardPowerBonus ?? 0) + enhancedBonus;

  switch (ward) {
    case 'fire': {
      wardHitStrongest(state, locId, state.fireCanKill ? 3 + bonus : 2, 'Brasier', events);
      break;
    }
    case 'stone': {
      const def = BULWARK_DEFENSE + enhancedBonus;
      loc.comboDefense = (loc.comboDefense ?? 0) + def;
      events.push(`Rempart : +${def} défense cette vague.`);
      break;
    }
    case 'wind': {
      redirectDemons(state, locId, 1 + enhancedBonus, 'Bourrasque', events, false);
      break;
    }
    case 'light': {
      wardHitAll(state, locId, 1 + presenceBonus + enhancedBonus, events, 'détruit par l\'Éclat');
      break;
    }
    case 'bone': {
      const healed = healPop(loc, 1 + enhancedBonus);
      if (healed > 0) events.push(`Soin : +${healed} Pop.`);
      break;
    }
    case 'frost': {
      if (demons.length > 0) {
        const target = strongestOf(demons);
        target.frozen = true;
        events.push(`Gel : un ${DEMON_LABELS[target.demon.type]} est figé et n'attaque pas.`);
      }
      break;
    }
    case 'impact': {
      const survivor = wardHitStrongest(state, locId, 2 + bonus, 'Fracas', events);
      if (survivor && isMovable(survivor)) {
        const dest = pushDemonAway(state, locId, survivor);
        if (dest) events.push(`Fracas : ${DEMON_LABELS[survivor.demon.type]} repoussé vers ${dest}.`);
      }
      break;
    }
    case 'mind': {
      const mindDemon = demons.find(d => d.demon.isBoss);
      if (mindDemon) {
        mindDemon.frozen = true;
        events.push('Volonté : le démon de l\'esprit est étourdi et n\'attaque pas.');
      } else {
        loc.comboDefense = (loc.comboDefense ?? 0) + 1;
        events.push('Volonté : +1 défense cette vague.');
      }
      break;
    }
    case 'unsight': {
      const target = demons.find(d => !d.frozen && !d.demon.isBoss);
      if (target) {
        target.frozen = true;
        events.push(`Voile : un ${DEMON_LABELS[target.demon.type]} perd la trace du lieu.`);
      }
      break;
    }
  }
}

function applyComboActive(state: GameState, locId: LocationId, combo: WardCombo | TripleWardCombo, presenceBonus: number, events: string[]) {
  const demons = state.demonsAtLocations[locId];
  const loc = getLocation(state, locId);
  const bonus = presenceBonus + (state.hero.wardPowerBonus ?? 0);
  const name = combo.activeName;
  const addDefense = (n: number) => {
    loc.comboDefense = (loc.comboDefense ?? 0) + n;
    events.push(`${name} : +${n} défense cette vague.`);
  };
  const healHere = (n: number) => {
    const healed = healPop(loc, n);
    if (healed > 0) events.push(`${name} : +${healed} Pop.`);
  };
  const healEverywhere = (n: number) => {
    for (const l of state.locations) if (!l.fallen) healPop(l, n);
    events.push(`${name} : +${n} Pop dans chaque lieu.`);
  };
  const hitNeighbours = (dmg: number) => {
    for (const adjId of getAliveAdjacentIds(locId, state)) wardHitAll(state, adjId, dmg, events);
  };

  switch (combo.name) {
    // --- Duos ---
    case 'Magma': wardHitStrongest(state, locId, 4 + bonus, name, events); addDefense(2); break;
    case 'Forge': wardHitStrongest(state, locId, 3 + bonus, name, events); addDefense(2); break;
    case 'Soufflet': wardHitStrongest(state, locId, 4 + bonus, name, events); break;
    case 'Inferno':
      wardHitAll(state, locId, 2 + bonus, events);
      hitNeighbours(1 + bonus);
      break;
    case 'Forteresse': addDefense(4); break;
    case 'Tempête':
    case 'Déviation': redirectDemons(state, locId, 2, name, events); break;
    case 'Renouveau':
      healEverywhere(1);
      redirectDemons(state, locId, 1, name, events);
      break;
    case 'Sentinelle':
    case 'Révélation':
      addDefense(2);
      for (const d of demons.filter(x => x.revealed)) wardHit(state, locId, d, 1 + bonus, events);
      break;
    case 'Sanctuaire': healHere(2); addDefense(3); break;
    case 'Phare':
      for (const d of demons) d.revealed = true;
      wardHitAll(state, locId, 2 + bonus, events);
      break;
    case 'Consécration':
      for (const d of demons.filter(x => x.currentStrength <= 2)) wardHit(state, locId, d, d.currentStrength, events, 'purifié');
      addDefense(1);
      break;
    case 'Bûcher': {
      const kills = wardHitAll(state, locId, 2 + bonus, events, 'incinéré');
      if (kills > 0) healHere(kills);
      break;
    }
    case 'Brume':
      for (const d of [...demons].sort((a, b) => b.currentStrength - a.currentStrength).slice(0, 2)) d.frozen = true;
      if (demons.length > 0) events.push(`${name} : ${Math.min(2, demons.length)} démon(s) figé(s).`);
      break;
    case 'Permafrost':
      addDefense(2);
      if (demons.length > 0) { strongestOf(demons).frozen = true; events.push(`${name} : le démon le plus fort est figé.`); }
      break;
    case 'Aurore':
      for (const d of demons) { d.revealed = true; if (d.currentStrength <= 2) d.frozen = true; }
      wardHitStrongest(state, locId, 1 + bonus, name, events);
      break;
    case 'Séisme':
      wardHitAll(state, locId, 1 + bonus, events);
      redirectDemons(state, locId, 2, name, events);
      break;
    case 'Volcan': {
      const survivor = wardHitStrongest(state, locId, 4 + bonus, name, events);
      if (survivor && isMovable(survivor)) pushDemonAway(state, locId, survivor);
      break;
    }
    case 'Sérénité': {
      for (const d of demons.filter(x => x.demon.isBoss)) d.frozen = true;
      addDefense(2);
      break;
    }
    case 'Résonance': {
      const boss = demons.find(d => d.demon.isBoss);
      if (boss) {
        weaken(boss, 2);
        state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + 2);
        events.push(`${name} : la force du démon de l'esprit est absorbée (+2 PV).`);
      }
      addDefense(1);
      break;
    }

    // --- Trios ---
    case 'Cataclysme':
      wardHitStrongest(state, locId, 5 + bonus, name, events);
      addDefense(4);
      redirectDemons(state, locId, 2, name, events);
      break;
    case 'Lumière Divine':
      wardHitAll(state, locId, 3 + bonus, events, 'purifié');
      healHere(2);
      break;
    case 'Grand Sanctuaire':
      healEverywhere(2);
      redirectDemons(state, locId, 3, name, events);
      break;
    case 'Bastion Éternel':
      wardHitStrongest(state, locId, 4 + bonus, name, events);
      addDefense(6);
      healHere(2);
      break;
    case 'Nexus':
      wardHitAll(state, locId, 2 + bonus, events);
      hitNeighbours(2 + bonus);
      break;
  }
}

function onDemonKilled(state: GameState, locationId: LocationId) {
  state.stats.demonsKilled++;

  if (state.hero.id === 'arlen' && locationId === state.presenceLocation) {
    const before = state.hero.arlenCharge ?? 0;
    state.hero.arlenCharge = before + 1;
    if (before < 5 && before + 1 >= 5) addLog(state, 'Charge 5 : la Marche-brume est disponible.', true);
  }

  // Leesha : une encre par vague, récupérée sur les os des démons
  if (state.hero.id === 'leesha' && !state.horaInkGained) {
    const living = state.locations.filter(l => !l.fallen);
    if (living.length > 0) {
      const target = living.reduce((a, b) => a.stockpile.ink <= b.stockpile.ink ? a : b);
      target.stockpile.ink = Math.min(6, target.stockpile.ink + 1);
      state.horaInkGained = true;
    }
  }
}

/** Dégâts d'un héros, d'un guerrier ou d'un objet : ils peuvent toujours tuer. */
function heroHit(state: GameState, locId: LocationId, d: DemonAtLocation, dmg: number, events: string[], verb = 'détruit'): boolean {
  d.currentStrength -= dmg;
  if (d.currentStrength > 0) return false;
  const list = state.demonsAtLocations[locId];
  const idx = list.indexOf(d);
  if (idx >= 0) list.splice(idx, 1);
  events.push(`${getLocation(state, locId).name} : ${DEMON_LABELS[d.demon.type]} ${verb} !`);
  onDemonKilled(state, locId);
  return true;
}

// ============================================================
// Déroulé d'une vague
// ============================================================

/** Lance une vague : démons, chansons, guerriers, puis toutes les runes. */
export function beginWave(state: GameState): string[] {
  startWave(state);
  const events = [
    ...resolveSongs(state, state.waveNumber - 1),
    ...resolveWarriorCombat(state),
    ...resolveWardPassives(state),
  ];
  for (const loc of state.locations) {
    if (!loc.fallen && loc.wards.some(ws => ws.ward) && state.activationsRemaining > 0) {
      events.push(...activateWard(state, loc.id, true));
    }
  }
  return events;
}

/** Rune de Vent : le joueur choisit quel démon envoyer chez quel voisin (1 PA). */
export function canWindRedirect(state: GameState, from: LocationId, demonIndex: number): boolean {
  const loc = getLocation(state, from);
  const demon = state.demonsAtLocations[from]?.[demonIndex];
  return !!demon && state.phase === 'night' && state.hero.ap > 0 && !loc.fallen
    && loc.wards.some(ws => ws.ward === 'wind') && isMovable(demon) && demon.demon.type !== 'wind'
    && getAliveAdjacentIds(from, state).length > 0;
}

export function windRedirect(state: GameState, from: LocationId, demonIndex: number, to: LocationId): string[] {
  if (!canWindRedirect(state, from, demonIndex)) return ['Ce démon ne peut pas être détourné.'];
  if (!getAliveAdjacentIds(from, state).includes(to)) return ['Ce lieu est trop loin.'];
  const [demon] = state.demonsAtLocations[from].splice(demonIndex, 1);
  demon.repelled = true;
  state.demonsAtLocations[to].push(demon);
  state.hero.ap--;
  return [`Vent : ${DEMON_LABELS[demon.demon.type]} détourné vers ${getLocation(state, to).name} (-1 PA).`];
}

// ============================================================
// Damage Resolution
// ============================================================

/** Défense réelle d'un lieu face aux démons présents : runes, combos, talents, eau et roche. */
export function getLocationDefense(state: GameState, loc: Location): number {
  const demons = state.demonsAtLocations[loc.id] ?? [];
  let defense = getWardDefense(loc, state) + (loc.comboDefense ?? 0);
  if (loc.id === state.presenceLocation) defense += state.talentEffects.presenceDefense;
  // Les démons des eaux divisent la défense par deux, ceux de roche en ignorent 1
  if (demons.some(d => d.demon.type === 'water')) defense = Math.floor(defense / 2);
  if (demons.some(d => d.demon.type === 'rock')) defense = Math.max(0, defense - 1);
  return defense;
}

/** Pertes si la vague était résolue maintenant (0 si le lieu est protégé). */
export function getExpectedLosses(state: GameState, loc: Location): number {
  if (loc.fallen || loc.forbiddance || loc.bulwarkActive) return 0;
  const strength = (state.demonsAtLocations[loc.id] ?? [])
    .filter(d => !d.lullaby && !d.frozen)
    .reduce((sum, d) => sum + Math.max(0, d.currentStrength), 0);
  return Math.max(0, strength - (strength > 0 ? getLocationDefense(state, loc) : 0));
}

export function resolveDamage(state: GameState): string[] {
  const events: string[] = [];

  for (const locId of Object.keys(state.demonsAtLocations) as LocationId[]) {
    const loc = getLocation(state, locId);
    if (loc.fallen) continue;

    const demons = state.demonsAtLocations[locId];
    if (demons.length === 0) continue;

    // Forbiddance Circle (Leesha consumable)
    if (loc.forbiddance) {
      events.push(`${loc.name} : protégé par le Cercle d'interdiction.`);
      loc.forbiddance--;
      for (const d of demons) { d.lullaby = false; d.frozen = false; }
      continue;
    }
    if (loc.bulwarkActive) {
      events.push(`${loc.name} : lieu protégé, aucune perte.`);
      loc.bulwarkActive = false;
      loc.comboDefense = 0;
      continue;
    }
    // Filter out lullaby'd and frozen demons
    const activeDemonsCount = demons.filter(d => !d.lullaby && !d.frozen).length;
    if (activeDemonsCount === 0 && demons.length > 0) {
      events.push(`${loc.name} : les démons sont endormis ou figés, aucune perte.`);
      for (const d of demons) { d.lullaby = false; d.frozen = false; }
      loc.comboDefense = 0;
      continue;
    }
    const defense = getLocationDefense(state, loc);
    loc.comboDefense = 0;

    // Total demon strength (skip lullaby'd)
    const totalStr = demons.filter(d => !d.lullaby && !d.frozen).reduce((sum, d) => sum + Math.max(0, d.currentStrength), 0);
    const mindAttackers = demons.filter(d => d.demon.type === 'mind' && !d.lullaby && !d.frozen).length;
    // Clean up lullaby/frozen markers
    for (const d of demons) { d.lullaby = false; d.frozen = false; }
    const damage = Math.max(0, totalStr - defense);

    if (damage > 0) {
      loc.population -= damage;
      events.push(`${loc.name} : ${damage} pertes (Pop ${Math.max(0, loc.population)}).`);

      // Flame demons destroy resources
      const flameCount = demons.filter(d => d.demon.type === 'flame').length;
      for (let i = 0; i < flameCount; i++) {
        const resources: ResourceType[] = ['wood', 'ink', 'food'];
        for (const r of resources) {
          if (loc.stockpile[r] > 0) { loc.stockpile[r]--; break; }
        }
      }

      // Mind demon direct hero damage (reduced by mind ward protection)
      if (locId === state.presenceLocation) {
        let mindProtection = state.mindProtection ?? 0;
        for (let m = 0; m < mindAttackers; m++) {
          if (mindProtection > 0) {
            mindProtection--;
            events.push('La rune d\'Esprit bloque l\'attaque mentale.');
          } else {
            state.hero.hp -= 2;
            events.push(`Le démon de l'esprit inflige 2 dégâts à ${state.hero.name} (PV ${Math.max(0, state.hero.hp)}).`);
          }
        }
        state.mindProtection = 0;

        // Overflow to hero
        if (loc.population < 0) {
          const overflow = Math.abs(loc.population);
          state.hero.hp -= overflow;
          events.push(`Le lieu déborde : ${overflow} dégâts à ${state.hero.name} (PV ${Math.max(0, state.hero.hp)}).`);
          // Arlen charge from damage
          if (state.hero.id === 'arlen') {
            state.hero.arlenCharge = (state.hero.arlenCharge ?? 0) + 1;
          }
        }
      }

      // Check if location falls
      if (loc.population <= 0) {
        loc.population = 0;
        loc.fallen = true;
        loc.fallenNightsAgo = 0;
        // Destroy wards
        loc.wards = loc.wards.map(() => ({ ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false }));
        events.push(`${loc.name} est TOMBÉ !`);
        addLog(state, `${loc.name} est tombé.`, true);
        // Hero presence location falls = game over
        if (locId === state.presenceLocation) {
          state.gameOver = true;
          state.victory = false;
          state.defeatReason = `${loc.name} est tombé. ${state.hero.name} n'a pas pu tenir.`;
        }
        // Demons scatter: ~50% of surviving demons migrate to adjacent alive locations
        const scatterTargets = getAdjacentIds(locId).filter(a => {
          const al = getLocation(state, a);
          return al && !al.fallen && al.maxPopulation > 0;
        });
        if (scatterTargets.length > 0 && demons.length > 0) {
          const scatterCount = Math.ceil(demons.length / 2);
          for (let s = 0; s < scatterCount && demons.length > 0; s++) {
            const d = demons.pop()!;
            const targetId = scatterTargets[s % scatterTargets.length];
            state.demonsAtLocations[targetId].push(d);
            events.push(`Un ${DEMON_LABELS[d.demon.type]} déferle vers ${getLocation(state, targetId).name}.`);
          }
        }
      }
    } else {
      events.push(`${loc.name} : les runes tiennent.`);
    }

    // Usure : les runes ne s'abîment que si la défense a cédé
    if (damage > 0 && !loc.fallen && !state.campaignModifiers?.wardsProtected) {
      const mesh = analyzeMesh(loc);
      let wear = 1;
      if (mesh.tier === 'fortified' || (mesh.tier === 'reinforced' && demons.length < 5)) wear = 0;
      const standing = loc.wards.filter(ws => ws.ward && !ws.isTemporary);
      // Une brèche légère abîme une rune, un assaut massif les abîme toutes
      const worn = demons.length < 5 ? shuffle(standing).slice(0, 1) : standing;
      for (const ws of worn) {
        ws.durability = Math.max(0, ws.durability - wear);
        if (ws.durability === 0) {
          events.push(`${loc.name} : ${runeOf(ws.ward!)} brisée par l'assaut !`);
          ws.ward = null;
          ws.xp = 0;
          ws.enhanced = false;
        }
      }
    }
  }

  // Check defeat — too many locations fallen
  const standing = state.locations.filter(l => !l.fallen && l.maxPopulation > 0).length;
  if (standing < state.minStandingLocations) {
    state.gameOver = true;
    state.victory = false;
    state.defeatReason = `Trop de lieux tombés (${standing} restants).`;
  }
  if (state.hero.hp <= 0) {
    state.gameOver = true;
    state.victory = false;
    state.defeatReason = `${state.hero.name} est tombé au combat.`;
  }

  return events;
}

// ============================================================
// End of Night / Victory
// ============================================================

export function endNight(state: GameState): void {
  // Fallen locations: demons grow
  for (const loc of state.locations) {
    if (loc.fallen && loc.maxPopulation > 0) {
      loc.fallenNightsAgo++;
      const demons = state.demonsAtLocations[loc.id];
      for (const d of demons) {
        d.currentStrength += 1;
      }
      // Horde check — fallen location demons attack adjacent
      if (loc.fallenNightsAgo >= HORDE_FORMATION_NIGHTS) {
        addLog(state, `Une horde s'est formée : ${loc.name} lâche ses démons sur un voisin.`, true);
        const adjIds = getAdjacentIds(loc.id);
        const aliveAdj = adjIds.filter(a => {
          const adjLoc = getLocation(state, a);
          return adjLoc && !adjLoc.fallen && adjLoc.maxPopulation > 0;
        });
        if (aliveAdj.length > 0) {
          // Attack the adjacent with highest population
          const targetId = aliveAdj.reduce((best, a) => {
            return getLocation(state, a).population > getLocation(state, best).population ? a : best;
          }, aliveAdj[0]);
          const targetLoc = getLocation(state, targetId);
          const hordeDmg = demons.reduce((sum, d) => sum + Math.max(1, d.currentStrength), 0);
          const popLoss = Math.min(targetLoc.population, Math.ceil(hordeDmg / 3));
          targetLoc.population -= popLoss;
          addLog(state, `${targetLoc.name} : la horde cause ${popLoss} pertes (Pop ${targetLoc.population}/${targetLoc.maxPopulation}).`, true);
          if (targetLoc.population <= 0) {
            targetLoc.fallen = true;
            targetLoc.fallenNightsAgo = 0;
            addLog(state, `${targetLoc.name} TOMBE sous l'assaut de la horde !`, true);
          }
        }
      }
    }
  }

  // Ward degradation is now handled in processDawn (mesh-aware)

  // Clear demons from ALL locations (including fallen — demons don't stay)
  for (const locId of Object.keys(state.demonsAtLocations) as LocationId[]) {
    state.demonsAtLocations[locId] = [];
  }

  // Check victory (Quick Mode AND Campaign)
  if (!state.gameOver) {
    const standing = state.locations.filter(l => !l.fallen && l.maxPopulation > 0).length;
    const nightsPlayed = state.turnNumber;

    if (standing < state.minStandingLocations) {
      state.gameOver = true;
      state.victory = false;
      state.defeatReason = `Trop de lieux tombés (${standing} restants).`;
    } else if (nightsPlayed >= state.maxNights) {
      state.gameOver = true;
      state.victory = true;
      addLog(state, `L'aube se lève : ${state.maxNights} nuit${state.maxNights > 1 ? 's' : ''} survécue${state.maxNights > 1 ? 's' : ''}.`, true);
    } else {
      // Continue to next day — LEVEL UP
      state.nightNumber++;
      state.hero.level++;
      if (state.hero.wardPowerBonus < MAX_WARD_POWER + state.talentEffects.wardPower) state.hero.wardPowerBonus++;
      state.hero.maxHp += 1;
      state.hero.hp = Math.min(state.hero.hp + 5, state.hero.maxHp); // heal 5 HP
      if (state.hero.id === 'arlen') {
        state.hero.arlenCharge = Math.min((state.hero.arlenCharge ?? 0) + 1, 3);
      }
      if (state.hero.id === 'jardir') {
        // Warriors heal between nights
        for (const w of (state.hero.jardir_warriors ?? [])) w.strength = Math.min(w.strength + 1, 3);
      }
      addLog(state, `Nuit ${nightsPlayed} survécue. Niveau ${state.hero.level} : dégâts des runes +${state.hero.wardPowerBonus}, +1 PV max.`, true);
    }
  }

  // Les effets « cette nuit » s'arrêtent à l'aube
  if (state.campaignModifiers) {
    state.campaignModifiers.extraDemonsPerWave = 0;
    state.campaignModifiers.demonStrengthBonus = 0;
    state.campaignModifiers.wardsProtected = false;
  }

  state.phase = 'day';
  state.turnNumber++;
}

// ============================================================
// Threat Forecast
// ============================================================

/** Force démoniaque attendue par vague et par lieu, comparée à la défense en place. */
export function getThreatForecast(state: GameState): Record<LocationId, ThreatLevel> {
  const forecast = {} as Record<LocationId, ThreatLevel>;
  const living = state.locations.filter(l => !l.fallen && l.maxPopulation > 0);
  const available = state.mode === 'campaign' ? Math.max(state.nightNumber, state.chapter) : state.nightNumber;
  const perWave = Math.max(living.length, demonsPerWave(state) + (state.campaignModifiers?.extraDemonsPerWave ?? 0));
  const bonus = (state.campaignModifiers?.demonStrengthBonus ?? 0) + (state.chapterStrength ?? 0);

  for (const loc of state.locations) {
    if (loc.fallen || loc.maxPopulation === 0) { forecast[loc.id] = 'low'; continue; }
    const types = TERRAIN_DEMON_AFFINITY[loc.terrain].primary
      .map(t => DEMON_TYPES.find(d => d.type === t)!)
      .filter(d => d.introducedChapter <= available);
    // Les démons de vent arrivent par deux
    const avg = types.length === 0 ? 3 : types.reduce((s, d) => s + (d.type === 'wind' ? 2 : d.baseStrength), 0) / types.length;
    // La première place de la liste reçoit les démons surnuméraires
    const count = Math.floor(perWave / living.length) + (living.indexOf(loc) < perWave % living.length ? 1 : 0);
    let defense = getWardDefense(loc, state);
    for (const ws of loc.wards) if (ws.ward) defense += EXPECTED_WARD_VALUE[ws.ward];
    const expected = count * (avg + bonus) - defense;

    if (expected <= 0) forecast[loc.id] = 'low';
    else if (expected <= 2) forecast[loc.id] = 'medium';
    else if (expected <= 5) forecast[loc.id] = 'high';
    else forecast[loc.id] = 'extreme';
  }

  return forecast;
}

// ============================================================
// Arlen-specific
// ============================================================

export function arlenWardedFist(state: GameState): string[] {
  if (state.hero.id !== 'arlen' || state.heroWaveAbilityUsed) return ['Déjà utilisé.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];
  const charge = state.hero.arlenCharge ?? 0;
  if (charge <= 0) return ['Pas de charge.'];

  const demons = state.demonsAtLocations[state.presenceLocation];
  if (demons.length === 0) return ['Pas de démon à la Présence.'];

  // Deal damage = charge to strongest demon
  const target = demons.reduce((a, b) => a.currentStrength >= b.currentStrength ? a : b);
  state.hero.ap--;
  state.heroWaveAbilityUsed = true;
  const events = [`Poing runé : -${charge} force pour un ${DEMON_LABELS[target.demon.type]}.`];
  heroHit(state, state.presenceLocation, target, charge, events);

  return events;
}

export function arlenMistWalk(state: GameState, targetLocationId: LocationId): boolean {
  if (state.hero.id !== 'arlen') return false;
  if ((state.hero.arlenCharge ?? 0) < 5) return false;
  const target = getLocation(state, targetLocationId);
  if (target.fallen || target.maxPopulation === 0) return false;

  state.presenceLocation = targetLocationId;
  state.hero.arlenCharge = 0;
  addLog(state, `Marche-brume : Arlen réapparaît, ${target.name}.`, true);
  return true;
}

// ============================================================
// Arlen Young — Leurre (lure demon to presence)
// ============================================================

export function arlenYoung_leurre(state: GameState): string[] {
  if (state.hero.id !== 'arlen_young') return ['Arlen jeune uniquement.'];
  if (state.heroWaveAbilityUsed) return ['Déjà utilisé cette vague.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  const adjacentIds = getAliveAdjacentIds(state.presenceLocation, state);
  for (const adjId of adjacentIds) {
    const demons = state.demonsAtLocations[adjId];
    const idx = demons.findIndex(d => !d.demon.isLocked && !d.demon.isBoss);
    if (idx >= 0) {
      const [demon] = demons.splice(idx, 1);
      state.demonsAtLocations[state.presenceLocation].push(demon);
      state.hero.ap--;
      state.heroWaveAbilityUsed = true;
      const fromName = getLocation(state, adjId).name;
      const toName = getLocation(state, state.presenceLocation).name;
      addLog(state, `Leurre : Arlen attire un ${DEMON_LABELS[demon.demon.type]} vers ${toName}.`, true);
      return [`Leurre : un ${DEMON_LABELS[demon.demon.type]} quitte ${fromName} pour ${toName}.`];
    }
  }
  return ['Aucun démon à attirer des lieux adjacents.'];
}

// ============================================================
// Jardir Young — Coup de Lance (spear strike)
// ============================================================

export function jardirYoung_spearStrike(state: GameState): string[] {
  if (state.hero.id !== 'jardir_young') return ['Jardir jeune uniquement.'];
  if (state.heroWaveAbilityUsed) return ['Déjà utilisé cette vague.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  const demons = state.demonsAtLocations[state.presenceLocation];
  if (demons.length === 0) return ['Pas de démon à la Présence.'];

  const target = demons.reduce((a, b) => a.currentStrength >= b.currentStrength ? a : b);
  state.hero.ap--;
  state.heroWaveAbilityUsed = true;

  const events = [`Coup de lance : -2 force pour un ${DEMON_LABELS[target.demon.type]}.`];
  heroHit(state, state.presenceLocation, target, 2, events);
  addLog(state, events[0]);
  return events;
}

// ============================================================
// Rojer Young — Mélodie Instinctive (weaken demon)
// ============================================================

export function rojerYoung_melody(state: GameState): string[] {
  if (state.hero.id !== 'rojer_young') return ['Rojer jeune uniquement.'];
  if (state.heroWaveAbilityUsed) return ['Déjà utilisé cette vague.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  const demons = state.demonsAtLocations[state.presenceLocation];
  if (demons.length === 0) return ['Pas de démon à la Présence.'];

  const target = demons.reduce((a, b) => a.currentStrength >= b.currentStrength ? a : b);
  state.hero.ap--;
  state.heroWaveAbilityUsed = true;

  const events = [`Mélodie instinctive : -2 force pour un ${DEMON_LABELS[target.demon.type]}.`];
  heroHit(state, state.presenceLocation, target, 2, events, 'dissipé');
  addLog(state, events[0]);
  return events;
}

// ============================================================
// Leesha Young — Cataplasme (heal population)
// ============================================================

export function leeshaYoung_cataplasme(state: GameState): string[] {
  if (state.hero.id !== 'leesha_young') return ['Leesha jeune uniquement.'];
  if (state.heroWaveAbilityUsed) return ['Déjà utilisé cette vague.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  // Heal the location at presence (or most damaged)
  const loc = getLocation(state, state.presenceLocation);
  if (loc.fallen) return ['Lieu tombé.'];

  if (loc.population >= loc.maxPopulation) return ['Personne à soigner ici.'];
  const healed = healPop(loc, 2);
  state.hero.ap--;
  state.heroWaveAbilityUsed = true;

  addLog(state, `Cataplasme, ${loc.name} : +${healed} Pop.`);
  return [`Cataplasme, ${loc.name} : +${healed} Pop (${loc.population}/${loc.maxPopulation}).`];
}

// ============================================================
// Jardir-specific
// ============================================================

export function jardir_deployWarrior(state: GameState, locationId: LocationId): string[] {
  if (state.hero.id !== 'jardir') return ['Jardir uniquement.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];
  const loc = getLocation(state, locationId);
  if (loc.fallen) return ['Lieu tombé.'];

  state.hero.jardir_warriors = state.hero.jardir_warriors ?? [];
  state.hero.jardir_warriors.push({ locationId, strength: 2 });
  state.hero.ap--;

  addLog(state, `${loc.name} : un Sharum prend position (force 2).`);
  return [`${loc.name} : un Sharum prend position (force 2).`];
}

export function jardir_crownOfKaji(state: GameState): string[] {
  if (state.hero.id !== 'jardir') return ['Jardir uniquement.'];
  if (state.hero.ap < 2) return ['Coûte 2 PA.'];
  const warriors = state.hero.jardir_warriors ?? [];
  if (warriors.length === 0) return ['Aucun guerrier déployé.'];

  for (const w of warriors) w.strength += 2;
  state.hero.ap -= 2;

  addLog(state, 'Couronne de Kaji : tous les guerriers gagnent +2 force.', true);
  return [`Couronne de Kaji : ${warriors.length} guerrier(s) gagnent +2 force.`];
}

export function jardir_rally(state: GameState): string[] {
  if (state.hero.id !== 'jardir' || state.heroWaveAbilityUsed) return ['Déjà utilisé.'];
  const warriors = (state.hero.jardir_warriors ?? []).filter(w => w.locationId === state.presenceLocation);
  if (warriors.length === 0) return ['Pas de guerrier à la Présence.'];

  const target = warriors[0];
  target.strength = Math.max(3, target.strength + 1); // jamais moins qu'avant
  state.heroWaveAbilityUsed = true;

  addLog(state, `Ralliement : un guerrier passe à force ${target.strength}.`);
  return [`Ralliement : le guerrier à tes côtés passe à force ${target.strength}.`];
}

/** Auto-resolve warrior combat during waves */
export function resolveWarriorCombat(state: GameState): string[] {
  if (state.hero.id !== 'jardir') return [];
  const warriors = state.hero.jardir_warriors ?? [];
  const events: string[] = [];

  for (let i = warriors.length - 1; i >= 0; i--) {
    const w = warriors[i];
    const demons = state.demonsAtLocations[w.locationId];
    if (!demons || demons.length === 0) continue;

    // Warrior attacks weakest demon
    const weakest = demons.reduce((a, b) => a.currentStrength <= b.currentStrength ? a : b);
    events.push(`${getLocation(state, w.locationId).name} : un Sharum (force ${w.strength}) affronte un ${DEMON_LABELS[weakest.demon.type]}.`);

    if (!heroHit(state, w.locationId, weakest, w.strength, events)) {
      // Demon counter-attacks — warrior takes 1 damage
      w.strength -= 1;
      if (w.strength <= 0) {
        warriors.splice(i, 1);
        events.push('Un Sharum est tombé au combat.');
      }
    }
  }

  return events;
}

// ============================================================
// Rojer-specific
// ============================================================

export function rojer_rehearse(state: GameState, songs: [SongType | null, SongType | null, SongType | null]): string[] {
  if (state.hero.id !== 'rojer') return ['Rojer uniquement.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  state.hero.rojer_songs = songs;
  state.hero.ap--;

  const songNames = songs.filter(Boolean).map(s => SONGS.find(x => x.type === s)?.name ?? s);
  addLog(state, `Répétition : ${songNames.join(', ')}.`);
  return [`Chansons préparées : ${songNames.join(', ')}.`];
}

export function rojer_symphony(state: GameState): string[] {
  if (state.hero.id !== 'rojer') return ['Rojer uniquement.'];
  if (state.hero.ap < 2) return ['Coûte 2 PA.'];

  state.symphonyActive = true;
  state.hero.ap -= 2;

  addLog(state, 'Symphonie des damnés : les chansons touchent tous les lieux cette nuit.', true);
  return ['Symphonie des damnés : les chansons toucheront tous les lieux.'];
}

export function rojer_minorCharm(state: GameState): string[] {
  if (state.hero.id !== 'rojer' || state.heroWaveAbilityUsed) return ['Déjà utilisé.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  // Move 1 non-locked, non-boss demon from adjacent to Presence
  const adjacentIds = getAliveAdjacentIds(state.presenceLocation, state);
  for (const adjId of adjacentIds) {
    const demons = state.demonsAtLocations[adjId];
    const idx = demons.findIndex(d => !d.demon.isLocked && !d.demon.isBoss);
    if (idx >= 0) {
      const [demon] = demons.splice(idx, 1);
      state.demonsAtLocations[state.presenceLocation].push(demon);
      state.hero.ap--;
      state.heroWaveAbilityUsed = true;
      const locName = getLocation(state, state.presenceLocation).name;
      return [`Charme mineur : un ${DEMON_LABELS[demon.demon.type]} est attiré vers ${locName}.`];
    }
  }
  return ['Aucun démon à attirer.'];
}

/** Applique une chanson à la Présence et autour (ou partout sous l'effet de la Symphonie). */
function playSong(state: GameState, song: SongType): string[] {
  const events: string[] = [];
  const targets = state.symphonyActive
    ? state.locations.filter(l => !l.fallen).map(l => l.id)
    : [state.presenceLocation, ...getAliveAdjacentIds(state.presenceLocation, state)];

  if (song === 'the_call') {
    let moved = 0;
    const here = state.demonsAtLocations[state.presenceLocation];
    for (const adjId of getAliveAdjacentIds(state.presenceLocation, state)) {
      for (const d of state.demonsAtLocations[adjId].filter(isMovable)) {
        if (moved >= 2) break;
        const list = state.demonsAtLocations[adjId];
        list.splice(list.indexOf(d), 1);
        here.push(d);
        moved++;
      }
    }
    return moved > 0 ? [`L'Appel : ${moved} démon(s) attirés vers toi.`] : [];
  }

  for (const locId of targets) {
    const demons = state.demonsAtLocations[locId];
    if (!demons || demons.length === 0) continue;
    const name = getLocation(state, locId).name;
    if (song === 'lullaby') {
      // La berceuse n'endort que les deux démons les plus forts du lieu
      const asleep = [...demons].sort((a, b) => b.currentStrength - a.currentStrength).slice(0, 2);
      for (const d of asleep) d.lullaby = true;
      events.push(`Berceuse, ${name} : ${asleep.length} démon(s) endormis.`);
    } else if (song === 'frenzy') {
      for (const d of [...demons]) heroHit(state, locId, d, 1, events);
      events.push(`Frénésie, ${name} : les démons s'entre-déchirent (-1 force).`);
    } else if (song === 'dissipation') {
      for (const d of demons.filter(x => x.currentStrength <= 2).slice(0, 2)) {
        heroHit(state, locId, d, d.currentStrength, events, 'dissipé');
      }
    }
  }
  return events;
}

/** Auto-resolve songs during waves */
export function resolveSongs(state: GameState, waveIndex: number): string[] {
  if (state.hero.id !== 'rojer') return [];
  const songs = state.hero.rojer_songs ?? [null, null, null];
  const song = songs[waveIndex] ?? null;
  if (!song) return [];

  const events = playSong(state, song);

  // Harmonie : trois chansons différentes renforcent la dernière vague
  if (waveIndex === 2 && new Set(songs.filter(Boolean)).size >= 3) {
    const loc = getLocation(state, state.presenceLocation);
    loc.comboDefense = (loc.comboDefense ?? 0) + 2;
    events.push('Harmonie : trois chansons différentes, +2 défense à la Présence.');
  }
  return events;
}

// ============================================================
// Leesha-specific
// ============================================================

export function leesha_craftConsumable(state: GameState, type: Consumable['type'], fromLocationId: LocationId): string[] {
  if (state.hero.id !== 'leesha') return ['Leesha uniquement.'];
  if (state.hero.ap <= 0) return ['Pas assez de PA.'];

  const recipe = CONSUMABLE_RECIPES.find(r => r.type === type);
  if (!recipe) return ['Recette inconnue.'];

  const loc = getLocation(state, fromLocationId);
  if (loc.fallen) return ['Lieu tombé.'];
  if (loc.stockpile.wood < recipe.cost.wood || loc.stockpile.ink < recipe.cost.ink || loc.stockpile.food < recipe.cost.food) {
    return ['Ressources insuffisantes.'];
  }

  loc.stockpile.wood -= recipe.cost.wood;
  loc.stockpile.ink -= recipe.cost.ink;
  loc.stockpile.food -= recipe.cost.food;
  state.hero.leesha_consumables = state.hero.leesha_consumables ?? [];
  state.hero.leesha_consumables.push({ type, name: recipe.name });
  state.hero.ap--;

  addLog(state, `${loc.name} : ${recipe.name} préparé.`);
  return [`${recipe.name} : prêt à l'emploi.`];
}

export function leesha_useConsumable(state: GameState, index: number, targetLocationId?: LocationId): string[] {
  if (state.hero.id !== 'leesha') return ['Leesha uniquement.'];
  const consumables = state.hero.leesha_consumables ?? [];
  if (index < 0 || index >= consumables.length) return ['Consommable invalide.'];

  const item = consumables[index];
  const events: string[] = [];

  switch (item.type) {
    case 'healing_potion': {
      if (targetLocationId) {
        const loc = getLocation(state, targetLocationId);
        if (loc.fallen) return ['Lieu tombé.'];
        const healed = healPop(loc, 3);
        events.push(`Potion de soin, ${loc.name} : +${healed} Pop.`);
      } else {
        const healed = Math.min(3, state.hero.maxHp - state.hero.hp);
        state.hero.hp += healed;
        events.push(`Potion de soin : +${healed} PV pour ${state.hero.name}.`);
      }
      break;
    }
    case 'firespit': {
      const locId = targetLocationId ?? state.presenceLocation;
      const demons = state.demonsAtLocations[locId];
      if (demons.length === 0) return ['Aucun démon à viser ici.'];
      const target = strongestOf(demons);
      events.push(`Crache-feu, ${getLocation(state, locId).name} : -3 force pour un ${DEMON_LABELS[target.demon.type]}.`);
      heroHit(state, locId, target, 3, events);
      break;
    }
    case 'forbiddance_circle': {
      const locId = targetLocationId ?? state.presenceLocation;
      const loc = getLocation(state, locId);
      loc.forbiddance = locId === state.presenceLocation ? 2 : 1;
      events.push(`Cercle d'interdiction : ${loc.name} est protégé${locId === state.presenceLocation ? ' pour 2 vagues' : ''}.`);
      break;
    }
    case 'hora_lantern': {
      for (const demons of Object.values(state.demonsAtLocations)) {
        for (const d of demons) { d.revealed = true; weaken(d, 1); }
      }
      events.push('Lanterne hora : tous les démons sont révélés et perdent 1 force.');
      break;
    }
  }

  consumables.splice(index, 1);
  return events;
}

export function leesha_greaterWardCircle(state: GameState): string[] {
  if (state.hero.id !== 'leesha') return ['Leesha uniquement.'];
  if (state.hero.ap < 3) return ['Coûte 3 PA.'];

  // Place a temporary ward at every location that has an empty slot
  for (const loc of state.locations) {
    if (loc.fallen) continue;
    const emptyIdx = loc.wards.findIndex(ws => !ws.ward);
    if (emptyIdx >= 0) {
      const wardType: WardType = loc.wards.some(w => w.ward === 'fire') ? 'stone' : 'fire';
      loc.wards[emptyIdx] = { ward: wardType, isTemporary: true, durability: 1, xp: 0, enhanced: false };
    }
  }

  state.hero.ap -= 3;
  addLog(state, 'Grand cercle de runes : une rune temporaire dans chaque lieu.', true);
  return ['Grand cercle de runes : une rune temporaire dans chaque lieu.'];
}

export function leesha_triage(state: GameState, consumableIndex: number, targetLocationId?: LocationId): string[] {
  if (state.hero.id !== 'leesha' || state.heroWaveAbilityUsed) return ['Déjà utilisé.'];
  const stock = (state.hero.leesha_consumables ?? []).length;
  const result = leesha_useConsumable(state, consumableIndex, targetLocationId);
  if ((state.hero.leesha_consumables ?? []).length < stock) state.heroWaveAbilityUsed = true;
  return result;
}

// ============================================================
// HP-Cost Abilities (all heroes)
// ============================================================

/** Surge of Will: spend 2 HP to recover 1 AP (max 2/day) */
export function surgeOfWill(state: GameState): string[] {
  if (state.phase !== 'day') return ['Uniquement le jour.'];
  if (state.hero.hp <= 3) return ['Trop peu de PV (4 minimum).'];
  const used = state.surgeOfWillUsed ?? 0;
  if (used >= 2) return ['Deux sursauts par jour au maximum.'];

  state.hero.hp -= 2;
  state.hero.ap += 1;
  state.surgeOfWillUsed = used + 1;

  addLog(state, `Sursaut de volonté : -2 PV, +1 PA.`, true);
  return ['Sursaut de volonté : -2 PV, +1 PA.'];
}

/** Arlen — Blood Ward: spend 3 HP to place a PERMANENT ward (no AP cost) */
export function arlenBloodWard(state: GameState, wardType: WardType, targetLocationId: LocationId): string[] {
  if (state.hero.id !== 'arlen') return ['Arlen uniquement.'];
  if (state.hero.hp <= 4) return ['Trop peu de PV (5 minimum).'];

  const loc = getLocation(state, targetLocationId);
  if (loc.fallen) return ['Lieu tombé.'];
  const emptySlot = loc.wards.findIndex(w => !w.ward);
  if (emptySlot < 0) return ['Pas d\'emplacement libre.'];

  loc.wards[emptySlot] = { ward: wardType, isTemporary: false, durability: 4, xp: 0, enhanced: false };
  state.hero.hp -= 3;

  addLog(state, `Rune de sang, ${loc.name} : ${runeOf(wardType)} (-3 PV).`, true);
  return [`Rune de sang, ${loc.name} : ${runeOf(wardType)} (-3 PV).`];
}

/** Jardir — Sacrifice Sharum: destroy a warrior, deal its str x2 damage to all demons at location */
export function jardir_sacrifice(state: GameState, locationId: LocationId): string[] {
  if (state.hero.id !== 'jardir') return ['Jardir uniquement.'];
  if (state.hero.hp <= 3) return ['Trop peu de PV (4 minimum).'];
  const warriors = state.hero.jardir_warriors ?? [];
  const wIdx = warriors.findIndex(w => w.locationId === locationId);
  if (wIdx < 0) return ['Pas de guerrier à ce lieu.'];

  const warrior = warriors[wIdx];
  const dmg = warrior.strength * 2;
  warriors.splice(wIdx, 1);
  state.hero.hp -= 2;

  const demons = state.demonsAtLocations[locationId];
  const events: string[] = [`Sacrifice d'un Sharum : -${dmg} force pour tous les démons du lieu (-2 PV).`];

  for (const d of [...demons]) heroHit(state, locationId, d, dmg, events);

  addLog(state, events[0], true);
  return events;
}

/** Rojer — Desperate Melody: spend 3 HP to play an extra song this wave */
export function rojer_desperateMelody(state: GameState, songType: SongType): string[] {
  if (state.hero.id !== 'rojer') return ['Rojer uniquement.'];
  if (state.hero.hp <= 4) return ['Trop peu de PV (5 minimum).'];
  if (state.phase !== 'night' || state.waveNumber === 0) return ['Uniquement pendant une vague.'];

  state.hero.hp -= 3;

  const events = [`Mélodie désespérée : ${SONGS.find(s => s.type === songType)?.name ?? songType} (-3 PV).`, ...playSong(state, songType)];
  addLog(state, events[0], true);
  return events;
}

/** Leesha — Blood Potion: spend 4 HP to create 2 free consumables */
export function leesha_bloodPotion(state: GameState): string[] {
  if (state.hero.id !== 'leesha') return ['Leesha uniquement.'];
  if (state.hero.hp <= 5) return ['Trop peu de PV (6 minimum).'];

  state.hero.hp -= 4;
  state.hero.leesha_consumables = state.hero.leesha_consumables ?? [];
  state.hero.leesha_consumables.push({ type: 'healing_potion', name: 'Potion de soin' });
  state.hero.leesha_consumables.push({ type: 'firespit', name: 'Crache-feu' });

  addLog(state, 'Potion de sang : deux objets gratuits (-4 PV).', true);
  return ['Potion de sang : une Potion de soin et un Crache-feu (-4 PV).'];
}

// ============================================================
// Scoring
// ============================================================

export function calculateScore(state: GameState): ChapterScore {
  const noLocationFell = state.locations
    .filter(l => l.maxPopulation > 0)
    .every(l => !l.fallen);
  const heroHealthy = state.hero.hp > state.hero.maxHp * 0.5;

  let stars: 1 | 2 | 3 = 1; // completed
  if (noLocationFell) stars = 2;
  if (noLocationFell && heroHealthy) stars = 3;

  return { stars, noLocationFell, heroHealthy };
}
