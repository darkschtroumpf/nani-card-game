// ============================================================
// The Warded Man: Sharak Ka — Constants & Data
// ============================================================

import type { CampaignEffect } from './campaign-types';
import type {
  LocationId, MapPosition, TerrainType, WardType, WardCombo, TripleWardCombo, DemonType,
  DemonSurgeType, ResourceType, HeroId, SongType, Consumable,
  WardLinkProfile, MeshTier, Difficulty,
} from './types';

// --- Map ---

export const LOCATIONS: { id: LocationId; name: string; position: MapPosition; terrain: TerrainType; primaryResource: ResourceType; secondaryFoodTurn: 'odd' | 'even' | null; startPop: number }[] = [
  { id: 'desert_spear', name: 'Lance du Désert', position: 'north', terrain: 'desert', primaryResource: 'ink', secondaryFoodTurn: null, startPop: 6 },
  { id: 'cutters_hollow', name: 'Le Creux du Coupeur', position: 'west', terrain: 'forest', primaryResource: 'wood', secondaryFoodTurn: 'odd', startPop: 6 },
  { id: 'lakton', name: 'Lakton', position: 'east', terrain: 'lake', primaryResource: 'food', secondaryFoodTurn: null, startPop: 5 },
  { id: 'miln', name: 'Fort Miln', position: 'south', terrain: 'mountain', primaryResource: 'ink', secondaryFoodTurn: 'even', startPop: 6 },
];

export const ADJACENCY: Record<LocationId, LocationId[]> = {
  desert_spear: ['cutters_hollow', 'lakton'],
  cutters_hollow: ['desert_spear', 'miln'],
  lakton: ['desert_spear', 'miln'],
  miln: ['cutters_hollow', 'lakton'],
};

// --- Wards ---

export const WARD_TYPES: WardType[] = ['fire', 'stone', 'wind', 'light', 'bone', 'frost', 'impact', 'mind', 'unsight'];

export const WARD_COSTS: Record<WardType, { wood: number; ink: number; food: number }> = {
  fire: { wood: 1, ink: 0, food: 0 },
  stone: { wood: 1, ink: 0, food: 0 },
  wind: { wood: 0, ink: 1, food: 0 },
  light: { wood: 0, ink: 1, food: 0 },
  bone: { wood: 1, ink: 1, food: 0 },
  frost: { wood: 0, ink: 1, food: 0 },
  impact: { wood: 1, ink: 0, food: 0 },
  mind: { wood: 0, ink: 1, food: 1 },
  unsight: { wood: 0, ink: 2, food: 0 },
};

// --- Ward Link Profiles (chain mechanic) ---
// Each ward has asymmetric connection values: left (incoming) and right (outgoing).
// Connection strength between adjacent wards = min(left_ward.rightLinks, right_ward.leftLinks).
// Thematic logic:
//   Stone: solid both sides (2/2)
//   Wind:  weak entry, strong exit — wind flows through (1/3)
//   Fire:  absorbs energy in, burns output (3/1)
//   Light: balanced radiance (2/2)
//   Bone:  fragile organic connections (1/1)

export const WARD_LINK_PROFILES: Record<WardType, WardLinkProfile> = {
  stone: { leftLinks: 2, rightLinks: 2 },
  wind:  { leftLinks: 1, rightLinks: 3 },
  fire:  { leftLinks: 3, rightLinks: 1 },
  light: { leftLinks: 2, rightLinks: 2 },
  bone:  { leftLinks: 1, rightLinks: 1 },
  frost: { leftLinks: 2, rightLinks: 2 },
  impact: { leftLinks: 3, rightLinks: 1 },
  mind:  { leftLinks: 1, rightLinks: 3 },
  unsight: { leftLinks: 1, rightLinks: 1 },
};

// --- Mesh Tier Thresholds ---
// Mesh strength = sum of link connections at a location.
export const MESH_TIERS: { min: number; max: number; tier: MeshTier; label: string }[] = [
  { min: 0, max: 0, tier: 'fragile', label: 'Fragile' },
  { min: 1, max: 2, tier: 'normal', label: 'Normal' },
  { min: 3, max: 4, tier: 'reinforced', label: 'Renforcé' },
  { min: 5, max: 99, tier: 'fortified', label: 'Fortifié' },
];

