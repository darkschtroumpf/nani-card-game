// ============================================================
// Libellés français : une seule source pour le moteur et l'interface
// ============================================================

import type { DemonSurgeType, DemonType, ResourceType, TerrainType, WardType } from './types';

export const WARD_LABELS: Record<WardType, string> = {
  fire: 'Feu', stone: 'Pierre', wind: 'Vent', light: 'Lumière', bone: 'Os',
  frost: 'Givre', impact: 'Impact', mind: 'Esprit', unsight: 'Voile',
};

export const DEMON_LABELS: Record<DemonType, string> = {
  flame: 'démon de feu', wood: 'démon de bois', wind: 'démon de vent',
  water: 'démon des eaux', rock: 'démon de roche', mind: 'démon de l\'esprit',
};

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  wood: 'Bois', ink: 'Encre', food: 'Nourriture',
};

export const TERRAIN_LABELS: Record<TerrainType, string> = {
  plains: 'Plaine', forest: 'Forêt', lake: 'Lac', mountain: 'Montagne',
  desert: 'Désert', underground: 'Souterrain',
};

/** Événement qui s'applique à toute une nuit. */
export const SURGE_LABELS: Record<DemonSurgeType, { name: string; effect: string }> = {
  blood_moon: { name: 'Lune de sang', effect: 'Tous les démons ont +1 force cette nuit.' },
  rising_tide: { name: 'Marée montante', effect: 'Un démon de plus à chaque vague.' },
  warding_blight: { name: 'Runes voilées', effect: 'Les effets passifs des runes sont coupés cette nuit.' },
  swarming_dark: { name: 'Nuée noire', effect: 'Deux démons de plus à chaque vague.' },
  demon_frenzy: { name: 'Frénésie', effect: 'Chaque lieu tombé envoie des renforts vers ses voisins.' },
  coreling_prince: { name: 'Prince des chtoniens', effect: 'Un démon par vague reçoit +2 force.' },
  mist_shroud: { name: 'Linceul de brume', effect: 'Des démons changent de cible au dernier moment.' },
  night_of_courage: { name: 'Nuit calme', effect: 'Aucun effet particulier cette nuit.' },
};

/** « à » + nom de lieu, avec la contraction de l'article : « au Creux du Coupeur ». */
export function atPlace(name: string): string {
  if (/^Le /.test(name)) return `au ${name.slice(3)}`;
  if (/^Les /.test(name)) return `aux ${name.slice(4)}`;
  return `à ${name}`;
}

/** « de » + nom de lieu ou de rune : « du Creux », « d'Os », « de Feu ». */
export function ofName(name: string): string {
  if (/^Le /.test(name)) return `du ${name.slice(3)}`;
  if (/^Les /.test(name)) return `des ${name.slice(4)}`;
  if (/^[AEIOUYÉÈÊÎÔ]/i.test(name)) return `d'${name}`;
  return `de ${name}`;
}

export function runeOf(ward: WardType): string {
  return `rune ${ofName(WARD_LABELS[ward])}`;
}

export type EventTone = 'good' | 'bad' | 'neutral';

/** Donne le ton d'un message du moteur, pour colorer le journal et les alertes. */
export function eventTone(text: string): EventTone {
  if (/TOMBÉ|TOMBE|pertes|brisée|submergé|inflige \d+ dégâts? à (Arlen|Jardir|Ahmann|Rojer|Leesha)|tombé au combat|impossible/i.test(text)) return 'bad';
  if (/détruit|dissipé|purifié|incinéré|tiennent|protégé|soigne|\+\d+ Pop|bloque|améliorée|passent sans voir|endormi/i.test(text)) return 'good';
  return 'neutral';
}
