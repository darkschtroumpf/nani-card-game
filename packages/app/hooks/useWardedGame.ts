import { useCallback, useRef, useState } from 'react';
import type { Difficulty, GameState, HeroId, LocationId, ThreatLevel } from '../../engine/src/warded/types';
import type { CampaignSaveState, ChapterDefinition } from '../../engine/src/warded/campaign-types';
import { createCampaignGame } from '../../engine/src/warded/campaign-engine';
import {
  beginWave, createGame, endNight, getThreatForecast, processDawn, processFirstDawn, resolveDamage, startNight,
} from '../../engine/src/warded/game';
import { eventTone, type EventTone } from '../../engine/src/warded/labels';

export interface GameEvent {
  id: number;
  text: string;
  tone: EventTone;
}

export interface WaveReportLine {
  name: string;
  text: string;
  tone: EventTone;
}

/** Une action du moteur : elle modifie l'état reçu et renvoie ses messages, s'il y en a. */
export type GameAction = (state: GameState) => string[] | string | boolean | null | void;

export interface WardedGameController {
  state: GameState | null;
  events: GameEvent[];
  forecast: Record<LocationId, ThreatLevel> | null;
  startGame: (heroId: HeroId, difficulty: Difficulty) => void;
  startCampaignGame: (chapter: ChapterDefinition, save?: CampaignSaveState) => void;
  restore: (saved: GameState) => void;
  act: (action: GameAction) => string[];
  startNight: () => void;
  startWave: () => void;
  resolveWave: () => WaveReportLine[];
  finishNight: () => void;
  startDay: () => void;
}

// L'état est du JSON pur : une copie avant chaque action garde l'ancien état intact
const clone = (state: GameState): GameState => JSON.parse(JSON.stringify(state));

function waveReport(before: GameState, after: GameState): WaveReportLine[] {
  return before.locations.filter(l => !l.fallen && l.maxPopulation > 0).map(old => {
    const loc = after.locations.find(l => l.id === old.id)!;
    const lost = old.population - loc.population;
    if (loc.fallen) return { name: loc.name, text: 'Le lieu est tombé !', tone: 'bad' };
    if (lost > 0) return { name: loc.name, text: `${lost} habitant${lost > 1 ? 's' : ''} perdu${lost > 1 ? 's' : ''}, ${loc.population} debout`, tone: 'bad' };
    if (before.demonsAtLocations[old.id].length > 0) return { name: loc.name, text: 'Les runes ont tenu', tone: 'good' };
    return { name: loc.name, text: 'Aucun démon', tone: 'neutral' };
  });
}

export function useWardedGame(): WardedGameController {
  const [state, setState] = useState<GameState | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const stateRef = useRef<GameState | null>(null);
  const nextId = useRef(1);

  const commit = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const log = useCallback((texts: string[]) => {
    if (texts.length === 0) return;
    const added = texts.map(text => ({ id: nextId.current++, text, tone: eventTone(text) }));
    setEvents(prev => [...prev, ...added].slice(-60));
  }, []);

  const act = useCallback((action: GameAction): string[] => {
    if (!stateRef.current) return [];
    const next = clone(stateRef.current);
    const result = action(next);
    const texts = Array.isArray(result) ? result : typeof result === 'string' ? [result] : [];
    commit(next);
    log(texts);
    return texts;
  }, [commit, log]);

  const begin = useCallback((next: GameState) => {
    setEvents([]);
    commit(next);
  }, [commit]);

  const startGame = useCallback((heroId: HeroId, difficulty: Difficulty) => {
    const next = createGame(heroId, 'quick', difficulty);
    processFirstDawn(next);
    begin(next);
  }, [begin]);

  const startCampaignGame = useCallback((chapter: ChapterDefinition, save?: CampaignSaveState) => {
    begin(createCampaignGame(chapter, save));
  }, [begin]);

  const resolveWave = useCallback((): WaveReportLine[] => {
    const before = stateRef.current;
    if (!before) return [];
    act(resolveDamage);
    return waveReport(before, stateRef.current!);
  }, [act]);

  return {
    state,
    events,
    forecast: state && state.phase === 'day' ? getThreatForecast(state) : null,
    startGame,
    startCampaignGame,
    restore: begin,
    act,
    startNight: () => { act(startNight); },
    startWave: () => { setEvents([]); act(beginWave); },
    resolveWave,
    finishNight: () => { act(endNight); },
    startDay: () => { setEvents([]); act(processDawn); },
  };
}
