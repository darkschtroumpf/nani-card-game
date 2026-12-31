import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, ImageBackground, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { warded, wardedFonts } from '../theme-warded';
import type { Difficulty, GameState, HeroId, LocationId } from '../../engine/src/warded/types';
import type { DialogueNode } from '../../engine/src/warded/campaign-types';
import { CHAPTERS } from '../../engine/src/warded/campaign-data';
import { applyCampaignEffects, getDayEvent, updateSaveAfterChapter } from '../../engine/src/warded/campaign-engine';
import { RANDOM_DAY_EVENTS } from '../../engine/src/warded/constants';
import {
  arlenMistWalk, calculateScore, fortifyLocation, getAllDirectionalCombos, jardir_deployWarrior, leesha_triage, leesha_useConsumable,
  movePresence, windRedirect,
} from '../../engine/src/warded/game';
import { eventTone, SURGE_LABELS } from '../../engine/src/warded/labels';
import { BG_DAY, BG_NIGHT, HERO_IMAGES, SCENE_IMAGES } from '../assets';
import { useAudio, type SfxTrack } from '../hooks/useAudio';
import { setPrefs, usePrefs } from '../hooks/usePrefs';
import { useWardedGame, type GameAction, type WaveReportLine } from '../hooks/useWardedGame';
import { buzz } from '../lib/haptics';
import { HERO_INFO } from '../lib/heroes';
import { clearRun, loadCampaign, loadHighScore, loadRun, saveCampaign, saveHighScore, saveRun } from '../lib/storage';
import DayPanel, { type Picking } from '../components/warded/DayPanel';
import NightPanel from '../components/warded/NightPanel';
import DialogueOverlay from '../components/warded/DialogueOverlay';
import GameOver from '../components/warded/GameOver';
import HeroSelect from '../components/warded/HeroSelect';
import LocationDetail from '../components/warded/LocationDetail';
import WorldMap from '../components/warded/WorldMap';
import { Body, Btn, IconBtn, Modal, Title, TONE_COLORS, TONE_ICONS } from '../components/warded/ui';

type RandomEvent = (typeof RANDOM_DAY_EVENTS)[number];

const RANDOM_EVENT_CHANCE = 0.3;
const total = (state: GameState, r: 'wood' | 'ink' | 'food') =>
  state.locations.filter(l => !l.fallen).reduce((sum, l) => sum + l.stockpile[r], 0);

/** Nuits entières survécues, que la partie s'arrête en pleine nuit ou à l'aube. */
function nightsSurvived(state: GameState): number {
  return state.phase === 'night' || state.victory ? state.turnNumber - 1 : Math.max(0, state.turnNumber - 2);
}

function randomEventNodes(event: RandomEvent): DialogueNode[] {
  return [{
    id: event.id,
    background: event.scene,
    lines: [{ speaker: 'narrator', text: event.description }],
    choices: event.choices.map((c, i) => ({ id: String(i), label: c.label, hint: c.hint, effects: c.effects })),
  }];
}

/** Conseil affiché pendant la première partie, déduit de ce que le joueur vient de faire. */
function coachText(state: GameState, picking: Picking | null, resolved: boolean): string | null {
  if (state.turnNumber > 1) return null;
  if (state.phase === 'day') {
    if (picking?.kind === 'ward') return 'Touche un lieu de la carte pour y poser ta rune. Un lieu peut en porter trois.';
    if (state.stats.wardsCrafted === 0) return 'Chaque nuit, les démons attaquent. Touche une rune ci-dessous pour lire son effet et la forger.';
    if (state.hero.ap > 0) return 'Touche un lieu pour voir ses défenses ou récolter. La couleur du bord indique la menace.';
    return 'Tu n\'as plus de points d\'action. Fais tomber la nuit.';
  }
  if (state.waveNumber === 0) return 'Touche le lieu où te tenir cette nuit. Ses runes frappent plus fort, mais s\'il tombe, tu perds.';
  if (!resolved) return 'Tes runes ont agi seules. La carte annonce les pertes à venir. Utilise ton action de héros pour les réduire.';
  return null;
}

