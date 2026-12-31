import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { warded, wardedFonts, wardColor } from '../../theme-warded';
import type { GameState, Location, LocationId, ThreatLevel } from '../../../engine/src/warded/types';
import { getExpectedLosses } from '../../../engine/src/warded/game';
import { WARD_LABELS } from '../../../engine/src/warded/labels';
import { DEMON_IMAGES, LOCATION_IMAGES, WARD_IMAGES, WARD_IMAGES_ENHANCED } from '../../assets';

export const THREAT: Record<ThreatLevel, { color: string; label: string }> = {
  low: { color: warded.success, label: 'Calme' },
  medium: { color: warded.warning, label: 'Menacé' },
  high: { color: warded.danger, label: 'En danger' },
  extreme: { color: '#ff2d55', label: 'Critique' },
};

const NODE_W = 112;
const POSITIONS: Record<string, { x: number; y: number }> = {
  north: { x: 0.5, y: 0 }, west: { x: 0, y: 0.5 }, east: { x: 1, y: 0.5 }, south: { x: 0.5, y: 1 },
};
const EDGES: [string, string][] = [['north', 'west'], ['north', 'east'], ['west', 'south'], ['east', 'south']];

interface Props {
  state: GameState;
  selected: LocationId | null;
  onPress: (id: LocationId) => void;
  forecast: Record<LocationId, ThreatLevel> | null;
  /** Lieux où l'action en cours est possible ; les autres sont estompés. */
  targets: LocationId[] | null;
  damaged: string[];
}

