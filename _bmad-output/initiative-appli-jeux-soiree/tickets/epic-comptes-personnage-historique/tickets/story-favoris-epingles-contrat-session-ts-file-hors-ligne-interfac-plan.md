---
title: 'Favoris épinglés, contrat session.ts, file hors-ligne, interface auth-profiles et script pg_dump'
type: feature
ticket: '2'
created: '2026-12-22'
status: built
baseline_revision: 'f758213affd284c006439ebe11f457e0eeb0ac2f52da894dd36556a6d06e75ea'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran:
  - quick
review_loop_iteration: 0
followup_review_recommended: true
context:
  - '_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md'
  - '_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md'
  - '_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md'
  - '_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md'
warnings: []
deferred:
  - summary: >-
      Les requêtes Drizzle de profileService.ts (favoris et game_sessions) ne sont pas exercées par un test d'intégration Vitest automatisé contre PostgreSQL.
    evidence: |-
      auth-profiles.test.ts remplace profileService par des mocks en mémoire car cdi-db n'expose aucun port hôte (politique AGENTS.md). Un test SQL transactionnel (BEGIN/ROLLBACK) a validé en direct sur cdi-db les index uniques favorites_user_game_uidx et game_sessions_user_client_id_uidx (ON CONFLICT DO NOTHING → 1 ligne chacune). Une passe de test d'intégration dédiée via conteneur éphémère sur cdi_internal couvrirait également mapModeToDb/mapDbToMode bout en bout.
    location: >-
      apps/server/src/modules/auth-profiles/auth-profiles.test.ts:13-41
    severity: medium (unverified)
---

<intent-contract>

## Intent

**Traces:** `E02-REQ-07`, `E02-REQ-08`, `E02-REQ-09`, `E02-REQ-10`, `E02-REQ-12`, `INV-1`, `INV-2`, `INV-7`, `OKR-4`

**Problem:** Après `2.1` (`cdi-db`, Google OAuth et profil de base), les joueurs connectés ne peuvent ni épingler leurs jeux favoris sans doublon dans le catalogue, ni archiver et consulter l'historique de leurs parties via un contrat unique `session.ts`, ni synchroniser leurs actions hors-ligne au retour réseau ; le module `rooms` (`E04`) manque d'interface interne typée `auth-profiles`, et le dépôt ne fournit pas encore le script/timer `pg_dump` quotidien (`14` jours).

**Approach:** Étendre `packages/shared` avec le contrat `session.ts` (et `session-client` sans Zod) et la validation catalogue des favoris, ajouter les endpoints `/api/profile/favorites` et `/api/profile/sessions` (tous protégés par `controller.ensureReady()` → `503 DB_UNAVAILABLE`) et l'interface interne `auth-profiles/service.ts` sans fuite SQL, livrer la file de synchronisation hors-ligne FIFO (`apps/web/src/lib/offline-queue.ts`), l'épinglage sans doublon et l'historique UI dans `CatalogDrawer`/`GameDetailView`/`ProfileDrawer`, et fournir `scripts/backup-cdi-db.sh` avec les unités `deploy/systemd/cdi-db-backup.{service,timer}` sans les activer sur l'hôte.

## Boundaries & Constraints

**Always:**
- `INV-1` (Gratuité totale) et `INV-2` (Accès invité sans friction) : les invités continuent de parcourir le catalogue, lire les fiches et jouer sans compte ; les étoiles favoris et l'historique n'apparaissent que pour un joueur connecté.
- `INV-7` (Anonymisation) : aucune donnée personnelle ni nom civil dans les schémas `session.ts`, la file hors-ligne ou les favoris ; les sessions archivées contiennent uniquement des métadonnées anonymisées (`gameSlug`, `mode`, `difficulty`, `outcome`, `duration_s`, `playerCount`, `playedAt`).
- Continuité `2.1` : toute nouvelle sous-route `/api/profile/*` appelle `controller.ensureReady()` et retourne `503 DB_UNAVAILABLE` quand `cdi-db` est indisponible.
- Client-safe strict : zéro `zod`, zéro `node:fs`, zéro dépendance CDN externe, zéro emoji système dans `apps/web` (icône étoile SVG `24×24`, `strokeWidth="2.4"`).
- Isolation modulaire : `apps/web` et le futur module `rooms` (`E04`) n'accèdent jamais directement aux tables SQL de `auth-profiles` ; toute sauvegarde `pg_dump` cible un répertoire hors volume Docker.

