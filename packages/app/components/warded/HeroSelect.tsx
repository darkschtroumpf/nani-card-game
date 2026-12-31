import { useState } from 'react';
import { Image, ImageBackground, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { warded, wardedFonts } from '../../theme-warded';
import type { Difficulty, HeroId } from '../../../engine/src/warded/types';
import { HEROES } from '../../../engine/src/warded/constants';
import { BG_NIGHT, HERO_IMAGES } from '../../assets';
import { HERO_INFO } from '../../lib/heroes';
import { Btn } from './ui';

const DIFFICULTIES: { key: Difficulty; label: string; sub: string; color: string }[] = [
  { key: 'new_moon', label: 'Facile', sub: '2 nuits', color: warded.success },
  { key: 'waning', label: 'Normal', sub: '3 nuits', color: warded.accent },
  { key: 'midnight', label: 'Difficile', sub: '4 nuits', color: warded.danger },
];

export default function HeroSelect({ endless, highScore, onStart, onBack }: {
  endless: boolean; highScore: number; onStart: (hero: HeroId, difficulty: Difficulty) => void; onBack: () => void;
}) {
  const [heroId, setHeroId] = useState<HeroId>('arlen');
  const [difficulty, setDifficulty] = useState<Difficulty>('waning');

  return (
    <SafeAreaView style={styles.screen}>
      <ImageBackground source={BG_NIGHT} style={StyleSheet.absoluteFill} imageStyle={{ opacity: 0.3 }} />
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity accessibilityRole="button" onPress={onBack} style={styles.back}><Text style={styles.backText}>← Menu</Text></TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Choisis ton héros</Text>
        <Text style={styles.sub}>
          {endless ? `Survie : combien de nuits tiendras-tu ? Record : ${highScore}` : 'Partie rapide : survis au nombre de nuits choisi'}
        </Text>
        {HEROES.filter(h => HERO_INFO[h.id].gameplay).map(h => {
          const info = HERO_INFO[h.id];
          const on = heroId === h.id;
          return (
            <TouchableOpacity key={h.id} accessibilityRole="button" accessibilityState={{ selected: on }} activeOpacity={0.8}
              onPress={() => setHeroId(h.id)} style={[styles.card, on && { borderColor: info.color, borderWidth: 2 }]}>
              <View style={styles.row}>
                <Image source={HERO_IMAGES[h.id]} style={[styles.portrait, { borderColor: info.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: info.color }]}>{info.name}</Text>
                  <Text style={styles.sub}>{h.ap} PA par jour · {h.hp} PV</Text>
                </View>
              </View>
              {on && (
                <>
                  <Text style={styles.lore}>{info.lore}</Text>
                  <Text style={styles.text}>{info.gameplay}</Text>
                </>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        {!endless && (
          <View style={styles.row}>
            {DIFFICULTIES.map(d => (
              <Btn key={d.key} label={d.label} sub={d.sub} color={d.color} selected={difficulty === d.key} style={{ flex: 1 }} onPress={() => setDifficulty(d.key)} />
            ))}
          </View>
        )}
        <Btn filled label={`Commencer avec ${HERO_INFO[heroId].name.split(',')[0]}`} color={HERO_INFO[heroId].color}
          onPress={() => onStart(heroId, endless ? 'endless' : difficulty)} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  content: { padding: 16, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 20 },
  backText: { color: warded.text, fontSize: wardedFonts.md },
  title: { color: warded.accent, fontSize: wardedFonts.xxl, fontWeight: 'bold' },
  sub: { color: warded.textDim, fontSize: wardedFonts.sm },
  card: { backgroundColor: 'rgba(20,20,32,0.92)', borderWidth: 1, borderColor: warded.border, borderRadius: 14, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  portrait: { width: 60, height: 60, borderRadius: 30, borderWidth: 2 },
  name: { fontSize: wardedFonts.lg, fontWeight: 'bold' },
  lore: { color: warded.textDim, fontSize: wardedFonts.sm, lineHeight: 19, fontStyle: 'italic' },
  text: { color: warded.text, fontSize: wardedFonts.md, lineHeight: 21 },
  footer: { padding: 16, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