// --- Chapter Ward Progression (25 chapters, 6 acts + final) ---
// Act 1 (1-4): stone+wind | Act 2 (5-8): +fire | Act 3 (9-12): +light, fire kills
// Act 4 (13-16): +bone, triples | Act 5-6 (17-24): all | Final (25): all
export const CHAPTER_WARD_AVAILABILITY: Record<number, WardType[]> = {
  // Act 1
  1: ['stone', 'wind'], 2: ['stone', 'wind'], 3: ['stone', 'wind'], 4: ['stone', 'wind'],
  // Act 2
  5: ['stone', 'wind', 'fire'], 6: ['stone', 'wind', 'fire'], 7: ['stone', 'wind', 'fire'], 8: ['stone', 'wind', 'fire'],
  // Act 3: + light, frost (all defensive)
  9: ['stone', 'wind', 'fire', 'light', 'frost'], 10: ['stone', 'wind', 'fire', 'light', 'frost'],
  11: ['stone', 'wind', 'fire', 'light', 'frost'], 12: ['stone', 'wind', 'fire', 'light', 'frost'],
  // Act 4: + bone, impact (Anoch Sun — fire becomes lethal, combat wards unlocked)
  13: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact'],
  14: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact'],
  15: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact'],
  16: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact'],
  // Act 5: + mind
  17: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind'],
  18: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind'],
  19: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind'],
  20: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind'],
  // Act 6: + unsight (all 9)
  21: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind', 'unsight'],
  22: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind', 'unsight'],
  23: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind', 'unsight'],
  24: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind', 'unsight'],
  25: ['stone', 'wind', 'fire', 'light', 'frost', 'bone', 'impact', 'mind', 'unsight'],
};
export const CHAPTER_FIRE_CAN_KILL = 13;    // fire deals lethal damage from Act 4 (Anoch Sun)
export const CHAPTER_TRIPLE_COMBOS = 13;    // triple combos unlock at Act 4+

// --- Équilibrage (mesuré avec `npm run balance`) ---
export const STONE_DEFENSE = 2;      // passif d'une rune de Pierre
export const BULWARK_DEFENSE = 2;    // Rempart : défense ajoutée à chaque vague
export const DAWN_POP_RECOVERY = 2;   // habitants soignés à l'aube dans chaque lieu debout
export const MAX_WARD_POWER = 4;     // plafond du bonus de dégâts gagné en montant de niveau
export const MAX_DEMONS_PER_WAVE = 16;
export const MIND_DEMON_CHAPTER = 17; // chapitre (ou nuit) à partir duquel l'esprit attaque
export const FINAL_BOSS_BONUS = 4;   // force ajoutée au démon de l'esprit de la dernière vague

/** Défense permanente apportée par un combo tant que ses runes tiennent. */
export const COMBO_PASSIVE_DEFENSE: Record<string, number> = {
  Forteresse: 2, Sentinelle: 1, 'Révélation': 1, Permafrost: 1, 'Séisme': 1,
  Cataclysme: 2, 'Bastion Éternel': 2,
};

/** Valeur moyenne d'une rune par vague, pour estimer la menace affichée le jour. */
export const EXPECTED_WARD_VALUE: Record<WardType, number> = {
  fire: 3, stone: 1, wind: 2, light: 1, bone: 1, frost: 4, impact: 3, mind: 1, unsight: 3,
};

// Effets des runes
export const WARD_PASSIVES: Record<WardType, string> = {
  fire: 'Affaiblit les démons du lieu à chaque vague',
  stone: '+2 défense',
  wind: 'Repousse 1 démon vers un lieu voisin',
  light: 'Révèle les démons du lieu',
  bone: 'Soigne 1 habitant à l\'aube',
  frost: 'Affaiblit le démon le plus fort (-1 force)',
  impact: 'Repousse 1 démon, même un démon de vent',
  mind: 'Bloque 1 attaque mentale contre le héros',
  unsight: 'Une chance sur quatre d\'égarer 1 démon',
};

export const WARD_ACTIVES: Record<WardType, { name: string; effect: string }> = {
  fire: { name: 'Brasier', effect: '-3 force au démon le plus fort (-2 avant les runes de combat)' },
  stone: { name: 'Rempart', effect: '+2 défense à chaque vague' },
  wind: { name: 'Bourrasque', effect: 'Repousse encore 1 démon' },
  light: { name: 'Éclat', effect: '-1 force à tous les démons' },
  bone: { name: 'Soin', effect: 'Soigne 1 habitant à chaque vague' },
  frost: { name: 'Gel', effect: 'Fige le démon le plus fort : il n\'attaque pas' },
  impact: { name: 'Fracas', effect: '-2 force au plus fort, puis le repousse' },
  mind: { name: 'Volonté', effect: 'Étourdit le démon de l\'esprit, sinon +1 défense' },
  unsight: { name: 'Voile', effect: '1 démon perd la trace du lieu' },
};

