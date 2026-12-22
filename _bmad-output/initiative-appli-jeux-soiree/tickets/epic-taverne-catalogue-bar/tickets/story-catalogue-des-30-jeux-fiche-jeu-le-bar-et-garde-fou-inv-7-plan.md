---
title: "Catalogue des 30 jeux, Fiche Jeu, Le Bar et garde-fou INV-7"
type: feature
ticket: '2'
created: '2026-12-22'
status: built
baseline_revision: '329f3db7d08ffbe3f571d8774b05970f26bc32ab8556ee3e37b81a6f476987cc'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: ["quick"]
review_loop_iteration: 0
followup_review_recommended: false
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Traces:** `E01-REQ-07`, `E01-REQ-08`, `E01-REQ-09`, `E01-REQ-10`, `E01-REQ-10.1`, `E01-REQ-10.2`, `E01-REQ-11`, `E01-REQ-12`, `E01-REQ-12.1`, `E01-REQ-13`, `INV-1`, `INV-2`, `INV-3`, `INV-7`, `OKR-1`, `OKR-2`

**Problem:** Après le socle `1.1`, `CATALOG_GAMES` et `CATALOG_RECIPES` sont vides (`0 Jeux`) et l'application n'expose encore ni le catalogue des 30 jeux Discord, ni la recherche normalisée avec rebond `ST-2`, ni les Fiches Jeu, ni l'ardoise Le Bar dédiée, ni le tampon client `OKR-1`, ni le garde-fou automatisé `INV-7`.

