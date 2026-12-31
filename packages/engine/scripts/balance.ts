/**
 * Mesure l'équilibrage : joue chaque chapitre et chaque difficulté avec trois
 * joueurs automatiques et affiche le taux de victoire.
 *
 *   npm run balance            300 parties par case
 *   npm run balance -- 1000    pour plus de précision
 *
 * - rien    : ne prépare aucune défense (doit perdre, sauf tout au début)
 * - pierre  : une seule recette, une rune de Pierre partout
 * - appliqué: construit des combos, répare, utilise le pouvoir du héros
 */
import * as G from '../src/warded/game';
import { createCampaignGame, createNewSave, applyCampaignEffects, getDayEvent } from '../src/warded/campaign-engine';
import { CHAPTERS } from '../src/warded/campaign-data';
import { WARD_COSTS } from '../src/warded/constants';
import type { GameState, HeroId, LocationId, WardType } from '../src/warded/types';

type Strategy = 'rien' | 'pierre' | 'appliqué';
const RUNS = Number(process.argv[2]) || 300;

function living(s: GameState) {
  return s.locations.filter(l => !l.fallen && l.maxPopulation > 0);
}

function getWard(s: GameState, ward: WardType): boolean {
  if (s.wardReserves.includes(ward)) return true;
  const c = WARD_COSTS[ward];
  const from = living(s).find(l => l.stockpile.wood >= c.wood && l.stockpile.ink >= c.ink && l.stockpile.food >= c.food);
  if (from) return G.craftWard(s, ward, from.id);
  const need = c.wood > 0 ? 'wood' : 'ink';
  const source = living(s).find(l => l.primaryResource === need);
  return source ? G.gather(s, source.id) : false;
}

function playDay(s: GameState, strategy: Strategy) {
  if (strategy === 'rien') return;
  const kit: WardType[] = strategy === 'pierre' ? ['stone'] : ['wind', 'stone', s.availableWards.includes('fire') ? 'fire' : 'stone'];
  for (let guard = 0; guard < 60 && s.hero.ap > 0; guard++) {
    const worn = living(s).flatMap(l => l.wards.map((w, i) => ({ l, w, i }))).find(x => x.w.ward && x.w.durability <= 1);
    if (worn && G.repairWard(s, worn.l.id, worn.i)) continue;

    const threat = G.getThreatForecast(s);
    const rank = { low: 0, medium: 1, high: 2, extreme: 3 };
    const target = living(s)
      .filter(l => l.wards.filter(w => w.ward).length < kit.length)
      .sort((a, b) => a.wards.filter(w => w.ward).length - b.wards.filter(w => w.ward).length || rank[threat[b.id]] - rank[threat[a.id]])[0];
    if (!target) break;
    const have = target.wards.map(w => w.ward);
    const next = kit.find(k => have.filter(h => h === k).length < kit.filter(x => x === k).length) ?? kit[0];
    if (!s.availableWards.includes(next)) break;
    if (s.wardReserves.includes(next)) {
      G.fortifyLocation(s, next, target.id);
      // Ranger dans l'ordre du kit (gratuit)
      const order = target.wards.map((_, i) => i).sort((a, b) => {
        const pos = (i: number) => { const w = target.wards[i].ward; return w ? (kit.indexOf(w) + 9) % 9 : 9; };
        return pos(a) - pos(b);
      });
      G.reorderWards(s, target.id, order);
    } else if (!getWard(s, next)) break;
  }
}

function heroAbility(s: GameState) {
  switch (s.hero.id) {
    case 'arlen': G.arlenWardedFist(s); break;
    case 'jardir_young': G.jardirYoung_spearStrike(s); break;
    case 'rojer_young': G.rojerYoung_melody(s); break;
    case 'leesha_young': G.leeshaYoung_cataplasme(s); break;
  }
}

function play(s: GameState, strategy: Strategy, chapter?: typeof CHAPTERS[number]): GameState {
  for (;;) {
    const event = chapter && getDayEvent(chapter, s);
    const choices = event?.dialogueNodes.flatMap(n => n.choices ?? []) ?? [];
    if (choices.length > 0) applyCampaignEffects(s, choices[Math.floor(Math.random() * choices.length)].effects);
    playDay(s, strategy);
    G.startNight(s);
    for (let wave = 0; wave < 3 && !s.gameOver; wave++) {
      G.startWave(s);
      G.resolveSongs(s, wave);
      G.resolveWarriorCombat(s);
      G.resolveWardPassives(s);
      for (const l of living(s)) if (l.wards.some(w => w.ward)) G.activateWard(s, l.id, true);
      if (strategy === 'appliqué') heroAbility(s);
      G.resolveDamage(s);
    }
    if (s.gameOver) return s;
    G.endNight(s);
    if (s.gameOver) return s;
    G.processDawn(s);
  }
}

function winRate(make: () => GameState, strategy: Strategy, chapter?: typeof CHAPTERS[number]) {
  let wins = 0, stars = 0;
  for (let i = 0; i < RUNS; i++) {
    const end = play(make(), strategy, chapter);
    if (end.victory) { wins++; stars += G.calculateScore(end).stars; }
  }
  return `${Math.round(100 * wins / RUNS)}%`.padStart(5) + (wins ? ` ★${(stars / wins).toFixed(1)}` : '     ');
}

const strategies: Strategy[] = ['rien', 'pierre', 'appliqué'];
console.log(`Taux de victoire et étoiles moyennes (${RUNS} parties)\n`);
console.log('Chapitre'.padEnd(12) + strategies.map(s => s.padEnd(12)).join(''));
const save = createNewSave();
for (const c of CHAPTERS) {
  // Un joueur gagne deux niveaux par chapitre avec chaque héros
  const played = CHAPTERS.filter(o => o.id < c.id && o.heroId.replace('_young', '') === c.heroId.replace('_young', '')).length;
  save.heroLevels[c.heroId as HeroId] = 1 + 2 * played;
  console.log(String(c.id).padEnd(12) + strategies.map(st => winRate(() => createCampaignGame(c, save), st, c).padEnd(12)).join(''));
}
for (const d of ['new_moon', 'waning', 'midnight'] as const) {
  console.log(d.padEnd(12) + strategies.map(st => winRate(() => { const g = G.createGame('arlen', 'quick', d); G.processFirstDawn(g); return g; }, st).padEnd(12)).join(''));
}
for (const st of strategies) {
  const nights = Array.from({ length: 60 }, () => {
    const g = G.createGame('arlen', 'quick', 'endless');
    G.processFirstDawn(g);
    g.maxNights = 60;
    return play(g, st).turnNumber - 1;
  }).sort((a, b) => a - b);
  console.log(`survie, ${st} : ${nights[30]} nuits (médiane), ${nights[59]} au mieux`);
}