// --- Ward Combos (directional — order matters!) ---
// Combo triggers when wards[0] is LEFT of wards[1] with bond >= minBondStrength.
// Bond = min(left_ward.rightLinks, right_ward.leftLinks).
// Reference: Wind→Fire=3, Wind→Stone=2, Stone→Fire=2, Stone↔Light=2,
//            Light→Fire=2, Wind→Light=2, Fire→anything=1, Bone→anything=1

export const WARD_COMBOS: WardCombo[] = [
  // Wind combos (strong outgoing R=3)
  { name: 'Inferno', wards: ['wind', 'fire'], minBondStrength: 2, unlockedAtChapter: 3,
    passiveEffect: 'Le Feu touche aussi les lieux voisins', activeEffect: '-2 force à tous les démons, -1 chez les voisins', activeName: 'Tempête de Feu' },
  { name: 'Forteresse', wards: ['wind', 'stone'], minBondStrength: 2, unlockedAtChapter: 1,
    passiveEffect: '+2 défense', activeEffect: '+4 défense à chaque vague', activeName: 'Rempart' },
  { name: 'Tempête', wards: ['wind', 'light'], minBondStrength: 2, unlockedAtChapter: 4,
    passiveEffect: 'Révèle les démons du lieu', activeEffect: 'Repousse 2 démons', activeName: 'Ouragan' },
  { name: 'Renouveau', wards: ['wind', 'bone'], minBondStrength: 1, unlockedAtChapter: 6,
    passiveEffect: 'Soigne 1 habitant quand un démon est repoussé', activeEffect: 'Soigne 1 habitant partout, repousse 1 démon', activeName: 'Restauration' },

  // Stone combos (solid both sides L=2/R=2)
  { name: 'Magma', wards: ['stone', 'fire'], minBondStrength: 2, unlockedAtChapter: 3,
    passiveEffect: 'Feu +1 dégât', activeEffect: '-4 force au plus fort, +2 défense', activeName: 'Éruption' },
  { name: 'Sentinelle', wards: ['stone', 'light'], minBondStrength: 2, unlockedAtChapter: 4,
    passiveEffect: '+1 défense, révèle les démons', activeEffect: '+2 défense, -1 force aux démons révélés', activeName: 'Jugement' },
  { name: 'Sanctuaire', wards: ['stone', 'bone'], minBondStrength: 1, unlockedAtChapter: 6,
    passiveEffect: 'Soigne 1 habitant à chaque vague', activeEffect: 'Soigne 2 habitants, +3 défense', activeName: 'Refuge' },

  // Light combos (balanced L=2/R=2)
  { name: 'Phare', wards: ['light', 'fire'], minBondStrength: 2, unlockedAtChapter: 4,
    passiveEffect: 'Chaque démon tué par le Feu rapporte 1 ressource', activeEffect: '-2 force à tous, révèle tout', activeName: 'Éclat Solaire' },
  { name: 'Révélation', wards: ['light', 'stone'], minBondStrength: 2, unlockedAtChapter: 4,
    passiveEffect: '+1 défense, révèle les démons', activeEffect: '+2 défense, -1 force aux démons révélés', activeName: 'Illumination' },
  { name: 'Consécration', wards: ['light', 'bone'], minBondStrength: 1, unlockedAtChapter: 6,
    passiveEffect: 'Soigne 1 PV au héros s\'il est présent', activeEffect: 'Purifie les démons de force 2 ou moins', activeName: 'Purification' },

  // Bone combos (fragile L=1/R=1 — only 1-bond combos)
  { name: 'Bûcher', wards: ['bone', 'fire'], minBondStrength: 1, unlockedAtChapter: 6,
    passiveEffect: 'Chaque démon tué par le Feu soigne 1 habitant', activeEffect: '-2 force à tous, soigne 1 habitant par démon tué', activeName: 'Crémation' },

  // Reverse combos (weaker — Fire/Bone on left have low rightLinks)
  { name: 'Déviation', wards: ['stone', 'wind'], minBondStrength: 1, unlockedAtChapter: 1,
    passiveEffect: 'Le Vent repousse 1 démon de plus', activeEffect: 'Repousse 2 démons', activeName: 'Bourrasque' },
  { name: 'Soufflet', wards: ['fire', 'wind'], minBondStrength: 1, unlockedAtChapter: 3,
    passiveEffect: 'Feu +2 dégâts, mais le Vent ne repousse plus', activeEffect: '-4 force au démon le plus fort', activeName: 'Brasier' },
  { name: 'Forge', wards: ['fire', 'stone'], minBondStrength: 1, unlockedAtChapter: 3,
    passiveEffect: 'Feu +1 dégât', activeEffect: '-3 force au plus fort, +2 défense', activeName: 'Forge' },

  // Frost combos (Act 3+)
  { name: 'Brume', wards: ['wind', 'frost'], minBondStrength: 2, unlockedAtChapter: 9,
    passiveEffect: '-1 force à tous les démons', activeEffect: 'Fige les 2 démons les plus forts', activeName: 'Blizzard' },
  { name: 'Permafrost', wards: ['stone', 'frost'], minBondStrength: 2, unlockedAtChapter: 9,
    passiveEffect: '+1 défense, -1 force à tous les démons', activeEffect: '+2 défense, fige le démon le plus fort', activeName: 'Glacier' },
  { name: 'Aurore', wards: ['light', 'frost'], minBondStrength: 2, unlockedAtChapter: 9,
    passiveEffect: 'Révèle les démons, affaiblit le plus fort', activeEffect: 'Fige les démons de force 2 ou moins', activeName: 'Aube Glaciale' },

  // Impact combos (Act 4+)
  { name: 'Séisme', wards: ['stone', 'impact'], minBondStrength: 2, unlockedAtChapter: 13,
    passiveEffect: '+1 défense, repousse 1 démon', activeEffect: '-1 force à tous, repousse 2 démons', activeName: 'Tremblement' },
  { name: 'Volcan', wards: ['fire', 'impact'], minBondStrength: 1, unlockedAtChapter: 13,
    passiveEffect: 'Feu +2 dégâts', activeEffect: '-4 force au plus fort, puis le repousse', activeName: 'Éruption Volcanique' },

  // Mind combos (Act 5+)
  { name: 'Sérénité', wards: ['light', 'mind'], minBondStrength: 1, unlockedAtChapter: 17,
    passiveEffect: 'Protège le héros d\'une attaque mentale', activeEffect: '+2 défense, étourdit le démon de l\'esprit', activeName: 'Paix Intérieure' },
  { name: 'Résonance', wards: ['bone', 'mind'], minBondStrength: 1, unlockedAtChapter: 17,
    passiveEffect: 'Soigne 1 PV au héros à chaque vague', activeEffect: 'Absorbe la force du démon de l\'esprit (+2 PV)', activeName: 'Absorption' },
];

