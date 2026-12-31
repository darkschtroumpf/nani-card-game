import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { warded, wardedFonts } from '../theme-warded';
import type { CampaignSaveState, ChapterDefinition } from '../../engine/src/warded/campaign-types';
import type { HeroId } from '../../engine/src/warded/types';
import { CHAPTERS } from '../../engine/src/warded/campaign-data';
import { getSpentStars, getTotalStars, heroLevel, isChapterUnlocked } from '../../engine/src/warded/campaign-engine';
import { CHAPTER_WARD_AVAILABILITY, TALENTS } from '../../engine/src/warded/constants';
import { WARD_LABELS } from '../../engine/src/warded/labels';
import { HERO_IMAGES, MAP_THESA } from '../assets';
import { useAudio } from '../hooks/useAudio';
import { HERO_INFO } from '../lib/heroes';
import { loadCampaign, loadRun, saveCampaign } from '../lib/storage';
import DialogueOverlay from '../components/warded/DialogueOverlay';
import { Body, Btn, Confirm, IconBtn, Modal } from '../components/warded/ui';

const ACTS: [number, string][] = [
  [1, 'Acte I : Origines'], [2, 'Acte II : Croissance'], [3, 'Acte III : Tournants'],
  [4, 'Acte IV : La quête'], [5, 'Acte V : Transformation'], [6, 'Acte VI : Convergence'], [0, 'Final'],
];
const HERO_ORDER: HeroId[] = ['arlen_young', 'leesha_young', 'jardir_young', 'rojer_young', 'arlen', 'leesha', 'jardir', 'rojer'];

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export default function CampaignScreen() {
  const router = useRouter();
  const { playMusic } = useAudio();
  const [save, setSave] = useState<CampaignSaveState | null>(null);
  const [hasRun, setHasRun] = useState(false);
  const [selected, setSelected] = useState<ChapterDefinition | null>(null);
  const [confirm, setConfirm] = useState<ChapterDefinition | null>(null);
  const [intro, setIntro] = useState<ChapterDefinition | null>(null);
  const [talents, setTalents] = useState(false);

  useEffect(() => {
    void loadCampaign().then(setSave);
    void loadRun().then(run => setHasRun(!!run));
  }, []);
  useEffect(() => { playMusic(intro ? 'vn_dramatic' : 'menu'); }, [intro, playMusic]);

  const back = useCallback(() => {
    if (talents) setTalents(false);
    else if (confirm) setConfirm(null);
    else if (selected) setSelected(null);
    else if (intro) setIntro(null);
    else router.replace('/');
  }, [talents, confirm, selected, intro, router]);
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => handler.remove();
  }, [back]);

  if (!save) return <SafeAreaView style={styles.screen}><Text style={styles.loading}>Chargement...</Text></SafeAreaView>;
  if (intro) {
    return (
      <View style={styles.screen}>
        <DialogueOverlay nodes={intro.introDialogue} onComplete={() => router.replace(`/warded?chapter=${intro.id}`)} />
      </View>
    );
  }

  const launch = (chapter: ChapterDefinition) => {
    setSelected(null);
    if (hasRun) setConfirm(chapter);
    else setIntro(chapter);
  };
  const next = CHAPTERS.find(c => !save.completedChapters.includes(c.id) && isChapterUnlocked(c, save, CHAPTERS));
  const available = getTotalStars(save) - getSpentStars(save);

  return (
    <SafeAreaView style={styles.screen}>
      <Image source={MAP_THESA} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.25 }]} resizeMode="cover" />
      <View style={styles.top}>
        <TouchableOpacity accessibilityRole="button" onPress={back} style={styles.back}><Text style={styles.backText}>← Menu</Text></TouchableOpacity>
        <Btn label={`★ ${available} Talents`} color={warded.wardMind} onPress={() => setTalents(true)} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Campagne</Text>
        <Text style={styles.dim}>{save.completedChapters.length} chapitres sur {CHAPTERS.length} · {getTotalStars(save)} étoiles sur {CHAPTERS.length * 3}</Text>
        {ACTS.map(([act, name]) => {
          const chapters = CHAPTERS.filter(c => c.act === act);
          const done = chapters.filter(c => save.completedChapters.includes(c.id)).length;
          return (
            <View key={act} style={{ gap: 8 }}>
              <Text accessibilityRole="header" style={[styles.act, done === chapters.length && { color: warded.success }]}>{name} <Text style={styles.dim}>{done}/{chapters.length}</Text></Text>
              {chapters.map(chapter => {
                const unlocked = isChapterUnlocked(chapter, save, CHAPTERS);
                const completed = save.completedChapters.includes(chapter.id);
                const info = HERO_INFO[chapter.heroId];
                return (
                  <TouchableOpacity key={chapter.id} accessibilityRole="button" disabled={!unlocked}
                    accessibilityLabel={`Chapitre ${chapter.id}, ${chapter.title}. ${completed ? `Terminé, ${save.chapterStars[chapter.id] ?? 1} étoiles` : unlocked ? 'À jouer' : 'Verrouillé'}`}
                    onPress={() => setSelected(chapter)}
                    style={[styles.chapter, next?.id === chapter.id && { borderColor: warded.accent, borderWidth: 2 }, !unlocked && { opacity: 0.5 }]}>
                    <Image source={HERO_IMAGES[chapter.heroId]} style={[styles.portrait, { borderColor: info.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.chapterTitle, { color: info.color }]}>{chapter.id}. {chapter.title}</Text>
                      <Text style={styles.dim} numberOfLines={2}>{chapter.subtitle}</Text>
                    </View>
                    <Text style={styles.stars}>{completed ? stars(save.chapterStars[chapter.id] ?? 1) : unlocked ? '▶' : '🔒'}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
      {next && (
        <View style={styles.footer}>
          <Btn filled label={save.completedChapters.length ? `Continuer : chapitre ${next.id}` : 'Commencer l\'histoire'} sub={next.title} onPress={() => setSelected(next)} />
        </View>
      )}

      {selected && (
        <Modal onBackdrop={() => setSelected(null)}>
          <Image source={HERO_IMAGES[selected.heroId]} style={styles.bigPortrait} />
          <Text accessibilityRole="header" style={[styles.modalTitle, { color: HERO_INFO[selected.heroId].color }]}>{selected.title}</Text>
          <Body center>{selected.subtitle}</Body>
          <Body center color={warded.textDim}>
            {HERO_INFO[selected.heroId].name}, niveau {heroLevel(save, selected.heroId)} · {selected.nightCount} nuits{'\n'}
            Runes : {(selected.availableWards ?? CHAPTER_WARD_AVAILABILITY[selected.id]).map(w => WARD_LABELS[w]).join(', ')}
          </Body>
          {save.completedChapters.includes(selected.id) && <Text style={[styles.stars, { fontSize: 26, textAlign: 'center' }]}>{stars(save.chapterStars[selected.id] ?? 1)}</Text>}
          <Btn filled label={save.completedChapters.includes(selected.id) ? 'Rejouer' : 'Jouer'} color={HERO_INFO[selected.heroId].color} onPress={() => launch(selected)} />
          <Btn label="Fermer" color={warded.text} onPress={() => setSelected(null)} />
        </Modal>
      )}
      {confirm && (
        <Confirm title="Abandonner la partie en cours ?" text="Tu as une partie sauvegardée. Lancer ce chapitre prendra sa place." action="Lancer le chapitre"
          onCancel={() => setConfirm(null)} onConfirm={() => { setHasRun(false); setIntro(confirm); setConfirm(null); }} />
      )}
      {talents && <Talents save={save} available={available} onClose={() => setTalents(false)} onBuy={updated => { setSave(updated); void saveCampaign(updated); }} />}
    </SafeAreaView>
  );
}

function Talents({ save, available, onClose, onBuy }: { save: CampaignSaveState; available: number; onClose: () => void; onBuy: (save: CampaignSaveState) => void }) {
  const owned = new Set(save.unlockedTalents);
  return (
    <SafeAreaView style={styles.talents} accessibilityViewIsModal>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={styles.title}>Talents</Text>
          <Text style={styles.dim}>★ {available} à dépenser. Gagne des étoiles en terminant les chapitres.</Text>
        </View>
        <IconBtn icon="✕" label="Fermer les talents" onPress={onClose} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {HERO_ORDER.map(hero => {
          const list = TALENTS.filter(t => t.heroId === hero);
          if (list.length === 0) return null;
          return (
            <View key={hero} style={{ gap: 8 }}>
              <Text style={[styles.act, { color: HERO_INFO[hero].color }]}>{HERO_INFO[hero].name}</Text>
              {list.map(t => {
                const has = owned.has(t.id);
                const previous = t.tier === 1 || list.some(x => x.tier === t.tier - 1 && owned.has(x.id));
                return (
                  <Btn key={t.id} align="left" label={`${has ? '✓ ' : ''}${t.name}${has ? '' : `  ★ ${t.cost}`}`}
                    sub={has || previous ? t.description : `${t.description}. Demande d'abord le talent précédent.`}
                    color={has ? warded.success : HERO_INFO[hero].color} disabled={!has && (!previous || available < t.cost)}
                    onPress={() => { if (!has) onBuy({ ...save, unlockedTalents: [...save.unlockedTalents, t.id] }); }} />
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  loading: { color: warded.text, fontSize: wardedFonts.lg, textAlign: 'center', marginTop: 120 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingTop: 8, width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { minHeight: 44, justifyContent: 'center', paddingRight: 20 },
  backText: { color: warded.text, fontSize: wardedFonts.md },
  content: { padding: 16, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  title: { color: warded.accent, fontSize: wardedFonts.xxl, fontWeight: 'bold' },
  dim: { color: warded.textDim, fontSize: wardedFonts.sm, fontWeight: 'normal' },
  act: { color: warded.accent, fontSize: wardedFonts.lg, fontWeight: 'bold' },
  chapter: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(20,20,32,0.93)', borderWidth: 1, borderColor: warded.border, borderRadius: 14, padding: 10, minHeight: 64 },
  portrait: { width: 46, height: 46, borderRadius: 23, borderWidth: 2 },
  chapterTitle: { fontSize: wardedFonts.md, fontWeight: 'bold' },
  stars: { color: warded.accent, fontSize: wardedFonts.md },
  footer: { padding: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  bigPortrait: { width: 110, height: 110, borderRadius: 55, alignSelf: 'center' },
  modalTitle: { fontSize: wardedFonts.xl, fontWeight: 'bold', textAlign: 'center' },
  talents: { ...StyleSheet.absoluteFillObject, zIndex: 90, backgroundColor: warded.bg },
});