export default function WardedGameScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ chapter?: string; mode?: string; resume?: string }>();
  const ctrl = useWardedGame();
  const { height } = useWindowDimensions();
  const { state } = ctrl;
  const audio = useAudio();
  const prefs = usePrefs();

  const [chapterId, setChapterId] = useState<number | null>(params.chapter ? Number(params.chapter) : null);
  const chapter = useMemo(() => CHAPTERS.find(c => c.id === chapterId) ?? null, [chapterId]);
  const [difficulty, setDifficulty] = useState<Difficulty>(params.mode === 'endless' ? 'endless' : 'waning');
  const endless = !chapter && difficulty === 'endless';
  const [highScore, setHighScore] = useState(0);
  const [loading, setLoading] = useState(!!params.chapter || !!params.resume);

  const [selected, setSelected] = useState<LocationId | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [resolved, setResolved] = useState(false);
  const [report, setReport] = useState<WaveReportLine[] | null>(null);
  const [damaged, setDamaged] = useState<string[]>([]);
  const [nightfall, setNightfall] = useState(false);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [consequences, setConsequences] = useState<string[] | null>(null);
  const [randomEvent, setRandomEvent] = useState<RandomEvent | null>(null);
  const [seenDays, setSeenDays] = useState<string[]>([]);
  const [epilogueDone, setEpilogueDone] = useState(false);
  const [levelUp, setLevelUp] = useState(false);
  const finished = useRef(false);

  // --- Démarrage : nouvelle partie, chapitre ou reprise ---

  const resetUi = useCallback(() => {
    setSelected(null); setPicking(null); setResolved(false); setReport(null); setDamaged([]); setNightfall(false); setPaused(false);
    setToast(null); setConsequences(null); setRandomEvent(null); setSeenDays([]); setEpilogueDone(false); setLevelUp(false);
    finished.current = false;
  }, []);

  const { startCampaignGame, startGame, restore } = ctrl;
  const startChapter = useCallback(async (id: number) => {
    const target = CHAPTERS.find(c => c.id === id);
    if (!target) { router.replace('/campaign'); return; }
    const save = await loadCampaign();
    resetUi();
    startCampaignGame(target, save);
    setLoading(false);
    // Recharger la page (navigateur) reprend la partie au lieu de recommencer le chapitre
    router.setParams({ chapter: undefined, resume: '1' });
  }, [resetUi, router, startCampaignGame]);

  useEffect(() => {
    void loadHighScore().then(setHighScore);
    if (params.resume) {
      void loadRun().then(run => {
        if (!run) { router.replace('/'); return; }
        setChapterId(run.chapterId);
        setDifficulty(run.difficulty);
        setSeenDays(run.seenDays);
        setResolved(run.damageResolved);
        setLevelUp(run.awaitingDawn);
        restore(run.state);
        setLoading(false);
      });
    } else if (params.chapter) {
      void startChapter(Number(params.chapter));
    }
    // Une seule fois, à l'ouverture de l'écran
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Sauvegarde automatique et fin de partie ---

  useEffect(() => {
    if (!state || state.gameOver) return;
    const timer = setTimeout(() => {
      void saveRun({ state, chapterId, difficulty, damageResolved: resolved, awaitingDawn: levelUp, seenDays });
    }, 300);
    return () => clearTimeout(timer);
  }, [state, chapterId, difficulty, resolved, levelUp, seenDays]);

  useEffect(() => {
    if (!state?.gameOver || finished.current) return;
    finished.current = true;
    void clearRun();
    if (chapter && state.victory) {
      // Enregistré tout de suite : fermer l'application pendant l'épilogue ne perd rien
      void loadCampaign().then(save => saveCampaign(updateSaveAfterChapter(save, state, chapter.id, calculateScore(state).stars)));
    }
    if (endless && nightsSurvived(state) > highScore) void saveHighScore(nightsSurvived(state));
  }, [state, chapter, endless, highScore]);

  // --- Événements du jour ---

  const dayKey = state ? `day${state.turnNumber}` : '';
  const dayReady = !!state && state.phase === 'day' && !state.gameOver && !levelUp && !report;
  const storyEvent = useMemo(
    () => (dayReady && chapter && state && !seenDays.includes(dayKey) ? getDayEvent(chapter, state) : null),
    [dayReady, chapter, state, seenDays, dayKey],
  );

  useEffect(() => {
    if (!dayReady || storyEvent || seenDays.includes(dayKey)) return;
    // Aucun événement écrit pour ce jour : parfois, un événement au hasard
    if (chapter && state!.turnNumber > 1 && Math.random() < RANDOM_EVENT_CHANCE) {
      setRandomEvent(RANDOM_DAY_EVENTS[Math.floor(Math.random() * RANDOM_DAY_EVENTS.length)]);
    }
    setSeenDays(days => [...days, dayKey]);
  }, [dayReady, storyEvent, seenDays, dayKey, state, chapter]);

  const choose = (choiceId: string) => {
    const effects = randomEvent
      ? randomEvent.choices[Number(choiceId)].effects
      : storyEvent?.dialogueNodes.flatMap(n => n.choices ?? []).find(c => c.id === choiceId)?.effects;
    if (effects) {
      const messages = ctrl.act(s => applyCampaignEffects(s, effects));
      if (messages.length > 0) setConsequences(messages);
    }
    endEvent();
  };
  const endEvent = () => {
    setRandomEvent(null);
    setSeenDays(days => (days.includes(dayKey) ? days : [...days, dayKey]));
  };

  // --- Musique ---

  const inDialogue = !!storyEvent || !!randomEvent;
  const tense = !!ctrl.forecast && Object.values(ctrl.forecast).some(t => t === 'high' || t === 'extreme');
  const { playMusic, playSfx } = audio;
  useEffect(() => {
    if (!state) playMusic('menu');
    else if (state.gameOver) playMusic(state.victory ? 'victory' : 'defeat');
    else if (inDialogue) playMusic('vn_peaceful');
    else if (state.phase === 'day') playMusic(tense ? 'day_tense' : 'day_calm');
    else playMusic(state.waveNumber >= 3 ? 'night_intense' : 'night_combat');
  }, [state, inDialogue, tense, playMusic]);

  // --- Bouton retour d'Android : ferme ce qui est ouvert, sinon met en pause ---

  const back = useRef<() => void>(() => {});
  back.current = () => {
    if (!state || state.gameOver) router.replace(chapter ? '/campaign' : '/');
    else if (selected) setSelected(null);
    else if (picking) setPicking(null);
    else setPaused(p => !p);
  };
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { back.current(); return true; });
    return () => handler.remove();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!state) {
    if (loading) return <SafeAreaView style={styles.screen}><Text style={styles.loading}>Préparation...</Text></SafeAreaView>;
    return (
      <HeroSelect
        endless={difficulty === 'endless'}
        highScore={highScore}
        onBack={() => router.replace('/')}
        onStart={(hero: HeroId, level) => { setDifficulty(level); resetUi(); startGame(hero, level); router.setParams({ mode: undefined, resume: '1' }); }}
      />
    );
  }

  if (state.gameOver && !report) {
    if (chapter && !epilogueDone) {
      return (
        <View style={styles.screen}>
          <DialogueOverlay nodes={state.victory ? chapter.victoryDialogue : chapter.defeatDialogue} onComplete={() => setEpilogueDone(true)} />
        </View>
      );
    }
    return (
      <GameOver
        state={state}
        endless={endless}
        nights={nightsSurvived(state)}
        previousRecord={highScore}
        campaign={!!chapter}
        onLeave={() => router.replace(chapter ? '/campaign' : '/')}
        onReplay={() => {
          if (chapter) { void startChapter(chapter.id); return; }
          const nights = nightsSurvived(state);
          setHighScore(best => Math.max(best, endless ? nights : 0));
          resetUi();
          startGame(state.hero.id, difficulty);
        }}
      />
    );
  }

  // --- Actions ---

  const isDay = state.phase === 'day';
  const living = state.locations.filter(l => !l.fallen && l.maxPopulation > 0);
  const act = (action: GameAction, sfx: SfxTrack = 'button') => {
    const messages = ctrl.act(action);
    playSfx(sfx);
    buzz('light');
    setPicking(null);
    if (messages.length > 0) setToast(messages[messages.length - 1]);
  };

  const canMove = !isDay && state.waveNumber === 0 && !state.presenceMoveUsed;
  const targets: LocationId[] | null = !picking
    ? null
    : living.filter(l => {
      switch (picking.kind) {
        case 'ward': return l.wards.some(w => !w.ward);
        case 'wind': return state.adjacency[picking.from].includes(l.id);
        case 'mist': return l.id !== state.presenceLocation;
        case 'consumable': return state.hero.leesha_consumables?.[picking.index]?.type !== 'firespit' || state.demonsAtLocations[l.id].length > 0;
        default: return true;
      }
    }).map(l => l.id);

  const pressLocation = (id: LocationId) => {
    if (picking) {
      if (!targets!.includes(id)) { setToast('Impossible ici. Touche un lieu éclairé, ou annule.'); return; }
      switch (picking.kind) {
        case 'ward': {
          const { ward } = picking;
          const before = getAllDirectionalCombos(state.locations.find(l => l.id === id)!, state).map(c => c.name);
          let combo: string | undefined;
          act(s => {
            fortifyLocation(s, ward, id);
            combo = getAllDirectionalCombos(s.locations.find(l => l.id === id)!, s).map(c => c.name).find(n => !before.includes(n));
          }, 'ward_place');
          if (combo) setToast(`✨ Combo ${combo} formé !`);
          return;
        }
        case 'warrior': act(s => jardir_deployWarrior(s, id), 'ward_place'); return;
        case 'mist': act(s => { arlenMistWalk(s, id); }, 'ward_activate'); return;
        case 'wind': act(s => windRedirect(s, picking.from, picking.index, id), 'ward_activate'); return;
        case 'consumable':
          act(s => (isDay ? leesha_useConsumable(s, picking.index, id) : leesha_triage(s, picking.index, id)), 'heal');
          return;
      }
    }
    if (canMove && id !== state.presenceLocation && living.some(l => l.id === id)) {
      act(s => { movePresence(s, id); }, 'ward_activate');
      return;
    }
    setSelected(id);
  };

  const fallNight = () => {
    setSelected(null);
    setPicking(null);
    setNightfall(true);
    playSfx('night_fall');
    buzz('heavy');
    ctrl.startNight();
  };

  const launchWave = () => {
    setReport(null);
    setResolved(false);
    playSfx('demon_spawn');
    ctrl.startWave();
    setTimeout(() => playSfx('ward_activate'), 500);
  };

  const resolve = () => {
    setPicking(null);
    const lines = ctrl.resolveWave();
    const hurt = lines.some(l => l.tone === 'bad');
    playSfx(hurt ? 'damage' : 'heal');
    buzz(hurt ? 'error' : 'success');
    setDamaged(state.locations.filter(l => lines.some(x => x.tone === 'bad' && x.name === l.name)).map(l => l.id));
    setResolved(true);
    setReport(lines);
  };

  const endNight = () => {
    setReport(null);
    setResolved(false);
    playSfx('dawn');
    if (!prefs.tutorialDone) setPrefs({ tutorialDone: true });
    ctrl.finishNight();
    setLevelUp(true);
  };

  const surge = !isDay && state.currentSurge && state.currentSurge !== 'night_of_courage' ? SURGE_LABELS[state.currentSurge] : null;
  const coach = prefs.tutorialDone ? null : coachText(state, picking, resolved);
  const selectedLoc = selected ? state.locations.find(l => l.id === selected) : undefined;
  const nightLabel = endless ? `Nuit ${state.turnNumber}` : `Nuit ${Math.min(state.turnNumber, state.maxNights)}/${state.maxNights}`;
  const heroLost = !!report && state.gameOver;

  return (
    <SafeAreaView style={styles.screen}>
      <ImageBackground source={isDay ? BG_DAY : BG_NIGHT} style={StyleSheet.absoluteFill} imageStyle={{ opacity: isDay ? 0.35 : 0.3 }} />

      {/* En-tête */}
      <View style={styles.header}>
        <Image source={HERO_IMAGES[state.hero.id]} style={[styles.avatar, { borderColor: HERO_INFO[state.hero.id].color }]} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.heading} numberOfLines={1}>
            {isDay ? `☀ Jour ${state.turnNumber}` : state.waveNumber > 0 ? `🌙 Vague ${state.waveNumber}/3` : '🌙 Crépuscule'}
            <Text style={styles.dim}>  {nightLabel}</Text>
          </Text>
          <View style={styles.hpBar} accessible accessibilityLabel={`${state.hero.hp} points de vie sur ${state.hero.maxHp}`}>
            <View style={[styles.hpFill, {
              width: `${Math.max(0, state.hero.hp / state.hero.maxHp) * 100}%`,
              backgroundColor: state.hero.hp > state.hero.maxHp / 2 ? warded.success : warded.danger,
            }]} />
            <Text style={styles.hpText}>{state.hero.hp}/{state.hero.maxHp} PV</Text>
          </View>
        </View>
        <View style={styles.ap} accessible accessibilityLabel={`${state.hero.ap} points d'action`}>
          <Text style={styles.apValue}>{state.hero.ap}</Text>
          <Text style={styles.apLabel}>PA</Text>
        </View>
        <IconBtn icon="⏸" label="Pause" onPress={() => setPaused(true)} />
      </View>

      <View style={styles.strip}>
        {surge ? (
          <Text style={styles.surge}>⚠ {surge.name} : <Text style={{ color: warded.text }}>{surge.effect}</Text></Text>
        ) : (
          <>
            <Text style={[styles.res, { color: warded.wood }]}>🪵 {total(state, 'wood')} Bois</Text>
            <Text style={[styles.res, { color: warded.ink }]}>🖋 {total(state, 'ink')} Encre</Text>
            <Text style={[styles.res, { color: warded.food }]}>🍞 {total(state, 'food')} Vivres</Text>
          </>
        )}
      </View>

      <WorldMap state={state} selected={selected} onPress={pressLocation} forecast={ctrl.forecast} targets={targets} damaged={damaged} />

      {/* Une seule ligne d'aide à la fois, sous la carte */}
      {toast ? (
        <Text accessibilityLiveRegion="polite" style={[styles.toast, { color: TONE_COLORS[eventTone(toast)] === warded.textDim ? warded.text : TONE_COLORS[eventTone(toast)] }]}>{toast}</Text>
      ) : picking ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => setPicking(null)}>
          <Text style={[styles.toast, { color: warded.accent }]}>Touche un lieu éclairé. <Text style={{ textDecorationLine: 'underline' }}>Annuler</Text></Text>
        </TouchableOpacity>
      ) : coach ? (
        <View style={styles.coach}>
          <Text style={styles.coachText}>{coach}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Masquer les conseils" hitSlop={12} onPress={() => setPrefs({ tutorialDone: true })}>
            <Text style={styles.coachClose}>Masquer</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Actions */}
      <View style={[styles.panel, height < 700 && { height: '33%' }, !isDay && state.waveNumber === 0 && { height: 'auto' }]}>
        {isDay && <DayPanel state={state} act={act} picking={picking} onPick={setPicking} />}
        {!isDay && state.waveNumber === 0 && (
          <Text style={styles.position}>
            Tu te tiens ici : {state.locations.find(l => l.id === state.presenceLocation)?.name}.{canMove ? ' Touche un autre lieu pour le rejoindre, une seule fois par nuit.' : ''}
          </Text>
        )}
        {!isDay && state.waveNumber > 0 && !resolved && (
          <NightPanel state={state} act={act} picking={picking} onPick={setPicking} events={ctrl.events} />
        )}
      </View>
      <View style={styles.footer}>
        {isDay ? (
          <Btn filled={state.hero.ap === 0} label="🌙 Faire tomber la nuit" sub={state.hero.ap > 0 ? `Il te reste ${state.hero.ap} PA` : undefined} onPress={fallNight} />
        ) : state.waveNumber === 0 ? (
          <Btn filled label="Lancer la vague 1" color={warded.danger} onPress={launchWave} />
        ) : resolved ? (
          state.waveNumber < 3
            ? <Btn filled label={`Lancer la vague ${state.waveNumber + 1}`} color={warded.danger} onPress={launchWave} />
            : <Btn filled label="Attendre l'aube" onPress={endNight} />
        ) : (
          <Btn filled label="Résoudre l'assaut" color={warded.danger} onPress={resolve} />
        )}
      </View>

      {selectedLoc && (
        <LocationDetail key={selectedLoc.id} state={state} location={selectedLoc} act={act} onClose={() => setSelected(null)} />
      )}

      {nightfall && (
        <ImageBackground source={SCENE_IMAGES.nightfall} style={styles.full}>
          <TouchableOpacity activeOpacity={1} style={styles.fullTap} accessibilityRole="button" accessibilityLabel="Continuer" onPress={() => setNightfall(false)}>
            <Text style={styles.fullTitle}>La nuit tombe</Text>
            <Text style={styles.fullText}>{surge ? `${surge.name}. ${surge.effect}` : 'Les chtoniens montent de la terre.'}</Text>
            <Text style={styles.fullHint}>Touche pour continuer ▶</Text>
          </TouchableOpacity>
        </ImageBackground>
      )}

      {report && (
        <Modal>
          <Title color={report.some(l => l.tone === 'bad') ? warded.danger : warded.success}>
            {report.some(l => l.tone === 'bad') ? 'Des brèches se sont ouvertes' : 'Tes runes ont tenu'}
          </Title>
          {report.map(line => (
            <View key={line.name} style={styles.reportRow}>
              <Text style={styles.reportIcon}>{TONE_ICONS[line.tone]}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportName}>{line.name}</Text>
                <Text style={{ color: TONE_COLORS[line.tone], fontSize: wardedFonts.md }}>{line.text}</Text>
              </View>
            </View>
          ))}
          {ctrl.events.filter(e => /brisée|dégâts? à/.test(e.text)).map(e => <Body key={e.id} color={warded.warning}>{e.text}</Body>)}
          {!heroLost && living.length > 0 && living.some(l => l.population <= 2) && (
            <Body color={warded.textDim}>Au bord de la chute : {living.filter(l => l.population <= 2).map(l => l.name).join(', ')}.</Body>
          )}
          {heroLost ? <Btn filled label="Continuer" color={warded.danger} onPress={() => setReport(null)} />
            : state.waveNumber < 3 ? <Btn filled label={`Vague ${state.waveNumber + 1}`} color={warded.danger} onPress={launchWave} />
              : <Btn filled label="Attendre l'aube" onPress={endNight} />}
          {!heroLost && <Btn label="Regarder la carte" color={warded.text} onPress={() => setReport(null)} />}
        </Modal>
      )}

      {levelUp && (
        <Modal>
          <Title>L'aube se lève</Title>
          <Body center>{state.hero.name} a survécu et passe au niveau {state.hero.level}.</Body>
          <Body center color={warded.success}>
            +1 PV maximum ({state.hero.maxHp}){'\n'}Runes : +{state.hero.wardPowerBonus} dégâts{'\n'}Dans chaque lieu debout, 2 habitants se remettent de leurs blessures
          </Body>
          {!endless && <Body center color={warded.textDim}>{state.maxNights - state.turnNumber + 1 > 1 ? `Encore ${state.maxNights - state.turnNumber + 1} nuits à tenir.` : 'Plus qu\'une nuit à tenir.'}</Body>}
          <Btn filled label={`Commencer le jour ${state.turnNumber}`} onPress={() => { setLevelUp(false); ctrl.startDay(); }} />
        </Modal>
      )}

      {inDialogue && (
        <DialogueOverlay
          key={randomEvent?.id ?? dayKey}
          title={randomEvent?.title}
          nodes={randomEvent ? randomEventNodes(randomEvent) : storyEvent!.dialogueNodes}
          onChoice={choose}
          onComplete={endEvent}
          resourceSummary={{
            wood: total(state, 'wood'), ink: total(state, 'ink'), food: total(state, 'food'),
            hp: state.hero.hp, maxHp: state.hero.maxHp, ap: state.hero.ap,
          }}
        />
      )}

      {consequences && (
        <Modal>
          <Title>Conséquences</Title>
          {consequences.map((m, i) => <Body key={i}>• {m}</Body>)}
          <Btn filled label="Continuer" onPress={() => setConsequences(null)} />
        </Modal>
      )}

      {paused && (
        <Modal onBackdrop={() => setPaused(false)}>
          <Title>Pause</Title>
          <Btn filled label="Reprendre" onPress={() => setPaused(false)} />
          <Btn label={audio.muted ? '🔇 Son coupé' : '🔊 Son activé'} color={warded.text} onPress={audio.toggleMute} />
          <Btn label={prefs.tutorialDone ? 'Revoir les conseils' : 'Masquer les conseils'} color={warded.text} onPress={() => setPrefs({ tutorialDone: !prefs.tutorialDone })} />
          <Btn label="Quitter" sub="Ta partie est sauvegardée, tu pourras la reprendre depuis le menu" color={warded.text} onPress={() => {
            void saveRun({ state, chapterId, difficulty, damageResolved: resolved, awaitingDawn: levelUp, seenDays }).then(() => router.replace('/'));
          }} />
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  loading: { color: warded.text, fontSize: wardedFonts.lg, textAlign: 'center', marginTop: 120 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 8 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 2 },
  heading: { color: warded.text, fontSize: wardedFonts.lg, fontWeight: 'bold' },
  dim: { color: warded.textDim, fontSize: wardedFonts.sm, fontWeight: 'normal' },
  hpBar: { height: 16, borderRadius: 8, backgroundColor: '#05050a', overflow: 'hidden', justifyContent: 'center' },
  hpFill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.6 },
  hpText: { color: '#fff', fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
  ap: { width: 46, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: warded.accent, alignItems: 'center', justifyContent: 'center', backgroundColor: warded.bgCard },
  apValue: { color: warded.accent, fontSize: 20, lineHeight: 22, fontWeight: 'bold' },
  apLabel: { color: warded.accent, fontSize: 11, lineHeight: 13 },
  strip: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingHorizontal: 12, paddingVertical: 6 },
  res: { fontSize: wardedFonts.sm, fontWeight: 'bold' },
  surge: { color: warded.danger, fontSize: wardedFonts.sm, fontWeight: 'bold', textAlign: 'center' },
  toast: { fontSize: wardedFonts.sm, fontWeight: 'bold', textAlign: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  coach: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, marginBottom: 6, padding: 10, borderRadius: 12,
    backgroundColor: '#2c2716', borderWidth: 1, borderColor: warded.accent + '80',
  },
  coachText: { flex: 1, color: warded.text, fontSize: wardedFonts.sm, lineHeight: 18 },
  coachClose: { color: warded.accent, fontSize: wardedFonts.sm },
  panel: { height: '38%', width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: 'rgba(12,12,20,0.92)', borderTopWidth: 1, borderColor: warded.border },
  position: { color: warded.text, fontSize: wardedFonts.md, lineHeight: 21, textAlign: 'center', padding: 16 },
  footer: { padding: 10, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: 'rgba(12,12,20,0.92)' },
  full: { ...StyleSheet.absoluteFillObject, zIndex: 70 },
  fullTap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
  fullTitle: { color: warded.accent, fontSize: wardedFonts.title, fontWeight: 'bold', textAlign: 'center' },
  fullText: { color: warded.text, fontSize: wardedFonts.lg, lineHeight: 25, textAlign: 'center' },
  fullHint: { color: warded.text, fontSize: wardedFonts.sm, marginTop: 24 },
  reportRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  reportIcon: { fontSize: 20, width: 28, textAlign: 'center', color: warded.textDim },
  reportName: { color: warded.text, fontSize: wardedFonts.md, fontWeight: 'bold' },
});
