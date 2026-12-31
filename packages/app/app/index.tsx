import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, ImageBackground, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { warded, wardedFonts } from '../theme-warded';
import { CHAPTERS } from '../../engine/src/warded/campaign-data';
import { BG_NIGHT } from '../assets';
import { useAudio } from '../hooks/useAudio';
import { HERO_INFO } from '../lib/heroes';
import { loadCampaign, loadHighScore, loadRun, type SavedRun } from '../lib/storage';
import { Btn, Confirm } from '../components/warded/ui';

function describeRun(run: SavedRun): string {
  const { state } = run;
  const chapter = CHAPTERS.find(c => c.id === run.chapterId);
  const where = chapter ? `Chapitre ${chapter.id}` : run.difficulty === 'endless' ? 'Survie' : 'Partie rapide';
  return `${where}, ${HERO_INFO[state.hero.id].name.split(',')[0]}, ${state.phase === 'day' ? 'jour' : 'nuit'} ${state.turnNumber}`;
}

export default function HomeScreen() {
  const router = useRouter();
  const { playMusic } = useAudio();
  const glow = useRef(new Animated.Value(0.6)).current;
  const [run, setRun] = useState<SavedRun | null>(null);
  const [done, setDone] = useState(0);
  const [record, setRecord] = useState(0);
  const [pending, setPending] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    playMusic('menu');
    void loadRun().then(setRun);
    void loadCampaign().then(save => setDone(save.completedChapters.length));
    void loadHighScore().then(setRecord);
  }, [playMusic]));

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2000, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0.6, duration: 2000, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow]);

  // Une nouvelle partie remplace celle en cours : on prévient avant
  const open = (path: '/warded' | '/warded?mode=endless') => (run ? setPending(path) : router.replace(path));

  return (
    <ImageBackground source={BG_NIGHT} style={styles.screen} imageStyle={{ opacity: 0.35 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.head}>
            <Animated.Text accessibilityRole="header" style={[styles.title, { opacity: glow }]}>THE DEMON'S</Animated.Text>
            <Text style={styles.subtitle}>CYCLE</Text>
            <Text style={styles.tagline}>La nuit tombe. Tes runes sont le seul espoir.</Text>
          </View>
          {run && <Btn filled label="▶ Reprendre" sub={describeRun(run)} onPress={() => router.replace('/warded?resume=1')} />}
          <Btn filled={!run} label="📖 Campagne" sub={done ? `${done} chapitre${done > 1 ? 's' : ''} sur ${CHAPTERS.length}` : `${CHAPTERS.length} chapitres, l'histoire d'Arlen, Leesha, Rojer et Jardir`}
            color={run ? warded.wardFire : warded.accent} onPress={() => router.replace('/campaign')} />
          <Btn label="⚡ Partie rapide" sub="Choisis un héros et tiens 2 à 4 nuits" onPress={() => open('/warded')} />
          <Btn label="♾ Survie" sub={record ? `Record : ${record} nuit${record > 1 ? 's' : ''}` : 'Combien de nuits tiendras-tu ?'} color={warded.wardMind} onPress={() => open('/warded?mode=endless')} />
          <View style={styles.row}>
            <Btn style={{ flex: 1 }} label="📚 Codex" color={warded.text} onPress={() => router.push('/codex')} />
            <Btn style={{ flex: 1 }} label="⚙ Paramètres" color={warded.text} onPress={() => router.push('/settings')} />
          </View>
          <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
        </ScrollView>
      </SafeAreaView>
      {pending && (
        <Confirm title="Abandonner la partie en cours ?" text={`${run ? describeRun(run) : ''}. Une nouvelle partie prendra sa place.`} action="Nouvelle partie"
          onCancel={() => setPending(null)} onConfirm={() => router.replace(pending as '/warded')} />
      )}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12, width: '100%', maxWidth: 420, alignSelf: 'center' },
  head: { alignItems: 'center', marginBottom: 32 },
  title: { fontSize: 36, fontWeight: 'bold', color: warded.accent, letterSpacing: 5 },
  subtitle: { fontSize: 48, fontWeight: 'bold', color: warded.wardFire, letterSpacing: 8, marginTop: -4 },
  tagline: { fontSize: wardedFonts.md, color: warded.text, marginTop: 12, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  version: { color: warded.textDim, fontSize: wardedFonts.xs, textAlign: 'center', marginTop: 12 },
});
