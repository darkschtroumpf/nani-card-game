import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { warded, wardColor, wardedFonts } from '../../theme-warded';
import type { GameState, Location, LocationId, SongType, WardCombo, WardType } from '../../../engine/src/warded/types';
import { CONSUMABLE_RECIPES, SONGS, WARD_ACTIVES, WARD_COMBOS, WARD_COSTS, WARD_PASSIVES } from '../../../engine/src/warded/constants';
import {
  craftWard, getAllDirectionalCombos, jardir_crownOfKaji, leesha_bloodPotion, leesha_craftConsumable, leesha_greaterWardCircle,
  leesha_useConsumable, rojer_rehearse, rojer_symphony, surgeOfWill,
} from '../../../engine/src/warded/game';
import { WARD_LABELS } from '../../../engine/src/warded/labels';
import { WARD_IMAGES } from '../../assets';
import type { GameAction } from '../../hooks/useWardedGame';
import { Btn, Label } from './ui';

export type Picking =
  | { kind: 'ward'; ward: WardType }
  | { kind: 'warrior' }
  | { kind: 'consumable'; index: number }
  | { kind: 'mist' }
  | { kind: 'wind'; from: LocationId; index: number };

interface Props {
  state: GameState;
  act: (action: GameAction, sfx?: 'ward_place' | 'heal' | 'damage' | 'button') => void;
  picking: Picking | null;
  onPick: (picking: Picking | null) => void;
}

type Tab = 'forge' | 'hero' | 'combos';
type Songs = [SongType | null, SongType | null, SongType | null];

const living = (state: GameState) => state.locations.filter(l => !l.fallen && l.maxPopulation > 0);

export function costText(cost: { wood: number; ink: number; food: number }): string {
  return [cost.wood && `${cost.wood} Bois`, cost.ink && `${cost.ink} Encre`, cost.food && `${cost.food} Vivres`].filter(Boolean).join(' + ');
}

/** Lieu qui peut payer le coût et qui a le plus de réserves. */
function payer(state: GameState, cost: { wood: number; ink: number; food: number }): Location | undefined {
  return living(state)
    .filter(l => l.stockpile.wood >= cost.wood && l.stockpile.ink >= cost.ink && l.stockpile.food >= cost.food)
    .sort((a, b) => (b.stockpile.wood + b.stockpile.ink) - (a.stockpile.wood + a.stockpile.ink))[0];
}

/** Combos réalisables en posant une ou deux runes de la réserve. */
function possibleCombos(state: GameState): { loc: string; combo: WardCombo; missing: WardType[] }[] {
  const found: { loc: string; combo: WardCombo; missing: WardType[] }[] = [];
  for (const loc of living(state)) {
    const present = loc.wards.flatMap(w => (w.ward ? [w.ward] : []));
    const active = new Set(getAllDirectionalCombos(loc, state).map(c => c.name));
    for (const combo of WARD_COMBOS) {
      if (combo.unlockedAtChapter > state.chapter || active.has(combo.name)) continue;
      const pool = [...present];
      const missing = combo.wards.filter(w => {
        const i = pool.indexOf(w);
        if (i >= 0) pool.splice(i, 1);
        return i < 0;
      });
      const reserve = [...state.wardReserves];
      const affordable = missing.every(w => {
        const i = reserve.indexOf(w);
        if (i >= 0) reserve.splice(i, 1);
        return i >= 0;
      });
      if (affordable && missing.length <= loc.wards.length - present.length) found.push({ loc: loc.name, combo, missing });
    }
  }
  return found;
}

