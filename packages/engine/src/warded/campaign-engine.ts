// ============================================================
// Campaign Engine — creates games from chapter data, applies effects
// ============================================================

import type { GameState, HeroId, Location, WardType } from './types';
import type { ChapterDefinition, CampaignEffect, CampaignSaveState, DayEvent, EffectLocation } from './campaign-types';
import { createGame, processFirstDawn } from './game';
import { CHAPTER_WARD_AVAILABILITY, CHAPTER_FIRE_CAN_KILL, CHAPTER_TRIPLE_COMBOS, WARD_TYPES, TALENTS, MAX_WARD_POWER } from './constants';
import { RESOURCE_LABELS, SURGE_LABELS, runeOf } from './labels';

const BASE_MAX_HP: Record<HeroId, number> = {
  arlen: 9, arlen_young: 7, jardir: 9, jardir_young: 7, rojer: 8, rojer_young: 6, leesha: 9, leesha_young: 7,
};

/** Un héros adulte reprend l'expérience acquise pendant sa jeunesse. */
export function heroLevel(save: CampaignSaveState | undefined, heroId: HeroId): number {
  const own = save?.heroLevels?.[heroId] ?? 1;
  const young = save?.heroLevels?.[`${heroId}_young` as HeroId] ?? 1;
  return Math.max(own, young);
}

/** Un point de dégâts tous les quatre niveaux, pour que la progression dure toute la campagne. */
function wardPowerForLevel(level: number): number {
  return Math.min(MAX_WARD_POWER - 2, Math.floor((level - 1) / 4));
}

function placeWardOrReserve(state: GameState, loc: Location | undefined, ward: WardType): boolean {
  const slot = loc && !loc.fallen ? loc.wards.findIndex(ws => !ws.ward) : -1;
  if (loc && slot >= 0) {
    loc.wards[slot] = { ward, isTemporary: false, durability: 4, xp: 0, enhanced: false };
    return true;
  }
  state.wardReserves.push(ward);
  return false;
}

/** Create a game state from a chapter definition */
export function createCampaignGame(chapter: ChapterDefinition, save?: CampaignSaveState): GameState {
  const state = createGame(chapter.heroId, 'campaign', 'midnight');

  state.chapter = chapter.id;
  state.chapterDemons = chapter.demonsPerWave;
  state.chapterStrength = chapter.demonStrength;
  state.finalBoss = chapter.finalBoss ?? false;
  state.campaignFlags = { ...(save?.flags ?? {}) };

  // Override night count
  state.nightNumber = chapter.startingNightNumber;
  state.maxNights = chapter.nightCount;

  // Apply location overrides
  if (chapter.locationOverrides) {
    for (const [locId, override] of Object.entries(chapter.locationOverrides)) {
      const loc = state.locations.find(l => l.id === locId);
      if (!loc) continue;
      if (override.name) loc.name = override.name;
      if (override.terrain) loc.terrain = override.terrain;
      if (override.startPop !== undefined) {
        loc.population = override.startPop;
        loc.maxPopulation = override.startPop;
      }
    }
  }

  // Hide locations (mark as fallen with 0 pop, won't appear on map)
  if (chapter.hiddenLocations) {
    for (const locId of chapter.hiddenLocations) {
      const loc = state.locations.find(l => l.id === locId);
      if (loc) {
        loc.fallen = true;
        loc.population = 0;
        loc.maxPopulation = 0;
      }
    }
  }

  // Victory conditions — calculated AFTER hiding locations
  // Il faut garder debout au moins la moitié des lieux
  const playable = state.locations.filter(l => l.maxPopulation > 0).length;
  state.minStandingLocations = Math.ceil(playable / 2);

  // Starting presence
  state.presenceLocation = chapter.startingPresence;

  // Clear default wards, place chapter-specific ones
  for (const loc of state.locations) {
    loc.wards = loc.wards.map(() => ({ ward: null, isTemporary: false, durability: 0, xp: 0, enhanced: false }));
  }
  for (const pw of chapter.preplacedWards) {
    placeWardOrReserve(state, state.locations.find(l => l.id === pw.locationId), pw.ward);
  }

  // Apply save progression
  const level = heroLevel(save, chapter.heroId);
  state.hero.level = level;
  state.hero.maxHp = BASE_MAX_HP[chapter.heroId] + level - 1;
  state.hero.wardPowerBonus = wardPowerForLevel(level);

  // Ward chain progression — unlock wards based on chapter
  const chapterNum = chapter.id;
  state.availableWards = chapter.availableWards ??
    CHAPTER_WARD_AVAILABILITY[chapterNum] ?? [...WARD_TYPES];
  state.maxComboSize = chapter.maxComboSize ?? (chapterNum >= CHAPTER_TRIPLE_COMBOS ? 3 : 2);
  state.fireCanKill = chapter.fireCanKill ?? (chapterNum >= CHAPTER_FIRE_CAN_KILL);

  // Apply unlocked talents for this hero
  if (save?.unlockedTalents) {
    const heroTalents = TALENTS.filter(t => t.heroId === chapter.heroId && save.unlockedTalents.includes(t.id));
    for (const talent of heroTalents) {
      const { type, value } = talent.effect;
      switch (type) {
        case 'ap_bonus': state.talentEffects.apBonus += value; break;
        case 'hp_bonus': state.hero.maxHp += value; break;
        case 'ward_power': state.talentEffects.wardPower += value; state.hero.wardPowerBonus += value; break;
        case 'heal_dawn': state.talentEffects.healDawn += value; break;
        case 'presence_defense': state.talentEffects.presenceDefense += value; break;
        case 'resource_bonus': state.talentEffects.resourceBonus += value; break;
      }
    }
  }
  state.hero.hp = state.hero.maxHp;

  processFirstDawn(state);

  return state;
}