// --- Triple Ward Combos (3 wards in specific order, chapter 13+) ---
export const TRIPLE_WARD_COMBOS: TripleWardCombo[] = [
  { name: 'Cataclysme', wards: ['wind', 'stone', 'fire'], minTotalMesh: 4, unlockedAtChapter: 13,
    passiveEffect: '-2 force à tous, +2 défense', activeEffect: '-5 force au plus fort, +4 défense, repousse 2 démons', activeName: 'Cataclysme' },
  { name: 'Lumière Divine', wards: ['light', 'fire', 'bone'], minTotalMesh: 3, unlockedAtChapter: 13,
    passiveEffect: '-2 force à tous, soigne 1 habitant', activeEffect: '-3 force à tous, soigne 2 habitants', activeName: 'Lumière Divine' },
  { name: 'Grand Sanctuaire', wards: ['wind', 'light', 'bone'], minTotalMesh: 3, unlockedAtChapter: 13,
    passiveEffect: 'Soigne 1 habitant, le Vent repousse 1 démon de plus', activeEffect: 'Soigne 2 habitants partout, repousse 3 démons', activeName: 'Grande Restauration' },
  { name: 'Bastion Éternel', wards: ['stone', 'fire', 'bone'], minTotalMesh: 3, unlockedAtChapter: 13,
    passiveEffect: '-2 force à tous, +2 défense, soigne 1 habitant', activeEffect: '-4 force au plus fort, +6 défense, soigne 2 habitants', activeName: 'Dernier Rempart' },
  { name: 'Nexus', wards: ['wind', 'fire', 'light'], minTotalMesh: 4, unlockedAtChapter: 13,
    passiveEffect: '-1 force ici et chez les voisins, révèle tout', activeEffect: '-2 force ici et chez les voisins', activeName: 'Apocalypse' },
];

// --- Demons ---

