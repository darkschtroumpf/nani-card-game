import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { warded, wardedFonts } from '../theme-warded';
import { setPrefs, usePrefs } from '../hooks/usePrefs';
import { resetProgress } from '../lib/storage';
import { Body, Btn, Confirm, Label } from '../components/warded/ui';

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleHint}>{hint}</Text>
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ false: warded.border, true: '#8a7420' }} thumbColor={value ? warded.accent : warded.textDim} />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const prefs = usePrefs();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}>
          <Text style={styles.backText}>← Menu</Text>
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>Paramètres</Text>

        <Label>Confort</Label>
        <Toggle label="Son" hint="Musique et bruitages" value={!prefs.muted} onChange={v => setPrefs({ muted: !v })} />
        <Toggle label="Texte instantané" hint="Affiche les dialogues sans effet de frappe" value={prefs.instantText} onChange={v => setPrefs({ instantText: v })} />
        <Toggle label="Conseils de début" hint="Guide la première nuit de chaque partie" value={!prefs.tutorialDone} onChange={v => setPrefs({ tutorialDone: !v })} />

        <Label>Sauvegarde</Label>
        <Btn label={done ? 'Progression effacée' : 'Effacer la progression'} sub="Campagne, talents, partie en cours et record de survie" color={warded.danger} disabled={done} onPress={() => setAsking(true)} />

        <Label>Crédits</Label>
        <Body>The Demon's Cycle est un jeu de fan, d'après le roman The Warded Man (L'Homme-Rune) de Peter V. Brett.</Body>
        <Body color={warded.textDim}>Développé avec React Native et Expo.</Body>
      </ScrollView>
      {asking && (
        <Confirm title="Tout effacer ?" text="Ta campagne, tes talents, ta partie en cours et ton record de survie seront perdus. Impossible de revenir en arrière." action="Tout effacer"
          onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); void resetProgress().then(() => setDone(true)); }} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: warded.bg },
  content: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 20 },
  backText: { color: warded.text, fontSize: wardedFonts.md },
  title: { color: warded.accent, fontSize: wardedFonts.xxl, fontWeight: 'bold', marginBottom: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: warded.bgCard, borderRadius: 12, padding: 14 },
  toggleLabel: { color: warded.text, fontSize: wardedFonts.md, fontWeight: 'bold' },
  toggleHint: { color: warded.textDim, fontSize: wardedFonts.sm },
});