export default function WorldMap({ state, selected, onPress, forecast, targets, damaged }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [nodeH, setNodeH] = useState(100);
  // Petit écran : fiches réduites pour que les lieux ne se chevauchent pas
  const compact = size.h > 0 && size.h < 290;
  useEffect(() => { setNodeH(100); }, [compact]);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (damaged.length === 0) return;
    Animated.sequence([5, -5, 4, -4, 0].map(toValue =>
      Animated.timing(shake, { toValue, duration: 55, useNativeDriver: true }))).start();
  }, [damaged, shake]);

  const visible = state.locations.filter(l => l.maxPopulation > 0);
  const place = (position: string) => {
    const p = POSITIONS[position];
    return { left: p.x * Math.max(0, size.w - NODE_W), top: p.y * Math.max(0, size.h - nodeH) };
  };

  return (
    <View
      style={styles.map}
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        setSize({ w: Math.min(width, 520), h: height });
      }}
    >
      <View style={{ width: size.w, height: size.h }}>
        {EDGES.filter(edge => edge.every(p => visible.some(l => l.position === p))).map(([a, b]) => {
          const from = place(a);
          const to = place(b);
          const dx = to.left - from.left;
          const dy = to.top - from.top;
          const length = Math.hypot(dx, dy);
          return (
            <View key={a + b} style={[styles.edge, {
              width: length,
              left: (from.left + to.left + NODE_W - length) / 2,
              top: (from.top + to.top + nodeH) / 2,
              transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
            }]} />
          );
        })}
        {size.w > 0 && visible.map(loc => (
          <Animated.View
            key={loc.id}
            onLayout={e => { const h = e.nativeEvent.layout.height; if (h > nodeH) setNodeH(h); }}
            style={[{ position: 'absolute', width: NODE_W }, place(loc.position), damaged.includes(loc.id) && { transform: [{ translateX: shake }] }]}
          >
            <Node
              state={state}
              loc={loc}
              threat={forecast?.[loc.id]}
              selected={selected === loc.id}
              dimmed={!!targets && !targets.includes(loc.id)}
              compact={compact}
              targeted={!!targets && targets.includes(loc.id)}
              onPress={() => onPress(loc.id)}
            />
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

function Node({ state, loc, threat, selected, dimmed, targeted, compact, onPress }: {
  state: GameState; loc: Location; threat?: ThreatLevel; selected: boolean; dimmed: boolean; targeted: boolean; compact: boolean; onPress: () => void;
}) {
  const isPresence = state.presenceLocation === loc.id;
  const demons = state.demonsAtLocations[loc.id] ?? [];
  const strength = demons.reduce((sum, d) => sum + d.currentStrength, 0);
  const losses = getExpectedLosses(state, loc);
  const popRatio = loc.population / Math.max(1, loc.maxPopulation);
  const popColor = loc.population > 3 ? warded.success : loc.population > 1 ? warded.warning : warded.danger;
  const runes = loc.wards.filter(w => w.ward).map(w => WARD_LABELS[w.ward!]);
  const border = selected || targeted ? warded.accent : threat ? THREAT[threat].color : demons.length > 0 ? (losses > 0 ? warded.danger : warded.success) : warded.border;

  const label = loc.fallen
    ? `${loc.name}, lieu tombé`
    : [
      loc.name,
      `${loc.population} habitants sur ${loc.maxPopulation}`,
      runes.length ? `runes : ${runes.join(', ')}` : 'aucune rune',
      isPresence ? 'ton héros est ici' : '',
      threat ? `menace : ${THREAT[threat].label}` : '',
      demons.length ? `${demons.length} démons, force ${strength}, ${losses} pertes prévues` : '',
    ].filter(Boolean).join('. ');

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      activeOpacity={0.75}
      onPress={onPress}
      style={[styles.node, { borderColor: border }, targeted && styles.nodeTargeted, (dimmed || loc.fallen) && { opacity: 0.45 }]}
    >
      <View style={[styles.nodeHead, compact && { minHeight: 0 }]}>
        {!compact && <Image source={LOCATION_IMAGES[loc.id]} style={styles.nodeImage} />}
        <Text style={[styles.nodeName, compact && { textAlign: 'center' }]} numberOfLines={compact ? 1 : 3}>{loc.name}</Text>
      </View>

      {loc.fallen ? (
        <Text style={styles.fallen}>TOMBÉ</Text>
      ) : (
        <>
          <View style={styles.popBar}>
            <View style={[styles.popFill, { width: `${popRatio * 100}%`, backgroundColor: popColor }]} />
            <Text style={styles.popText}>👥 {loc.population}/{loc.maxPopulation}</Text>
          </View>
          <View style={styles.runes}>
            {loc.wards.map((ws, i) => (
              <View key={i} style={[styles.rune, ws.ward ? { borderColor: wardColor(ws.ward) } : styles.runeEmpty]}>
                {ws.ward && (
                  <Image
                    source={(ws.enhanced && WARD_IMAGES_ENHANCED[ws.ward]) || WARD_IMAGES[ws.ward]}
                    style={[styles.runeImage, !ws.isTemporary && ws.durability <= 1 && { opacity: 0.45 }]}
                  />
                )}
              </View>
            ))}
          </View>
          {demons.length > 0 && (
            <View style={compact && styles.inline}>
              <View style={styles.demons}>
                {demons.slice(0, compact ? 2 : 5).map((d, i) => (
                  <Image key={i} source={DEMON_IMAGES[d.demon.type]} style={[styles.demon, (d.frozen || d.lullaby) && { opacity: 0.4 }]} />
                ))}
                {demons.length > (compact ? 2 : 5) && <Text style={styles.more}>+{demons.length - (compact ? 2 : 5)}</Text>}
              </View>
              <Text style={[styles.verdict, { color: losses > 0 ? warded.danger : warded.success }]}>
                {losses > 0 ? `💥 -${losses}${compact ? '' : ' pop'}` : compact ? '🛡' : '🛡 tient bon'}
              </Text>
            </View>
          )}
          {threat && !compact && <Text style={[styles.verdict, { color: THREAT[threat].color }]}>{THREAT[threat].label}</Text>}
        </>
      )}
      {isPresence && !loc.fallen && <View style={styles.presence}><Text style={styles.presenceText}>⚔</Text></View>}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, alignItems: 'center', marginHorizontal: 12, marginVertical: 10 },
  edge: { position: 'absolute', height: 2, backgroundColor: warded.textDim + '50' },
  node: { backgroundColor: 'rgba(20,20,32,0.95)', borderWidth: 2, borderRadius: 12, padding: 6, gap: 4 },
  nodeTargeted: { borderWidth: 3, backgroundColor: '#2c2716' },
  nodeHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  nodeImage: { width: 32, height: 32, borderRadius: 16 },
  nodeName: { flex: 1, color: warded.text, fontSize: 11, lineHeight: 13, fontWeight: 'bold' },
  popBar: { height: 16, borderRadius: 8, backgroundColor: '#05050a', overflow: 'hidden', justifyContent: 'center' },
  popFill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.55 },
  popText: { color: '#fff', fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
  runes: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  rune: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, overflow: 'hidden' },
  runeEmpty: { borderColor: warded.textDark, borderStyle: 'dashed' },
  runeImage: { width: '100%', height: '100%' },
  demons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  demon: { width: 20, height: 20, borderRadius: 10, marginHorizontal: -1, borderWidth: 1, borderColor: '#000' },
  more: { color: warded.text, fontSize: 11, marginLeft: 4 },
  inline: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  verdict: { fontSize: wardedFonts.xs, fontWeight: 'bold', textAlign: 'center' },
  fallen: { color: warded.danger, fontSize: wardedFonts.md, fontWeight: 'bold', textAlign: 'center', letterSpacing: 2, paddingVertical: 12 },
  presence: {
    position: 'absolute', top: -12, left: -8, width: 26, height: 26, borderRadius: 13,
    backgroundColor: warded.accent, alignItems: 'center', justifyContent: 'center',
  },
  presenceText: { fontSize: 14, color: '#14110a' },
});