export const DEMON_TYPES: {
  type: DemonType;
  baseStrength: number;
  targeting: string;
  special: string;
  isLocked: boolean;
  isBoss: boolean;
  introducedChapter: number;
}[] = [
  { type: 'flame', baseStrength: 3, targeting: 'Partout', special: 'Détruit 1 ressource quand il touche', isLocked: false, isBoss: false, introducedChapter: 1 },
  { type: 'wood', baseStrength: 4, targeting: 'Forêts', special: 'Subit le double des dégâts du Feu', isLocked: false, isBoss: false, introducedChapter: 1 },
  { type: 'wind', baseStrength: 1, targeting: 'Plaines et déserts surtout', special: 'Vient par deux, insensible aux runes de Vent', isLocked: false, isBoss: false, introducedChapter: 2 },
  { type: 'water', baseStrength: 3, targeting: 'Lacs et rivières', special: 'Divise la défense par 2, impossible à repousser', isLocked: true, isBoss: false, introducedChapter: 3 },
  { type: 'rock', baseStrength: 4, targeting: 'Montagnes et souterrains', special: 'Ignore 1 point de défense', isLocked: false, isBoss: false, introducedChapter: 4 },
  { type: 'mind', baseStrength: 5, targeting: 'Le lieu où se tient le héros', special: 'Inflige 2 dégâts directs au héros, impossible à repousser', isLocked: false, isBoss: true, introducedChapter: 7 },
];

// Demons per wave by night number
// Reduced demon counts for better balance (was: 3,4,5,6...)
export const DEMONS_PER_WAVE: Record<number, number> = {
  1: 3, 2: 3, 3: 3, 4: 4, 5: 4, 6: 5, 7: 5, 8: 6, 9: 6, 10: 7, 11: 8, 12: 9,
};

// Terrain → demon type affinity (which demons are attracted to which terrain)
// Based on The Warded Man lore:
// Flame demons: everywhere (common), Wood demons: forests, Wind demons: plains/desert
// Water demons: lakes/rivers, Rock demons: mountains/underground, Mind demons: follow hero
export const TERRAIN_DEMON_AFFINITY: Record<TerrainType, { primary: DemonType[]; secondary: DemonType[] }> = {
  plains:      { primary: ['flame', 'wind'],  secondary: ['wood'] },
  forest:      { primary: ['wood', 'flame'],  secondary: ['wind'] },
  lake:        { primary: ['water', 'flame'], secondary: ['wind'] },
  mountain:    { primary: ['rock', 'flame'],  secondary: ['wind'] },
  desert:      { primary: ['flame', 'wind'],  secondary: ['rock'] },
  underground: { primary: ['rock', 'flame'],  secondary: ['wind'] },
};

// --- Demon Surges ---

export const QUICK_MODE_SURGES: DemonSurgeType[] = [
  'blood_moon', 'rising_tide', 'warding_blight', 'mist_shroud', 'night_of_courage',
];

export const CAMPAIGN_SURGES: DemonSurgeType[] = [
  'blood_moon', 'rising_tide', 'warding_blight', 'swarming_dark',
  'demon_frenzy', 'coreling_prince', 'mist_shroud', 'night_of_courage',
];

// --- Heroes ---

