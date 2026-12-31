import { ImageBackground, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { warded, wardedFonts } from '../../theme-warded';
import type { GameState } from '../../../engine/src/warded/types';
import { calculateScore } from '../../../engine/src/warded/game';
import { SCENE_IMAGES } from '../../assets';
import { Btn } from './ui';

interface Props {
  state: GameState;
  endless: boolean;
  nights: number;
  /** Record avant cette partie, en survie. */
  previousRecord: number;
  campaign: boolean;
  onReplay: () => void;
  onLeave: () => void;
}

export default function GameOver({ state, endless, nights, previousRecord, campaign, onReplay, onLeave }: Props) {
  const score = calculateScore(state);
  const goals: [boolean, string][] = [
    [true, 'Survivre à toutes les nuits'],
    [score.noLocationFell, 'Ne perdre aucun lieu'],
    [score.noLocationFell && score.heroHealthy, 'Et finir avec plus de la moitié de tes PV'],
  ];
  const title = endless ? `${nights} nuit${nights > 1 ? 's' : ''} survécue${nights > 1 ? 's' : ''}` : state.victory ? 'L\'aube se lève' : 'La nuit l\'emporte';

  return (
    <ImageBackground source={SCENE_IMAGES[state.victory ? 'dawn_victory' : 'wards_breaking']} style={styles.screen} imageStyle={{ opacity: 0.4 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, { color: state.victory || endless ? warded.accent : warded.danger }]}>{title}</Text>
          {endless && (
            <Text style={styles.record}>{nights > previousRecord ? '🏆 Nouveau record !' : `Record : ${previousRecord} nuit${previousRecord > 1 ? 's' : ''}`}</Text>
          )}
          {state.victory && !endless && (
            <View style={styles.card}>
              <Text accessibilityLabel={`${score.stars} étoiles sur 3`} style={styles.stars}>{'★'.repeat(score.stars)}{'☆'.repeat(3 - score.stars)}</Text>
              {goals.map(([ok, text]) => (
                <Text key={text} style={[styles.text, { color: ok ? warded.success : warded.textDim }]}>{ok ? '✓' : '○'} {text}</Text>
              ))}
            </View>
          )}
          {!state.victory && <Text style={[styles.text, { textAlign: 'center' }]}>{state.defeatReason}</Text>}
          <View style={styles.stats}>
            {([[state.stats.demonsKilled, 'Démons détruits'], [state.stats.wardsCrafted, 'Runes forgées'], [state.stats.activationsUsed, 'Défenses activées']] as [number, string][]).map(([v, l]) => (
              <View key={l} style={styles.stat}>
                <Text style={styles.statValue}>{v}</Text>
                <Text style={styles.statLabel}>{l}</Text>
              </View>
            ))}
          </View>
          {!state.victory && !endless && (
            <Text style={styles.tip}>Conseil : tiens-toi là où l'attaque est la plus forte, et répare tes runes le jour avant d'en forger d'autres.</Text>
          )}
          <Btn filled={!(campaign && state.victory)} label={state.victory ? 'Rejouer' : 'Réessayer'} onPress={onReplay} />
          <Btn filled={campaign && state.victory} label={campaign ? (state.victory ? 'Continuer la campagne' : 'Retour à la campagne') : 'Retour au menu'} color={campaign && state.victory ? warded.accent : warded.text} onPress={onLeave} />
        </ScrollView>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 460, alignSelf: 'center' },
  title: { fontSize: wardedFonts.title, fontWeight: 'bold', textAlign: 'center' },
  record: { color: warded.accent, fontSize: wardedFonts.lg, textAlign: 'center', fontWeight: 'bold' },
  card: { backgroundColor: 'rgba(16,16,26,0.9)', borderRadius: 16, padding: 16, gap: 6 },
  stars: { color: warded.accent, fontSize: 40, textAlign: 'center' },
  text: { color: warded.text, fontSize: wardedFonts.md, lineHeight: 22 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: 'rgba(16,16,26,0.9)', borderRadius: 12, padding: 10, alignItems: 'center' },
  statValue: { color: warded.accent, fontSize: wardedFonts.xl, fontWeight: 'bold' },
  statLabel: { color: warded.textDim, fontSize: wardedFonts.xs, textAlign: 'center' },
  tip: { color: warded.text, fontSize: wardedFonts.sm, lineHeight: 19, fontStyle: 'italic', textAlign: 'center' },
});
