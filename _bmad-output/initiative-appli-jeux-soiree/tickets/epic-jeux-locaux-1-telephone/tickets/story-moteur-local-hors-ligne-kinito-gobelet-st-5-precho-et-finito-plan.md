---
title: 'Moteur local hors-ligne, Kinito (gobelet ST-5), Précho et Finito'
type: feature
ticket: '1'
created: '2026-12-22'
status: built
baseline_revision: '6a1e406b639235fff512cdb5d30a26923dab7e7306dddafdedaf954ef3f13020'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: ['quick']
review_loop_iteration: 0
followup_review_recommended: false
context:
  - '_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md'
  - '_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md'
  - '_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md'
  - '_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md'
  - 'AGENTS.md'
warnings: []
deferred:
  - summary: >-
      Le bouton « Retour à la fiche » en fin de partie locale appelle onExit directement au lieu d’une sortie sans confirmation exposée par GameShell.
    evidence: |-
      GameShell.tsx:110-122 nettoie déjà proprement son entrée d’historique GAME_SHELL_GUARD_KEY via window.history.back() différé, et App.tsx:41-49 re-parse la même route. Modifier GameShell (E01) sortirait du périmètre strict de 3.1.
    location: >-
      apps/web/src/features/local-games/LocalGameHost.tsx
    severity: low
---

<intent-contract>

## Intent

**Traces:** E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-09, INV-1, INV-2, INV-3, OKR-1, OKR-2

**Problem:** Les 3 premiers jeux locaux phares (*Kinito*, *Précho*, *Finito*) affichent encore un message d'attente dans le slot CTA de la *Fiche Jeu* au lieu d'être jouables hors-ligne sur un seul téléphone dans la coquille plein écran `E01`.

**Approach:** Créer un sous-module client-safe `@cdi/shared/games` (moteurs purs déterministes à RNG injectable avec hiérarchie Kinito partagée) et la feature `apps/web/src/features/local-games/` branchée sur le slot `renderCta` de `GameDetailView` via `AppShell`, dans `GameShell`, avec `HoldToReveal` (`ST-5`) pour *Kinito* et télémétrie `game_launch` (`mode: "jouable_local"`).

## Boundaries & Constraints

**Always:** `INV-1` (gratuité totale), `INV-2` (accès invité sans friction, joueurs locaux anonymes `Joueur 1..N` par défaut sans saisie obligatoire), `INV-3` (accès rapide 1 tap). Respect strict de `DESIGN.md` (`felt-tray`, boutons mécaniques `>= 48px`, `font-mono >= 12px`, `tabular-nums`, contraste WCAG AA, SVG `24×24` trait `2.4px`, zéro emoji système, zéro CDN). Modules client-safe sans `zod` ni `node:fs` dans `@cdi/shared/games`. Dock bas et bouton Profil masqués en partie plein écran (`GameShell`).