export const HEROES: {
  id: HeroId;
  name: string;
  title: string;
  ap: number;
  hp: number;
  passive: string;
  signatureName: string;
  signatureEffect: string;
  signatureCost: { ki?: number; focus?: number; ap?: number };
  waveAbility: string;
}[] = [
  {
    id: 'arlen_young', name: 'Arlen (jeune)', title: 'Le garçon de Ruisseau de Tibbet',
    ap: 4, hp: 6,
    passive: 'Témérité: Arlen est jeune et faible, mais courageux. Il peut attirer les démons pour protéger les autres.',
    signatureName: 'Leurre',
    signatureEffect: 'Attire 1 démon non-boss d\'un lieu adjacent vers la Présence. Peut être utilisé 1 fois par vague.',
    signatureCost: {},
    waveAbility: 'Cri de défi: Attire 1 démon supplémentaire vers la Présence, réduisant la pression sur les autres lieux.',
  },
  {
    id: 'arlen', name: 'Arlen Bales', title: 'L\'Homme-Rune',
    ap: 6, hp: 9,
    passive: 'Chair runée : commence chaque nuit avec 1 Charge. +1 Charge par démon tué à ses côtés, +1 quand il encaisse des dégâts.',
    signatureName: 'Marche-brume',
    signatureEffect: 'À 5 Charges, Arlen se téléporte dans n\'importe quel lieu. La Charge retombe à 0.',
    signatureCost: {},
    waveAbility: 'Poing runé : retire au démon le plus fort autant de force que tu as de Charges, sans les consommer.',
  },
  {
    id: 'jardir_young', name: 'Jardir (nie\'Sharum)', title: 'Recrue du Labyrinthe',
    ap: 5, hp: 6,
    passive: 'Entraînement: Jardir est un jeune guerrier du Labyrinthe. Il sait se battre à la lance mais n\'a pas encore de troupes.',
    signatureName: 'Coup de Lance',
    signatureEffect: 'Inflige 2 dégâts à 1 démon à la Présence. Utilisable 1 fois par vague.',
    signatureCost: {},
    waveAbility: 'Coup de Lance: 2 dégâts au démon le plus fort à la Présence.',
  },
  {
    id: 'jardir', name: 'Ahmann Jardir', title: 'Shar\'Dama Ka',
    ap: 5, hp: 7,
    passive: 'Chef des Sharum : le jour, place des guerriers (force 2) pour 1 PA chacun. Ils se battent seuls la nuit.',
    signatureName: 'Couronne de Kaji',
    signatureEffect: 'Tous les guerriers gagnent +2 force. Ils restent en place tant qu\'ils survivent.',
    signatureCost: { ap: 2 },
    waveAbility: 'Ralliement : un guerrier à tes côtés remonte au moins à 3 force.',
  },
  {
    id: 'rojer_young', name: 'Rojer (apprenti)', title: 'Apprenti Jongleur',
    ap: 4, hp: 6,
    passive: 'Instinct musical: Rojer découvre que sa musique affecte les démons. Un pouvoir encore incontrôlé.',
    signatureName: 'Mélodie Instinctive',
    signatureEffect: 'Réduit la force d\'1 démon à la Présence de 2. Utilisable 1 fois par vague.',
    signatureCost: {},
    waveAbility: 'Mélodie Instinctive: -2 force au démon le plus fort à la Présence.',
  },
  {
    id: 'rojer', name: 'Rojer Inn', title: 'Le Sorcier au violon',
    ap: 5, hp: 8,
    passive: 'Tisseur de chansons : le jour, prépare une chanson par vague. Trois chansons différentes donnent l\'Harmonie : +2 défense à la vague 3.',
    signatureName: 'Symphonie des damnés',
    signatureEffect: 'Les chansons touchent tous les lieux cette nuit.',
    signatureCost: { ap: 2 },
    waveAbility: 'Charme mineur : attire vers toi 1 démon d\'un lieu voisin.',
  },
  {
    id: 'leesha_young', name: 'Leesha (apprentie)', title: 'Apprentie Herboriste',
    ap: 4, hp: 7,
    passive: 'Apprentie de Bruna: Leesha apprend les bases des herbes et des runes. Elle peut soigner, mais pas encore préparer de potions.',
    signatureName: 'Cataplasme',
    signatureEffect: 'Soigne 2 Population à un lieu. Utilisable 1 fois par vague.',
    signatureCost: {},
    waveAbility: 'Cataplasme: +2 Pop au lieu le plus endommagé à la Présence.',
  },
  {
    id: 'leesha', name: 'Leesha Paper', title: 'Herboriste du Creux',
    ap: 6, hp: 9,
    passive: 'Art des hora : le premier démon tué à chaque vague rapporte 1 Encre.',
    signatureName: 'Grand cercle de runes',
    signatureEffect: 'Pose une rune temporaire dans chaque lieu qui a un emplacement libre.',
    signatureCost: { ap: 3 },
    waveAbility: 'Triage : utilise 1 objet, une fois par vague.',
  },
];

// --- Songs (Rojer) ---

export const SONGS: { type: SongType; name: string; effect: string }[] = [
  { type: 'lullaby', name: 'Berceuse', effect: 'Endort les 2 démons les plus forts de chaque lieu' },
  { type: 'frenzy', name: 'Frénésie', effect: 'Les démons s\'entre-déchirent : -1 force chacun' },
  { type: 'the_call', name: 'L\'Appel', effect: 'Attire vers toi jusqu\'à 2 démons voisins' },
  { type: 'dissipation', name: 'Dissipation', effect: 'Dissipe 2 démons de force 2 ou moins par lieu' },
];

// --- Consumables (Leesha) ---

export const CONSUMABLE_RECIPES: { type: Consumable['type']; name: string; cost: { wood: number; ink: number; food: number }; effect: string }[] = [
  { type: 'healing_potion', name: 'Potion de soin', cost: { wood: 0, ink: 0, food: 1 }, effect: '+3 Pop dans un lieu' },
  { type: 'firespit', name: 'Crache-feu', cost: { wood: 1, ink: 0, food: 0 }, effect: '-3 force à un démon' },
  { type: 'forbiddance_circle', name: 'Cercle d\'interdiction', cost: { wood: 0, ink: 1, food: 0 }, effect: 'Protège un lieu 1 vague (2 à tes côtés)' },
  { type: 'hora_lantern', name: 'Lanterne hora', cost: { wood: 1, ink: 1, food: 0 }, effect: 'Révèle tous les démons et leur retire 1 force' },
];

