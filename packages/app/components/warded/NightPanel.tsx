import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { demonColor, warded, wardedFonts } from '../../theme-warded';
import type { GameState } from '../../../engine/src/warded/types';
import { SONGS } from '../../../engine/src/warded/constants';
import {
  arlenWardedFist, arlenYoung_leurre, canWindRedirect, emergencyRepairWard, getExpectedLosses, jardirYoung_spearStrike,
  jardir_rally, jardir_sacrifice, leeshaYoung_cataplasme, leesha_triage, rojerYoung_melody, rojer_desperateMelody, rojer_minorCharm,
} from '../../../engine/src/warded/game';
import { DEMON_LABELS, WARD_LABELS } from '../../../engine/src/warded/labels';
import { DEMON_IMAGES } from '../../assets';
import type { GameAction, GameEvent } from '../../hooks/useWardedGame';
import type { Picking } from './DayPanel';
import { Btn, Label, TONE_COLORS } from './ui';

interface Props {
  state: GameState;
  act: (action: GameAction, sfx?: 'ward_place' | 'heal' | 'damage' | 'button' | 'demon_die') => void;
  picking: Picking | null;
  onPick: (picking: Picking | null) => void;
  events: GameEvent[];
}

/** Ce que le joueur peut faire entre l'arrivée des démons et leur assaut. */
export default function NightPanel({ state, act, picking, onPick, events }: Props) {
  const [showLog, setShowLog] = useState(false);
  const [melody, setMelody] = useState(false);
  const { hero, presenceLocation } = state;
  const here = state.locations.find(l => l.id === presenceLocation)!;
  const demonsHere = state.demonsAtLocations[presenceLocation] ?? [];
  const used = state.heroWaveAbilityUsed;
  const noAp = hero.ap <= 0;
  const strike = used || noAp || demonsHere.length === 0;
  const neighbours = state.adjacency[presenceLocation].some(id =>
    !state.locations.find(l => l.id === id)!.fallen && (state.demonsAtLocations[id] ?? []).some(d => !d.demon.isLocked && !d.demon.isBoss));
  const losses = state.locations.reduce((sum, l) => sum + getExpectedLosses(state, l), 0);

  const damaged = here.wards.map((ws, i) => ({ ws, i })).filter(({ ws }) => ws.ward && !ws.isTemporary && ws.durability < 4);
  const windable = state.locations.filter(l => !l.fallen).flatMap(l =>
    (state.demonsAtLocations[l.id] ?? []).map((d, i) => ({ loc: l, d, i })).filter(({ i }) => canWindRedirect(state, l.id, i)));
  const warriors = hero.jardir_warriors ?? [];
  const items = hero.leesha_consumables ?? [];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.verdict, { color: losses > 0 ? warded.danger : warded.success }]}>
        {losses > 0 ? `Si tu résous maintenant : ${losses} habitant${losses > 1 ? 's' : ''} perdu${losses > 1 ? 's' : ''}` : 'Toutes les défenses tiennent'}
      </Text>

      <Label>{used ? 'Action de héros utilisée pour cette vague' : 'Action de héros : une par vague'}</Label>

      {hero.id === 'arlen_young' && (
        <Btn label="Leurre" sub={neighbours ? '1 PA, attire vers toi un démon voisin' : 'Aucun démon voisin à attirer'} color="#FFD740" disabled={used || noAp || !neighbours} onPress={() => act(arlenYoung_leurre)} />
      )}
      {hero.id === 'jardir_young' && (
        <Btn label="Coup de lance" sub={demonsHere.length ? '1 PA, -2 force au démon le plus fort à tes côtés' : 'Aucun démon à tes côtés'} color="#FF6B6B" disabled={strike} onPress={() => act(jardirYoung_spearStrike, 'demon_die')} />
      )}
      {hero.id === 'rojer_young' && (
        <Btn label="Mélodie instinctive" sub={demonsHere.length ? '1 PA, -2 force au démon le plus fort à tes côtés' : 'Aucun démon à tes côtés'} color="#A98BFF" disabled={strike} onPress={() => act(rojerYoung_melody, 'heal')} />
      )}
      {hero.id === 'leesha_young' && (
        <Btn label="Cataplasme" sub={here.population >= here.maxPopulation ? 'Personne à soigner ici' : '1 PA, +2 habitants là où tu te tiens'} color="#69F0AE"
          disabled={used || noAp || here.population >= here.maxPopulation} onPress={() => act(leeshaYoung_cataplasme, 'heal')} />
      )}

      {hero.id === 'arlen' && (
        <>
          <Btn label={`Poing runé : -${hero.arlenCharge ?? 0} force`} sub={demonsHere.length ? '1 PA, sur le démon le plus fort à tes côtés' : 'Aucun démon à tes côtés'} color="#FFD740"
            disabled={strike || !hero.arlenCharge} onPress={() => act(arlenWardedFist, 'demon_die')} />
          <Btn label={picking?.kind === 'mist' ? 'Touche un lieu de la carte' : 'Marche-brume'} sub={`5 Charges (tu en as ${hero.arlenCharge ?? 0}), rejoins un autre lieu`}
            color="#A98BFF" selected={picking?.kind === 'mist'} disabled={(hero.arlenCharge ?? 0) < 5}
            onPress={() => onPick(picking?.kind === 'mist' ? null : { kind: 'mist' })} />
        </>
      )}

      {hero.id === 'jardir' && (
        <>
          <Btn label="Ralliement" sub="Un guerrier à tes côtés remonte au moins à 3 force" color="#FF6B6B"
            disabled={used || noAp || !warriors.some(w => w.locationId === presenceLocation)} onPress={() => act(jardir_rally, 'heal')} />
          {warriors.filter((w, i) => warriors.findIndex(x => x.locationId === w.locationId) === i).map(w => (
            <Btn key={w.locationId} label={`Sacrifice : ${state.locations.find(l => l.id === w.locationId)?.name}`}
              sub={`2 PV et ce guerrier, -${w.strength * 2} force à tous les démons du lieu`} color={warded.danger}
              disabled={hero.hp <= 3 || !(state.demonsAtLocations[w.locationId] ?? []).length} onPress={() => act(s => jardir_sacrifice(s, w.locationId), 'damage')} />
          ))}
        </>
      )}

      {hero.id === 'rojer' && (
        <>
          <Btn label="Charme mineur" sub={neighbours ? '1 PA, attire vers toi un démon voisin' : 'Aucun démon voisin à attirer'} color="#A98BFF" disabled={used || noAp || !neighbours} onPress={() => act(rojer_minorCharm, 'heal')} />
          <Btn label="Mélodie désespérée" sub="3 PV, joue une chanson de plus maintenant" color={warded.danger} selected={melody} disabled={hero.hp <= 4} onPress={() => setMelody(!melody)} />
          {melody && hero.hp > 4 && SONGS.map(song => (
            <Btn key={song.type} align="left" label={song.name} sub={song.effect} color="#A98BFF"
              onPress={() => { act(s => rojer_desperateMelody(s, song.type), 'heal'); setMelody(false); }} />
          ))}
        </>
      )}

      {hero.id === 'leesha' && (
        <>
          <Text style={styles.small}>{items.length ? 'Choisis un objet, puis le lieu où l\'utiliser.' : 'Aucun objet : tu peux en fabriquer le jour.'}</Text>
          <View style={styles.wrap}>
            {items.map((item, i) => {
              const on = picking?.kind === 'consumable' && picking.index === i;
              return (
                <Btn key={i} label={item.name} color="#69F0AE" selected={on} disabled={used}
                  onPress={() => item.type === 'hora_lantern' ? act(s => leesha_triage(s, i), 'heal') : onPick(on ? null : { kind: 'consumable', index: i })} />
              );
            })}
          </View>
        </>
      )}

      {windable.length > 0 && (
        <>
          <Label>Rune de Vent : détourner un démon (1 PA)</Label>
          <View style={styles.wrap}>
            {windable.slice(0, 8).map(({ loc, d, i }) => {
              const on = picking?.kind === 'wind' && picking.from === loc.id && picking.index === i;
              return (
                <TouchableOpacity key={loc.id + i} accessibilityRole="button" accessibilityState={{ selected: on }}
                  accessibilityLabel={`Détourner un ${DEMON_LABELS[d.demon.type]}, force ${d.currentStrength}, ${loc.name}`}
                  style={[styles.wind, { borderColor: demonColor(d.demon.type) }, on && { backgroundColor: demonColor(d.demon.type) + '40' }]}
                  onPress={() => onPick(on ? null : { kind: 'wind', from: loc.id, index: i })}>
                  <Image source={DEMON_IMAGES[d.demon.type]} style={styles.windImage} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.windText}>Force {d.currentStrength}</Text>
                    <Text style={styles.small} numberOfLines={1}>{loc.name}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}

      {damaged.length > 0 && !state.nightRepairUsed && (
        <>
          <Label>Réparation d'urgence ici : une par vague (1 PA)</Label>
          <View style={styles.wrap}>
            {damaged.map(({ ws, i }) => (
              <Btn key={i} label={`🔧 ${WARD_LABELS[ws.ward!]} ${ws.durability}/4`} color={warded.warning} disabled={noAp}
                onPress={() => act(s => emergencyRepairWard(s, presenceLocation, i), 'heal')} />
            ))}
          </View>
        </>
      )}

      {events.length > 0 && (
        <>
          <TouchableOpacity accessibilityRole="button" style={styles.logToggle} onPress={() => setShowLog(!showLog)}>
            <Text style={styles.logTitle}>{showLog ? '▾' : '▸'} Ce que tes runes ont fait ({events.length})</Text>
          </TouchableOpacity>
          {showLog && events.map(e => (
            <Text key={e.id} style={[styles.small, { color: e.tone === 'neutral' ? warded.text : TONE_COLORS[e.tone] }]}>• {e.text}</Text>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, gap: 10 },
  verdict: { fontSize: wardedFonts.md, fontWeight: 'bold', textAlign: 'center' },
  small: { color: warded.textDim, fontSize: wardedFonts.sm, lineHeight: 18 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wind: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 12, padding: 6, paddingRight: 12, minHeight: 46, maxWidth: '48%' },
  windImage: { width: 32, height: 32, borderRadius: 16 },
  windText: { color: warded.text, fontSize: wardedFonts.sm, fontWeight: 'bold' },
  logToggle: { minHeight: 44, justifyContent: 'center' },
  logTitle: { color: warded.accent, fontSize: wardedFonts.sm, fontWeight: 'bold' },
});
