import type { ImageSourcePropType } from 'react-native';

// ============================================================
// Toutes les images du jeu, importées à un seul endroit.
// ============================================================

export const BG_DAY = require('./assets/images/bg_day.webp');
export const BG_NIGHT = require('./assets/images/bg_night.webp');
export const MAP_THESA = require('./assets/images/map_thesa.webp');

/** Runes */
export const WARD_IMAGES: Record<string, ImageSourcePropType> = {
  bone: require('./assets/images/ward_bone.webp'),
  fire: require('./assets/images/ward_fire.webp'),
  frost: require('./assets/images/ward_frost.webp'),
  impact: require('./assets/images/ward_impact.webp'),
  light: require('./assets/images/ward_light.webp'),
  mind: require('./assets/images/ward_mind.webp'),
  stone: require('./assets/images/ward_stone.webp'),
  unsight: require('./assets/images/ward_unsight.webp'),
  wind: require('./assets/images/ward_wind.webp'),
};

/** Runes améliorées, quand une illustration existe */
export const WARD_IMAGES_ENHANCED: Record<string, ImageSourcePropType> = {
  fire: require('./assets/images/ward_fire_enhanced.webp'),
  stone: require('./assets/images/ward_stone_enhanced.webp'),
  wind: require('./assets/images/ward_wind_enhanced.webp'),
};

/** Démons */
export const DEMON_IMAGES: Record<string, ImageSourcePropType> = {
  flame: require('./assets/images/demon_flame.webp'),
  mind: require('./assets/images/demon_mind.webp'),
  rock: require('./assets/images/demon_rock.webp'),
  water: require('./assets/images/demon_water.webp'),
  wind: require('./assets/images/demon_wind.webp'),
  wood: require('./assets/images/demon_wood.webp'),
};

/** Lieux de la carte */
export const LOCATION_IMAGES: Record<string, ImageSourcePropType> = {
  cutters_hollow: require('./assets/images/loc_cutters_hollow.webp'),
  desert_spear: require('./assets/images/loc_desert_spear.webp'),
  lakton: require('./assets/images/loc_lakton.webp'),
  miln: require('./assets/images/loc_miln.webp'),
};

/** Portraits des héros */
export const HERO_IMAGES: Record<string, ImageSourcePropType> = {
  arlen: require('./assets/images/hero_arlen.webp'),
  arlen_young: require('./assets/images/hero_arlen_young.webp'),
  jardir: require('./assets/images/hero_jardir.webp'),
  jardir_young: require('./assets/images/hero_jardir_young.webp'),
  leesha: require('./assets/images/hero_leesha.webp'),
  leesha_young: require('./assets/images/hero_leesha_young.webp'),
  rojer: require('./assets/images/hero_rojer.webp'),
  rojer_young: require('./assets/images/hero_rojer_young.webp'),
};