**Never:**
- Ne jamais installer ni activer d'unité dans `/etc/systemd/system/` (étape `hitl` différée à la checklist finale).
- Ne jamais modifier `.env` ni l'afficher (`docker compose config --quiet` uniquement), ne jamais ajouter `ports:` hôte, ne jamais pousser sur `main` ni sur `origin`.
- Ne jamais insérer en base de session dont `status === 'abandonnee'`.
- Ne jamais implémenter ici les moteurs locaux `E03` ni le serveur temps réel *Le 99* `E04`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- | --- |
| E02-REQ-07 | Favori ajouté + recherche/filtre | Connecté : `PUT /api/profile/favorites/le-99` (répété) puis filtre `Sur tel` ou terme `99` | Insertion idempotente `{ favorites: ['le-99'] }` ; jeu épinglé en tête de liste sans doublon ; persisté après rechargement | Slug inconnu → `400 INVALID_FAVORITE` ; invité → `401` ; DB arrêtée → `503 DB_UNAVAILABLE` |
| E02-REQ-08 | Enregistrement session `terminee` vs `abandonnee` | `POST /api/profile/sessions` avec `status: 'terminee'` (2 fois même `clientSessionId`) puis `status: 'abandonnee'` | `terminee` archivée une seule fois (idempotent) et retournée par `GET /api/profile/sessions` ; `abandonnee` ignorée (`{ archived: false, reason: 'SESSION_IGNORED' }`, 0 ligne DB) | Payload invalide/slug inconnu → `400 INVALID_SESSION` ; invité → `401` ; DB arrêtée → `503 DB_UNAVAILABLE` |
| E02-REQ-09 | File hors-ligne + rejeu `online` | Connecté hors-ligne : toggle favori + fin de partie `terminee` (et `abandonnee` ignorée), puis reconnexion réseau | Mutations persistées en FIFO bornée dans `cdi_sync_queue_v1`, mention discrète visible, puis rejouées et vidées automatiquement au retour réseau | Réseau coupé/`503` : conserve la file ; `401` : arrête le flush ; `400` permanent : retire l'entrée invalide ; déconnexion purge `cdi_sync_queue_v1` |
| E02-REQ-10 | Interface interne `auth-profiles` | Appels `getConnectedProfile(userId)` et `archiveFinishedSession(userId, input)` via `service.ts` | Projection profil typée sans e-mail ni type Drizzle/SQL ; `abandonnee` ignorée sans écriture DB ; `terminee` archivée idempotente | Utilisateur absent → `null` |
| E02-REQ-12 | Exécution script `pg_dump` | `BACKUP_DIR=/tmp/cdi-backup-test scripts/backup-cdi-db.sh` avec archive synthétique `15` jours | Archive `cdi-db-*.sql.gz` non vide créée, `gzip -t` OK, archive de `15` jours supprimée (`RETENTION_DAYS=14`) | Nettoyage fichier temporaire sur erreur (`trap EXIT`) |

</intent-contract>

## Code Map