export default function DayPanel({ state, act, picking, onPick }: Props) {
  const [tab, setTab] = useState<Tab>('forge');
  const [card, setCard] = useState<WardType | null>(null);
  const hasHeroTab = !state.hero.id.endsWith('_young');

  return (
    <View style={styles.panel}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {([['forge', '⚒ Runes'], ['hero', hasHeroTab ? '⚔ Héros' : '🩸 Effort'], ['combos', '✨ Combos']] as [Tab, string][]).map(([id, label]) => (
          <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
            style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}>
            <Text style={[styles.tabText, tab === id && { color: warded.accent }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'forge' && <Forge state={state} act={act} picking={picking} onPick={onPick} card={card} setCard={setCard} />}
        {tab === 'hero' && <HeroDay state={state} act={act} picking={picking} onPick={onPick} />}
        {tab === 'combos' && <Combos state={state} />}
      </ScrollView>
    </View>
  );
}

function Forge({ state, act, picking, onPick, card, setCard }: Props & { card: WardType | null; setCard: (w: WardType | null) => void }) {
  const { ap } = state.hero;
  const cost = card ? WARD_COSTS[card] : null;
  const from = cost ? payer(state, cost) : undefined;
  return (
    <>
      {state.wardReserves.length > 0 && (
        <>
          <Label>En réserve : touche une rune, puis un lieu</Label>
          <View style={styles.wrap}>
            {state.wardReserves.map((w, i) => {
              const on = picking?.kind === 'ward' && picking.ward === w && state.wardReserves.indexOf(w) === i;
              return (
                <TouchableOpacity key={i} accessibilityRole="button" accessibilityState={{ selected: on, disabled: ap <= 0 }} disabled={ap <= 0}
                  accessibilityLabel={`Poser la rune ${WARD_LABELS[w]}`}
                  style={[styles.reserve, { borderColor: wardColor(w), backgroundColor: on ? wardColor(w) + '35' : warded.bgCard }, ap <= 0 && { opacity: 0.5 }]}
                  onPress={() => onPick(on ? null : { kind: 'ward', ward: w })}>
                  <Image source={WARD_IMAGES[w]} style={styles.reserveImage} />
                  <Text style={[styles.reserveText, { color: wardColor(w) }]}>{WARD_LABELS[w]}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}
      <Label>Forger une rune (1 PA)</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {state.availableWards.map(w => {
          const ok = ap > 0 && !!payer(state, WARD_COSTS[w]);
          return (
            <TouchableOpacity key={w} accessibilityRole="button" accessibilityLabel={`Rune ${WARD_LABELS[w]}, ${costText(WARD_COSTS[w])}`}
              accessibilityState={{ selected: card === w }}
              style={[styles.card, { borderColor: card === w ? wardColor(w) : warded.border }, !ok && { opacity: 0.55 }]}
              onPress={() => setCard(card === w ? null : w)}>
              <Image source={WARD_IMAGES[w]} style={styles.cardImage} />
              <Text style={[styles.cardName, { color: wardColor(w) }]}>{WARD_LABELS[w]}</Text>
              <Text style={styles.cardCost}>{costText(WARD_COSTS[w])}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {card && cost && (
        <View style={styles.detail}>
          <Btn
            label={ap <= 0 ? 'Plus de PA aujourd\'hui' : from ? `Forger ${WARD_LABELS[card]}` : `Il faut ${costText(cost)} dans un même lieu`}
            sub={ap > 0 && from ? `Avec les réserves : ${from.name}` : undefined}
            color={wardColor(card)}
            disabled={ap <= 0 || !from}
            onPress={() => {
              act(s => { craftWard(s, card, from!.id); }, 'ward_place');
              setCard(null);
              // La rune neuve est prête à être posée, s'il reste un PA et de la place
              if (ap > 1 && living(state).some(l => l.wards.some(x => !x.ward))) onPick({ kind: 'ward', ward: card });
            }}
          />
          <Text style={styles.text}><Text style={styles.bold}>Toujours : </Text>{WARD_PASSIVES[card]}</Text>
          <Text style={styles.text}><Text style={styles.bold}>{WARD_ACTIVES[card].name}, à chaque vague : </Text>{WARD_ACTIVES[card].effect}</Text>
          {card === 'fire' && !state.fireCanKill && (
            <Text style={[styles.text, { color: warded.warning }]}>À cette époque, les runes affaiblissent les démons sans pouvoir les tuer.</Text>
          )}
        </View>
      )}
    </>
  );
}

function HeroDay({ state, act, picking, onPick }: Props) {
  const { hero } = state;
  const songs: Songs = hero.rojer_songs ?? [null, null, null];
  const [draft, setDraft] = useState<Songs>(songs);
  const changed = draft.some((s, i) => s !== songs[i]);
  const items = hero.leesha_consumables ?? [];
  const surgeLeft = 2 - (state.surgeOfWillUsed ?? 0);

  return (
    <>
      {hero.id === 'arlen' && (
        <Text style={styles.text}>Touche un lieu qui a un emplacement libre pour y poser une Chair runée (1 PA) ou une Rune de sang (3 PV).</Text>
      )}

      {hero.id === 'jardir' && (
        <>
          <Btn label={picking?.kind === 'warrior' ? 'Touche un lieu de la carte' : 'Placer un Sharum'} sub={`1 PA, force 2. ${(hero.jardir_warriors ?? []).length} en place`}
            color="#FF6B6B" selected={picking?.kind === 'warrior'} disabled={hero.ap <= 0}
            onPress={() => onPick(picking?.kind === 'warrior' ? null : { kind: 'warrior' })} />
          {(hero.jardir_warriors ?? []).map((w, i) => (
            <Text key={i} style={styles.text}>⚔ Sharum, force {w.strength} : {state.locations.find(l => l.id === w.locationId)?.name}</Text>
          ))}
          <Btn label="Couronne de Kaji" sub="2 PA, tous les guerriers +2 force" disabled={hero.ap < 2 || !(hero.jardir_warriors ?? []).length}
            onPress={() => act(jardir_crownOfKaji, 'heal')} />
        </>
      )}

      {hero.id === 'rojer' && (
        <>
          <Label>Une chanson par vague (1 PA pour répéter)</Label>
          {draft.map((song, wave) => (
            <View key={wave} style={styles.songRow}>
              <Text style={styles.wave}>Vague {wave + 1}</Text>
              <View style={[styles.wrap, { flex: 1 }]}>
                {SONGS.map(s => (
                  <TouchableOpacity key={s.type} accessibilityRole="button" accessibilityState={{ selected: song === s.type }}
                    accessibilityLabel={`Vague ${wave + 1}, ${s.name} : ${s.effect}`}
                    style={[styles.song, song === s.type && styles.songOn]}
                    onPress={() => setDraft(draft.map((x, i) => (i === wave ? (x === s.type ? null : s.type) : x)) as Songs)}>
                    <Text style={[styles.songText, song === s.type && { color: '#fff' }]}>{s.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
          {SONGS.map(s => <Text key={s.type} style={styles.small}><Text style={styles.bold}>{s.name} : </Text>{s.effect}</Text>)}
          <Btn label={changed ? 'Répéter ces chansons' : 'Chansons prêtes'} sub={changed ? '1 PA' : undefined} color="#A98BFF" disabled={!changed || hero.ap <= 0}
            onPress={() => act(s => rojer_rehearse(s, draft), 'heal')} />
          <Btn label={state.symphonyActive ? 'Symphonie prête' : 'Symphonie des damnés'} sub="2 PA, les chansons touchent tous les lieux" color="#A98BFF"
            disabled={hero.ap < 2 || state.symphonyActive} onPress={() => act(rojer_symphony, 'heal')} />
        </>
      )}

      {hero.id === 'leesha' && (
        <>
          <Label>Fabriquer (1 PA)</Label>
          {CONSUMABLE_RECIPES.map(r => {
            const from = payer(state, r.cost);
            return (
              <Btn key={r.type} align="left" label={`${r.name} (${costText(r.cost)})`} sub={r.effect} color="#69F0AE" disabled={hero.ap <= 0 || !from}
                onPress={() => act(s => leesha_craftConsumable(s, r.type, from!.id), 'heal')} />
            );
          })}
          {items.length > 0 && <Label>Objets : garde-les pour la nuit, ou soigne tout de suite</Label>}
          <View style={styles.wrap}>
            {items.map((item, i) => {
              const on = picking?.kind === 'consumable' && picking.index === i;
              const usable = item.type === 'healing_potion';
              return (
                <Btn key={i} label={item.name} color="#69F0AE" selected={on} disabled={!usable}
                  onPress={() => onPick(on ? null : { kind: 'consumable', index: i })} />
              );
            })}
          </View>
          <Btn label="Grand cercle de runes" sub="3 PA, une rune temporaire dans chaque lieu" color="#69F0AE" disabled={hero.ap < 3}
            onPress={() => act(leesha_greaterWardCircle, 'ward_place')} />
          <Btn label="Potion de sang" sub="4 PV, une Potion de soin et un Crache-feu" color={warded.danger} disabled={hero.hp <= 5}
            onPress={() => act(leesha_bloodPotion, 'damage')} />
        </>
      )}

      <Btn label="Sursaut de volonté" sub={`2 PV contre 1 PA. ${surgeLeft > 0 ? `Encore ${surgeLeft} aujourd'hui` : 'Plus possible aujourd\'hui'}`}
        color={warded.danger} disabled={hero.hp <= 3 || surgeLeft <= 0} onPress={() => act(surgeOfWill, 'damage')} />
    </>
  );
}

function Combos({ state }: { state: GameState }) {
  const active = living(state).flatMap(l => getAllDirectionalCombos(l, state).map(combo => ({ loc: l.name, combo })));
  const possible = possibleCombos(state);
  return (
    <>
      <Text style={styles.text}>Deux runes voisines, dans le bon ordre, forment un combo. Il remplace leurs effets séparés pendant la vague.</Text>
      {active.map(({ loc, combo }, i) => (
        <View key={`a${i}`} style={[styles.detail, { borderColor: warded.success }]}>
          <Text style={[styles.cardName, { color: warded.success }]}>✓ {combo.name} : {loc}</Text>
          <Text style={styles.small}>Toujours : {combo.passiveEffect}</Text>
          <Text style={styles.small}>{combo.activeName} : {combo.activeEffect}</Text>
        </View>
      ))}
      {possible.map(({ loc, combo, missing }, i) => (
        <View key={`p${i}`} style={styles.detail}>
          <Text style={[styles.cardName, { color: warded.accent }]}>💡 {combo.name} : {loc}</Text>
          <Text style={styles.small}>
            Ordre : {combo.wards.map(w => WARD_LABELS[w]).join(' puis ')}. {missing.length ? `À poser : ${missing.map(w => WARD_LABELS[w]).join(', ')}.` : 'Il suffit de changer l\'ordre des runes.'}
          </Text>
          <Text style={styles.small}>{combo.passiveEffect}</Text>
        </View>
      ))}
      {active.length + possible.length === 0 && <Text style={styles.small}>Aucun combo pour le moment. Le codex les présente tous.</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: warded.border },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: warded.accent },
  tabText: { color: warded.textDim, fontSize: wardedFonts.md, fontWeight: 'bold' },
  content: { padding: 12, gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reserve: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 22, minHeight: 44, paddingRight: 14, paddingLeft: 6 },
  reserveImage: { width: 32, height: 32, borderRadius: 16 },
  reserveText: { fontSize: wardedFonts.md, fontWeight: 'bold' },
  card: { width: 92, alignItems: 'center', backgroundColor: warded.bgCard, borderWidth: 1.5, borderRadius: 12, padding: 8, gap: 3 },
  cardImage: { width: 46, height: 46, borderRadius: 23 },
  cardName: { fontSize: wardedFonts.md, fontWeight: 'bold' },
  cardCost: { color: warded.textDim, fontSize: wardedFonts.xs, textAlign: 'center' },
  detail: { backgroundColor: warded.bgCard, borderWidth: 1, borderColor: warded.border, borderRadius: 12, padding: 12, gap: 6 },
  text: { color: warded.text, fontSize: wardedFonts.sm, lineHeight: 19 },
  small: { color: warded.textDim, fontSize: wardedFonts.sm, lineHeight: 18 },
  bold: { fontWeight: 'bold', color: warded.text },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wave: { color: warded.text, fontSize: wardedFonts.sm, width: 58 },
  song: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: '#A98BFF70' },
  songOn: { backgroundColor: '#6a48d8', borderColor: '#A98BFF' },
  songText: { color: '#C3B0FF', fontSize: wardedFonts.sm },
});