/** Événement scénarisé du jour. Une condition jamais jouée vaut « faux ». */
export function getDayEvent(chapter: ChapterDefinition, state: GameState): DayEvent | null {
  return chapter.dayEvents.find(e => {
    if (e.dayNumber !== state.turnNumber) return false;
    if (!e.condition) return true;
    return (state.campaignFlags?.[e.condition.flag] ?? false) === e.condition.value;
  }) ?? null;
}

function resolveEffectLocation(state: GameState, id: EffectLocation): Location | undefined {
  const living = state.locations.filter(l => !l.fallen && l.maxPopulation > 0);
  if (id === 'presence') return living.find(l => l.id === state.presenceLocation);
  if (id === 'weakest') {
    return living.reduce<Location | undefined>((a, b) =>
      !a || b.population / b.maxPopulation < a.population / a.maxPopulation ? b : a, undefined);
  }
  return living.find(l => l.id === id);
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** Apply campaign effects to the game state */
export function applyCampaignEffects(state: GameState, effects: CampaignEffect[]): string[] {
  const messages: string[] = [];
  const mods = state.campaignModifiers ??= { extraDemonsPerWave: 0, demonStrengthBonus: 0, apModifier: 0 };

  for (const effect of effects) {
    switch (effect.type) {
      case 'modify_population': {
        const loc = resolveEffectLocation(state, effect.locationId);
        if (!loc) break;
        // Un choix de dialogue ne doit pas faire tomber un lieu à lui seul
        loc.population = Math.max(1, loc.population + effect.delta);
        loc.maxPopulation = Math.max(loc.maxPopulation, loc.population);
        messages.push(`${loc.name} : ${signed(effect.delta)} Pop`);
        break;
      }
      case 'add_resources': {
        const loc = resolveEffectLocation(state, effect.locationId);
        if (!loc) break;
        loc.stockpile[effect.resource] = Math.max(0, Math.min(6, loc.stockpile[effect.resource] + effect.amount));
        messages.push(`${loc.name} : ${signed(effect.amount)} ${RESOURCE_LABELS[effect.resource]}`);
        break;
      }
      case 'extra_demons': {
        mods.extraDemonsPerWave += effect.count;
        messages.push(`${signed(effect.count)} démon${Math.abs(effect.count) > 1 ? 's' : ''} par vague cette nuit`);
        break;
      }
      case 'demon_strength_bonus': {
        mods.demonStrengthBonus += effect.bonus;
        messages.push(`Démons : ${signed(effect.bonus)} force cette nuit`);
        break;
      }
      case 'bonus_ward': {
        const loc = resolveEffectLocation(state, effect.locationId);
        const placed = placeWardOrReserve(state, loc, effect.wardType);
        const rune = runeOf(effect.wardType);
        messages.push(placed && loc ? `${loc.name} : ${rune} posée` : `Plus de place : ${rune} mise en réserve`);
        break;
      }
      case 'bonus_reserve_ward': {
        const ward = effect.wardType === 'random'
          ? state.availableWards[Math.floor(Math.random() * state.availableWards.length)]
          : effect.wardType;
        state.wardReserves.push(ward);
        messages.push(`En réserve : ${runeOf(ward)}`);
        break;
      }
      case 'ward_durability': {
        for (const loc of state.locations) {
          for (const ws of loc.wards) {
            if (!ws.ward || ws.isTemporary) continue;
            ws.durability = Math.max(0, Math.min(4, ws.durability + effect.delta));
            if (ws.durability === 0) {
              messages.push(`${loc.name} : ${runeOf(ws.ward)} brisée`);
              ws.ward = null; ws.xp = 0; ws.enhanced = false;
            }
          }
        }
        messages.push(`Runes posées : ${signed(effect.delta)} durabilité`);
        break;
      }
      case 'protect_wards': {
        mods.wardsProtected = true;
        messages.push('Les runes ne s\'useront pas au combat cette nuit');
        break;
      }
      case 'hero_hp_change': {
        state.hero.hp = Math.max(1, Math.min(state.hero.maxHp, state.hero.hp + effect.delta));
        messages.push(`Héros : ${signed(effect.delta)} PV`);
        break;
      }
      case 'hero_ap_change': {
        state.hero.ap = Math.max(0, state.hero.ap + effect.delta);
        messages.push(`Héros : ${signed(effect.delta)} PA`);
        break;
      }
      case 'force_surge': {
        mods.forcedSurge = effect.surge;
        messages.push(`Cette nuit : ${SURGE_LABELS[effect.surge].name}`);
        break;
      }
      case 'set_flag': {
        (state.campaignFlags ??= {})[effect.flag] = effect.value;
        break;
      }
    }
  }

  return messages;
}

const CURRENT_SAVE_VERSION = 4;

/** Migrate old saves to current format */
export function migrateSave(save: Partial<CampaignSaveState>): CampaignSaveState {
  const migrated = { ...save } as CampaignSaveState;

  // v0/v1 → v2: add missing fields
  if (!migrated.saveVersion || migrated.saveVersion < 2) {
    if (!migrated.chapterStars) migrated.chapterStars = {};
    if (!migrated.unlockedTalents) migrated.unlockedTalents = [];
    migrated.saveVersion = 2;
  }

  // v2 → v3: campaign restructure (12 → 25 chapters)
  // Old chapter IDs 1-4 map to new 1-4 (Act 1 unchanged)
  // Old 5-8 map to new 5-8 (Act 2 unchanged)
  // Old 9-12 are invalidated (content restructured)
  if (migrated.saveVersion < 3) {
    const oldCompleted = migrated.completedChapters ?? [];
    migrated.completedChapters = oldCompleted.filter(id => id <= 8); // keep Act 1-2
    const oldStars = migrated.chapterStars ?? {};
    const newStars: Record<number, 1 | 2 | 3> = {};
    for (const [k, v] of Object.entries(oldStars)) {
      if (parseInt(k) <= 8) newStars[parseInt(k)] = v;
    }
    migrated.chapterStars = newStars;
    migrated.saveVersion = 3;
  }

  // v3 → v4 : doublons retirés ; PV et puissance se déduisent du niveau, borné
  // à deux niveaux par chapitre terminé (les parties rejouées le gonflaient)
  if (migrated.saveVersion < 4) {
    migrated.completedChapters = [...new Set(migrated.completedChapters ?? [])];
    const cap = 1 + 2 * migrated.completedChapters.length;
    const levels = { ...(migrated.heroLevels ?? {}) } as Record<HeroId, number>;
    for (const id of Object.keys(levels) as HeroId[]) levels[id] = Math.min(levels[id], cap);
    migrated.heroLevels = levels;
    migrated.heroMaxHp = { ...BASE_MAX_HP };
    for (const id of Object.keys(levels) as HeroId[]) migrated.heroMaxHp[id] = BASE_MAX_HP[id] + levels[id] - 1;
    delete migrated.wardPowerBonus;
    migrated.saveVersion = 4;
  }

  // Ensure all required fields exist
  if (!migrated.completedChapters) migrated.completedChapters = [];
  if (!migrated.flags) migrated.flags = {};
  if (!migrated.choiceHistory) migrated.choiceHistory = {};
  migrated.heroLevels = { ...createNewSave().heroLevels, ...(migrated.heroLevels ?? {}) };
  migrated.heroMaxHp = { ...BASE_MAX_HP, ...(migrated.heroMaxHp ?? {}) };

  return migrated;
}

/** Check if a chapter is unlocked based on act-gating system.
 *  Act 1: always unlocked. Act N: requires ALL chapters from Act N-1 completed. */
export function isChapterUnlocked(chapter: ChapterDefinition, save: CampaignSaveState, allChapters: ChapterDefinition[]): boolean {
  if (chapter.act === 1) return true;
  // Final chapter (act 0): requires all act 6 chapters completed
  const requiredAct = chapter.act === 0 ? 6 : chapter.act - 1;
  const prevActChapters = allChapters.filter(c => c.act === requiredAct);
  return prevActChapters.every(c => save.completedChapters.includes(c.id));
}

/** Create initial save state */
export function createNewSave(): CampaignSaveState {
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    currentChapter: 1,
    completedChapters: [],
    chapterStars: {},
    unlockedTalents: [],
    flags: {},
    choiceHistory: {},
    heroLevels: { arlen: 1, arlen_young: 1, jardir: 1, jardir_young: 1, rojer: 1, rojer_young: 1, leesha: 1, leesha_young: 1 },
    heroMaxHp: { ...BASE_MAX_HP },
  };
}

