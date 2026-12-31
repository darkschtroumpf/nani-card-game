import { useSyncExternalStore } from 'react';
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from '../lib/storage';

// Réglages partagés par tous les écrans et gardés sur l'appareil
let prefs: Prefs = DEFAULT_PREFS;
let touched = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export const prefsReady: Promise<void> = loadPrefs().then(loaded => {
  // Un réglage changé pendant le chargement l'emporte sur la valeur lue
  if (!touched) prefs = loaded;
  emit();
});

export function getPrefs(): Prefs {
  return prefs;
}

export function setPrefs(change: Partial<Prefs>): void {
  touched = true;
  prefs = { ...prefs, ...change };
  void savePrefs(prefs);
  emit();
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
}
