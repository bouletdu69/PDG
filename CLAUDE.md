# CLAUDE.md

@AGENTS.md

## Priorité des sources

- `AGENTS.md` : la section « Reprise rapide » décrit l'état réel. Le bloc
  `bmad:context` date d'avant le code : ses règles restent valables, mais pas
  « aucun code applicatif n'existe » ni ses TODO.
- Le catalogue fait foi pour le nombre de jeux (`packages/shared/src/catalog/games.ts`).
  Le README et le PRD parlent encore de 30 jeux. Dans l'UI, ne jamais écrire ce
  nombre en dur : utiliser `getCatalogCounts()`.

## Pièges

- `apps/*` importent `@cdi/shared` depuis `dist/` : après une modification dans
  `packages/shared`, lancer `pnpm build:shared` avant de tester ou typer le reste.
- Un seul fichier de test :
  `pnpm --filter @cdi/shared exec vitest run src/games/tabletop.test.ts`
- Dans `apps/web`, importer les sous-chemins client-safe (`@cdi/shared/games`,
  `/catalog`, `/le99-client`…), jamais la racine `@cdi/shared`, qui embarque Zod.
- Le total du *99* reste masqué aux joueurs hors contestation : ne jamais
  l'inclure dans un message ou un état public.

## Où coder

- Jeu de dés ou de cartes générique : `packages/shared/src/games/tabletop.ts`
  et `apps/web/src/features/tabletop/`
- Jeu local avec moteur dédié : `packages/shared/src/games/<jeu>.ts`
  et `apps/web/src/features/local-games/`
- *Le 99* : `packages/shared/src/games/le99/`, `apps/server/src/modules/rooms/`
  et `apps/web/src/features/le99/`
- Schéma SQL : `apps/server/src/modules/auth-profiles/schema.ts`, migrations
  dans `apps/server/drizzle/` (appliquées au démarrage du serveur)

## Accord requis

Demander avant de commiter, pousser, redéployer ou toucher à `cdi-db`.
Ce dossier est sur l'hôte de production.