- `packages/shared/src/contracts/session-client.ts` (nouveau) -- Constantes, types client-safe (`GameSessionStatus`, `RecordableSessionStatus`, `GameSessionMode`, `GameSessionInput`, `ArchivedGameSession`, `SessionRecordResponse`, `SessionHistoryResponse`) et helpers `mapModeToDb`/`mapDbToMode` (zéro `zod`).
- `packages/shared/src/contracts/session.ts` (nouveau) -- Schémas Zod (`gameSessionInputSchema`, `archivedGameSessionSchema`, `sessionRecordResponseSchema`, `sessionHistoryResponseSchema`) validant `gameSlug` contre `CATALOG_GAMES`.
- `packages/shared/src/contracts/profile.ts` -- Ajouter `favoriteGameSlugSchema` (validé contre `CATALOG_GAMES`) et `favoritesResponseSchema`.
- `packages/shared/package.json` & `packages/shared/src/index.ts` -- Ajouter exports `./session` et `./session-client` et réexporter les nouveaux symboles.
- `packages/shared/src/contracts/session.test.ts` (nouveau) -- Tests unitaires Zod/client-safe pour `session.ts` et `favoriteGameSlugSchema`.
- `apps/server/src/modules/auth-profiles/profileService.ts` -- Étendre `ProfileService` avec `listFavorites`, `addFavorite`, `removeFavorite`, `listFinishedSessions`, `archiveFinishedSession` (utilisant `favorites` et `gameSessions` existants, idempotence sur contraintes uniques).
- `apps/server/src/modules/auth-profiles/service.ts` (nouveau) -- Interface interne typée `AuthProfilesInternalService` (`getConnectedProfile`, `archiveFinishedSession`, `listFavorites`, `setFavorite`, `listFinishedSessions`) sans exposition SQL ni Drizzle.
- `apps/server/src/modules/auth-profiles/routes.ts` -- Ajouter `GET /api/profile/favorites`, `PUT /api/profile/favorites/:gameSlug`, `DELETE /api/profile/favorites/:gameSlug`, `GET /api/profile/sessions`, `POST /api/profile/sessions` (rate-limit, `ensureReady()`, `401`, Zod).
- `apps/server/src/modules/auth-profiles/index.ts` -- Exposer `internalService` sur `AuthProfilesRuntime` et réexporter `service.ts`.
- `apps/server/src/modules/auth-profiles/auth-profiles.test.ts` -- Tests API/unitaires des nouvelles routes (`ensureReady()` `503`, `401`, favoris idempotents, `terminee` vs `abandonnee`) et de `service.ts`.
- `apps/web/src/components/Icons.tsx` -- Ajouter `StarIcon` SVG `24×24` (`strokeWidth={2.4}`, support `filled`).
- `apps/web/src/lib/offline-queue.ts` (nouveau) -- File FIFO bornée (`cdi_sync_queue_v1`) via `safeStorage` pour mutations favoris et sessions `terminee` + `flushOfflineQueue` idempotent.
- `apps/web/src/lib/offline-queue.test.ts` (nouveau) -- Tests unitaires FIFO, déduplication, ignore `abandonnee`, rejeu `online`, arrêt sur `503`/`401`, purge déconnexion.
- `apps/web/src/features/profile/profileCache.ts` -- Ajouter `readCachedFavorites`, `writeCachedFavorites` (réutilisant `FAVORITES_CACHE_KEY` déjà purgé par `purgeAccountLocalCache`).
- `apps/web/src/features/profile/useProfileAuth.ts` -- Charger/synchroniser favoris, sessions archivées, `toggleFavorite`, `recordGameSession` et `syncOfflineQueue` (rejeu automatique à la reconnexion).
- `apps/web/src/features/catalog/catalogViewState.ts` & `apps/web/src/features/catalog/catalogViewState.test.ts` -- Ajouter `pinFavoriteGames(items, favoriteSlugs)` (épinglage en tête sans doublon) + tests.
- `apps/web/src/features/catalog/CatalogDrawer.tsx` & `apps/web/src/features/catalog/GameDetailView.tsx` -- Afficher bouton étoile SVG (connecté uniquement) sans imbrication `<button>` dans `<button>`, épingler favoris en tête sans doublon et afficher mention discrète de file hors-ligne.
- `apps/web/src/features/profile/ProfileDrawer.tsx` & `apps/web/src/components/AppShell.tsx` -- Afficher l'historique des parties terminées (et éventuel badge de synchronisation en attente) dans `ProfileDrawer`, brancher favoris et rejeu `online` dans `AppShell`.
- `scripts/backup-cdi-db.sh`, `deploy/systemd/cdi-db-backup.service`, `deploy/systemd/cdi-db-backup.timer` (nouveaux) -- Sauvegarde `pg_dump` compressée `gzip` hors volume Docker + rétention configurable `14` jours + modèles `systemd` (non installés sur l'hôte).

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/contracts/session-client.ts`, `session.ts`, `profile.ts`, `package.json`, `src/index.ts`, `session.test.ts` -- Créer les contrats `session-client` (sans Zod), `session` (Zod + validation `CATALOG_GAMES`) et `favoriteGameSlugSchema` + tests -- Contrat unique partagé client/serveur.
- [x] `apps/server/src/modules/auth-profiles/profileService.ts`, `service.ts`, `routes.ts`, `index.ts` -- Implémenter persistance favoris/historique idempotente, interface interne typée `AuthProfilesInternalService` et routes `/api/profile/favorites*` et `/api/profile/sessions` avec `ensureReady()` -- Couvre `E02-REQ-07`, `E02-REQ-08`, `E02-REQ-10`.
- [x] `apps/server/src/modules/auth-profiles/auth-profiles.test.ts` -- Étendre les tests serveur (favoris, `terminee` vs `abandonnee`, `ensureReady()` `503`, `service.ts`) -- Vérification complète API et interface interne.
- [x] `apps/web/src/lib/offline-queue.ts` & `offline-queue.test.ts` -- Créer la file FIFO hors-ligne bornée sur `cdi_sync_queue_v1` avec rejeu idempotent + tests -- Couvre `E02-REQ-09`.
- [x] `apps/web/src/components/Icons.tsx`, `apps/web/src/features/profile/profileCache.ts`, `apps/web/src/features/catalog/catalogViewState.ts` (+ test) -- Ajouter `StarIcon` `2.4px`, cache favoris et `pinFavoriteGames` sans doublon -- Briques UI réutilisables.
- [x] `apps/web/src/features/profile/useProfileAuth.ts`, `ProfileDrawer.tsx`, `apps/web/src/features/catalog/CatalogDrawer.tsx`, `GameDetailView.tsx`, `apps/web/src/components/AppShell.tsx` -- Brancher favoris épinglés, historique connecté, mention discrète hors-ligne et rejeu automatique `online` -- Intégration bout en bout.
- [x] `scripts/backup-cdi-db.sh`, `deploy/systemd/cdi-db-backup.service`, `deploy/systemd/cdi-db-backup.timer` -- Écrire script exécutable `pg_dump` compressé + rétention `14` j et unités `systemd` non activées -- Couvre `E02-REQ-12`.

**Acceptance Criteria:**
- E02-REQ-07: WHEN un joueur connecté active l'étoile d'un jeu dans le catalogue ou sa fiche, the system shall synchroniser le favori en base et l'épingler en tête de la liste filtrée sans doublon après rechargement.
- E02-REQ-08: WHEN une session `terminee` et une session `abandonnee` sont envoyées via le contrat `session.ts`, the system shall archiver uniquement la session `terminee` dans l'historique joueur et ignorer `abandonnee` sans insertion en base.
- E02-REQ-09: WHEN un joueur connecté modifie un favori ou termine une partie hors-ligne puis revient en ligne, the system shall mettre l'action en file locale bornée avec mention discrète et la rejouer automatiquement pour vider la file.
- E02-REQ-10: WHEN un autre module serveur appelle l'interface interne `auth-profiles/service.ts`, the system shall retourner un profil connecté typé et archiver les seules parties `terminee` sans exposer les tables SQL.
- E02-REQ-12: WHEN `scripts/backup-cdi-db.sh` s'exécute contre `cdi-db`, the system shall produire une archive `cdi-db-*.sql.gz` non vide valide (`gzip -t`) hors volume Docker et supprimer les archives plus anciennes que `RETENTION_DAYS` (`14` jours).

## Implementation Notes

- Les 30 jeux de `CATALOG_GAMES` vérifient `id === slug`. Aucune migration SQL supplémentaire n'a été nécessaire : `favorites` et `game_sessions` (avec leurs index uniques) existaient déjà dans `apps/server/drizzle/0000_init_auth_profiles.sql`.
- Séparation `@cdi/shared/session-client` (zéro `zod`, `node:fs`) et `@cdi/shared/session` (schémas Zod validés contre `CATALOG_GAMES`), avec `exactOptionalPropertyTypes: true` respecté sur `duration_s` / `playerCount`.
- Correctif TS7 dans `apps/web/src/lib/offline-queue.ts` (`item.kind !== 'session_finish'`) pour le narrowing de l'union discriminée.
- Toutes les nouvelles sous-routes `/api/profile/*` appellent `controller.ensureReady()` (`503 DB_UNAVAILABLE` si `cdi-db` est arrêté).
- Test `hitl` hôte différé : `deploy/systemd/cdi-db-backup.{service,timer}` sont versionnés mais **non installés/activés** dans `/etc/systemd/system/`.

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (Step 4 Quick)
- verdicts: 11 findings — high 1, medium 5, low 5, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `apps/web/src/components/AppShell.tsx:83-102` & `useProfileAuth.ts:160-164` (`E02-REQ-09`) closure `isOnline` obsolète dans `handleReconnect` — corrigé en ajoutant `forceOnline?: boolean` à `syncOfflineQueue` et en appelant `syncQueueRef.current?.(true)` depuis `handleReconnect`.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:402-409,435-438` (`E02-REQ-07`) closure `favorites` obsolète sur bascules rapides et rollback — corrigé via `favoritesRef` synchronisée et rollback limité au seul `gameSlug` concerné.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:165-170` (`E02-REQ-07`, `E02-REQ-09`) `onFavoriteSynced` écrasait des mutations favoris plus récentes en file — corrigé en vérifiant `pendingFavOps.length === 0` dans `onFavoriteSynced` et après `toggleFavorite`.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:368-375` `saveProfile` sur `401` ne purgeait pas `favorites`/`sessions`/`pendingSyncCount` en mémoire — corrigé en appelant `clearAccountState()`.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:189-217` `loadAccountCollections` ignorait `unauthenticated`/`db_unavailable` du flush et les `401`/`503` des `GET` — corrigé en retournant le statut de `syncOfflineQueue` (arrêt anticipé sur `401`/`503`) et en traitant `401`/`503` sur `favRes` et `sessionsRes`.
  - `[low]` `[patch]` `apps/web/src/components/AppShell.tsx:545-547,567-569` erreurs de `toggleFavorite` ignorées silencieusement — corrigé en exposant `favoriteError` dans `AppShell` et en l'affichant dans `CatalogDrawer` et `GameDetailView`.
  - `[low]` `[patch]` `apps/web/src/features/catalog/GameDetailView.tsx:27-120` mention discrète de file hors-ligne absente de `GameDetailView` — corrigé en passant `pendingSyncCount` et en rendant le bandeau discret comme dans `CatalogDrawer`.
  - `[low]` `[patch]` `apps/server/src/modules/auth-profiles/profileService.ts:185-190` (`E02-REQ-10`) `listFinishedSessions` ne protégeait pas `limit` contre `NaN` — corrigé via `Number.isFinite(limit)` avec repli `SESSION_HISTORY_LIMIT`.
  - `[low]` `[patch]` `apps/web/src/lib/offline-queue.ts:235-238` statut `'offline'` trompeur lors d'un flush concurrent — corrigé en ajoutant le statut `'busy'` à `FlushOfflineQueueResult`.
  - `[low]` `[patch]` `scripts/backup-cdi-db.sh:14-19` (`E02-REQ-12`) garde anti-volume Docker contournable sans slash final ou via `..`/symlink — corrigé avec `readlink -m -- "$BACKUP_DIR"` et motifs exacts + sous-chemins ; re-testé en CLI.
  - `[medium]` `[defer]` `apps/server/src/modules/auth-profiles/auth-profiles.test.ts:13-41` (`E02-REQ-07`, `E02-REQ-08`) méthodes Drizzle de `profileService.ts` non exercées par un test Vitest PG — différé (conception `2.1` : `cdi-db` sans port hôte) ; les index uniques et `ON CONFLICT DO NOTHING` ont été vérifiés en direct dans une transaction `BEGIN/ROLLBACK` sur `cdi-db` (`fav_count=1`, `sess_count=1`).

### 2026-12-22 — Follow-up review pass (Step 4 Quick)
- verdicts: 13 findings — high 1, medium 6, low 6, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:175-185` & `apps/web/src/lib/offline-queue.ts:309-340` (`E02-REQ-07`, `E02-REQ-09`) `onFavoriteSynced` toujours ignoré (`pendingFavOps.length >= 1` car `removeProcessedIds` n'était appelé qu'après la boucle) — corrigé dans `flushOfflineQueue` en retirant immédiatement chaque entrée traitée (`removeProcessedIds(new Set([item.id]), storage)`) avant les callbacks.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:207-249` (`E02-REQ-07`, `E02-REQ-09`) course entre `handleReconnect` et `loadAccountCollections` lorsque `syncStatus === 'busy'` — corrigé via `activeSyncPromiseRef` (les appels concurrents attendent le flush en vol) et garde explicite sur `syncStatus === 'busy'`.
  - `[high]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:156-163,175-193,228-248,456-501,528-567` (`E02-REQ-07`, `E02-REQ-09`, purge téléphone partagé `EXPERIENCE.md`) aucune garde de génération de compte après les `await`, permettant à une requête/flush en vol de réécrire `favorites`, `sessions`, `profile`, `cdi_favorites_cache_v1` ou `cdi_sync_queue_v1` après déconnexion/`401` — corrigé via `accountGenRef` incrémenté dans `clearAccountState()`, `shouldContinue` dans `flushOfflineQueue`, et vérification de génération après chaque `await` et dans les callbacks (`refresh`, `loadAccountCollections`, `syncOfflineQueue`, `saveProfile`, `toggleFavorite`, `recordGameSession`).
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:468-496` (`E02-REQ-07`) absence de version par `gameSlug` et d'index de rollback dans `toggleFavorite` — corrigé via `favVersionBySlugRef`, `activeFavTogglesRef` (réinitialisés dans `clearAccountState()`) et restauration à `prevIndex` lors du rollback d'un retrait en échec.
  - `[medium]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:195-202` (`E02-REQ-09`) `syncOfflineQueue` ne remettait jamais `dbUnavailable` à `false` après un flush réussi — corrigé via `else if (result.status === 'ok' && result.processed > 0) setDbUnavailable(false)`.
  - `[low]` `[patch]` `apps/web/src/features/profile/useProfileAuth.ts:401,423` omission de `clearAccountState` dans les dépendances de `saveProfile` — corrigé en ajoutant `clearAccountState`.
  - `[low]` `[patch]` `apps/web/src/components/AppShell.tsx:553-558,579-584` (`E02-REQ-07`) `setFavoriteError(result.message)` appelé sans vérifier si le tiroir/jeu était encore actif — corrigé via `favoriteErrorGenRef` incrémenté dans `closeDrawer()`, `handleSelectGame`, `onBack` et chaque `onToggleFavorite`.
  - `[medium]` `[patch]` `apps/web/src/lib/offline-queue.ts:71-72` vs `packages/shared/src/contracts/session.ts:90` (`E02-REQ-08`, `E02-REQ-09`) `isValidSessionPayload` acceptait des dates sans fuseau horaire — corrigé via `isIsoDateTimeWithOffset` (`ISO_DATETIME_OFFSET_RE` + `Date.parse`).
  - `[low]` `[patch]` `apps/web/src/lib/offline-queue.ts:144-168` (`E02-REQ-09`) `enqueueFavoriteMutation` écrivait un slug invalide avant de le purger via `readOfflineQueue` — corrigé par retour anticipé si `!isValidSlug(gameSlug)`.
  - `[low]` `[patch]` `packages/shared/src/contracts/session.ts:76-99` (`E02-REQ-08`) `gameSessionInputSchema` acceptait `{ status: 'terminee', outcome: 'abandonnee' }` — corrigé par `.refine(...)` rejetant cette incohérence (et garde équivalente dans `isValidSessionPayload`), sans restreindre `outcome` à un enum non spécifié qui bloquerait `E03`/`E04`.
  - `[medium]` `[patch]` `apps/web/src/lib/offline-queue.ts:297-307` (`E02-REQ-09`) statuts HTTP permanents `404`/`405`/`410`/`422` bloqués en tête FIFO comme `'offline'` — corrigé via `PERMANENT_INVALID_STATUSES = new Set([400, 404, 405, 410, 422])` (retrait immédiat et `droppedInvalid += 1`).
  - `[low]` `[patch]` `apps/web/src/lib/offline-queue.ts:324-331` cast `payload.session as ArchivedGameSession` sans vérification des champs requis — corrigé via `isArchivedSessionPayload`.
  - `[low]` `[reject]` `scripts/backup-cdi-db.sh:34-54` (`E02-REQ-12`) granularité 1 s du timestamp et sémantique `-mtime +14` (suppression ≥ 15 j révolus) — rejeté : risque de collision dans la même seconde UTC négligeable pour un timer quotidien `systemd`, et `-mtime +14` correspond exactement au scénario de test validé du plan (`15` jours).

## Design Notes

- **Pas de migration SQL supplémentaire :** `apps/server/src/modules/auth-profiles/schema.ts` contient déjà `favorites` (index unique `(user_id, game_slug)`) et `game_sessions` (index unique `(user_id, client_session_id)`). Le contrat `session.ts` expose `mode: 'jouable_local' | 'jouable_multi'` mappé vers `'local' | 'multi'` en base par `mapModeToDb`/`mapDbToMode`.
- **Idempotence favoris & sessions :** `PUT`/`DELETE` sur `/api/profile/favorites/:gameSlug` et `POST /api/profile/sessions` (clé `clientSessionId`) sont sûrs à rejouer depuis la file hors-ligne sans créer de doublon.
- **UI sans imbrication `<button>` :** chaque carte de `CatalogDrawer.tsx` sépare le bouton d'ouverture de fiche et le bouton étoile favori dans un conteneur `<li>` flex.
- **Clés de cache existantes :** `FAVORITES_CACHE_KEY` (`cdi_favorites_cache_v1`) et `SYNC_QUEUE_CACHE_KEY` (`cdi_sync_queue_v1`) sont déjà purgées par `purgeAccountLocalCache()`.

## Verification

**Commands:**
- `pnpm build` -- expected: code 0, zéro `zod`, `node:fs` ni URL CDN dans `apps/web/dist`.
- `pnpm test` -- expected: 100 % des tests `Vitest` verts (`shared`, `server`, `web`).
- `BACKUP_DIR=/tmp/cdi-backup-test scripts/backup-cdi-db.sh` (avec archive synthétique datée de `15` jours) -- expected: archive `.sql.gz` non vide et valide (`gzip -t`), archive de `15` jours supprimée, puis nettoyage `/tmp/cdi-backup-test`.
- `docker compose config --quiet` -- expected: code 0.

## Auto Run Result

Status: built

- **Summary:** Livraison complète du ticket `2.2` : favoris épinglés sans doublon dans le catalogue et la fiche jeu (connecté uniquement, `StarIcon` SVG `24×24` `2.4px`), contrat unique `session.ts` + `session-client.ts` (archivage exclusif de `terminee`, `abandonnee` ignorée), file de synchronisation hors-ligne FIFO bornée (`cdi_sync_queue_v1`) avec rejeu automatique à la reconnexion, interface interne typée `auth-profiles/service.ts` sans fuite SQL/Drizzle, et script/modèles timer `pg_dump` quotidien compressé (`14` jours, non activés sur l'hôte).
- **Files changed:**
  - `packages/shared/src/contracts/session-client.ts`, `session.ts`, `profile.ts`, `session.test.ts`, `packages/shared/package.json`, `packages/shared/src/index.ts` — contrats `session`/`session-client`, validation catalogue des favoris et tests.
  - `apps/server/src/modules/auth-profiles/{profileService,service,routes,index,auth-profiles.test}.ts` — favoris/sessions idempotents, interface interne typée `AuthProfilesInternalService`, routes `/api/profile/favorites*` et `/api/profile/sessions` protégées par `ensureReady()` (`503 DB_UNAVAILABLE`), tests API et service.
  - `apps/web/src/lib/offline-queue.ts`, `offline-queue.test.ts` — file FIFO bornée (`cdi_sync_queue_v1`), déduplication, statut `'busy'`, rejeu idempotent et tests.
  - `apps/web/src/components/{Icons,AppShell}.tsx`, `apps/web/src/features/profile/{profileCache,useProfileAuth,ProfileDrawer,profile.test}.ts*`, `apps/web/src/features/catalog/{catalogViewState,catalogViewState.test,CatalogDrawer,GameDetailView}.ts*` — `StarIcon`/`HistoryIcon`, cache favoris, `pinFavoriteGames` sans doublon, historique connecté, mentions file hors-ligne, gestion d'erreurs favoris et rejeu `online`.
  - `scripts/backup-cdi-db.sh`, `deploy/systemd/cdi-db-backup.{service,timer}` — sauvegarde quotidienne `pg_dump` compressée `gzip` hors volume Docker + rétention `14` jours + modèles `systemd` non activés.
- **Review findings breakdown:**
  - Passe initiale (`quick`): 11 findings (`1 high`, `5 medium`, `5 low`, `0 false`, `0 maybe-false`) — **10 patchs appliqués** (`1 high`, `4 medium`, `5 low`), **1 différé** (`medium (unverified)` — test d'intégration Vitest Drizzle contre PostgreSQL sans port hôte, compensé par un smoke test SQL `BEGIN/ROLLBACK` sur `cdi-db`), `0` rejeté.
  - Passe de suivi (`followup_pass: true`, `quick`): 13 findings (`1 high`, `6 medium`, `6 low`, `0 false`, `0 maybe-false`) — **12 patchs appliqués** (`1 high`, `6 medium`, `5 low`), **0 différé**, **1 rejeté** (`low` — `scripts/backup-cdi-db.sh` collision timestamp 1 s / `-mtime +14` conforme au test 15 j).
- **Follow-up review recommendation:** `true` (`1 high` patché sur cette passe de suivi — risque non vérifié restant : la nouvelle machine à états de concurrence/génération de compte dans `useProfileAuth.ts` et `offline-queue.ts` — déconnexion/`401` en plein flush ou bascules favoris simultanées — ainsi que le flux complet authentifié sur `cdi-app` redéployé derrière Caddy/TLS n'ont pas été vérifiés en navigateur réel multi-onglets).
- **Verification performed:**
  - `pnpm build` : code 0 (`@cdi/shared`, `@cdi/server`, `@cdi/web` + PWA `generateSW`).
  - `pnpm test` : `104/104` tests verts (`@cdi/shared` `6 files / 36 tests`, `@cdi/server` `3 files / 25 tests`, `@cdi/web` `9 files / 43 tests`).
  - Audit bundle client (`apps/web/dist`) : `BUNDLE_AUDIT_OK` (zéro `ZodError`, `zod/v`, `node:fs` ni URL Google Fonts).
  - `docker compose config --quiet` : `COMPOSE_OK`.
  - Test live `scripts/backup-cdi-db.sh` : rejet de `/var/lib/docker` et `/tmp/../var/lib/postgresql/test`, création archive `cdi-db-*.sql.gz` non vide (`1904` octets), `gzip -t` OK, table `public.game_sessions` présente, suppression de l'archive synthétique de `15` jours et conservation de celle de `2` jours (`BACKUP_ALL_OK`), `/tmp/cdi-backup-test` nettoyé.
  - Smoke test SQL `cdi-db` (`BEGIN` ... `ROLLBACK`) : `ON CONFLICT (user_id, game_slug) DO NOTHING` et `ON CONFLICT (user_id, client_session_id) DO NOTHING` validés (`fav_count = 1`, `sess_count = 1`, 0 ligne résiduelle).
- **Checklist finale hôte (`hitl` différée — non exécutée dans cette session) :**
  - Copier/lier `deploy/systemd/cdi-db-backup.service` et `deploy/systemd/cdi-db-backup.timer` dans `/etc/systemd/system/`, exécuter `systemctl daemon-reload && systemctl enable --now cdi-db-backup.timer`, puis vérifier `systemctl list-timers cdi-db-backup.timer` et une sauvegarde réelle dans `/home/boule/backups/cdi/`.
- **Residual risks:**
  - `cdi-app` en production/dev n'a pas été reconstruit ni redémarré ici ; redéployer hors partie (`docker compose up -d --build`) avant de valider le parcours connecté favoris/historique en conditions réelles.
  - Activation du timer `systemd` `cdi-db-backup.timer` sur l'hôte Netcup à effectuer en checklist finale (`hitl`).
  - Rendu visuel mobile (`375px–430px`) des boutons étoiles et de la section Historique dans `ProfileDrawer` à contrôler sur appareil réel.