**Never:** Ne pas implémenter les jeux et fonctionnalités réservés au ticket `3.2` (*Jeu des duels*, *Chiffou-doigts (et v2)*, *Wizz Wazz Wouzz*, persistance `sessionStorage`, `WakeLock`, archivage `E02` via `session.ts`, `local_game_finish`, extension `INV-7`). Ne pas modifier ni commiter `_bmad-output/backup-discord-jeux.md` ni y puiser de nom civil (`INV-7`). Ne pas modifier `GameDetailView` pour y coupler la logique métier des jeux (utiliser `renderCta`).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-01 | Lancement « Lancer sur 1 tel » hors-ligne | Clic CTA sur `kinito`, `precho` ou `finito` | `GameShell` plein écran s'ouvre, dock et Profil masqués, confirmation sortie 1 tap | Retour propre à la *Fiche Jeu* après annulation ou confirmation |
| E03-REQ-01 | Jeu local non encore livré (`3.2`) | Ouverture de `jeu-des-duels`, `chiffou-doigts`, `chifoudoigt-v2` ou `wizz-wazz-wouzz` | Slot CTA affiche le bandeau d'attente E03 existant | Aucune erreur ni slot vide |
| E03-REQ-02 | Hiérarchie dés *Kinito* | Paires (`11`–`66`), normaux (`31`–`64`), Kinito (`21`, `65`) | `65` / `21` > paires (`66`..`11`) > normaux (`64`..`31`) ; gorgées `1`, valeur de paire, ou `cul_sec` | Valeur de dé bornée `1..6` |
| E03-REQ-02 | Gobelet masqué *Kinito* (`ST-5`) | État `secret_roll` au repos vs maintien puis relâchement | Dés absents de la sortie visible au repos, affichés pendant l'appui `HoldToReveal`, re-masqués `< 100 ms` au relâchement/`blur`/`visibilitychange` | Action d'annonce bloquée si aucune annonce valide choisie |
| E03-REQ-02 | Annonce / doute *Kinito* | Annonce vraie vs bluff vs Kinito concédé vs faute (`<` annonce précédente) | Vraie → douteur boit ; fausse → annonceur boit ; faute → annonceur cul sec ; Kinito concédé → receveur cul sec | Score d'annonce invalide ignoré sans crash |
| E03-REQ-03 | *Précho* `souka` / `india` / `nico` | Capsules `(up,up)`, `(down,down)`, `(up,down)` + 0/1/2 dés | `souka` = 0 dé (1 gorgée), `india` = 1 dé, `nico` = cumul 2 dés ; 1/1 sans Précho nomme Précho (0 gorgée) ; Précho refait 1/1 sort du rôle ; autre joueur 1/1 garde Précho actif | Bouton « Figure bizarre » laisse la sentence à la table sans altérer Précho |
| E03-REQ-04 | *Finito* `souka` / `india` / `nico` | Tour complet de 2 dés, égalité basse, `51` (`india`/`nico`), Kinito `21`/`65` (`nico`) | Plus bas boit cul sec ; égalité → phase `duel` récursive ; `51` en `india`/`nico` → tous boivent `playerCount` gorgées ; Kinito en `nico` → distribution cul sec au joueur choisi | Distribution vers siège invalide ignorée |
| E03-REQ-09 | Démarrage partie locale | Montage de `LocalGameHost` pour `kinito`, `precho`, `finito` | `recordGameLaunch` tamponne `{ event: 'game_launch', gameSlug, zone, mode: 'jouable_local' }` | Tolère stockage bloqué et mode hors-ligne |

</intent-contract>

## Code Map