// --- Quick Mode pre-placed wards ---

export const QUICK_MODE_STARTING_WARDS: { locationId: LocationId; ward: WardType }[] = [
  { locationId: 'cutters_hollow', ward: 'fire' },
  { locationId: 'miln', ward: 'wind' },
  { locationId: 'lakton', ward: 'stone' },
];

/** Le mode rapide donne accès à toutes les runes et à tous les combos. */
export const QUICK_MODE_CHAPTER = 25;

export const QUICK_MODE_NIGHTS: Record<Difficulty, number> = {
  new_moon: 2, waning: 3, midnight: 4, endless: 999,
};

// --- Random Day Events ---

export const RANDOM_DAY_EVENTS: {
  id: string;
  title: string;
  description: string;
  scene: string; // background image key
  choices: { label: string; hint: string; effects: CampaignEffect[] }[];
}[] = [
  {
    id: 'merchant', title: 'Marchand itinérant',
    description: 'Un marchand arrive par la route, la charrette pleine de fournitures rares.',
    scene: 'merchant',
    choices: [
      { label: 'Prendre l\'encre rare', hint: '+3 Encre là où tu te trouves', effects: [{ type: 'add_resources', locationId: 'presence', resource: 'ink', amount: 3 }] },
      { label: 'Prendre le bois traité', hint: '+3 Bois là où tu te trouves', effects: [{ type: 'add_resources', locationId: 'presence', resource: 'wood', amount: 3 }] },
    ],
  },
  {
    id: 'storm', title: 'Tempête',
    description: 'Le vent arrache les volets. La pluie ronge les runes les plus exposées.',
    scene: 'storm',
    choices: [
      { label: 'Abriter les runes', hint: '-1 PA, mais aucune rune ne s\'use au combat cette nuit', effects: [{ type: 'hero_ap_change', delta: -1 }, { type: 'protect_wards' }] },
      { label: 'Laisser passer l\'orage', hint: 'Toutes les runes posées perdent 1 de durabilité', effects: [{ type: 'ward_durability', delta: -1 }] },
    ],
  },
  {
    id: 'volunteer', title: 'Une paire de bras',
    description: 'Une villageoise se propose pour aider aux défenses.',
    scene: 'village_sunset',
    choices: [
      { label: 'Accepter son aide', hint: '+1 PA aujourd\'hui', effects: [{ type: 'hero_ap_change', delta: 1 }] },
      { label: 'L\'envoyer rassurer les familles', hint: '+2 Pop dans le lieu le plus fragile', effects: [{ type: 'modify_population', locationId: 'weakest', delta: 2 }] },
    ],
  },
  {
    id: 'discovery', title: 'Symbole oublié',
    description: 'En nettoyant une vieille pierre, tu découvres un tracé caché sous la mousse.',
    scene: 'ward_book',
    choices: [
      { label: 'Étudier le symbole', hint: '+1 rune au hasard en réserve', effects: [{ type: 'bonus_reserve_ward', wardType: 'random' }] },
      { label: 'Se reposer', hint: '+2 PV', effects: [{ type: 'hero_hp_change', delta: 2 }] },
    ],
  },
  {
    id: 'refugees', title: 'Réfugiés sur la route',
    description: 'Une famille a marché toute la nuit derrière une rune portative presque éteinte.',
    scene: 'refugees',
    choices: [
      { label: 'Les accueillir', hint: '+3 Pop là où tu te trouves, mais 1 démon de plus par vague cette nuit', effects: [{ type: 'modify_population', locationId: 'presence', delta: 3 }, { type: 'extra_demons', count: 1 }] },
      { label: 'Leur céder des vivres', hint: 'Ils laissent 2 Encre en remerciement', effects: [{ type: 'add_resources', locationId: 'presence', resource: 'ink', amount: 2 }] },
    ],
  },
  {
    id: 'calm', title: 'Un silence étrange',
    description: 'Pas un oiseau, pas un souffle. Les anciens disent que les chtoniens retiennent leur respiration.',
    scene: 'road',
    choices: [
      { label: 'Profiter du répit', hint: 'Démons -1 force cette nuit', effects: [{ type: 'demon_strength_bonus', bonus: -1 }] },
      { label: 'Forger sans relâche', hint: '+2 PA aujourd\'hui, -2 PV', effects: [{ type: 'hero_ap_change', delta: 2 }, { type: 'hero_hp_change', delta: -2 }] },
    ],
  },
];