/** Décors des dialogues : la clé est celle du champ « background » des chapitres */
export const SCENE_IMAGES: Record<string, ImageSourcePropType> = {
  angiers_archives: require('./assets/images/scene_angiers_archives.webp'),
  angiers_woods: require('./assets/images/scene_angiers_woods.webp'),
  anoch_sun: require('./assets/images/scene_anoch_sun.webp'),
  anoch_sun_chamber: require('./assets/images/scene_anoch_sun_chamber.webp'),
  arlen_running_night: require('./assets/images/scene_arlen_running_night.webp'),
  arlen_tattoo: require('./assets/images/scene_arlen_tattoo.webp'),
  arlen_warded_man: require('./assets/images/scene_arlen_warded_man.webp'),
  arrick_drunk: require('./assets/images/scene_arrick_drunk.webp'),
  bone_runes: require('./assets/images/scene_bone_runes.webp'),
  bruna_hut: require('./assets/images/scene_bruna_hut.webp'),
  bruna_teaching: require('./assets/images/scene_bruna_teaching.webp'),
  dama_ting_tent: require('./assets/images/scene_dama_ting_tent.webp'),
  dawn_victory: require('./assets/images/scene_dawn_victory.webp'),
  demon_attack_house: require('./assets/images/scene_demon_attack_house.webp'),
  demons_rising: require('./assets/images/scene_demons_rising.webp'),
  desert: require('./assets/images/scene_desert.webp'),
  destroyed_riverbridge: require('./assets/images/scene_destroyed_riverbridge.webp'),
  dying_bruna: require('./assets/images/scene_dying_bruna.webp'),
  father_juggler: require('./assets/images/scene_father_juggler.webp'),
  forest_burning: require('./assets/images/scene_forest_burning.webp'),
  forest_village: require('./assets/images/scene_forest_village.webp'),
  fort_miln: require('./assets/images/scene_fort_miln.webp'),
  herbalist_hut: require('./assets/images/scene_herbalist_hut.webp'),
  inevera_prophecy: require('./assets/images/scene_inevera_prophecy.webp'),
  inn: require('./assets/images/scene_inn.webp'),
  inn_jongleur: require('./assets/images/scene_inn_jongleur.webp'),
  jeph_paralyzed: require('./assets/images/scene_jeph_paralyzed.webp'),
  kaji_spear: require('./assets/images/scene_kaji_spear.webp'),
  krasia: require('./assets/images/scene_krasia.webp'),
  krasia_camp: require('./assets/images/scene_krasia_camp.webp'),
  labyrinth_corridor: require('./assets/images/scene_labyrinth_corridor.webp'),
  leesha_studying: require('./assets/images/scene_leesha_studying.webp'),
  library: require('./assets/images/scene_library.webp'),
  maze: require('./assets/images/scene_maze.webp'),
  merchant: require('./assets/images/scene_merchant.webp'),
  messenger: require('./assets/images/scene_messenger.webp'),
  miln: require('./assets/images/scene_miln.webp'),
  nightfall: require('./assets/images/scene_nightfall.webp'),
  rain_runes: require('./assets/images/scene_rain_runes.webp'),
  rain_storm_village: require('./assets/images/scene_rain_storm_village.webp'),
  refugee_camp_night: require('./assets/images/scene_refugee_camp_night.webp'),
  refugees: require('./assets/images/scene_refugees.webp'),
  road: require('./assets/images/scene_road.webp'),
  rojer_orphan: require('./assets/images/scene_rojer_orphan.webp'),
  rojer_violin: require('./assets/images/scene_rojer_violin.webp'),
  ruins: require('./assets/images/scene_ruins.webp'),
  sharak_ka_army: require('./assets/images/scene_sharak_ka_army.webp'),
  silvy_at_dusk: require('./assets/images/scene_silvy_at_dusk.webp'),
  stone_circle_camp: require('./assets/images/scene_stone_circle_camp.webp'),
  storm: require('./assets/images/scene_storm.webp'),
  sunrise_village: require('./assets/images/scene_sunrise_village.webp'),
  village_burning: require('./assets/images/scene_village_burning.webp'),
  village_siege: require('./assets/images/scene_village_siege.webp'),
  village_sunset: require('./assets/images/scene_village_sunset.webp'),
  ward_book: require('./assets/images/scene_ward_book.webp'),
  wards_breaking: require('./assets/images/scene_wards_breaking.webp'),
  young_arlen_choice: require('./assets/images/scene_young_arlen_choice.webp'),
};

/** Personnages des dialogues. Les variantes d'émotion (sprite_*_angry…) ne sont pas
 * utilisées : elles ne ressemblent pas assez au portrait de base. */
export const SPRITES: Record<string, ImageSourcePropType> = {
  arlen_young: require('./assets/images/sprite_arlen_young.webp'),
  jeph: require('./assets/images/sprite_jeph.webp'),
  silvy: require('./assets/images/sprite_silvy.webp'),
  ragen: require('./assets/images/sprite_ragen.webp'),
  refugee: require('./assets/images/sprite_refugee.webp'),
  bruna: require('./assets/images/sprite_bruna.webp'),
  drillmaster: require('./assets/images/sprite_drillmaster.webp'),
  arrick: require('./assets/images/sprite_arrick.webp'),
  leesha_young: require('./assets/images/sprite_leesha_young.webp'),
  jardir_young: require('./assets/images/sprite_jardir_young.webp'),
  rojer_young: require('./assets/images/sprite_rojer_young.webp'),
  arlen: require('./assets/images/hero_arlen.webp'),
  jardir: require('./assets/images/hero_jardir.webp'),
  rojer: require('./assets/images/hero_rojer.webp'),
  leesha: require('./assets/images/hero_leesha.webp'),
};
