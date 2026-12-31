import { describe, it, expect } from 'vitest';
import * as G from '../src/warded/game';
import {
  applyCampaignEffects, createCampaignGame, createNewSave, getDayEvent, migrateSave, updateSaveAfterChapter,
} from '../src/warded/campaign-engine';
import { CHAPTERS } from '../src/warded/campaign-data';
import { CHAPTER_WARD_AVAILABILITY, RANDOM_DAY_EVENTS, TRIPLE_WARD_COMBOS, WARD_COMBOS } from '../src/warded/constants';
import { atPlace, eventTone, runeOf } from '../src/warded/labels';
import type { DemonType, GameState, LocationId, WardType } from '../src/warded/types';

const chapter = (id: number) => CHAPTERS.find(c => c.id === id)!;

function setWards(s: GameState, id: LocationId, wards: (WardType | null)[]) {
  s.locations.find(l => l.id === id)!.wards = [0, 1, 2].map(i => (
    { ward: wards[i] ?? null, isTemporary: false, durability: wards[i] ? 4 : 0, xp: 0, enhanced: false }));
}

function addDemon(s: GameState, id: LocationId, type: DemonType = 'flame', strength = 3) {
  const d = {
    demon: { type, strength, targetLocation: id, isLocked: type === 'water', isBoss: type === 'mind', isPrinceUpgraded: false },
    currentStrength: strength, swarmed: false, revealed: false,
  };
  s.demonsAtLocations[id].push(d);
  return d;
}

/** Une partie rapide en pleine vague, sans démon ni rune. */
function arena(): GameState {
  const s = G.createGame('arlen', 'quick', 'waning');
  s.phase = 'night';
  s.waveNumber = 1;
  s.activationsRemaining = 9;
  for (const l of s.locations) setWards(s, l.id, []);
  return s;
}

function playOut(s: GameState) {
  for (let night = 0; night < 10 && !s.gameOver; night++) {
    const event = s.mode === 'campaign' ? getDayEvent(chapter(s.chapter), s) : null;
    const choice = event?.dialogueNodes.flatMap(n => n.choices ?? [])[0];
    if (choice) applyCampaignEffects(s, choice.effects);
    G.startNight(s);
    for (let w = 0; w < 3 && !s.gameOver; w++) {
      G.startWave(s);
      G.resolveWardPassives(s);
      for (const l of s.locations) if (!l.fallen && l.wards.some(x => x.ward)) G.activateWard(s, l.id, true);
      G.resolveDamage(s);
    }
    if (!s.gameOver) G.endNight(s);
    if (!s.gameOver) G.processDawn(s);
  }
}

describe('Chaque chapitre se joue jusqu\'au bout sans planter', () => {
  for (const c of CHAPTERS) {
    it(`chapitre ${c.id}`, () => {
      for (let i = 0; i < 15; i++) {
        const s = createCampaignGame(c, createNewSave());
        playOut(s);
        expect(s.gameOver).toBe(true);
      }
    });
  }
});

describe('Repousser un démon', () => {
  it('ne plante pas quand aucun voisin n\'est debout', () => {
    for (const wards of [['wind'], ['impact'], ['stone', 'wind'], ['wind', 'light'], ['wind', 'bone'], ['wind', 'stone', 'fire'], ['wind', 'light', 'bone']] as WardType[][]) {
      const s = arena();
      for (const l of s.locations) if (l.id !== 'miln') l.fallen = true;
      setWards(s, 'miln', wards);
      addDemon(s, 'miln', 'flame', 20);
      expect(() => { G.resolveWardPassives(s); G.activateWard(s, 'miln', true); }).not.toThrow();
      expect(s.demonsAtLocations.miln).toHaveLength(1);
    }
  });

  it('un démon repoussé ne revient pas dans la même vague', () => {
    const s = arena();
    setWards(s, 'miln', ['wind']);
    setWards(s, 'lakton', ['wind']);
    setWards(s, 'cutters_hollow', ['wind']);
    addDemon(s, 'cutters_hollow');
    G.resolveWardPassives(s);
    expect(s.demonsAtLocations.cutters_hollow).toHaveLength(0);
    const total = Object.values(s.demonsAtLocations).flat();
    expect(total).toHaveLength(1);
    expect(total[0].repelled).toBe(true);
  });
});

