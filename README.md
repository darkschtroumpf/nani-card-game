# The Demon's Cycle

Jeu de défense tactique en français, d'après *The Warded Man* de Peter V. Brett (jeu de fan). Le jour, on forge et on place des runes. La nuit, trois vagues de démons attaquent.

- **Campagne** : 25 chapitres, quatre héros, des choix qui comptent plus tard
- **Partie rapide** : 2 à 4 nuits
- **Survie** : le plus de nuits possible

## Démarrer

```bash
npm install
npm start          # Expo : Android, iOS ou web
npm run web        # directement dans le navigateur
```

## Vérifier

```bash
npm test           # tests du moteur
npm run typecheck  # moteur et application
npm run balance    # taux de victoire de chaque chapitre, joué par des robots
```

Après avoir changé une rune, un démon ou un chapitre, lance `npm run balance` : le robot « appliqué » doit gagner souvent, le robot « rien » rarement. La difficulté d'un chapitre se règle avec `demonsPerWave` et `demonStrength` dans `campaign-data.ts`.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `packages/engine/src/warded/game.ts` | Règles : jour, vagues, runes, combos, héros |
| `packages/engine/src/warded/constants.ts` | Valeurs et textes des runes, démons, combos, talents |
| `packages/engine/src/warded/campaign-data.ts` | Les 25 chapitres : dialogues, choix, difficulté |
| `packages/engine/src/warded/campaign-engine.ts` | Déroulé de la campagne et sauvegarde |
| `packages/engine/src/warded/labels.ts` | Noms français et accords, partagés par le moteur et l'interface |
| `packages/app/app/` | Écrans (expo-router) |
| `packages/app/components/warded/` | Carte, panneaux de jour et de nuit, dialogues |
| `packages/app/assets.ts` | Toutes les images, importées à un seul endroit |
| `packages/app/lib/storage.ts` | Sauvegardes et réglages |

Le moteur est du TypeScript pur, sans React. L'état d'une partie est du JSON : il se copie et se sauvegarde tel quel.

Images en WebP (1024 px au plus, 512 px pour les icônes). `python3 packages/app/scripts/make_runes.py` redessine les runes de Givre, d'Impact, d'Esprit et du Voile.
