import type { HeroId } from '../../engine/src/warded/types';

export interface HeroInfo {
  name: string;
  color: string;
  icon: string;
  lore?: string;
  gameplay?: string;
}

const GOLD = '#FFD740';
const RED = '#FF6B6B';
const VIOLET = '#A98BFF';
const GREEN = '#69F0AE';

/** Présentation des héros, commune à la campagne, au choix du héros et à la partie. */
export const HERO_INFO: Record<HeroId, HeroInfo> = {
  arlen_young: { name: 'Arlen Bales', color: GOLD, icon: '🏃' },
  leesha_young: { name: 'Leesha Paper', color: GREEN, icon: '🌿' },
  jardir_young: { name: 'Ahmann Jardir', color: RED, icon: '🔱' },
  rojer_young: { name: 'Rojer Inn', color: VIOLET, icon: '🎵' },
  arlen: {
    name: 'Arlen, l\'Homme-Rune', color: GOLD, icon: '⚔',
    lore: 'Le premier homme depuis des générations à affronter les démons la nuit. Les runes tatouées sur son corps lui donnent une force surnaturelle.',
    gameplay: 'Guerrier solitaire. Chaque démon tué à ses côtés lui donne une Charge. Le Poing runé frappe d\'autant plus fort, et à 5 Charges la Marche-brume le téléporte.',
  },
  jardir: {
    name: 'Jardir, Shar\'Dama Ka', color: RED, icon: '👑',
    lore: 'Chef de guerre de Krasia, il mène ses Sharum au combat chaque nuit avec une ferveur divine.',
    gameplay: 'Commandant. Il place le jour des guerriers qui se battent seuls la nuit. La Couronne de Kaji les renforce tous.',
  },
  rojer: {
    name: 'Rojer, le Sorcier au violon', color: VIOLET, icon: '🎻',
    lore: 'Jongleur à la main mutilée. Son violon envoûte les démons, et personne ne sait expliquer pourquoi.',
    gameplay: 'Contrôle. Il prépare le jour une chanson pour chacune des trois vagues. Trois chansons différentes renforcent la dernière.',
  },
  leesha: {
    name: 'Leesha, l\'Herboriste', color: GREEN, icon: '🧪',
    lore: 'L\'herboriste du Creux du Coupeur a percé les secrets des plantes, du feu et des os de démons.',
    gameplay: 'Soutien. Elle fabrique potions, crache-feu et cercles d\'interdiction. Le Grand cercle pose une rune temporaire partout.',
  },
};
