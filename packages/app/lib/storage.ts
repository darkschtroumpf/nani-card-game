import AsyncStorage from '@react-native-async-storage/async-storage';
import { createNewSave, migrateSave } from '../../engine/src/warded/campaign-engine';
import type { CampaignSaveState } from '../../engine/src/warded/campaign-types';
import type { Difficulty, GameState } from '../../engine/src/warded/types';

// ============================================================
// Tout ce que le jeu garde sur l'appareil
// ============================================================

const KEYS = {
  campaign: '@warded_campaign_save',
  highScore: '@warded_endless_highscore',
  run: '@warded_run_v1',
  prefs: '@warded_prefs',
  legacyRun: '@warded_game_autosave', // écrit par l'ancienne version, jamais relu
};

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage plein ou indisponible : la partie continue sans sauvegarde
  }
}

// --- Campagne ---

export async function loadCampaign(): Promise<CampaignSaveState> {
  const raw = await readJson<Partial<CampaignSaveState>>(KEYS.campaign);
  return raw ? migrateSave(raw) : createNewSave();
}

export const saveCampaign = (save: CampaignSaveState) => writeJson(KEYS.campaign, save);

// --- Partie en cours ---

export interface SavedRun {
  state: GameState;
  chapterId: number | null;
  difficulty: Difficulty;
  damageResolved: boolean;
  /** L'aube est affichée, mais le jour suivant n'a pas encore commencé. */
  awaitingDawn: boolean;
  seenDays: string[];
}

export async function loadRun(): Promise<SavedRun | null> {
  const run = await readJson<SavedRun>(KEYS.run);
  return run?.state?.locations && !run.state.gameOver ? run : null;
}

export const saveRun = (run: SavedRun) => writeJson(KEYS.run, run);

export async function clearRun(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.run);
  } catch {
    // rien à effacer
  }
}

// --- Record de survie ---

export async function loadHighScore(): Promise<number> {
  return (await readJson<number>(KEYS.highScore)) ?? 0;
}

export const saveHighScore = (nights: number) => writeJson(KEYS.highScore, nights);

// --- Réglages ---

export interface Prefs {
  muted: boolean;
  instantText: boolean;
  tutorialDone: boolean;
}

export const DEFAULT_PREFS: Prefs = { muted: false, instantText: false, tutorialDone: false };

export async function loadPrefs(): Promise<Prefs> {
  return { ...DEFAULT_PREFS, ...(await readJson<Partial<Prefs>>(KEYS.prefs)) };
}

export const savePrefs = (prefs: Prefs) => writeJson(KEYS.prefs, prefs);

/** Efface la progression, mais garde les réglages. */
export async function resetProgress(): Promise<void> {
  try {
    await Promise.all([KEYS.campaign, KEYS.highScore, KEYS.run, KEYS.legacyRun].map(k => AsyncStorage.removeItem(k)));
  } catch {
    // rien à effacer
  }
}
