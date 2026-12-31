import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { demonColor, warded, wardColor, wardedFonts } from '../../theme-warded';
import type { GameState, Location } from '../../../engine/src/warded/types';
import {
  analyzeMesh, arlenBloodWard, arlenWardedFlesh, emergencyRepairWard, emergencySwapReserve, fortifyLocation, gather,
  getAllDirectionalCombos, getExpectedLosses, getLocationDefense, removeWard, repairWard, swapWards,
} from '../../../engine/src/warded/game';
import { DEMON_LABELS, RESOURCE_LABELS, TERRAIN_LABELS, WARD_LABELS } from '../../../engine/src/warded/labels';
import { DEMON_IMAGES } from '../../assets';
import type { GameAction } from '../../hooks/useWardedGame';
import { Btn, IconBtn, Label } from './ui';
import WardChain from './WardChain';

interface Props {
  state: GameState;
  location: Location;
  act: (action: GameAction, sfx?: 'ward_place' | 'heal' | 'damage' | 'button') => void;
  onClose: () => void;
}

type Extra = 'flesh' | 'blood' | null;

/** Fiche d'un lieu : habitants, réserves, chaîne de runes et actions possibles. */
export default function LocationDetail({ state, location: loc, act, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [slot, setSlot] = useState<number | null>(null);
  const [extra, setExtra] = useState<Extra>(null);

  const isDay = state.phase === 'day';
  const isPresence = state.presenceLocation === loc.id;
  const { ap, hp } = state.hero;
  const demons = state.demonsAtLocations[loc.id] ?? [];
  const hasFreeSlot = loc.wards.some(w => !w.ward);
  const selected = slot === null ? null : loc.wards[slot];
  const isArlen = state.hero.id === 'arlen';
  const gathered = 2 + state.talentEffects.resourceBonus;

  const pressSlot = (index: number) => {
    if (!isDay || loc.fallen) return;
    if (slot === null || slot === index) { setSlot(slot === index ? null : index); return; }
    const from = slot;
    act(s => { swapWards(s, loc.id, from, index); }, 'ward_place');
    setSlot(null);
  };

  const run = (action: GameAction, sfx: 'ward_place' | 'heal' | 'damage' = 'ward_place') => {
    act(action, sfx);
    setSlot(null);
    setExtra(null);
  };

  return (
    <View style={styles.wrap} accessibilityViewIsModal>
      <TouchableOpacity style={StyleSheet.absoluteFill} accessibilityLabel="Fermer la fiche" activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.name}>{loc.name}</Text>
            <Text style={styles.sub}>
              {TERRAIN_LABELS[loc.terrain]}{isPresence ? ' · ton héros est ici' : ''}
            </Text>
          </View>
          <IconBtn icon="✕" label="Fermer la fiche" onPress={onClose} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {loc.fallen ? (
            <Text style={styles.fallen}>Ce lieu est tombé. Plus personne n'y vit.</Text>
          ) : (
            <>
              <View style={styles.stats}>
                <Stat value={`${loc.population}/${loc.maxPopulation}`} label="Habitants" color={loc.population > 3 ? warded.success : warded.danger} />
                <Stat value={loc.stockpile.wood} label="Bois" color={warded.wood} />
                <Stat value={loc.stockpile.ink} label="Encre" color={warded.ink} />
                <Stat value={loc.stockpile.food} label="Vivres" color={warded.food} />
                <Stat value={getLocationDefense(state, loc)} label="Défense" color={warded.accent} />
              </View>

              <Label>Chaîne de runes</Label>
              <WardChain
                location={loc}
                mesh={analyzeMesh(loc)}
                combos={getAllDirectionalCombos(loc, state)}
                selectedSlot={slot}
                onSlotPress={pressSlot}
                isNight={!isDay}
              />

              {isDay && slot === null && <Text style={styles.hint}>Touche une rune pour la réparer, la reprendre ou la déplacer.</Text>}
              {isDay && slot !== null && <Text style={styles.hint}>Touche un autre emplacement pour les échanger.</Text>}

              {isDay && slot !== null && selected?.ward && !selected.isTemporary && (
                <View style={styles.row}>
                  {selected.durability < 4 && (ap > 0 ? (
                    <Btn style={styles.flex} label="🔧 Réparer" sub="1 PA, +2 durabilité" color={warded.success}
                      onPress={() => run(s => { repairWard(s, loc.id, slot); }, 'heal')} />
                  ) : (
                    <Btn style={styles.flex} label="🔧 Réparer" sub="1 PV, durabilité 4/4" color={warded.danger} disabled={hp <= 1}
                      onPress={() => run(s => emergencyRepairWard(s, loc.id, slot), 'heal')} />
                  ))}
                  <Btn style={styles.flex} label="Reprendre" sub="Retourne en réserve, gratuit" color={warded.text}
                    onPress={() => run(s => { removeWard(s, loc.id, slot); })} />
                </View>
              )}

              {isDay && ap > 0 && hasFreeSlot && state.wardReserves.length > 0 && (
                <View style={styles.wrapRow}>
                  {[...new Set(state.wardReserves)].map(w => (
                    <Btn key={w} label={`Poser ${WARD_LABELS[w]}`} sub="1 PA" color={wardColor(w)}
                      onPress={() => run(s => { fortifyLocation(s, w, loc.id); })} />
                  ))}
                </View>
              )}
              {isDay && ap === 0 && slot !== null && !selected?.isTemporary && state.wardReserves.length > 0 && (
                <View style={styles.wrapRow}>
                  {[...new Set(state.wardReserves)].map(w => (
                    <Btn key={w} label={`Poser ${WARD_LABELS[w]} ici`} sub="1 PV, urgence" color={warded.danger} disabled={hp <= 1}
                      onPress={() => run(s => emergencySwapReserve(s, loc.id, slot, s.wardReserves.indexOf(w)))} />
                  ))}
                </View>
              )}
              {isDay && (
                <Btn label={`Récolter +${gathered} ${RESOURCE_LABELS[loc.primaryResource]}`} sub={ap > 0 ? '1 PA, 6 au maximum par lieu' : 'Plus de PA aujourd\'hui'}
                  disabled={ap <= 0 || loc.stockpile[loc.primaryResource] >= 6}
                  onPress={() => run(s => { gather(s, loc.id); }, 'heal')} />
              )}

              {isDay && isArlen && hasFreeSlot && (
                <>
                  <View style={styles.row}>
                    <Btn style={styles.flex} label="Chair runée" sub="1 PA, rune pour 1 nuit" selected={extra === 'flesh'} disabled={ap <= 0}
                      onPress={() => setExtra(extra === 'flesh' ? null : 'flesh')} />
                    <Btn style={styles.flex} label="Rune de sang" sub="3 PV, rune permanente" color={warded.danger} selected={extra === 'blood'} disabled={hp <= 4}
                      onPress={() => setExtra(extra === 'blood' ? null : 'blood')} />
                  </View>
                  {extra && (
                    <View style={styles.wrapRow}>
                      {state.availableWards.map(w => (
                        <Btn key={w} label={WARD_LABELS[w]} color={wardColor(w)}
                          onPress={() => run(s => extra === 'blood' ? arlenBloodWard(s, w, loc.id) : void arlenWardedFlesh(s, w, loc.id))} />
                      ))}
                    </View>
                  )}
                </>
              )}

              {demons.length > 0 && (
                <>
                  <Label>Démons présents</Label>
                  {demons.map((d, i) => (
                    <View key={i} style={styles.demon}>
                      <Image source={DEMON_IMAGES[d.demon.type]} style={styles.demonImage} />
                      <Text style={[styles.demonName, { color: demonColor(d.demon.type) }]}>{DEMON_LABELS[d.demon.type]}</Text>
                      <Text style={styles.sub}>
                        {d.lullaby ? 'endormi' : d.frozen ? 'figé' : `force ${Math.max(0, d.currentStrength)}`}{d.swarmed ? ' (nuée)' : ''}
                      </Text>
                    </View>
                  ))}
                  <Text style={[styles.hint, { color: getExpectedLosses(state, loc) > 0 ? warded.danger : warded.success }]}>
                    Pertes prévues : {getExpectedLosses(state, loc)}
                  </Text>
                </>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function Stat({ value, label, color }: { value: string | number; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFillObject, zIndex: 60, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    width: '100%', maxWidth: 560, maxHeight: '85%', backgroundColor: warded.bgCard,
    borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: warded.border,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 8 },
  name: { color: warded.text, fontSize: wardedFonts.xl, fontWeight: 'bold' },
  sub: { color: warded.textDim, fontSize: wardedFonts.sm },
  content: { padding: 16, paddingTop: 4, gap: 12 },
  fallen: { color: warded.danger, fontSize: wardedFonts.md, textAlign: 'center', paddingVertical: 24 },
  stats: { flexDirection: 'row', gap: 6 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: warded.bgLight, borderRadius: 10, paddingVertical: 8 },
  statValue: { fontSize: wardedFonts.lg, fontWeight: 'bold' },
  statLabel: { color: warded.textDim, fontSize: 11 },
  hint: { color: warded.textDim, fontSize: wardedFonts.sm, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex: { flex: 1 },
  demon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  demonImage: { width: 34, height: 34, borderRadius: 17 },
  demonName: { flex: 1, fontSize: wardedFonts.md, fontWeight: '600' },
});