- `packages/shared/package.json` -- Ajouter l'export `"./games"` pointant vers `./dist/games/index.js` et `.d.ts` (sans `zod`).
- `packages/shared/src/games/types.ts` -- Types communs client-safe (`Rng`, `DieValue`, `SupportedLocalGameSlug`, `LocalGameFinishSummary`).
- `packages/shared/src/games/dice.ts` -- Générateur RNG par défaut, lancers `1..6`, normalisation et hiérarchie Kinito partagée (`kinito` + `finito`, réutilisable en `3.2`).
- `packages/shared/src/games/kinito.ts` -- Moteur pur *Kinito* (phases `ready`, `secret_roll`, `announced`, `revealed`, `finished`).
- `packages/shared/src/games/precho.ts` -- Moteur pur *Précho* (2 capsules, 0/1/2 dés selon `souka`/`india`/`nico`, suivi d'état Précho, figure bizarre).
- `packages/shared/src/games/finito.ts` -- Moteur pur *Finito* (2 dés hiérarchie Kinito, duels d'égalité, `51` collectif en `india`/`nico`, distribution Kinito en `nico`).
- `packages/shared/src/games/index.ts` -- Export barrel client-safe.
- `packages/shared/src/games/games.test.ts` -- Tests `Vitest` complets des 3 moteurs purs et de la hiérarchie Kinito.
- `apps/web/src/features/local-games/localGameRegistry.ts` -- Registre déclaratif des jeux locaux actifs (`kinito`, `precho`, `finito`), extensible en `3.2`.
- `apps/web/src/features/local-games/LocalGameCta.tsx` -- CTA canonique « Lancer sur 1 tel » pour le slot `renderCta`.
- `apps/web/src/features/local-games/LocalGameHost.tsx` -- Intégration `GameShell` + télémétrie `OKR-1` (`game_launch`, `mode: 'jouable_local'`) + hook `onGameFinished` prêt pour `3.2`.
- `apps/web/src/features/local-games/DiceFace.tsx` -- SVG 2D cel-shading pour face de dé (`1..6`, sans emoji).
- `apps/web/src/features/local-games/CapsuleBadge.tsx` -- SVG 2D cel-shading pour capsule de bière (`endroit`/`envers`, sans emoji).
- `apps/web/src/features/local-games/PlayerCountStepper.tsx` -- Sélecteur anonyme `2..12` joueurs (`Joueur 1..N`), boutons `>= 48px`.
- `apps/web/src/features/local-games/KinitoView.tsx` -- UI *Kinito* sur `felt-tray` réutilisant `HoldToReveal` (`ST-5`).
- `apps/web/src/features/local-games/PrechoView.tsx` -- UI *Précho* sur `felt-tray` (capsules, 0/1/2 dés, état Précho, sélecteur variante, figure bizarre).
- `apps/web/src/features/local-games/FinitoView.tsx` -- UI *Finito* sur `felt-tray` (2 dés, tableau manche, duel, `51` collectif, distribution Kinito en `nico`).
- `apps/web/src/features/local-games/localGames.test.ts` -- Tests `Vitest` : registre, helper télémétrie `game_launch` (`mode: 'jouable_local'`), rendu SSR `HoldToReveal` masqué au repos et sans fuite de dés, absence de fallback vide pour les jeux `3.2`.
- `apps/web/src/components/AppShell.tsx` -- Brancher `renderCta` de `GameDetailView` et monter `LocalGameHost` quand une partie locale est lancée.
- `apps/web/src/components/Icons.tsx` -- Ajouter `CupIcon` / `MinusIcon` / `PlusIcon` (SVG `24×24`, `strokeWidth={2.4}`) si nécessaires.

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/games/{types,dice,kinito,precho,finito,index}.ts` + `packages/shared/package.json` -- Créer les 3 moteurs purs déterministes client-safe avec hiérarchie Kinito partagée et exporter `@cdi/shared/games` -- Fournit les règles fidèles au catalogue Discord sans `zod` ni `node:fs`.
- [x] `packages/shared/src/games/games.test.ts` -- Ajouter les tests `Vitest` couvrant tous les cas limites de l'I/O matrix pour `dice`, `kinito`, `precho` et `finito` sur `souka`/`india`/`nico` -- Valide la justesse déterministe des règles pures.
- [x] `apps/web/src/components/Icons.tsx` + `apps/web/src/features/local-games/{localGameRegistry,DiceFace,CapsuleBadge,PlayerCountStepper,LocalGameCta}.tsx` -- Créer les primitives UI SVG 2D cel-shading et le registre extensible `3.2` -- Respecte `DESIGN.md` sans emoji ni CDN.
- [x] `apps/web/src/features/local-games/{KinitoView,PrechoView,FinitoView,LocalGameHost}.tsx` -- Implémenter les 3 vues jouables dans `GameShell` avec `HoldToReveal` (`ST-5`) pour *Kinito* et enregistrement `game_launch` (`mode: 'jouable_local'`) -- Couvre `E03-REQ-01` à `E03-REQ-04` et `E03-REQ-09`.
- [x] `apps/web/src/components/AppShell.tsx` -- Brancher `renderCta` (CTA « Lancer sur 1 tel » pour les 3 jeux `3.1`, message E03 existant pour les 4 entrées `3.2`) et monter `LocalGameHost` -- Connecte les 3 jeux locaux au parcours utilisateur complet.
- [x] `apps/web/src/features/local-games/localGames.test.ts` -- Tester registre, `game_launch` (`mode: 'jouable_local'`), masquage initial *Kinito* avec `HoldToReveal` (`ST-5`), rendu SSR des 3 vues et préservation des jeux `3.2` -- Prouve la non-régression UI et télémétrie.

**Acceptance Criteria:**
- E03-REQ-01: WHEN the user taps « Lancer sur 1 tel » on *Kinito*, *Précho* or *Finito*, the system shall open the game full-screen inside `GameShell` with bottom dock and Profile button hidden and 1-tap exit confirmation.
- E03-REQ-02: WHEN *Kinito* displays a rolled cup in `secret_roll`, the system shall keep both dice hidden at rest behind `HoldToReveal`, reveal them only during sustained press/key hold, and re-mask them in `< 100 ms` on release.
- E03-REQ-03: WHEN *Précho* runs on `souka`, `india` or `nico`, the system shall simulate 2 capsules with `0`, `1` or `2` dice respectively and maintain the active Précho role across turns.
- E03-REQ-04: WHEN *Finito* runs on `souka`, `india` or `nico`, the system shall apply Kinito dice ranking, recursive tie-breaker duels, collective `51` sips (`india`/`nico`), and distributable Kinito (`nico`).
- E03-REQ-09: WHEN a local game starts in `LocalGameHost`, the system shall record a `game_launch` telemetry event with `mode: 'jouable_local'` in the offline-tolerant buffer.

## Implementation Notes

- Moteurs purs client-safe sous `packages/shared/src/games/` (export `@cdi/shared/games`), zéro `zod`, zéro `node:fs`.
- Hiérarchie Kinito (`31..64 < 11..66 < 21/65`) partagée entre `kinito.ts` et `finito.ts` via `dice.ts` (prête pour `3.2`).
- `AppShell.tsx` passe `renderCta` à `GameDetailView` uniquement pour les slugs enregistrés dans `localGameRegistry.ts` (`kinito`, `precho`, `finito`) afin de préserver intégralement le formulaire *Le 99* et le bandeau d'attente des 4 jeux `3.2`.
- `KinitoView.tsx` n'expose jamais la valeur du lancer secret hors de `HoldToReveal` (`ST-5`), et exige `hasPeekedCurrentRoll` avant « Annoncer mon vrai lancer » (sans fuite d'état au repos).
- `LocalGameHost.tsx` encapsule `GameShell`, journalise `game_launch` (`mode: 'jouable_local'`) au montage et à chaque « Rejouer », déduplique `onGameFinished` par partie (`finishedRef`) et expose `onGameFinished` pour `3.2` (`sessionStorage`, `WakeLock`, `local_game_finish`, `session.ts`).
- `backup-discord-jeux.md` consulté uniquement en lecture seule locale, jamais modifié ni commité, zéro nom civil repris (`INV-7`).

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (quick)
- verdicts: 9 findings — high 0, medium 5, low 4, false 0, maybe-false 0
- findings:
  - `[low]` `[patch]` Import inutilisé `isKinitoScore` dans `apps/web/src/features/local-games/FinitoView.tsx:10` — supprimé.
  - `[medium]` `[patch]` Contexte duel perdu pendant `kinito_distribution` dans `FinitoView.tsx:57-58,160` (`returnPhaseAfterKinito === 'duel'`) — corrigé avec `isDuelContext`.
  - `[low]` `[patch]` Écart `gap-1.5` (`6px < 8px`) sur la grille de scores de `KinitoView.tsx:288` — passé à `gap-2` (`8px`, conforme `DESIGN.md`).
  - `[medium]` `[patch]` Bouton « Annoncer mon vrai lancer » actif avant d'avoir maintenu `HoldToReveal` dans `KinitoView.tsx:75-80,270-276` — protégé par `hasPeekedCurrentRoll` (désactivé sans fuite de score avant consultation du gobelet, rappel texte neutre).
  - `[low]` `[patch]` Libellé « Mode sans dé (1 gorgée fixe) » affiché même à `sips === 0` (`1/1`) dans `PrechoView.tsx:218-220` — rendu conditionnel (« 1 gorgée fixe » vs « aucune gorgée »).
  - `[medium]` `[patch]` Test SSR `KinitoView` dans `localGames.test.ts` ne vérifiait pas `secret_roll` avec `HoldToReveal` monté — prop optionnelle `initialState` ajoutée + test dédié vérifiant `HoldToReveal` fermé (`aria-pressed="false"`), absence de `Paire de 6` / `Dé face 6` / `Score suffisant` et présence de la garde `hasPeekedCurrentRoll`.
  - `[medium]` `[patch]` Garde double-tap absente sur `handleFinish` (`KinitoView`, `PrechoView`, `FinitoView`) et `handleFinishSummary` (`LocalGameHost`) — gardes `if (state.phase === 'finished') return;` et `finishedRef` ajoutées.
  - `[medium]` `[patch]` « Rejouer » ne réinitialisait pas `startedAtRef` ni `game_launch` dans `LocalGameHost.tsx` — callback `onRestart={handleRestartMatch}` branché sur les 3 vues pour remettre `finishedRef`, `startedAtRef` et enregistrer un nouveau `game_launch` (`mode: 'jouable_local'`).
  - `[low]` `[defer]` « Retour à la fiche » en phase `finished` appelle `onExit` directement au lieu d'une sortie dédiée sur `GameShell` — différé dans `deferred` (le nettoyage différé existant de `GameShell.tsx:110-122` restaure déjà la même route proprement et `E01` reste inchangé).

### 2026-12-22 — Review pass (quick, followup)
- verdicts: 4 findings — high 0, medium 2, low 2, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` Tableau de scores post-duel incohérent dans `apps/web/src/features/local-games/FinitoView.tsx:58-62,288-315` — après résolution d'un duel en `round_over`, `isDuelContext` valait `false` et associait `turnQueue` (duélistes) aux anciens lancers `roundRolls` (égalité pré-duel). Corrigé en incluant `state.phase === 'round_over' && state.returnPhaseAfterKinito === 'duel'`, titre « Scores du duel », prop `initialState?: FinitoState` et test SSR de non-régression.
  - `[medium]` `[patch]` Garde double-tap absente sur « Rejouer » (`KinitoView.tsx:121-126`, `PrechoView.tsx:115-118`, `FinitoView.tsx:75-78`, `LocalGameHost.tsx:60-65`) pouvant émettre deux `game_launch` (`OKR-1`/`OKR-2`) avant re-rendu — gardes `if (state.phase !== 'finished') return;` ajoutées dans les 3 vues + garde synchrone `if (!finishedRef.current) return;` dans `LocalGameHost.handleRestartMatch`.
  - `[low]` `[patch]` Texte d'aide `hasPeekedCurrentRoll` en `text-[13px]` (`DM Sans`) dans `apps/web/src/features/local-games/KinitoView.tsx:297` sous le minimum `14px` de `DESIGN.md` — passé en `text-[14px]` avec assertion dans `localGames.test.ts`.
  - `[low]` `[patch]` Pluriels codés en dur `données` / `bues` dans `apps/web/src/features/local-games/PrechoView.tsx:128-131,293,306-309` (ex. `+1 données`, `1 bues`, `0 données`) — accord singulier/pluriel corrigé (`> 1`).

## Design Notes

- **Hiérarchie Kinito partagée (`dice.ts`) :** `normalizeKinitoScore(d1, d2) = Math.max(d1, d2) * 10 + Math.min(d1, d2)`. Ordre croissant strict : `31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64` (rang `0..12`), paires `11, 22, 33, 44, 55, 66` (rang `13..18`), Kinito `21` et `65` (rang `19`, égalité au sommet). Gorgées Kinito : normal `1`, paire `die`, Kinito `cul_sec`.
- **Règle d'annonce *Kinito* :** après un lancer secret, le joueur peut annoncer la valeur réelle ou bluffer n'importe quel score valide. Une annonce est jugée vraie si `compareKinitoScores(actual, announced) >= 0`. Annoncer un score strictement inférieur à l'annonce reçue (après avoir cru) entraîne une faute de jeu (cul sec pour l'annonceur).
- **Extensibilité `3.2` :** `LocalGameHost` accepte `onGameFinished?: (summary: LocalGameFinishSummary) => void` et encapsule le cycle de vie de la partie pour que `3.2` branche `sessionStorage`, `WakeLock`, `local_game_finish` et l'archivage `session.ts` au même endroit sans toucher aux moteurs existants.
- **Séparation `renderCta` :** pour ne pas casser le message d'attente des 4 entrées `jouable_local` de `3.2`, `AppShell` rend `<LocalGameCta>` uniquement si `isSupportedLocalGameSlug(game.slug)` est vrai, sinon le bandeau d'attente E03 existant.
- **Déduplication `game_launch` (`E03-REQ-09`) :** `AppShell.handleSelectGame` journalise déjà l'ouverture de la fiche jeu ; `LocalGameHost` journalise explicitement `recordGameLaunch({ gameSlug, zone, mode: 'jouable_local' })` via une garde `useRef` (une seule fois par partie lancée) pour mesurer `OKR-1` même si le flux est monté directement.

## Verification

**Commands:**
- `pnpm build` -- expected: Build `@cdi/shared`, `@cdi/server`, `@cdi/web` réussi sans erreur ; bundle `apps/web/dist/assets/*.js` sans `zod`, `node:fs` ni URL CDN.
- `pnpm test` -- expected: Suite `Vitest` verte sur `@cdi/shared`, `@cdi/server` et `@cdi/web` (incluant `games.test.ts` et `localGames.test.ts`).
- `pnpm typecheck` -- expected: Zéro erreur TypeScript sur les 3 paquets.
- Live dev check Fastify sur `127.0.0.1` port éphémère -- expected: `GET /` `200`, assets JS servis contenant les 3 jeux locaux sans `zod` ni CDN, arrêt propre.

## Auto Run Result

Status: built

### Summary
Implémentation complète de `ticket 3.1` : moteurs purs déterministes client-safe (`@cdi/shared/games`) pour *Kinito*, *Précho* et *Finito*, UI mobile 2D cel-shading dans `apps/web/src/features/local-games/` branchée sur le slot `renderCta` de `GameDetailView` via `AppShell`, exécution plein écran dans `GameShell`, *hold-to-reveal* (`ST-5`) pour *Kinito*, et télémétrie `game_launch` (`mode: "jouable_local"`, `OKR-1`).

### Files Changed
- `packages/shared/package.json` — Ajout de l'export client-safe `"./games"`.
- `packages/shared/src/games/types.ts` — Types communs client-safe et utilitaires joueurs anonymes.
- `packages/shared/src/games/dice.ts` — RNG injectable, lancers `1..6` et hiérarchie Kinito partagée (`21`/`65` > paires > normaux).
- `packages/shared/src/games/kinito.ts` — Moteur pur *Kinito* (annonce, croire, douter, concéder, faute de jeu).
- `packages/shared/src/games/precho.ts` — Moteur pur *Précho* (2 capsules, 0/1/2 dés `souka`/`india`/`nico`, rôle Précho, figure bizarre).
- `packages/shared/src/games/finito.ts` — Moteur pur *Finito* (hiérarchie Kinito, duels d'égalité, `51` collectif `india`/`nico`, distribution Kinito `nico`).
- `packages/shared/src/games/index.ts` — Export barrel client-safe (zéro `zod` / `node:fs`).
- `packages/shared/src/games/games.test.ts` — 11 tests `Vitest` couvrant les 3 moteurs purs et la hiérarchie Kinito.
- `apps/web/src/components/Icons.tsx` — Ajout des icônes SVG `24×24` `strokeWidth=2.4` (`PlayIcon`, `MinusIcon`, `PlusIcon`, `CupIcon`, `TrophyIcon`, `AlertIcon`).
- `apps/web/src/components/AppShell.tsx` — Branchement conditionnel `renderCta` (`kinito`, `precho`, `finito`) et montage de `LocalGameHost`.
- `apps/web/src/features/local-games/localGameRegistry.ts` — Registre extensible des jeux locaux (prêt pour `3.2`).
- `apps/web/src/features/local-games/LocalGameCta.tsx` — Bouton canonique « Lancer sur 1 tel ».
- `apps/web/src/features/local-games/LocalGameHost.tsx` — Enveloppe `GameShell`, télémétrie `game_launch` (`mode: 'jouable_local'`), déduplication `finishedRef`, reset sur `onRestart`.
- `apps/web/src/features/local-games/DiceFace.tsx` — Dé SVG 2D cel-shading (visible ou masqué).
- `apps/web/src/features/local-games/CapsuleBadge.tsx` — Capsule de bière SVG 2D cel-shading (`endroit`/`envers`).
- `apps/web/src/features/local-games/PlayerCountStepper.tsx` — Sélecteur anonyme `2..12` joueurs (`>= 48px`).
- `apps/web/src/features/local-games/KinitoView.tsx` — Vue *Kinito* sur `felt-tray` avec `HoldToReveal` (`ST-5`) et garde `hasPeekedCurrentRoll`.
- `apps/web/src/features/local-games/PrechoView.tsx` — Vue *Précho* (`souka`/`india`/`nico`, figure bizarre, historique).
- `apps/web/src/features/local-games/FinitoView.tsx` — Vue *Finito* (`souka`/`india`/`nico`, duels, `51`, distribution Kinito).
- `apps/web/src/features/local-games/localGames.test.ts` — 8 tests `Vitest` (registre, CTA, préservation *Le 99* et `3.2`, télémétrie `OKR-1`, SSR `HoldToReveal` fermé `secret_roll`).

### Review Findings Breakdown
- Passe initiale (`quick`) — Patched: 8 (`high`: 0, `medium`: 5, `low`: 3), Deferred: 1 (`low`), Rejected: 0.
- Passe de suivi (`quick`, `followup_pass: true`) — Patched: 4 (`high`: 0, `medium`: 2, `low`: 2), Deferred: 0, Rejected: 0.

### Follow-up Review Recommendation
- `followup_review_recommended: false` (passe de suivi : `high`: 0, `medium`: 2, `low`: 2 — convergence atteinte sans finding `high`).

### Verification
- `pnpm build` : OK (`@cdi/shared`, `@cdi/server`, `@cdi/web`, PWA precache 25 entries, `795.50 KiB`).
- `pnpm typecheck` : OK (0 erreur sur les 3 paquets).
- `pnpm test` : OK — `@cdi/shared` 47/47, `@cdi/server` 25/25, `@cdi/web` 52/52 (total **124/124**).
- Vérification bundle + live Fastify (`127.0.0.1`, port éphémère) : effectuée en 1re passe (`GET /` `200`, `index-*.js` sans `zod` / `node:fs` / CDN) ; non relancée sur la passe de suivi (aucune dépendance modifiée).

### Residual Risks
- Vérification interactive tactile sur vrai mobile portrait (appui maintenu `HoldToReveal` + ergonomie pouce) recommandée lors de la soirée test (`3.2`).
- Persistance `sessionStorage`, `WakeLock`, archivage `E02` (`session.ts`), `local_game_finish` et extension `INV-7` sont réservés à `ticket 3.2`.