describe('Combos', () => {
  it('se débloquent avec le chapitre joué', () => {
    const early = createCampaignGame(chapter(1));
    setWards(early, 'miln', ['stone', 'light']);
    expect(G.getAllDirectionalCombos(early.locations.find(l => l.id === 'miln')!, early)).toHaveLength(0);
    const late = createCampaignGame(chapter(13));
    setWards(late, 'miln', ['stone', 'light']);
    expect(G.getAllDirectionalCombos(late.locations.find(l => l.id === 'miln')!, late).map(c => c.name)).toEqual(['Sentinelle']);
  });

  it('chaque combo et chaque trio a un effet actif', () => {
    for (const combo of [...WARD_COMBOS, ...TRIPLE_WARD_COMBOS]) {
      const s = arena();
      setWards(s, 'miln', combo.wards);
      const miln = s.locations.find(l => l.id === 'miln')!;
      miln.population = 1;
      s.presenceLocation = 'miln';
      addDemon(s, 'miln', 'flame', 2);
      addDemon(s, 'miln', 'flame', 9).revealed = true;
      addDemon(s, 'miln', 'mind', 9);
      const before = JSON.stringify([s.demonsAtLocations, miln.population, miln.comboDefense, s.hero.hp]);
      const events = G.activateWard(s, 'miln', true);
      expect(events[0], combo.name).toContain(combo.name);
      expect(JSON.stringify([s.demonsAtLocations, miln.population, miln.comboDefense, s.hero.hp]), combo.name).not.toBe(before);
    }
  });

  it('les noms sont uniques', () => {
    const names = [...WARD_COMBOS, ...TRIPLE_WARD_COMBOS].map(c => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('une rune ne tue pas avant la découverte des runes de combat', () => {
    const s = arena();
    s.fireCanKill = false;
    setWards(s, 'miln', ['stone', 'fire']);
    addDemon(s, 'miln', 'flame', 1);
    G.resolveWardPassives(s);
    G.activateWard(s, 'miln', true);
    expect(s.demonsAtLocations.miln[0].currentStrength).toBe(1);
  });
});

describe('Équilibrage', () => {
  it('une rune de Pierre seule ne rend pas un lieu invulnérable', () => {
    const s = arena();
    setWards(s, 'miln', ['stone']);
    addDemon(s, 'miln', 'rock', 8);
    const miln = s.locations.find(l => l.id === 'miln')!;
    const before = miln.population;
    G.activateWard(s, 'miln', true);
    G.resolveDamage(s);
    expect(miln.population).toBeLessThan(before);
  });

  it('les runes ne s\'usent pas quand la défense tient', () => {
    const s = arena();
    setWards(s, 'miln', ['stone', 'stone', 'stone']);
    addDemon(s, 'miln', 'flame', 1);
    G.resolveDamage(s);
    expect(s.locations.find(l => l.id === 'miln')!.wards.map(w => w.durability)).toEqual([4, 4, 4]);
  });

  it('la difficulté rapide fixe vraiment le nombre de nuits', () => {
    expect(['new_moon', 'waning', 'midnight'].map(d => G.createGame('arlen', 'quick', d as 'waning').maxNights)).toEqual([2, 3, 4]);
  });

  it('un lieu masqué n\'envoie pas de renforts', () => {
    const s = createCampaignGame(chapter(1));
    s.phase = 'night';
    s.currentSurge = 'demon_frenzy';
    s.chapterDemons = 2;
    for (let i = 0; i < 20; i++) {
      G.startWave(s);
      expect(Object.values(s.demonsAtLocations).flat().length).toBeLessThanOrEqual(4); // 2 démons, doublés si vent
    }
  });

  it('le démon de l\'esprit mène la dernière vague du final', () => {
    const s = createCampaignGame(chapter(25));
    s.phase = 'night';
    s.turnNumber = s.maxNights;
    s.waveNumber = 2;
    G.startWave(s);
    expect(s.demonsAtLocations[s.presenceLocation].some(d => d.demon.type === 'mind')).toBe(true);
  });
});

describe('Effets de campagne', () => {
  it('une rune offerte à un lieu plein part en réserve', () => {
    const s = createCampaignGame(chapter(1));
    setWards(s, 'miln', ['stone', 'stone', 'stone']);
    const [message] = applyCampaignEffects(s, [{ type: 'bonus_ward', wardType: 'wind', locationId: 'miln' }]);
    expect(s.wardReserves).toEqual(['wind']);
    expect(message).toContain('réserve');
  });

  it('les effets « cette nuit » s\'arrêtent à l\'aube', () => {
    const s = createCampaignGame(chapter(1));
    applyCampaignEffects(s, [{ type: 'extra_demons', count: 2 }, { type: 'demon_strength_bonus', bonus: 1 }]);
    G.startNight(s);
    G.endNight(s);
    expect(s.campaignModifiers).toMatchObject({ extraDemonsPerWave: 0, demonStrengthBonus: 0 });
  });

  it('les événements aléatoires ont tous un effet visible', () => {
    for (const event of RANDOM_DAY_EVENTS) {
      for (const choice of event.choices) {
        const s = createCampaignGame(chapter(9));
        expect(applyCampaignEffects(s, choice.effects).length, choice.label).toBeGreaterThan(0);
      }
    }
  });

  it('un choix du chapitre 1 change le chapitre 5', () => {
    const save = createNewSave();
    expect(getDayEvent(chapter(5), createCampaignGame(chapter(5), save))!.condition!.value).toBe(false);
    save.flags.saved_silvy = true;
    expect(getDayEvent(chapter(5), createCampaignGame(chapter(5), save))!.condition!.value).toBe(true);
  });

  it('les runes disponibles suivent la table de progression', () => {
    for (const c of CHAPTERS.filter(x => x.id >= 9)) {
      expect(createCampaignGame(c).availableWards).toEqual(CHAPTER_WARD_AVAILABILITY[c.id]);
    }
  });
});

describe('Sauvegarde', () => {
  it('le talent Endurance donne vraiment 1 PA de plus, tous les jours', () => {
    const save = createNewSave();
    const base = createCampaignGame(chapter(1), save).hero.ap;
    save.unlockedTalents = ['arlen_young_t1'];
    const s = createCampaignGame(chapter(1), save);
    expect(s.hero.ap).toBe(base + 1);
    G.processDawn(s);
    expect(s.hero.ap).toBe(base + 1);
  });

  it('rejouer un chapitre ne gonfle ni les PV, ni le niveau, ni la liste', () => {
    let save = createNewSave();
    save.unlockedTalents = ['jardir_young_t1'];
    const maxHp: number[] = [];
    for (let i = 0; i < 4; i++) {
      const s = createCampaignGame(chapter(3), save);
      maxHp.push(s.hero.maxHp);
      s.hero.level += 2;
      save = updateSaveAfterChapter(save, s, 3, 2);
    }
    expect(maxHp).toEqual([9, 11, 11, 11]);
    expect(save.completedChapters).toEqual([3]);
    expect(save.heroLevels.jardir_young).toBe(3);
  });

  it('le héros adulte hérite de l\'expérience de sa jeunesse', () => {
    const save = createNewSave();
    save.heroLevels.arlen_young = 5;
    expect(createCampaignGame(chapter(9), save).hero.level).toBe(5);
  });

  it('une ancienne sauvegarde gonflée est réparée', () => {
    const save = migrateSave({
      saveVersion: 3, completedChapters: [1, 1, 1], chapterStars: { 1: 3 }, unlockedTalents: [], flags: {},
      heroLevels: { arlen_young: 12 } as never, heroMaxHp: { arlen_young: 40 } as never, wardPowerBonus: 4,
    });
    expect(save.completedChapters).toEqual([1]);
    expect(save.heroLevels.arlen_young).toBe(3);
    expect(save.heroMaxHp.arlen_young).toBe(9);
    expect(save.chapterStars[1]).toBe(3);
  });

  it('une partie en cours survit à un aller-retour JSON', () => {
    const s = createCampaignGame(chapter(13));
    G.startNight(s);
    G.startWave(s);
    const copy: GameState = JSON.parse(JSON.stringify(s));
    expect(() => { G.resolveWardPassives(copy); G.resolveDamage(copy); G.endNight(copy); }).not.toThrow();
  });
});

describe('Libellés', () => {
  it('contracte les articles et élide', () => {
    expect(atPlace('Le Creux du Coupeur')).toBe('au Creux du Coupeur');
    expect(runeOf('bone')).toBe('rune d\'Os');
    expect(runeOf('impact')).toBe('rune d\'Impact');
    expect(runeOf('fire')).toBe('rune de Feu');
  });

  it('reconnaît les bonnes et les mauvaises nouvelles', () => {
    expect(eventTone('Fort Miln : 3 pertes (Pop 2).')).toBe('bad');
    expect(eventTone('Fort Miln : les runes tiennent.')).toBe('good');
    expect(eventTone('Fort Miln : rune de Pierre, +2 défense.')).toBe('neutral');
  });

  it('les textes ne mélangent plus les langues ni les accords', () => {
    const text = JSON.stringify(CHAPTERS);
    for (const wrong of ['de Le Creux', 'à Le Creux', 'Runeé', 'runeé', 'un rune', 'Drillmaster', 'wardeur']) {
      expect(text.includes(wrong), wrong).toBe(false);
    }
  });
});

describe('Déroulé d\'une vague', () => {
  it('annonce exactement les pertes subies', () => {
    for (let i = 0; i < 60; i++) {
      const s = createCampaignGame(chapter(1 + (i % 25)));
      G.startNight(s);
      G.beginWave(s);
      const before = s.locations.map(l => ({ id: l.id, pop: l.population, losses: G.getExpectedLosses(s, l), fallen: l.fallen }));
      G.resolveDamage(s);
      // Un lieu qui tombe déverse ses démons ailleurs : on ne compare que les vagues sans chute
      if (before.some(b => !b.fallen && s.locations.find(l => l.id === b.id)!.fallen)) continue;
      for (const b of before) expect(b.pop - s.locations.find(l => l.id === b.id)!.population).toBe(b.losses);
    }
  });

  it('le détour par le Vent coûte 1 PA, une seule fois par démon, vers un voisin', () => {
    const s = arena();
    s.hero.ap = 2;
    addDemon(s, 'miln');
    const to = s.adjacency.miln[0];
    expect(G.canWindRedirect(s, 'miln', 0)).toBe(false); // pas de rune de Vent
    setWards(s, 'miln', ['wind']);
    setWards(s, to, ['wind']);
    G.windRedirect(s, 'miln', 0, to);
    expect([s.demonsAtLocations.miln.length, s.demonsAtLocations[to].length, s.hero.ap]).toEqual([0, 1, 1]);
    expect(G.canWindRedirect(s, to, 0)).toBe(false);
  });
});
