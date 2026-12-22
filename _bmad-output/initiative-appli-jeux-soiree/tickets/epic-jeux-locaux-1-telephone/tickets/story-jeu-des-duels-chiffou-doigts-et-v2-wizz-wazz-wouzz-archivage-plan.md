---
title: 'Jeu des duels, Chiffou-doigts (et v2), Wizz Wazz Wouzz, archivage E02 et INV-7'
type: feature
ticket: '2'
created: '2026-12-22'
status: built
baseline_revision: 'e573171cd88e695a14253524621c2f2668726b58d97fe71d5a6c72027a195ea0'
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
deferred: []
---

<intent-contract>

## Intent

**Traces:** E03-REQ-05, E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-10, INV-1, INV-2, INV-3, INV-7, OKR-1, OKR-2

**Problem:** Quatre entrées locales V1 (*Jeu des duels*, *Chiffou-doigts*, *Chifoudoigt v2*, *Wizz Wazz Wouzz*) affichent encore le bandeau d'attente E03, les parties locales ne survivent pas à une suspension/rechargement d'onglet sans `WakeLock`, la fin de partie n'émet ni `local_game_finish` ni archivage optionnel `E02`, et le garde-fou `INV-7` ne vérifie pas encore les textes `E03`.

**Approach:** Étendre `@cdi/shared/games` avec les moteurs purs déterministes (`duels.ts`, `chiffou-doigts.ts`, `wizz-wazz-wouzz.ts`) et le registre client-safe `E03_TEXTS` audité par `inv7-audit.ts`, ajouter les vues UI et le registre `apps/web/src/features/local-games/`, brancher la persistance `sessionStorage`, `WakeLock`, `local_game_finish` et l'archivage optionnel `E02` (`useProfileAuth.recordGameSession` + `offline-queue.ts`) via `LocalGameHost` et `AppShell`.

## Boundaries & Constraints

**Always:** `INV-1` (gratuité totale), `INV-2` (accès invité sans friction, joueurs anonymes `Joueur 1..N`), `INV-3` (accès rapide 1 tap), `INV-7` (zéro nom civil dans les textes `E03`, slugs, variantes, recettes et avatars). Respect strict de `DESIGN.md` (`felt-tray`, boutons `>= 48px`, `font-mono >= 12px`, `tabular-nums`, contraste WCAG AA, SVG `24×24` trait `2.4px`, zéro emoji système, zéro CDN). Modules client-safe sans `zod` ni `node:fs` dans `@cdi/shared/games` et le bundle web. Les parties `abandonnee` ne sont jamais archivées.

**Never:** Ne pas modifier ni commiter `_bmad-output/backup-discord-jeux.md` ni y puiser de nom civil (`INV-7`). Ne pas bloquer un invité en fin de partie ni forcer la connexion. Ne pas coupler la logique des jeux dans `GameDetailView` (utiliser `renderCta` et `localGameRegistry`). Ne pas toucher à Caddy/`systemd` ni afficher `.env`. Ne pas pousser sur `main` ni sur `origin`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-05 | *Jeu des duels* `souka`/`india`/`nico` | Lancers 2 dés (`7/9/11`, paires, jets nuls), défi, échec | `souka`: paires croissantes +face ; `india`/`nico`: paires égales +`2×face` ; `nico`: 3 jets nuls d'affilée = cul sec ; perdant suivi sans saisie obligatoire ; cible en train de boire exclue | Cible invalide ou déjà en train de boire ignorée (override explicite à 2 joueurs) |
| E03-REQ-06 | *Chiffou-doigts* & *Chifoudoigt v2* | `chiffou-doigts` (`souka` sans dé, `india` `d6`, `nico` `d12`) et `chifoudoigt-v2` (`india` `1d6`, `nico` `2d6`) | Multiplicateur exact (`5`, `5×d6`, `5×d12` ou `d6`/`2d6` par palier) et rappel « 2 doigts » à 2 joueurs restants | Variantes hors périmètre normalisées proprement |
| E03-REQ-06 | *Wizz Wazz Wouzz* hors-ligne | Actions `Wizz`, `Wazz`, `Wouzz`, faute, animal cité | Guide oral lisible hors-ligne, `Wazz`/`Wouzz` désactivés au 1er tour, sens horaire/anti-horaire, pénalités exactes (`souka` 3g, `india` 5/8/10g, `nico` cul sec) | Doublon animal signalé sans bloquer le jeu |
| E03-REQ-07 | Persistance `sessionStorage` et `WakeLock` | Rechargement d'onglet en manche, stockage bloqué, `cdi-db` arrêté, `visibilitychange` | Manche et jeu actif restaurés via `sessionStorage` (`Kinito` reste masqué ST-5) ; `wakeLock.request('screen')` appelé, réacquis au retour visible, libéré au démontage | Erreurs `sessionStorage` et rejets `wakeLock` absorbés sans blocage |
| E03-REQ-08 | Garde-fou `INV-7` textes `E03` | `PUBLIC_RELEASE=true` avec nom civil fictif injecté dans `E03_TEXTS` | `auditCatalogForPublicRelease` retourne `ok: false` avec `entityType: 'e03_text'` et `Vitest` échoue | Comportement fail-closed préservé |
| E03-REQ-10 | Fin de partie invité vs connecté hors-ligne | `onFinishSummary` `terminee` vs `abandonnee` | `local_game_finish` émis dans les 2 cas ; session `terminee` archivée/mise en file uniquement si connecté ; `abandonnee` jamais archivée | Zéro erreur ni prompt de connexion en invité |