// --- Swarm threshold ---

export const SWARM_THRESHOLD = 3; // 3+ demons = +1 str each

// --- Horde formation ---

export const HORDE_FORMATION_NIGHTS = 3; // fallen location forms horde after 3 nights

// --- Talent Tree ---

import type { TalentDefinition } from './types';

export const TALENTS: TalentDefinition[] = [
  // Arlen Young
  { id: 'arlen_young_t1', heroId: 'arlen_young', name: 'Endurance', description: '+1 PA par jour', cost: 2, tier: 1,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'arlen_young_t2', heroId: 'arlen_young', name: 'Courage', description: '+1 défense là où tu te tiens', cost: 4, tier: 2,
    effect: { type: 'presence_defense', value: 1 } },
  { id: 'arlen_young_t3', heroId: 'arlen_young', name: 'Volonté', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Leesha Young
  { id: 'leesha_young_t1', heroId: 'leesha_young', name: 'Herboriste', description: '+1 PV soigné à l\'aube', cost: 2, tier: 1,
    effect: { type: 'heal_dawn', value: 1 } },
  { id: 'leesha_young_t2', heroId: 'leesha_young', name: 'Science', description: '+1 PA par jour', cost: 4, tier: 2,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'leesha_young_t3', heroId: 'leesha_young', name: 'Maîtrise', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Jardir Young
  { id: 'jardir_young_t1', heroId: 'jardir_young', name: 'Discipline', description: '+2 PV max', cost: 2, tier: 1,
    effect: { type: 'hp_bonus', value: 2 } },
  { id: 'jardir_young_t2', heroId: 'jardir_young', name: 'Tactique', description: '+1 défense là où tu te tiens', cost: 4, tier: 2,
    effect: { type: 'presence_defense', value: 1 } },
  { id: 'jardir_young_t3', heroId: 'jardir_young', name: 'Foi', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Rojer Young
  { id: 'rojer_young_t1', heroId: 'rojer_young', name: 'Agilité', description: '+1 ressource par récolte', cost: 2, tier: 1,
    effect: { type: 'resource_bonus', value: 1 } },
  { id: 'rojer_young_t2', heroId: 'rojer_young', name: 'Harmonie', description: '+1 PA par jour', cost: 4, tier: 2,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'rojer_young_t3', heroId: 'rojer_young', name: 'Virtuosité', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Arlen adulte
  { id: 'arlen_t1', heroId: 'arlen', name: 'Chair runée', description: '+1 PA par jour', cost: 2, tier: 1,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'arlen_t2', heroId: 'arlen', name: 'Peau d\'encre', description: '+1 défense là où tu te tiens', cost: 4, tier: 2,
    effect: { type: 'presence_defense', value: 1 } },
  { id: 'arlen_t3', heroId: 'arlen', name: 'Homme-Rune', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Leesha adulte
  { id: 'leesha_t1', heroId: 'leesha', name: 'Remèdes', description: '+1 PV soigné à l\'aube', cost: 2, tier: 1,
    effect: { type: 'heal_dawn', value: 1 } },
  { id: 'leesha_t2', heroId: 'leesha', name: 'Savoir ancien', description: '+1 PA par jour', cost: 4, tier: 2,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'leesha_t3', heroId: 'leesha', name: 'Maître runiste', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Jardir adulte
  { id: 'jardir_t1', heroId: 'jardir', name: 'Endurci', description: '+2 PV max', cost: 2, tier: 1,
    effect: { type: 'hp_bonus', value: 2 } },
  { id: 'jardir_t2', heroId: 'jardir', name: 'Commandement', description: '+1 PA par jour', cost: 4, tier: 2,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'jardir_t3', heroId: 'jardir', name: 'Élu d\'Everam', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },

  // Rojer adulte
  { id: 'rojer_t1', heroId: 'rojer', name: 'Doigts agiles', description: '+1 ressource par récolte', cost: 2, tier: 1,
    effect: { type: 'resource_bonus', value: 1 } },
  { id: 'rojer_t2', heroId: 'rojer', name: 'Grand répertoire', description: '+1 PA par jour', cost: 4, tier: 2,
    effect: { type: 'ap_bonus', value: 1 } },
  { id: 'rojer_t3', heroId: 'rojer', name: 'Sorcier au violon', description: '+1 dégât des runes', cost: 6, tier: 3,
    effect: { type: 'ward_power', value: 1 } },
];
