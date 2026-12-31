import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { demonColor, warded, wardColor, wardedFonts } from '../theme-warded';
import { CHAPTER_WARD_AVAILABILITY, DEMON_TYPES, TRIPLE_WARD_COMBOS, WARD_ACTIVES, WARD_COMBOS, WARD_COSTS, WARD_LINK_PROFILES, WARD_PASSIVES, WARD_TYPES } from '../../engine/src/warded/constants';
import { DEMON_LABELS, SURGE_LABELS, WARD_LABELS } from '../../engine/src/warded/labels';
import type { TripleWardCombo, WardCombo, WardType } from '../../engine/src/warded/types';
import { DEMON_IMAGES, WARD_IMAGES } from '../assets';
import { costText } from '../components/warded/DayPanel';
import { Label } from '../components/warded/ui';

const TABS = [['rules', 'Règles'], ['wards', 'Runes'], ['demons', 'Démons'], ['combos', 'Combos']] as const;
type Tab = (typeof TABS)[number][0];

const RULES: [string, string][] = [
  ['Le but', 'Survis à toutes les nuits. Tu perds si trop de lieux tombent, si le lieu où tu te tiens tombe, ou si tu n\'as plus de PV.'],
  ['Le jour', 'Dépense tes points d\'action (PA) : forger une rune, la poser, récolter ou réparer coûtent chacun 1 PA.'],
  ['La nuit', 'Trois vagues attaquent. Tes runes agissent seules, puis tu peux utiliser ton action de héros avant de résoudre l\'assaut.'],
  ['Les pertes', 'Pertes = force des démons moins la défense du lieu. La carte les annonce avant que tu résolves l\'assaut.'],
  ['Ta place', 'Là où tu te tiens, les runes frappent plus fort. Tu peux changer de lieu une fois par nuit, avant la première vague.'],
  ['L\'ordre des runes', 'Chaque lieu porte jusqu\'à trois runes. Plus elles sont bien liées, moins elles s\'usent. Certaines paires, dans le bon ordre, forment un combo.'],
  ['L\'usure', 'Une rune a 4 points de durabilité. Elle en perd à l\'aube et quand une brèche s\'ouvre. Répare-la le jour.'],
  ['Les étoiles', 'Une pour la victoire, une si aucun lieu n\'est tombé, une si tu finis en plus avec plus de la moitié de tes PV. Elles achètent des talents.'],
];

const firstChapter = (ward: WardType) =>
  Object.keys(CHAPTER_WARD_AVAILABILITY).map(Number).sort((a, b) => a - b).find(id => CHAPTER_WARD_AVAILABILITY[id].includes(ward));

export default function CodexScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('rules');

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <TouchableOpacity accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}>
          <Text style={styles.backText}>← Menu</Text>
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Codex</Text>
        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map(([id, label]) => (
            <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}>
              <Text style={[styles.tabText, tab === id && { color: warded.accent }]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <ScrollView key={tab} contentContainerStyle={styles.content}>
        {tab === 'rules' && (
          <>
            {RULES.map(([name, text]) => (
              <View key={name} style={styles.card}><Text style={styles.name}>{name}</Text><Text style={styles.text}>{text}</Text></View>
            ))}
            <Label>Nuits particulières</Label>
            {Object.values(SURGE_LABELS).map(s => <Text key={s.name} style={styles.text}><Text style={styles.bold}>{s.name} : </Text>{s.effect}</Text>)}
          </>
        )}
        {tab === 'wards' && WARD_TYPES.map(w => (
          <View key={w} style={[styles.card, { borderColor: wardColor(w) + '70' }]}>
            <View style={styles.row}>
              <Image source={WARD_IMAGES[w]} style={styles.image} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: wardColor(w) }]}>{WARD_LABELS[w]}</Text>
                <Text style={styles.dim}>{costText(WARD_COSTS[w])} · dès le chapitre {firstChapter(w)}</Text>
                <Text style={styles.dim}>Liens : {WARD_LINK_PROFILES[w].leftLinks} à gauche, {WARD_LINK_PROFILES[w].rightLinks} à droite</Text>
              </View>
            </View>
            <Text style={styles.text}><Text style={styles.bold}>Toujours : </Text>{WARD_PASSIVES[w]}</Text>
            <Text style={styles.text}><Text style={styles.bold}>{WARD_ACTIVES[w].name}, à chaque vague : </Text>{WARD_ACTIVES[w].effect}</Text>
          </View>
        ))}
        {tab === 'demons' && DEMON_TYPES.map(d => (
          <View key={d.type} style={[styles.card, { borderColor: demonColor(d.type) + '70' }]}>
            <View style={styles.row}>
              <Image source={DEMON_IMAGES[d.type]} style={styles.image} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: demonColor(d.type) }]}>{DEMON_LABELS[d.type][0].toUpperCase() + DEMON_LABELS[d.type].slice(1)}</Text>
                <Text style={styles.dim}>Force {d.baseStrength} · {d.targeting}</Text>
              </View>
            </View>
            <Text style={styles.text}>{d.special}</Text>
          </View>
        ))}
        {tab === 'combos' && (
          <>
            <Text style={styles.text}>L'ordre compte, de gauche à droite.</Text>
            <Label>Deux runes</Label>
            {WARD_COMBOS.map(c => <Combo key={c.name} combo={c} need={`Lien ${c.minBondStrength} au moins`} />)}
            <Label>Trois runes</Label>
            {TRIPLE_WARD_COMBOS.map(c => <Combo key={c.name} combo={c} need={`Maillage ${c.minTotalMesh} au moins`} />)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Combo({ combo, need }: { combo: WardCombo | TripleWardCombo; need: string }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {combo.wards.map((w, i) => <Image key={i} source={WARD_IMAGES[w]} style={styles.small} />)}
        <Text style={[styles.name, { flex: 1 }]}>{combo.name}</Text>
      </View>
      <Text style={styles.dim}>{combo.wards.map(w => WARD_LABELS[w]).join(' puis ')} · chapitre {combo.unlockedAtChapter} · {need}</Text>
      <Text style={styles.text}><Text style={styles.bold}>Toujours : </Text>{combo.passiveEffect}</Text>
      <Text style={styles.text}><Text style={styles.bold}>{combo.activeName} : </Text>{combo.activeEffect}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  top: { paddingHorizontal: 16, paddingTop: 8, width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 20 },
  backText: { color: warded.text, fontSize: wardedFonts.md },
  title: { color: warded.accent, fontSize: wardedFonts.xxl, fontWeight: 'bold' },
  tabs: { flexDirection: 'row', marginTop: 8, borderBottomWidth: 1, borderColor: warded.border },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: warded.accent },
  tabText: { color: warded.textDim, fontSize: wardedFonts.md, fontWeight: 'bold' },
  content: { padding: 16, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: warded.bgCard, borderWidth: 1, borderColor: warded.border, borderRadius: 14, padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  image: { width: 60, height: 60, borderRadius: 30 },
  small: { width: 34, height: 34, borderRadius: 17 },
  name: { color: warded.accent, fontSize: wardedFonts.lg, fontWeight: 'bold' },
  text: { color: warded.text, fontSize: wardedFonts.md, lineHeight: 21 },
  dim: { color: warded.textDim, fontSize: wardedFonts.sm, lineHeight: 18 },
  bold: { fontWeight: 'bold' },
});