</intent-contract>

## Code Map

- `packages/shared/src/games/types.ts` -- Étendre `SupportedLocalGameSlug` aux 7 entrées (`jeu-des-duels`, `chiffou-doigts`, `chifoudoigt-v2`, `wizz-wazz-wouzz`).
- `packages/shared/src/games/dice.ts` -- Ajouter `rollDieSides(sides, rng?)` partagé pour `d6`/`d12`.
- `packages/shared/src/games/duels.ts` -- Moteur pur *Jeu des duels* (`souka`/`india`/`nico`, 3 jets nuls `nico`, règle « pas défier quelqu'un qui boit »).
- `packages/shared/src/games/chiffou-doigts.ts` -- Moteur pur *Chiffou-doigts* (`souka` 5g, `india` `5×d6`, `nico` `5×d12`) et *Chifoudoigt v2* (`india` `1d6`, `nico` `2d6`).
- `packages/shared/src/games/wizz-wazz-wouzz.ts` -- Moteur pur aide orale *Wizz Wazz Wouzz* (sens, interdiction 1er tour, pénalités `souka`/`india`/`nico`, suivi animaux).
- `packages/shared/src/games/texts.ts` -- Registre client-safe `E03_TEXTS` partagé entre les vues `E03` et l'audit `INV-7`.
- `packages/shared/src/games/index.ts` -- Exporter les 3 nouveaux moteurs, `rollDieSides` et `E03_TEXTS`.
- `packages/shared/src/games/games.test.ts` -- Tests `Vitest` complets des nouveaux moteurs purs.
- `packages/shared/src/catalog/inv7-audit.ts` -- Étendre `auditCatalogForPublicRelease` aux entrées `e03_text` sans import circulaire.
- `packages/shared/src/catalog/inv7.test.ts` -- Inclure `E03_TEXTS` dans `PUBLIC_RELEASE=true` et ajouter le test négatif fictif `E03`.
- `apps/web/src/lib/telemetry.ts` -- Ajouter `recordLocalGameFinish` et exporter `LocalGameFinishEvent`.
- `apps/web/src/features/local-games/localGameRegistry.ts` -- Enregistrer les 7 slugs actifs.
- `apps/web/src/features/local-games/localGamePersistence.ts` -- Persistance `sessionStorage` tolérante aux pannes + validateurs légers sans `zod`.
- `apps/web/src/features/local-games/useWakeLock.ts` -- Hook `useWakeLock` et helper testable (acquisition, réacquisition `visibilitychange`, libération).
- `apps/web/src/features/local-games/DuelsView.tsx` -- UI *Jeu des duels* sur `felt-tray`.
- `apps/web/src/features/local-games/ChiffouDoigtsView.tsx` -- UI *Chiffou-doigts* et *Chifoudoigt v2* sur `felt-tray` (dé SVG `d6`/`d12`/`2d6`).
- `apps/web/src/features/local-games/WizzWazzWouzzView.tsx` -- UI aide orale interactive *Wizz Wazz Wouzz* hors-ligne.
- `apps/web/src/features/local-games/{KinitoView,PrechoView,FinitoView}.tsx` -- Brancher `usePersistedLocalGameState` pour persister les 6 jeux `E03`.
- `apps/web/src/features/local-games/LocalGameHost.tsx` -- Intégrer les 4 nouvelles vues, `useWakeLock`, `local_game_finish` et archivage optionnel `E02` (`GameSessionInput`).
- `apps/web/src/components/AppShell.tsx` -- Restaurer le jeu local actif depuis `sessionStorage` au montage et passer `isAuthenticated` + `onArchiveSession={profileAuth.recordGameSession}` à `LocalGameHost`.
- `apps/web/src/features/local-games/localGames.test.ts` -- Tests `Vitest` : 7 slugs, vues SSR des 3 nouveaux jeux, `sessionStorage`, `WakeLock`, `local_game_finish`, archivage `E02` invité vs connecté hors-ligne vs `abandonnee`.

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/games/{types,dice,duels,chiffou-doigts,wizz-wazz-wouzz,texts,index}.ts` -- Implémenter les 3 moteurs purs client-safe, `rollDieSides`, `E03_TEXTS` et exporter le tout depuis `@cdi/shared/games` -- Couvre `E03-REQ-05`, `E03-REQ-06` et la source de vérité `E03-REQ-08`.
- [x] `packages/shared/src/catalog/{inv7-audit,inv7.test}.ts` -- Étendre l'audit `INV-7` aux textes `E03` avec test négatif fictif -- Bloque le build `PUBLIC_RELEASE=true` en cas de nom civil dans `E03`.
- [x] `packages/shared/src/games/games.test.ts` -- Tester les règles pures de `duels`, `chiffou-doigts`, `chifoudoigt-v2` et `wizz-wazz-wouzz` -- Valide tous les cas limites déterministes.
- [x] `apps/web/src/lib/telemetry.ts` -- Ajouter `recordLocalGameFinish` et exporter `LocalGameFinishEvent` -- Prépare la télémétrie `OKR-2` (`E03-REQ-10`).
- [x] `apps/web/src/features/local-games/{localGameRegistry,localGamePersistence,useWakeLock}.ts` -- Enregistrer les 7 slugs, implémenter la persistance `sessionStorage` tolérante aux pannes et le `WakeLock` -- Couvre `E03-REQ-07`.
- [x] `apps/web/src/features/local-games/{DuelsView,ChiffouDoigtsView,WizzWazzWouzzView}.tsx` -- Créer les 3 vues UI conformes `DESIGN.md` avec persistance `sessionStorage` et zéro emoji/CDN -- Couvre `E03-REQ-05` et `E03-REQ-06`.
- [x] `apps/web/src/features/local-games/{KinitoView,PrechoView,FinitoView,LocalGameHost}.tsx` + `apps/web/src/components/AppShell.tsx` -- Persister les 6 jeux en `sessionStorage`, activer `WakeLock`, émettre `local_game_finish` et archiver `terminee` uniquement si connecté -- Finalise `E03-REQ-07` et `E03-REQ-10`.
- [x] `apps/web/src/features/local-games/localGames.test.ts` -- Tester registre 7 slugs, rendus SSR, `sessionStorage`, `WakeLock`, `local_game_finish`, archivage connecté vs invité vs `abandonnee` -- Prouve la non-régression complète.

**Acceptance Criteria:**
- E03-REQ-05: WHEN the user plays *Jeu des duels*, the system shall roll 2 dice, compare duel strength per difficulty (`souka`/`india`/`nico`), trigger cul sec on 3 consecutive null rolls in `nico`, and track the loser anonymously without required name input.
- E03-REQ-06: WHEN the user opens *Chiffou-doigts*, *Chifoudoigt v2* or *Wizz Wazz Wouzz*, the system shall provide the exact multiplier die (`none`/`d6`/`d12` or `1d6`/`2d6`) and the offline oral guide with `Wazz`/`Wouzz` disabled on turn 1.
- E03-REQ-07: WHEN a local game tab reloads or `cdi-db` is unavailable, the system shall restore the active game and state from `sessionStorage` (keeping Kinito dice masked under `HoldToReveal`) and request `navigator.wakeLock` when supported, tolerating missing/denied APIs.
- E03-REQ-08: WHEN `PUBLIC_RELEASE=true` and any forbidden term appears in `E03_TEXTS`, `Vitest` shall fail and block the build.
- E03-REQ-10: WHEN a local game ends with `status: 'terminee'`, the client shall emit `local_game_finish` and archive via `session.ts` / `offline-queue.ts` only when authenticated, never archiving `abandonnee` and never blocking guests.

## Implementation Notes

- Moteurs purs client-safe étendus sous `packages/shared/src/games/` (`duels.ts`, `chiffou-doigts.ts`, `wizz-wazz-wouzz.ts`, `texts.ts`, `rollDieSides` dans `dice.ts`), zéro `zod`, zéro `node:fs`.
- `inv7-audit.ts` accepte un 5e paramètre optionnel `e03Texts: readonly Inv7TextEntry[] = []` afin d'éviter toute dépendance circulaire entre `catalog/` et `games/`.
- `localGamePersistence.ts` stocke séparément `cdi_local_game_active_v1` et `cdi_local_game_state_v1:<slug>` avec validation manuelle stricte (sans `zod`) et repli mémoire tolérant aux pannes. `KinitoView` réinitialise toujours `hasPeekedCurrentRoll` à `false` après restauration (`ST-5`).
- `useWakeLock.ts` encapsule un contrôleur testable (`createWakeLockController`) avec libération explicite du sentinel précédent et garde de génération sur `visibilitychange` / démontage.
- `LocalGameHost.tsx` émet `local_game_finish` dans tous les cas (`terminee` / `abandonnee`), n'archive via `onArchiveSession` (`profileAuth.recordGameSession` + `offline-queue.ts`) que si connecté et `status === 'terminee'`, ignore la réémission de `game_launch` lors d'une restauration `isRestored`, et lit les métadonnées réelles de fin/abandon depuis l'état persisté.
- `backup-discord-jeux.md` consulté uniquement en lecture seule locale, jamais modifié ni commité, zéro nom civil repris (`INV-7`).

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (quick)
- verdicts: 9 findings — high 1, medium 6, low 2, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` Changement de difficulté hors `phase === 'playing'` dans `chiffou-doigts.ts` / `ChiffouDoigtsView.tsx` (soft-lock `5×dnull` en `awaiting_penalty_roll` vers `souka`, crash `DiceFace` sur `d12` `7..12` vers `india` en `round_over`, dés obsolètes en `souka`) — verrouillé dans `setChiffouDifficulty` (`state.phase !== 'playing'`), boutons désactivés hors `playing` et garde de bornes dans `renderChiffouDice`.
  - `[medium]` `[patch]` `duels.ts` incrémentait `consecutiveNullRolls` hors `nico` avec report vers `nico`, et `setDuelsDifficulty` modifiait `barRoll`/`lastRoll` en plein duel sans mettre à jour `potSips` — incrément limité à `difficulty === 'nico'`, `setDuelsDifficulty` et boutons désactivés dès que `phase !== 'rolling' || potSips > 0`.
  - `[medium]` `[patch]` Restauration `sessionStorage` dans `LocalGameHost.tsx` / `AppShell.tsx` réémettait `game_launch`, réinitialisait `finishedRef` (risque de double `local_game_finish` `abandonnee`) et utilisait `initialDifficulty`/`game.minPlayers` obsolètes en sortie — prop `isRestored`, `readLocalGameFinishMeta` et `resolveExitAbandonSummary` ajoutés.
  - `[medium]` `[patch]` `isValidLocalGameStateShape` ne validait ni `difficulty`/`phase` autorisées par slug, ni `playerStats`, ni bornes de dés (crash possible `getWizzPenalty` / `DiceFace`) — validation stricte ajoutée dans `localGamePersistence.ts` + branche `default:` de repli dans `getWizzPenalty`.
  - `[low]` `[patch]` `useWakeLock.ts` écrasait `sentinel = null` avant libération sur `visibilitychange` sans garde de concurrence — libération explicite du sentinel précédent et compteur de génération ajoutés.
  - `[low]` `[patch]` Bandeau `triple_null_cul_sec` dans `DuelsView.tsx` omettait le perdant anonyme et les gorgées cumulées `potSips` ajoutées à ses stats — label du perdant et `(+N gorgée(s))` affichés.
  - `[medium]` `[patch]` Entrées `E03_TEXTS` inutilisées et dupliquées en dur dans `KinitoView`, `PrechoView`, `FinitoView` et `LocalGameCta` — câblées sur `getE03Text` pour faire d'`E03_TEXTS` la source unique auditée par `INV-7`.
  - `[medium]` `[patch]` `playWouzz` et la grille `Wouzz` de `WizzWazzWouzzView.tsx` autorisaient à cibler le joueur actif lui-même — auto-ciblage rejeté dans `playWouzz` et exclu de la grille UI.
  - `[medium]` `[patch]` Assertions `3.1` affaiblies ou retirées dans `localGames.test.ts` (`game_launch` fields, SSR `FinitoView`/`PrechoView`) — assertions restaurées et nouveaux tests ciblés ajoutés pour tous les correctifs.

### 2026-12-22 — Follow-up review pass (quick)
- verdicts: 7 findings — high 0, medium 4, low 3, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `localGamePersistence.ts` autorisait `awaiting_penalty_roll` sur `chifoudoigt-v2` et sur `chiffou-doigts` `souka` (soft-lock `5×dnull`) — `'awaiting_penalty_roll'` retiré de `ALLOWED_PHASES['chifoudoigt-v2']` et couple `chiffou-doigts` + `souka` + `awaiting_penalty_roll` rejeté dans `isValidLocalGameStateShape`.
  - `[medium]` `[patch]` `isValidLocalGameStateShape` laissait non validés des champs imbriqués déréférencés à la restauration (`finito.duelParticipants`/`loserIndex`/`pendingKinitoFromIndex`/`pendingKinitoScore`/`kinitoEvents`, `wizz-wazz-wouzz.lastPenaltyEvent`/`history`, `kinito.lastResolution.penalty`/`announcedScore`/`previousAnnouncement`/`twoDice.score`) — validateurs ajoutés (`isValidKinitoPenalty`, `isValidWizzPenalty`, `isValidKinitoScore` dans `isValidTwoDiceRecord`, tableaux et index).
  - `[medium]` `[patch]` `createWakeLockController.acquire` incrémentait `generation` après `await releaseSentinel(previous)` (fuite possible d'un sentinel lors de deux `acquire()` concurrents) — `const reqGen = ++generation` déplacé avant `await releaseSentinel(previous)` avec garde `if (stopped || reqGen !== generation) return;`.
  - `[low]` `[patch]` Bouton `Vider` dans `WizzWazzWouzzView.tsx` à `min-h-[44px]` dans la zone de contenu principale (exigence `DESIGN.md` / plan `>= 48px`) — passé à `min-h-[48px]`.
  - `[low]` `[patch]` `cdi_local_game_active_v1.difficulty` restait figé sur `initialDifficulty` après un changement de difficulté en cours de partie ou une restauration `isRestored` — `updateActiveLocalGameDifficulty` appelé depuis `usePersistedLocalGameState` (uniquement si l'enregistrement actif correspond au slug) et `LocalGameHost` lit `readLocalGameFinishMeta(slug)?.difficulty ?? initialDifficulty` lors d'une restauration.
  - `[low]` `[patch]` `usePersistedLocalGameState` basculait `isTestOverrideRef.current = false` au 1er effet, persistant `initialOverride` sous React 19 StrictMode — remplacé par comparaison `initialOverrideRef.current !== undefined && state === initialOverrideRef.current`.
  - `[medium]` `[patch]` Tests `localGames.test.ts` ne vérifiaient pas la branche `(+N gorgées)` de `triple_null_cul_sec` en phase `challenging` ni l'absence du score réel (`Paire de 6` / `Dé face 6` / `Annoncer 66`) sur `KinitoView` restauré (`ST-5`) — tests renforcés + cas de régression ajoutés pour tous les patchs ci-dessus.

## Design Notes

- **Pas d'import circulaire `INV-7` :** `inv7-audit.ts` accepte un 5e argument optionnel `readonly { readonly id: string; readonly field: string; readonly text: string }[] = []`, évitant que `catalog/` dépende de `games/` alors que `games/` importe `DifficultyLevel` depuis `catalog/types.ts`.
- **Persistance `sessionStorage` découplée (`localGamePersistence.ts`) :** deux clés (`cdi_local_game_active_v1` pour le descripteur `{ slug, difficulty, startedAtMs }` lu par `AppShell` et `cdi_local_game_state_v1:<slug>` pour l'état sérialisé de la vue). Validation manuelle légère (zéro `zod` dans le client). Sur *Kinito*, `hasPeekedCurrentRoll` repart toujours à `false` après restauration pour préserver `ST-5`.
- **Archivage `E02` :** `LocalGameHost` construit un `GameSessionInput` (`mode: 'jouable_local'`, `status: 'terminee'`, `clientSessionId` unique par partie remis à zéro sur « Rejouer ») et appelle `onArchiveSession` uniquement si `isAuthenticated && partial.status === 'terminee'`. `AppShell` passe `profileAuth.recordGameSession` qui réutilise directement `/api/profile/sessions` et `offline-queue.ts`.
- **Wizz Wazz Wouzz :** l'aide orale gère `isFirstTurn` (`Wazz`/`Wouzz` désactivés), le sens horaire/anti-horaire, la liste optionnelle des animaux déjà cités (détection doublon) et les pénalités exactes `souka`/`india`/`nico`.

## Verification

**Commands:**
- `pnpm build` -- expected: Build `@cdi/shared`, `@cdi/server`, `@cdi/web` réussi ; bundle client sans `zod`, `node:fs` ni CDN.
- `pnpm typecheck` -- expected: 0 erreur TypeScript sur les 3 paquets.
- `pnpm test` -- expected: Suite `Vitest` verte (dont `games.test.ts`, `inv7.test.ts`, `localGames.test.ts`).
- Live dev check Fastify sur `127.0.0.1` port éphémère -- expected: `GET /` `200`, assets JS servis contenant les 6 jeux locaux (7 slugs) sans `zod`/`node:fs`/CDN, arrêt propre.

## Auto Run Result

Status: built

### Summary
Implémentation complète de `ticket 3.2` : moteurs purs déterministes client-safe (`@cdi/shared/games`) pour *Jeu des duels*, *Chiffou-doigts*, *Chifoudoigt v2* et *Wizz Wazz Wouzz*, registre `E03_TEXTS` audité par `INV-7` (`inv7-audit.ts` / `inv7.test.ts`), persistance `sessionStorage` et `WakeLock` pour les 6 jeux locaux (7 slugs catalogue), émission `local_game_finish` (`OKR-2`) et archivage optionnel `E02` (`useProfileAuth.recordGameSession` + `offline-queue.ts`) uniquement si connecté et `status: 'terminee'`.

### Files Changed
- `packages/shared/src/games/types.ts` — Extension de `SupportedLocalGameSlug` aux 7 slugs catalogue.
- `packages/shared/src/games/dice.ts` — Ajout de `rollDieSides(sides, rng?)` partagé pour `d6`/`d12`.
- `packages/shared/src/games/duels.ts` — Moteur pur *Jeu des duels* (`souka`/`india`/`nico`, 3 jets nuls `nico`, exclusion joueur en train de boire, verrouillage difficulté en plein duel).
- `packages/shared/src/games/chiffou-doigts.ts` — Moteur pur *Chiffou-doigts* (`none`/`d6`/`d12`) et *Chifoudoigt v2* (`1d6`/`2d6`), règle « 2 doigts », verrouillage difficulté hors `playing`.
- `packages/shared/src/games/wizz-wazz-wouzz.ts` — Moteur pur d'aide orale hors-ligne (`Wazz`/`Wouzz` interdits au 1er tour, auto-ciblage `Wouzz` interdit, suivi animaux, pénalités exactes + repli `default`).
- `packages/shared/src/games/texts.ts` — Registre client-safe `E03_TEXTS` + `getE03Text`.
- `packages/shared/src/games/index.ts` — Export complet des nouveaux moteurs, `rollDieSides` et `E03_TEXTS`.
- `packages/shared/src/games/games.test.ts` — 21 tests `Vitest` couvrant les 6 jeux et cas limites.
- `packages/shared/src/catalog/inv7-audit.ts` — Extension `entityType: 'e03_text'` (5e argument optionnel, zéro import circulaire).
- `packages/shared/src/catalog/inv7.test.ts` — Audit `E03_TEXTS` sous `PUBLIC_RELEASE=true` + test négatif fictif (7/7).
- `apps/web/src/lib/telemetry.ts` — Export `LocalGameFinishEvent` et helper `recordLocalGameFinish`.
- `apps/web/src/features/local-games/localGameRegistry.ts` — Enregistrement des 7 slugs actifs.
- `apps/web/src/features/local-games/localGamePersistence.ts` — Persistance `sessionStorage` tolérante aux pannes, validation stricte sans `zod`, `readLocalGameFinishMeta`, `resolveExitAbandonSummary`, `usePersistedLocalGameState`.
- `apps/web/src/features/local-games/useWakeLock.ts` — `createWakeLockController` et `useWakeLock` avec libération du sentinel précédent et garde de génération.
- `apps/web/src/features/local-games/DuelsView.tsx` — UI *Jeu des duels* (`felt-tray`, verrouillage difficulté en duel, bandeau `triple_null_cul_sec` avec perdant et pot).
- `apps/web/src/features/local-games/ChiffouDoigtsView.tsx` — UI *Chiffou-doigts* / *Chifoudoigt v2* (`d6`/`d12`/`2d6` SVG, garde de bornes, verrouillage difficulté).
- `apps/web/src/features/local-games/WizzWazzWouzzView.tsx` — UI aide orale hors-ligne *Wizz Wazz Wouzz* (exclusion auto-ciblage `Wouzz`).
- `apps/web/src/features/local-games/{KinitoView,PrechoView,FinitoView,LocalGameCta}.tsx` — Persistance `sessionStorage` et réutilisation `getE03Text`.
- `apps/web/src/features/local-games/LocalGameHost.tsx` — 6 vues (7 slugs), `useWakeLock`, `isRestored`, `local_game_finish` et archivage optionnel `E02`.
- `apps/web/src/components/AppShell.tsx` — Restauration du jeu local actif au montage, `isRestored`, `isAuthenticated` et `onArchiveSession={profileAuth.recordGameSession}`.
- `apps/web/src/features/local-games/localGames.test.ts` — 19 tests `Vitest` (registre, SSR, `ST-5`, `sessionStorage`, `WakeLock`, `local_game_finish`, archivage `E02` invité vs connecté vs `abandonnee`).

### Review Findings Breakdown
- Passe initiale (`quick`) — Patched: 9 (`high`: 1, `medium`: 6, `low`: 2), Deferred: 0, Rejected: 0.
- Passe de suivi (`quick`, `followup_pass: true`) — Patched: 7 (`high`: 0, `medium`: 4, `low`: 3), Deferred: 0, Rejected: 0.

### Follow-up Review Recommendation
- `followup_review_recommended: false` — Aucun finding `high` patché sur cette passe de suivi (`high`: 0, `medium`: 4, `low`: 3) ; convergence atteinte.

### Verification
- `pnpm build` : OK (`@cdi/shared`, `@cdi/server`, `@cdi/web`, `index-CrKvTZ1t.js` `470.85 kB`, PWA precache 25 entries, `853.45 KiB`).
- `pnpm typecheck` : OK (0 erreur sur les 3 paquets).
- `pnpm test` : OK — `@cdi/shared` 58/58 (7 fichiers), `@cdi/server` 25/25 (3 fichiers), `@cdi/web` 62/62 (10 fichiers), total **145/145**.
- Audit bundle (`index-CrKvTZ1t.js`) : `BUNDLE_CLEAN` (zéro `zod`, `node:fs`, `fonts.googleapis.com`, `fonts.gstatic.com`).

### Residual Risks
- Vérification E2E interactive sur mobile réel (`WakeLock`, rechargement d'onglet en cours de manche, appel `/api/profile/sessions` avec `cdi-db` réel) et audit `INV-7` avec la liste noire locale privée hors Git restent à exécuter avant ouverture publique.