**Approach:** Importer les 30 jeux réels depuis `_bmad-output/backup-discord-jeux.md` (lecture seule, sans noms civils d'auteurs) dans `packages/shared/src/catalog/` avec les enums canoniques (`table_de_jeu`/`scene_canape`, `souka`/`india`/`nico`/`unique`, `regles`/`jouable_local`/`jouable_multi`), exposer les utilitaires purs de recherche normalisée, de sélection de variante par défaut et d'audit `INV-7` *fail-closed*, puis brancher côté `apps/web` le tiroir Catalogue, la Fiche Jeu (remplaçant le Catalogue dans le même tiroir, avec slot CTA extensible et entrée code sur *Le 99*), le tiroir Le Bar vide (`OQ-1`) et le tampon client `OKR-1` via `safeStorage`.

## Boundaries & Constraints

**Always:**
- `INV-1` (Gratuité totale) : les 30 jeux, leurs variantes et Le Bar sont entièrement accessibles sans restriction commerciale.
- `INV-2` (Accès invité sans friction) : aucune connexion requise pour parcourir le catalogue, les fiches ou Le Bar.
- `INV-3` (Accès rapide 1 tap) : compteurs `{totalCount}` et `{playableCount}` interpolés dynamiquement depuis `@cdi/shared/catalog` (jamais figés en dur).
- `INV-7` (Anonymisation avant ouverture publique) : aucun nom civil d'auteur Discord hors étiquettes `Souka/India/Nico` (notamment aucun prénom/nom des notes de *Précho*, *Jeu des duels*, *421*, *Wizz Wazz Wouzz* ni *maxdap*) dans le catalogue ; contrôle `Vitest` *fail-closed* sous `PUBLIC_RELEASE=true`.
- Côté `apps/web`, importer exclusivement depuis `@cdi/shared/catalog` (jamais la racine `@cdi/shared` qui embarque `zod`, ni de module Node `fs`).
- Jamais 2 tiroirs empilés : la Fiche Jeu remplace le contenu du tiroir Catalogue avec bouton retour `← {totalCount} Jeux` et bouton fermer `×`.
- Zéro requête CDN externe, zéro emoji système (icônes SVG `24×24`, `strokeWidth="2.4"`), tokens Tailwind `@theme` de `DESIGN.md`, cibles `>= 48px` (`44px` HUD secondaire).
- `_bmad-output/backup-discord-jeux.md` est en lecture seule locale hors Git ; ne jamais le modifier ni le commiter ; ne jamais lire ni afficher `.env`.

**Never:**
- Ne pas copier de recette fictive dans `CATALOG_RECIPES` (`OQ-1`).
- Ne pas implémenter les moteurs des 6 jeux locaux (`E03`) ni le serveur temps réel Socket.IO de *Le 99* (`E04`).
- Ne pas implémenter le pré-cache offline complet, la coquille partie plein écran `E01-REQ-16`, `POST /api/telemetry` ni `docker-compose.yml`/Caddy (réservés au ticket `1.3`).
- Ne pas pousser sur `main` ni vers le remote.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- | --- |
| E01-REQ-07 | Intégrité des 30 jeux | Inspection `CATALOG_GAMES` | Exactement 30 jeux, slugs uniques, chaque jeu dans `table_de_jeu` OU `scene_canape`, `playableCount` exact (7 `jouable_local` + 1 `jouable_multi` = 8), *Le 99* (`minPlayers=2`, `maxPlayers=10`, `Roi=70`, `Dame=sens`, `Valet=±10`, `As=1`), *Précho* en `table_de_jeu` | Échec `Vitest` si incohérence |
| E01-REQ-08 | Recherche normalisée | `precho`, `chiffou doigts`, `  `, `---` | *Précho* et *Chiffou-doigts* trouvés ; espaces/ponctuation seuls traités comme requête vide ; bouton `×` visible dès 1 caractère | Aucun crash sur caractères spéciaux |
| E01-REQ-09 | État vide `ST-2` avec rebond | `prechot` (0 résultat partout) ou `precho` sous filtre `Canapé` (1 résultat ailleurs) | Affiche « Aucun jeu pour “`{query}`”. », « Effacer la recherche » et, si un filtre masque des résultats, le bouton prioritaire « Chercher dans les `{totalCount}` jeux (`{n}`) » | Remise à zéro propre en 1 tap |
| E01-REQ-10 / 10.1 | Fiche Jeu et variantes | Ouverture d'un jeu à 3, 2 (*Chifoudoigt v2*, *Plu ou moin*, *Culture G*) ou 1 variante (*Kinito*, *Pyramide*, *Le rato*) | Défaut `india` si présente sinon 1re variante ; badge `Règle unique` si 1 seule variante ; retour `← {totalCount} Jeux` ; slot CTA extensible présent | Aucune rangée de variante vide |
| E01-REQ-10.2 | Entrée code *Le 99* | Ouverture Fiche Jeu *Le 99*, saisie code `abcd` | Expose « Rejoindre avec un code », normalise en `ABCD` et navigue vers `/room/ABCD` | Message court si code invalide |
| E01-REQ-11 | Ardoise Le Bar vide | Ouverture tiroir `Le Bar` | Message exact « L'ardoise du Bar arrive bientôt. », `CATALOG_RECIPES.length === 0`, 0 recette fictive | Aucun contenu factice |
| E01-REQ-12 / 12.1 | Garde-fou `INV-7` *fail-closed* | `PUBLIC_RELEASE=true` avec (a) `INV7_BLACKLIST_PATH` absent/introuvable, (b) `publicSafe: false`, (c) nom interdit dans jeu/variante/recette/slug | Échoue dans les 3 cas avec message explicite citant la violation (sans fuiter le contenu sensible brut hors contexte de test) | Blocage build/test `Vitest` |
| E01-REQ-13 | Tampon `OKR-1` client | Démarrage session puis ouverture d'une Fiche Jeu (même si `localStorage` lève) | `session_start` puis `game_launch` (slug, zone, mode, horodatage ISO UTC) stockés dans le tampon `safeStorage` | Dégradation silencieuse mémoire |

</intent-contract>

## Code Map

- `packages/shared/src/catalog/types.ts` -- Aligner les enums canoniques (`table_de_jeu` | `scene_canape`, `souka` | `india` | `nico` | `unique`, `regles` | `jouable_local` | `jouable_multi`) et ajouter `material` / `notes` optionnels.
- `packages/shared/src/catalog/games.ts` -- Données typées des 30 jeux Discord réels, purgées des noms civils d'auteurs, avec correction `OQ-2` (*Dutch*, *Le dealeur* `nico`, *Pyramide de l'ivresse* `bluff`).
- `packages/shared/src/catalog/search.ts` -- Fonctions pures de normalisation (`normalizeSearchText`), filtrage avec comptage global pour rebond `ST-2` (`filterCatalogGames`), variante par défaut (`getDefaultVariantLevel`), libellés UI et validation du code salon (`isValidJoinCode`).
- `packages/shared/src/catalog/index.ts` -- Exports publics navigateur (`CATALOG_GAMES`, `CATALOG_RECIPES`, `getCatalogCounts`, helpers recherche/variantes) — zéro dépendance Node ni `zod`.
- `packages/shared/src/catalog/inv7-audit.ts`, `index.test.ts`, `inv7.test.ts` -- Fonction pure `auditCatalogForPublicRelease` + `parseBlacklistContent` (hors barrel client et sans `node:fs` pour garder `@cdi/shared` browser-safe sans `@types/node`) ; chargeur fichier *fail-closed* côté test `inv7.test.ts`.
- `packages/shared/src/catalog/index.test.ts` & `packages/shared/src/catalog/inv7.test.ts` -- Tests `Vitest` des 30 jeux, de la recherche normalisée, de `OQ-2`, du garde-fou `INV-7` et de ses 3 cas négatifs.
- `apps/web/src/components/Icons.tsx` -- Ajouter `SearchIcon`, `ArrowRightIcon`, `SparklesIcon` / `UsersIcon` (SVG `24×24`, `strokeWidth="2.4"`).
- `apps/web/src/lib/telemetry.ts` & `apps/web/src/lib/telemetry.test.ts` -- Tampon client `OKR-1` (`session_start`, `game_launch`, ISO UTC, plafond FIFO 200) adossé à `safeStorage`.
- `apps/web/src/features/catalog/CatalogDrawer.tsx` -- Recherche instantanée (`×`), filtres (`Tous ({totalCount})`, `Sur tel ({playableCount})`, `Table`, `Canapé`), cartes `card-game`, état vide `ST-2` avec rebond global.
- `apps/web/src/features/catalog/GameDetailView.tsx` -- Fiche Jeu remplaçant le Catalogue dans le même tiroir, retour `← {totalCount} Jeux`, sélecteur variantes existantes (`Règle unique` si 1 seule, défaut `india`), slot CTA extensible (`renderCta`), section « Rejoindre avec un code » sur *Le 99*.
- `apps/web/src/features/catalog/catalogViewState.ts` & `apps/web/src/features/catalog/catalogViewState.test.ts` -- Helpers purs d'état Catalogue / Fiche Jeu / code *Le 99*.
- `apps/web/src/features/bar/BarDrawer.tsx` -- Ardoise Le Bar vide (« L'ardoise du Bar arrive bientôt. », zéro recette fictive) prête pour `card-bar`.
- `apps/web/src/components/AppShell.tsx` & `apps/web/src/App.tsx` -- Câblage tiroir unique (`CatalogDrawer`, `GameDetailView`, `BarDrawer`, `profile`), navigation `onNavigateRoom(code)`, enregistrement `session_start` / `game_launch`.

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/catalog/types.ts`, `games.ts`, `search.ts`, `index.ts` -- Aligner les types canoniques, encoder fidèlement les 30 jeux Discord sans noms civils (corrections `OQ-2` incluses, 7 `jouable_local`, 1 `jouable_multi` *Le 99* avec règles canoniques, 22 `regles`, 24 `table_de_jeu`, 6 `scene_canape`), implémenter les helpers purs de recherche normalisée, rebond `ST-2` et variante par défaut -- Livre `E01-REQ-07` à `E01-REQ-10.1` et garde `@cdi/shared/catalog` sans `zod`.
- [x] `packages/shared/src/catalog/inv7-audit.ts`, `index.test.ts`, `inv7.test.ts` -- Implémenter l'audit `INV-7` *fail-closed* (hors barrel client) et écrire les tests `Vitest` couvrant les 30 jeux, la recherche normalisée, les variantes par défaut et les 3 cas négatifs `INV-7` -- Prouve `E01-REQ-07`, `E01-REQ-08`, `E01-REQ-12`, `E01-REQ-12.1`.
- [x] `apps/web/src/lib/telemetry.ts`, `telemetry.test.ts` -- Implémenter le tampon `OKR-1` (`session_start`, `game_launch` ISO UTC via `safeStorage`, plafond FIFO 200) et ses tests `Vitest` -- Livre `E01-REQ-13`.
- [x] `apps/web/src/components/Icons.tsx`, `apps/web/src/features/catalog/*`, `apps/web/src/features/bar/BarDrawer.tsx` -- Construire `CatalogDrawer` (filtres, `×`, `ST-2`), `GameDetailView` (variantes, `Règle unique`, slot CTA, code *Le 99*), `BarDrawer` (état vide exact `OQ-1`), `catalogViewState.ts` et ses tests `Vitest` -- Livre `E01-REQ-08` à `E01-REQ-11`.
- [x] `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx` -- Remplacer les tiroirs provisoires par `CatalogDrawer`/`GameDetailView`/`BarDrawer` dans le tiroir unique existant (en préservant `inert`, trap focus, Escape et `← {totalCount} Jeux`), brancher `onNavigateRoom` et déclencher `session_start`/`game_launch` -- Finalise l'intégration bout-en-bout sans empilement de tiroirs.
- [x] Vérification complète (`pnpm build`, `pnpm test`, audit bundle client sans `zod`/CDN, test HTTP live Fastify sur `127.0.0.1` puis arrêt propre) -- Confirme le fonctionnement avant revue indépendante.

**Acceptance Criteria:**
- `E01-REQ-07`: LORSQUE le catalogue `@cdi/shared/catalog` est lu, il doit exposer exactement 30 jeux typés, chacun dans une unique zone (`table_de_jeu` ou `scene_canape`), 8 jeux jouables (`7` `jouable_local` + `1` `jouable_multi` *Le 99*), `CATALOG_RECIPES` vide et des compteurs dynamiques exacts.
- `E01-REQ-08`: LORSQUE l'utilisateur saisit un terme dans le tiroir Catalogue, le client doit filtrer instantanément sans accents ni casse ni tirets ni ponctuation, traiter les espaces seuls comme vides, afficher le bouton `×` dès 1 caractère et permettre les filtres `Tous (30)`, `Sur tel (8)`, `Table`, `Canapé`.
- `E01-REQ-09`: SI la recherche ne retourne aucun jeu, ALORS le tiroir Catalogue doit afficher « Effacer la recherche » et, lorsque le filtre actif masque des résultats du catalogue global, proposer en priorité « Chercher dans les `{totalCount}` jeux (`{n}`) ».
- `E01-REQ-10 / 10.1 / 10.2`: LORSQUE l'utilisateur ouvre une Fiche Jeu, elle doit remplacer le Catalogue dans le même tiroir, sélectionner `india` par défaut sinon la 1re variante, afficher `Règle unique` si 1 seule variante, exposer un slot CTA extensible, un retour `← {totalCount} Jeux`, et sur *Le 99* l'entrée « Rejoindre avec un code ».
- `E01-REQ-11`: LORSQUE l'utilisateur ouvre `Le Bar`, le tiroir doit afficher « L'ardoise du Bar arrive bientôt. » sans aucune recette fictive.
- `E01-REQ-12 / 12.1`: SI `PUBLIC_RELEASE=true`, ALORS le test `Vitest` `INV-7` doit échouer (*fail-closed*) si `INV7_BLACKLIST_PATH` est absent/illisible, si une entrée a `publicSafe: false` ou si un nom interdit apparaît dans un jeu, une variante, une recette ou un slug.
- `E01-REQ-13`: LORSQUE une session démarre ou qu'une Fiche Jeu s'ouvre, le client doit tamponner `session_start` ou `game_launch` avec horodatage ISO UTC via `safeStorage`.

## Implementation Notes

- **Enums canoniques** : `packages/shared/src/catalog/types.ts` aligné sur `table_de_jeu`/`scene_canape`, `souka`/`india`/`nico`/`unique`, `regles`/`jouable_local`/`jouable_multi`.
- **Décompte des 30 jeux** : 24 `table_de_jeu` (`4` `jouable_local` : *Précho*, *Finito*, *Jeu des duels*, *Kinito* ; `1` `jouable_multi` : *Le 99* `minPlayers=2`, `maxPlayers=10` ; `19` `regles`) et 6 `scene_canape` (`3` `jouable_local` : *Chifoudoigt v2*, *Chiffou-doigts*, *Wizz Wazz Wouzz* ; `3` `regles`). Total `30`, jouables `8`.
- **Note pour `E01` `1.3` (`POST /api/telemetry`)** : le tampon client écrit dans `safeStorage` sous la clé `cdi_telemetry_buffer_v1` (format FIFO max 200 : `{ event: 'session_start', timestamp }` et `{ event: 'game_launch', timestamp, gameSlug, zone, mode }`).
- **Séparation `INV-7` browser-safe** : `packages/shared/src/catalog/inv7-audit.ts` ne dépend pas de `node:fs` (zéro `@types/node` ajouté à `@cdi/shared`) et n'est jamais réexporté par `@cdi/shared/catalog`.

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass
- verdicts: 10 findings — high 1, medium 5, low 4, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `packages/shared/src/catalog/inv7.test.ts:175-182` (`INV-7`, `AD-8`, `AGENTS.md`) — 8 vrais termes (noms civils et pseudo Discord) écrits en dur dans un fichier Git — corrigé : remplacés par des termes strictement fictifs (`dupont-fictif`, `martin-exemple`, `zoe-test`).
  - `[medium]` `[patch]` `packages/shared/src/catalog/search.ts:126-134` (`arch-spine` Identifiants, `E01-REQ-10.2`) — alphabet de code salon acceptait `I`, `O`, `0`, `1` — corrigé : filtrage et validation stricts sur `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, placeholder `Ex. K9PX`, message d'erreur mis à jour et tests négatifs ajoutés.
  - `[medium]` `[patch]` `apps/web/src/features/catalog/CatalogDrawer.tsx:180-182` (`E01-REQ-09`, `ST-2`) — `<span className="sr-only">` annonçait toujours « Table de jeu » même quand les résultats masqués étaient en `scene_canape` — corrigé : span parasite et import inutilisé supprimés.
  - `[low]` `[patch]` `apps/web/src/features/catalog/CatalogDrawer.tsx:124` (`DESIGN.md` `{typography.counter}`) — `font-mono text-[11px]` sous le plancher `12px` — corrigé : passé à `text-[12px]`.
  - `[low]` `[patch]` `apps/web/src/features/catalog/GameDetailView.tsx:197` (`DESIGN.md` typographie/tokens) — `text-[13.5px]` et couleur hors token `text-[#ff9fa8]` — corrigé : bandeau `bg-diff-nico text-white text-[14px]` utilisant les tokens `@theme`.
  - `[low]` `[patch]` `apps/web/src/features/catalog/CatalogDrawer.tsx:53` & `apps/web/src/styles/index.css` (`E01-REQ-08`) — bouton natif `::-webkit-search-cancel-button` en doublon du bouton `×` — corrigé : masquage CSS ajouté dans `index.css`.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:59-72, 336-340` (`DESIGN.md`, `EXPERIENCE.md` `visualViewport`) — `bottom` non décalé selon la hauteur du clavier virtuel sur iOS Safari — corrigé : calcul dynamique `bottomOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))` appliqué à `style.bottom`.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:366-384` & `GameDetailView.tsx` (`E01-REQ-10`) — focus perdu sur `document.body` au retour `GameDetailView → CatalogDrawer` — corrigé : `restoreFocusGameId` restaure le focus sur le bouton du jeu ouvert (ou le champ de recherche en fallback).
  - `[low]` `[patch]` `packages/shared/src/catalog/games.ts:439-440` (`E01-REQ-07`) — 2 pénalités de pioche de *Dutch* (`souka`) omises — corrigé : phrase ajoutée dans `games.ts`.
  - `[medium]` `[patch]` `packages/shared/src/catalog/inv7-audit.ts:38-59` & `inv7.test.ts:8-27` (`E01-REQ-12 / 12.1`) — tableau `blacklistTerms` vide accepté silencieusement et termes collés sans séparateur non détectés — corrigé : `auditCatalogForPublicRelease` lève en fail-closed si liste vide, détection compactée ajoutée pour les termes `>= 5` caractères, et divergence volontaire `readBlacklistFile` hors `packages/shared/src/` consignée dans `Code Map` et `Implementation Notes`.

### 2026-12-22 — Follow-up review pass
- verdicts: 10 findings — high 0, medium 5, low 5, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:67-71, 194-199, 203, 348-352` (`DESIGN.md` / `EXPERIENCE.md` `visualViewport`) — addition de `env(safe-area-inset-bottom)` au-dessus du clavier virtuel et plancher `260px` provoquant un débordement haut dans `h-[100dvh] overflow-hidden` — corrigé : `bottomOffset + 12px` et `maxHeight = max(120, vvHeight - 24)px` quand `bottomOffset > 0`, et borne `calc(vvHeight - max(14px, env(safe-area-inset-bottom)) - 14px)` sinon.
  - `[low]` `[patch]` `apps/web/src/features/catalog/CatalogDrawer.tsx:57-59, 82-91, 188-203` (`E01-REQ-08`, `E01-REQ-09`) — effacer la recherche via `×` ou `Effacer la recherche` démontait le bouton sans restaurer le focus sur le champ de recherche — corrigé : `searchInputRef.current?.focus()` appelé dans les deux gestionnaires.
  - `[low]` `[patch]` `apps/web/src/features/catalog/CatalogDrawer.tsx:108` (`DESIGN.md` cibles tactiles) — filtres `Tous`, `Sur tel`, `Table`, `Canapé` à `min-h-[44px]` au lieu du plancher `48px` — corrigé : passés à `min-h-[48px]`.
  - `[medium]` `[patch]` `apps/web/src/features/catalog/GameDetailView.tsx:181-184, 196-203` & `packages/shared/src/catalog/search.ts:129-136` (`E01-REQ-10.2`) — `normalizeJoinCodeInput` dans `onChange` supprimait silencieusement `I`, `O`, `0`, `1`, rendant le message d'erreur explicite inatteignable pour des caractères interdits seuls — corrigé : `onChange` filtre uniquement en `[A-Z0-9]` (max 6) afin que `parseJoinCodeSubmission` affiche l'alerte explicite à la soumission ; import inutilisé retiré.
  - `[medium]` `[patch]` `packages/shared/src/catalog/inv7-audit.ts:47-52` (`E01-REQ-12 / 12.1`, `INV-7`, `AD-8`) — détection compactée ignorait les termes de 4 caractères collés (ex. `jeutoto`) et pouvait matcher à cheval entre deux mots séparés — corrigé : seuil abaissé à `>= 4`, correspondance compactée limitée au token unique pour les termes simples et sur la chaîne compactée uniquement pour les termes multi-mots ; deux assertions ajoutées dans `inv7.test.ts`.
  - `[medium]` `[patch]` `packages/shared/src/catalog/games.ts:730` (`E01-REQ-07`) — règle `souka` de *Jeu des chevaux* divergeait de `_bmad-output/backup-discord-jeux.md:460` (« quand tous les valets ont dépassé » vs « dès qu'un valet atteint ») — corrigé : aligné sur la source Discord.
  - `[medium]` `[patch]` `apps/web/src/App.tsx:57-75` & `apps/web/src/components/AppShell.tsx:55-60` (`OKR-1`, `E01-REQ-13`) — `recordSessionStart()` ne se déclenchait qu'au montage d'`AppShell` (après `AgeGate`), excluant le temps sur le portail `18+` lors d'une première visite — corrigé : déplacé au montage d'`App` (avec `useRef(false)` anti-doublon StrictMode).
  - `[low]` `[patch]` `apps/web/src/components/AppShell.tsx:101-106` vs `131-135` — la touche `Escape` dupliquait la fermeture sans réinitialiser `restoreFocusGameId` — corrigé : `closeDrawer` mémoïsé via `useCallback` et réutilisé par `handleKeyDown`.
  - `[low]` `[patch]` `apps/web/src/features/catalog/GameDetailView.tsx:112` (`DESIGN.md` typographie) — badge `Règle unique` en `font-display text-[13px]` hors échelle — corrigé : aligné sur `font-mono text-[12px] font-bold tracking-[0.3px]`.
  - `[low]` `[reject]` `story-catalogue-des-30-jeux-fiche-jeu-le-bar-et-garde-fou-inv-7-plan.md:82-83, 111-116, 128` — écarts mineurs de documentation dans le plan (doublon `index.test.ts`, libellé `readBlacklistFile` vs `loadBlacklistFailClosed`) — rejeté conformément à `step-04-review.md` : constat documentaire sur le plan sans défaut dans le code.

## Design Notes

- **Enums canoniques vs `1.1` :** `1.1` utilisait `table`/`canape` et `local_phone`/`multi_qr`/`rules_only` en squelette vide ; `1.2` aligne `packages/shared/src/catalog/types.ts` sur les noms normatifs du PRD et du ticket (`table_de_jeu`/`scene_canape`, `souka`/`india`/`nico`/`unique`, `regles`/`jouable_local`/`jouable_multi`).
- **Corrections `OQ-2` intégrées :** (1) *Dutch* : le second bloc étiqueté *India* dans Discord est promu en `nico` ; (2) *Le dealeur (`nico`)* : formulation clarifiée (écart entre carte réelle et 2e annonce bu en cas d'échec, valeur réelle distribuée si trouvé au 1er ou 2e coup) ; (3) *Pyramide de l'ivresse (`bluff`)* : règle de contestation « Bluff » rédigée clairement (double si l'attaquant a bien la couleur, gorgées initiales pour l'attaquant sinon).
- **Découpage `INV-7` browser-safe :** `inv7-audit.ts` n'est pas réexporté depuis `packages/shared/src/catalog/index.ts` afin de ne jamais tirer `node:fs` ni des routines serveur dans le bundle Vite client.
- **Zone unique et décompte réel :** 24 jeux `table_de_jeu` (`4` `jouable_local` : *Précho*, *Finito*, *Jeu des duels*, *Kinito* ; `1` `jouable_multi` : *Le 99* ; `19` `regles`) et 6 jeux `scene_canape` (`3` `jouable_local` : *Chifoudoigt v2*, *Chiffou-doigts*, *Wizz Wazz Wouzz* ; `3` `regles`). Total `30`, jouables `8`.
- **Anonymisation dès l'import :** aucun nom civil d'auteur Discord (`maxdap`, auteurs cités sur *Précho*, *Jeu des duels*, *421*, *Wizz Wazz Wouzz*) n'est inclus dans `games.ts` ; les étiquettes `Souka/India/Nico` restent conformes au cadrage V1 entre amis (`OQ-4`).
- **Focus tiroir lors du basculement Catalogue → Fiche Jeu :** déplacer le focus sur le bouton `← {totalCount} Jeux` ou garder le focus dans le tiroir actif, et restaurer la recherche/filtre du Catalogue quand on revient en arrière.

## Verification

**Commands:**
- `pnpm build` -- expected: code 0, bundle client propre sans `zod` ni `node:fs`, zéro requête CDN.
- `pnpm test` -- expected: code 0, toutes les suites `Vitest` passent (incluant 30 jeux, recherche normalisée, `ST-2`, `telemetry`, `INV-7` et ses 3 cas négatifs).
- Smoke-test HTTP live Fastify (`127.0.0.1:<port éphémère>`) -- expected: `GET /` `200 text/html`, chargement du bundle JS contenant le catalogue (`Précho`, `Le 99`, `L'ardoise du Bar arrive bientôt.`) sans fuite `zod`/CDN, puis arrêt propre du serveur.
- Audit `INV-7` mode public synthétique (`PUBLIC_RELEASE=true` avec liste noire temporaire hors repo dans `/tmp`) -- expected: passe quand propre, échoue si fichier absent.

## Auto Run Result

- Status: built
- **Résumé** : Catalogue complet des 30 jeux Discord réels importé dans `@cdi/shared/catalog` (zéro nom civil d'auteur, corrections `OQ-2` intégrées sur *Dutch*, *Le dealeur* et *Pyramide de l'ivresse*, `CATALOG_RECIPES` vide `OQ-1`), recherche instantanée normalisée avec rebond `ST-2`, Fiche Jeu remplaçant le Catalogue dans le même tiroir (sélecteur de variantes, défaut `india`, `Règle unique`, slot CTA extensible, « Rejoindre avec un code » sur *Le 99* avec alphabet sans ambiguïté), ardoise Le Bar vide, tampon client `OKR-1` (`session_start`, `game_launch` ISO UTC via `safeStorage`), et garde-fou `Vitest` `INV-7` *fail-closed* avec 3 tests négatifs explicites.
- **Fichiers créés / modifiés** :
  - `packages/shared/src/catalog/types.ts` — Enums canoniques (`table_de_jeu`/`scene_canape`, `souka`/`india`/`nico`/`unique`, `regles`/`jouable_local`/`jouable_multi`) et champ `material`.
  - `packages/shared/src/catalog/games.ts` — Les 30 jeux réels purgés de tout nom civil d'auteur Discord, avec corrections `OQ-2` et pénalités *Dutch* (`souka`).
  - `packages/shared/src/catalog/search.ts` — Normalisation recherche, filtrage `ST-2`, variante par défaut, libellés et validation code salon `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
  - `packages/shared/src/catalog/index.ts` — Barrel public browser-safe (zéro `zod`, zéro `node:fs`).
  - `packages/shared/src/catalog/inv7-audit.ts` — Audit `INV-7` pur *fail-closed* + détection de termes collés (`>= 5` car.).
  - `packages/shared/src/catalog/index.test.ts`, `packages/shared/src/catalog/inv7.test.ts` — Tests `Vitest` (30 jeux, recherche, `OQ-2`, code *Le 99*, `INV-7` + 3 cas négatifs avec termes fictifs uniquement).
  - `apps/web/src/components/Icons.tsx` — Ajout `SearchIcon`, `UsersIcon`, `DiceIcon` (SVG `24×24`, `strokeWidth="2.4"`).
  - `apps/web/src/lib/telemetry.ts`, `apps/web/src/lib/telemetry.test.ts` — Tampon `OKR-1` FIFO 200 via `safeStorage`.
  - `apps/web/src/features/catalog/CatalogDrawer.tsx` — Recherche instantanée (`×`), filtres dynamiques, cartes `card-game`, état vide `ST-2` avec rebond global et restauration de focus.
  - `apps/web/src/features/catalog/GameDetailView.tsx` — Fiche Jeu mono-tiroir, retour `← {totalCount} Jeux`, variantes (`Règle unique` si 1), slot CTA extensible, « Rejoindre avec un code » sur *Le 99*.
  - `apps/web/src/features/catalog/catalogViewState.ts`, `apps/web/src/features/catalog/catalogViewState.test.ts` — Helpers purs d'état et validation code salon.
  - `apps/web/src/features/bar/BarDrawer.tsx` — État vide exact « L'ardoise du Bar arrive bientôt. » sans recette fictive.
  - `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx` — Câblage tiroir unique, `visualViewport` (`maxHeight` + `bottomOffset`), `onNavigateRoom`, `session_start`/`game_launch`.
  - `apps/web/src/styles/index.css` — Masquage du bouton natif `::-webkit-search-cancel-button`.
- **Bilan revue (`quick`, passe initiale)** : `patched`: 10 (`high`: 1, `medium`: 5, `low`: 4) | `deferred`: 0 | `rejected`: 0.
- **Bilan revue de suivi (`quick`, `followup_pass: true`, 10 constats)** : `patched`: 9 (`high`: 0, `medium`: 5, `low`: 4) | `deferred`: 0 | `rejected`: 1 (écarts mineurs de doc dans le plan, sans défaut code).
- **Follow-up review recommendation** : `false` — Aucun constat `high` patché sur cette passe de suivi (`high`: 0, `medium`: 5, `low`: 4) ; le ticket a convergé.
- **Vérifications exécutées (après passe de suivi)** :
  - `pnpm build` → code `0` (`@cdi/shared`, `@cdi/server`, `@cdi/web`, `dist/assets/index-DG0383Jk.js` `298.49 kB` / `89.47 kB` gzip, `dist/sw.js` `25 entries / 676.03 KiB`).
  - `pnpm test` → code `0` (`57/57` tests : `@cdi/shared` 25, `@cdi/server` 11, `@cdi/web` 21).
  - Audit bundle client → `BUNDLE_CLEAN` (zéro `zod`, zéro `node:fs`, zéro CDN Google Fonts).
  - `INV-7` sous `PUBLIC_RELEASE=true` → `FAIL_CLOSED_OK` (échoue sans `INV7_BLACKLIST_PATH`), `SYNTHETIC_INV7_OK` (`5/5` avec liste noire synthétique hors repo dans `/tmp`).
  - (Passe initiale) Smoke-test HTTP live Fastify sur `127.0.0.1` (arrêté proprement) → `/` `200`, contenu catalogue et Bar présents.
- **Risques résiduels** :
  - Comportement réel de `visualViewport` (clavier virtuel iOS Safari et rotation paysage mobile) et de la restauration de focus `GameDetailView → CatalogDrawer` à confirmer sur appareil mobile réel avant merge.
  - Les moteurs locaux `E03`, le temps réel Socket.IO de *Le 99* (`E04`), les recettes du Bar (`OQ-1`) et `POST /api/telemetry` (`1.3`) restent hors périmètre de `1.2`.
