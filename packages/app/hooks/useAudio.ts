import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { getPrefs, setPrefs, subscribePrefs, usePrefs } from './usePrefs';

// ============================================================
// Musique et bruitages. Un seul lecteur de musique pour toute
// l'application : couper le son le coupe partout.
// ============================================================

const MUSIC = {
  menu: require('../assets/audio/music_menu.mp3'),
  day_calm: require('../assets/audio/music_day_calm.mp3'),
  day_tense: require('../assets/audio/music_day_tense.mp3'),
  night_combat: require('../assets/audio/music_night_combat.mp3'),
  night_intense: require('../assets/audio/music_night_intense.mp3'),
  vn_peaceful: require('../assets/audio/music_vn_peaceful.mp3'),
  vn_dramatic: require('../assets/audio/music_vn_dramatic.mp3'),
  victory: require('../assets/audio/music_victory.mp3'),
  defeat: require('../assets/audio/music_defeat.mp3'),
};

const SFX = {
  ward_place: require('../assets/audio/sfx_ward_place.mp3'),
  ward_activate: require('../assets/audio/sfx_ward_activate.mp3'),
  demon_spawn: require('../assets/audio/sfx_demon_spawn.mp3'),
  demon_die: require('../assets/audio/sfx_demon_die.mp3'),
  damage: require('../assets/audio/sfx_damage.mp3'),
  heal: require('../assets/audio/sfx_heal.mp3'),
  night_fall: require('../assets/audio/sfx_night_fall.mp3'),
  dawn: require('../assets/audio/sfx_dawn.mp3'),
  choice: require('../assets/audio/sfx_choice.mp3'),
  text_advance: require('../assets/audio/sfx_text_advance.mp3'),
  button: require('../assets/audio/sfx_button.mp3'),
};

export type MusicTrack = keyof typeof MUSIC;
export type SfxTrack = keyof typeof SFX;

const MUSIC_VOLUME = 0.35;
const SFX_VOLUME = 0.6;

let music: AudioPlayer | null = null;
let wanted: MusicTrack | null = null;
let request = 0;
// Les navigateurs refusent le son avant le premier geste du joueur
let unlocked = Platform.OS !== 'web';
const sfxPlayers: Partial<Record<SfxTrack, AudioPlayer>> = {};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => {});

/** Une erreur audio (navigateur, fichier) ne doit jamais interrompre le jeu. */
function quietly(run: () => unknown): void {
  try {
    const result = run();
    if (result instanceof Promise) result.catch(() => {});
  } catch {
    // silencieux
  }
}

export function playMusic(track: MusicTrack): void {
  if (wanted === track) return;
  wanted = track;
  void switchMusic();
}

export function stopMusic(): void {
  wanted = null;
  void switchMusic();
}

async function switchMusic(): Promise<void> {
  const mine = ++request;
  const old = music;
  music = null;
  if (old) {
    for (let step = 5; step >= 0 && !getPrefs().muted; step--) {
      quietly(() => { old.volume = (MUSIC_VOLUME * step) / 5; });
      await sleep(60);
    }
    quietly(() => old.pause());
    quietly(() => old.remove());
  }
  // Une demande plus récente a pris le relais pendant le fondu
  if (mine !== request || !wanted) return;
  const track = wanted;
  quietly(() => {
    const player = createAudioPlayer(MUSIC[track]);
    player.loop = true;
    player.volume = MUSIC_VOLUME;
    music = player;
    if (unlocked && !getPrefs().muted) player.play();
  });
}

export function playSfx(sfx: SfxTrack): void {
  if (!unlocked || getPrefs().muted) return;
  quietly(async () => {
    const player = (sfxPlayers[sfx] ??= createAudioPlayer(SFX[sfx]));
    player.volume = SFX_VOLUME;
    await player.seekTo(0);
    player.play();
  });
}

let wasMuted = getPrefs().muted;
subscribePrefs(() => {
  const { muted } = getPrefs();
  if (muted === wasMuted) return;
  wasMuted = muted;
  quietly(() => (muted || !unlocked ? music?.pause() : music?.play()));
});

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('pointerup', () => {
    unlocked = true;
    if (!getPrefs().muted) quietly(() => music?.play());
  }, { once: true });
}

const toggleMute = () => setPrefs({ muted: !getPrefs().muted });

export function useAudio() {
  const { muted } = usePrefs();
  return { playMusic, playSfx, stopMusic, toggleMute, muted };
}