/** Calculate total stars earned across all chapters */
export function getTotalStars(save: CampaignSaveState): number {
  return Object.values(save.chapterStars ?? {}).reduce((sum, s) => sum + s, 0);
}

/** Calculate stars spent on talents */
export function getSpentStars(save: CampaignSaveState): number {
  return (save.unlockedTalents ?? []).reduce((sum, tid) => {
    const talent = TALENTS.find(t => t.id === tid);
    return sum + (talent?.cost ?? 0);
  }, 0);
}

/** Update save after completing a chapter */
export function updateSaveAfterChapter(save: CampaignSaveState, state: GameState, chapterId: number, stars?: 1 | 2 | 3): CampaignSaveState {
  const existingStars = save.chapterStars?.[chapterId] ?? 0;
  const firstTime = !save.completedChapters.includes(chapterId);
  const heroId = state.hero.id;
  // Rejouer un chapitre peut améliorer les étoiles, pas le niveau du héros
  const level = firstTime ? Math.max(state.hero.level, save.heroLevels[heroId] ?? 1) : save.heroLevels[heroId] ?? 1;
  return {
    ...save,
    currentChapter: Math.max(save.currentChapter, chapterId + 1),
    completedChapters: firstTime ? [...save.completedChapters, chapterId] : save.completedChapters,
    chapterStars: { ...(save.chapterStars ?? {}), [chapterId]: Math.max(existingStars, stars ?? 1) as 1 | 2 | 3 },
    flags: { ...save.flags, ...(state.campaignFlags ?? {}) },
    heroLevels: { ...save.heroLevels, [heroId]: level },
    heroMaxHp: { ...save.heroMaxHp, [heroId]: BASE_MAX_HP[heroId] + level - 1 },
  };
}
