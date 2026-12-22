---
title: 'Base cdi-db, Google OAuth Better Auth, profil, avatars et RGPD'
type: feature
ticket: '1'
created: '2026-12-22'
status: built
baseline_revision: 'd6d237d01198dfe4343a9fe1fcae4d44effad92c3af805cdaa7fc86da7193685'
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
warnings:
  - oversized
deferred: []
---

<intent-contract>

## Intent

**Traces:** `E02-REQ-01`, `E02-REQ-02`, `E02-REQ-03`, `E02-REQ-04`, `E02-REQ-05`, `E02-REQ-06`, `E02-REQ-11`, `INV-1`, `INV-2`, `INV-7`, `OKR-4`

**Problem:** La Taverne (`E01`) ne dispose ni de base PostgreSQL persistante dédiée (`cdi-db`), ni d'authentification optionnelle Google OAuth (`Better Auth`), ni de tiroir Profil fonctionnel (avatars statiques, édition de pseudo, déconnexion/purge cache, suppression de compte, mentions RGPD), ni d'émission des événements de télémétrie `OKR-4`.

**Approach:** Ajouter `cdi-db` (`postgres:18-alpine`) confiné sur `cdi_internal` (`internal: true`) dans `docker-compose.yml` avec schéma et migrations Drizzle (`better-auth` + `profiles`, `favorites`, `game_sessions`) exécutées avant le bind HTTP (avec dégradation propre si DB indisponible), brancher Google OAuth + Invité uniquement via `Better Auth` sur Fastify avec rate-limit et validation Zod partagée, étendre l'audit `INV-7` aux avatars, et livrer le tiroir Profil React/Tailwind (`apps/web/src/features/profile/`) avec RGPD et télémétrie `auth_state` / `auth_drawer_dismissed`.

## Boundaries & Constraints

**Always:**
- `INV-1` (Gratuité totale) : zéro mur payant ou blocage de contenu.
- `INV-2` (Accès invité sans friction) : tous les jeux locaux, catalogue, Bar et routes `/room/:code` restent accessibles sans compte ; « Continuer en Invité » est toujours visible dans le tiroir Profil ; le bouton Profil HUD reste masqué en partie plein écran (`isGameActive`).
- `INV-7` (Anonymisation avant ouverture publique) : chaque avatar statique porte `publicSafe: boolean` et est audité par `inv7-audit.ts` sous `PUBLIC_RELEASE=true`.
- Zéro `ports:` hôte dans `docker-compose.yml` (protection UFW) ; `cdi-db` confiné exclusivement sur `cdi_internal` (`internal: true`) avec `mem_limit: 192m`, `cpus:`, `healthcheck: pg_isready`, volume `/var/lib/postgresql`, logs `json-file` rotatifs.
- Zéro dépendance CDN externe, zéro emoji système (icônes et avatars SVG `24×24`, `strokeWidth="2.4"`).
- Zéro `zod` ni `node:fs` dans le bundle client `apps/web`.
- V1 **Google OAuth + Invité uniquement** (aucun écran e-mail/mot de passe ni reset mdp en V1).
- `returnTo` validé strictement (chemins relatifs internes commençant par `/`, pas `//`, pas de protocole externe).
- Erreurs API en enveloppe JSON `{ error: { code, message } }`.

**Never:**
- Ne jamais réutiliser `supabase_db_GoonMap`, `rs-skinbot-db-1`, `pelican-db`.
- Ne jamais lire ni afficher le contenu de `.env` (uniquement `docker compose config --quiet`).
- Ne jamais modifier `/home/boule/docker/caddy/Caddyfile`, ne jamais pousser sur `main` ou `origin`, ne jamais installer de timer `systemd`.
- Ne jamais implémenter ici les favoris épinglés UI, le contrat `session.ts`, la file hors-ligne ou le script `pg_dump` (réservés au ticket `2.2`).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- | --- |
| E02-REQ-01 | Démarrage stack Docker | `docker compose up -d --build` | `cdi-db` passe `healthy` sur `cdi_internal`, 0 `ports:`, migrations Drizzle appliquées avant bind HTTP `cdi-app` | Log structuré si DB indisponible au boot sans crasher `E01` |
| E02-REQ-02 | `cdi-db` arrêté / injoignable | `GET /`, `GET /room/ABCD`, `POST /api/telemetry` vs `GET /api/profile` / `GET /api/auth/get-session` | `E01` retourne `200`/`202` normalement ; `/api/profile/*` et `/api/auth/*` retournent HTTP `503` JSON `{ error: { code: 'DB_UNAVAILABLE', message: '...' } }` | Timeout court pool PG + détection erreur connexion |
| E02-REQ-03 | Ouverture tiroir Profil en invité | Clic HUD `INVITÉ` hors partie | Tiroir propose « Se connecter avec Google », « Continuer en Invité » et « Mentions légales & Confidentialité » | Aucun mur de connexion ; caché si `isGameActive` |
| E02-REQ-04 | Échec OAuth & `returnTo` | Query `?auth_error=...` ou erreur réseau OAuth ; `returnTo=/room/ABCD` vs `returnTo=https://evil.test` | Échec affiche exactement « Connexion impossible pour le moment. » ; `returnTo` valide restauré, URL externe rejetée vers `/` | Fallback silencieux vers `/` |
| E02-REQ-05 | Édition profil & déconnexion | `PATCH /api/profile` `{ pseudo: '  Sam  ', avatarId }` ; puis `pseudo: 'A'` ou avatar inconnu ; puis déconnexion | Trim + persistance DB (`200`) ; validation Zod (`400`) ; déconnexion purge cache profil/favoris local | Enveloppe `{ error: { code, message } }` |
| E02-REQ-06 | Suppression de compte & RGPD | `DELETE /api/profile` authentifié vs invité ; ouverture vue RGPD | Lignes user/sessions/accounts/profiles/favorites/game_sessions supprimées en cascade (`200`) + cache local purgé + cookies effacés ; invité → `401` ; vue RGPD lisible hors partie | `503 DB_UNAVAILABLE` si DB arrêtée |
| E02-REQ-11 | Télémétrie `OKR-4` | Démarrage session (invité ou connecté) & fermeture tiroir Profil | `auth_state` (`guest`/`connecte`) et `auth_drawer_dismissed` enregistrés dans le buffer télémétrie existant | Aucune donnée personnelle (email/pseudo/id) dans la télémétrie |
| INV-7 | Audit avatars `PUBLIC_RELEASE=true` | Avatar avec `publicSafe: false` ou nom blacklisté | `auditCatalogForPublicRelease` (étendu aux avatars) échoue avec violation explicite | Fail-closed si liste noire vide/absente |

</intent-contract>

## Code Map

- `docker-compose.yml` -- Ajouter `cdi-db` (`postgres:18-alpine`, `cdi_internal` `internal: true`, `192m`, `cpus:`, volume `/var/lib/postgresql`, `pg_isready`, `json-file`), raccorder `cdi-app` à `cdi_internal` + `depends_on: cdi-db: condition: service_healthy`.
- `docker/Dockerfile` -- Copier `apps/server/drizzle` dans l'image `runner` pour les migrations avant bind HTTP.
- `packages/shared/src/profile/avatars.ts` (nouveau) -- Catalogue d'avatars SVG statiques (`publicSafe: true`), pure helpers client-safe (`PROFILE_PSEUDO_MIN`, `PROFILE_PSEUDO_MAX`, `normalizePseudo`, `validatePseudoClient`, `sanitizeReturnTo`, types `AvatarEntry`, `ProfileResponse`, `ProfileCache`), zéro `zod` ni `node:fs`.
- `packages/shared/src/contracts/profile.ts` (nouveau) -- Schémas Zod partagés (`updateProfileSchema`, `profileResponseSchema`, `avatarIdSchema`, etc.) réexportant les constantes de `profile/avatars.ts`.
- `packages/shared/src/catalog/inv7-audit.ts` -- Étendre `auditCatalogForPublicRelease` (ou helper `auditPublicRelease`) pour auditer aussi les avatars (`id`, `label`, `publicSafe`).
- `packages/shared/src/catalog/inv7.test.ts` -- Tester les cas négatifs INV-7 sur les avatars.
- `packages/shared/package.json` & `packages/shared/src/index.ts` -- Ajouter exports `./profile` (Zod) et `./profile-client` (client-safe sans `zod`).
- `apps/server/package.json` -- Ajouter `pg`, `@types/pg`, `drizzle-kit`.
- `apps/server/drizzle.config.ts` (nouveau) -- Config Drizzle Kit pointant sur `src/modules/auth-profiles/schema.ts` → `drizzle/`.
- `apps/server/src/modules/auth-profiles/schema.ts` (nouveau) -- Schéma Drizzle PostgreSQL (`snake_case` SQL, UUID/text PK pour Better Auth, `timestamptz`) : `users`, `sessions`, `accounts`, `verifications`, `profiles`, `favorites`, `game_sessions`.
- `apps/server/drizzle/` (nouveau) -- Migration SQL initiale générée (`0000_init_auth_profiles.sql` + `meta/`).
- `apps/server/src/modules/auth-profiles/db.ts` (nouveau) -- Pool `pg` (timeout connexion court), client Drizzle, exécution idempotente des migrations, helper `isDbUnavailableError` et état de disponibilité `ensureMigrated()`.
- `apps/server/src/modules/auth-profiles/auth.ts` (nouveau) -- Instance `Better Auth` (`drizzleAdapter` PG, Google OAuth uniquement, `account.accountLinking` sur e-mail vérifié, cookies `Secure` en production derrière `trustProxy`, basePath `/api/auth`, `trustedOrigins`, validation `returnTo` interne).
- `apps/server/src/modules/auth-profiles/profileService.ts` (nouveau) -- Opérations DB : `getOrCreateProfile`, `updateProfile`, `deleteAccountAndData` (suppression cascade explicite en transaction).
- `apps/server/src/modules/auth-profiles/routes.ts` (nouveau) -- Routes Fastify `/api/auth/*` (rate-limit, proxy Web `Request`/`Response` vers `auth.handler`, dégradation `503 DB_UNAVAILABLE`) et `/api/profile` (`GET`, `PATCH`, `DELETE`, rate-limit, Zod, `401` si non connecté, `503` si DB indisponible).
- `apps/server/src/app.ts` -- Intégrer optionnellement `authProfiles` (sans casser les tests `E01` existants) ; garder `/api/health` et `E01` `200` si `cdi-db` tombe.
- `apps/server/src/index.ts` -- Initialiser pool DB, tenter migrations avant `app.listen()` (log dégradé si DB indisponible), passer `authProfiles` à `buildApp`, fermer proprement le pool au `shutdown`.
- `apps/web/src/lib/telemetry.ts` -- Ajouter `recordAuthState` et `recordAuthDrawerDismissed`.
- `apps/web/src/features/profile/AvatarArtwork.tsx` (nouveau) -- Rendu SVG `24×24` / portrait caricaturé `strokeWidth="2.4"` des avatars statiques (zéro emoji, zéro CDN).
- `apps/web/src/features/profile/profileCache.ts` (nouveau) -- Lecture/écriture/purge du cache local profil & favoris (`safeStorage`) + helpers `returnTo`.
- `apps/web/src/features/profile/LegalPrivacyView.tsx` (nouveau) -- Vue « Mentions légales & Confidentialité » (RGPD, cookies session, Google OAuth, suppression de compte, contact).
- `apps/web/src/features/profile/ProfileDrawer.tsx` (nouveau) -- Tiroir Profil complet (invité : Google OAuth + « Continuer en Invité » + message canonique d'échec « Connexion impossible pour le moment. » ; connecté : édition pseudo + grille avatars SVG + déconnexion + suppression compte avec confirmation en 2 étapes ; lien RGPD).
- `apps/web/src/components/AppShell.tsx` & `apps/web/src/App.tsx` -- Brancher l'état auth/profil, l'avatar/pseudo dans le HUD droit, `ProfileDrawer`, la restauration `returnTo` + lecture erreur OAuth query, et l'émission `auth_state` / `auth_drawer_dismissed` (`OKR-4`).

## Tasks & Acceptance

**Execution:**
- [x] `docker-compose.yml` & `docker/Dockerfile` -- Ajouter `cdi-db` (`postgres:18-alpine`, `cdi_internal` `internal: true`, `192m`, `cpus:`, volume `/var/lib/postgresql`, `pg_isready`, `json-file`), `depends_on: service_healthy` pour `cdi-app`, copier `apps/server/drizzle` dans le `runner` -- Respecte `E02-REQ-01` et `AD-2`/`AD-7`/`AD-9`.
- [x] `packages/shared/src/profile/avatars.ts`, `packages/shared/src/contracts/profile.ts`, `packages/shared/package.json`, `packages/shared/src/index.ts` -- Créer les avatars statiques SVG (`publicSafe: true`), helpers client-safe (`returnTo`, pseudo), schémas Zod partagés et exports séparés client/serveur -- Contrat unique sans fuite de `zod` côté client.
- [x] `packages/shared/src/catalog/inv7-audit.ts` & `packages/shared/src/catalog/inv7.test.ts` -- Étendre l'audit `INV-7` aux avatars et ajouter les tests négatifs -- Couvre `INV-7` / `AD-8`.
- [x] `apps/server/package.json` & `apps/server/drizzle.config.ts` -- Installer `pg`, `@types/pg`, `drizzle-kit` et configurer Drizzle Kit -- Permet les migrations SQL versionnées.
- [x] `apps/server/src/modules/auth-profiles/schema.ts` & `apps/server/drizzle/` -- Définir les tables Better Auth + `profiles`, `favorites`, `game_sessions` (`snake_case`, UUID, `timestamptz`) et générer la migration SQL initiale -- Socle persistant `E02` partagé avec `2.2`.
- [x] `apps/server/src/modules/auth-profiles/db.ts`, `auth.ts`, `profileService.ts`, `routes.ts` -- Implémenter le pool PG résilient, migrations pré-bind, Better Auth Google OAuth, service profil/suppression cascade et routes `/api/auth/*` + `/api/profile` avec rate-limit et `503 DB_UNAVAILABLE` -- Couvre `E02-REQ-01..06`.
- [x] `apps/server/src/app.ts` & `apps/server/src/index.ts` -- Intégrer `auth-profiles` optionnellement dans `buildApp`, lancer migrations avant bind HTTP dans `index.ts` avec repli dégradé si DB down -- Préserve `E01` si `cdi-db` tombe.
- [x] `apps/web/src/lib/telemetry.ts` -- Ajouter `recordAuthState` et `recordAuthDrawerDismissed` + tests -- Couvre `E02-REQ-11` / `OKR-4`.
- [x] `apps/web/src/features/profile/*` -- Créer `AvatarArtwork.tsx`, `profileCache.ts`, `LegalPrivacyView.tsx`, `ProfileDrawer.tsx` conformes à `DESIGN.md` / `EXPERIENCE.md` -- UI Profil complète sans mur de connexion.
- [x] `apps/web/src/components/AppShell.tsx` & `apps/web/src/App.tsx` -- Brancher HUD profil/avatar, `ProfileDrawer`, `returnTo`, erreur OAuth et événements `OKR-4` -- Intégration bout en bout.
- [x] Tests unitaires et intégration (`packages/shared`, `apps/server`, `apps/web`) -- Couvrir tous les cas de la matrice I/O (validation Zod, `returnTo`, résilience `503 DB_UNAVAILABLE`, suppression compte, purge cache, `auth_state`/`auth_drawer_dismissed`, `INV-7` avatars) -- Vérification automatisée complète.

**Acceptance Criteria:**
- E02-REQ-01: WHEN la stack Docker démarre via `docker compose up -d --build`, the system shall lancer `cdi-db` (`postgres:18-alpine`) sain sur `cdi_internal` (`internal: true`, `192m`, `cpus:`, 0 `ports:`) et appliquer les migrations Drizzle avant bind HTTP.
- E02-REQ-02: WHEN `cdi-db` est arrêté ou injoignable, the system shall maintenir `/`, `/room/:code`, `/api/health` et `/api/telemetry` opérationnels et retourner HTTP `503` JSON (`DB_UNAVAILABLE`) sur `/api/profile/*` et `/api/auth/*`.
- E02-REQ-03: WHEN le joueur ouvre le tiroir Profil hors partie, the system shall proposer la connexion Google OAuth et « Continuer en Invité » sans mur de connexion.
- E02-REQ-04: WHEN Google OAuth échoue, the system shall afficher exactement « Connexion impossible pour le moment. » et restaurer la route relative interne `returnTo` validée après succès (zéro open-redirect).
- E02-REQ-05: WHEN le joueur connecté modifie son pseudo (`2–16` car. trimés) ou avatar statique SVG, the system shall persister en base ; WHEN il se déconnecte, the system shall purger le cache profil/favoris local.
- E02-REQ-06: WHEN le joueur connecté confirme la suppression de son compte, the system shall supprimer l'utilisateur et toutes ses lignes liées (`sessions`, `accounts`, `profiles`, `favorites`, `game_sessions`) et purger le cache local ; le tiroir expose « Mentions légales & Confidentialité » hors partie.
- E02-REQ-11: WHEN une session démarre ou que le tiroir Profil se ferme sans connexion, the system shall enregistrer `auth_state` (`guest`/`connecte`) et `auth_drawer_dismissed` dans la télémétrie.

## Implementation Notes

- Ajout de `cdi-db` (`postgres:18-alpine`) dans `docker-compose.yml` confiné sur `cdi_internal` (`internal: true`, `192m`, `cpus: "0.50"`, volume `/var/lib/postgresql`, `healthcheck: pg_isready`, logs `json-file`), `depends_on: cdi-db: condition: service_healthy` pour `cdi-app`, et copie de `apps/server/drizzle` dans `docker/Dockerfile`.
- Installation de `pg`, `@types/pg`, `drizzle-kit` dans `@cdi/server` ; autorisation `esbuild: true` dans `pnpm-workspace.yaml` pour `pnpm install --frozen-lockfile`.
- Séparation `@cdi/shared/profile-client` (zéro `zod` / `node:fs`) et `@cdi/shared/profile` (schémas Zod partagés) ; extension de `inv7-audit.ts` et `inv7.test.ts` aux avatars (`publicSafe: true`).
- Génération de la migration SQL initiale `apps/server/drizzle/0000_init_auth_profiles.sql` (7 tables `snake_case`, UUID, `timestamptz`) et exécution pré-bind via `migrate()` (`drizzle-orm/node-postgres/migrator`) avec dégradation propre si `cdi-db` est indisponible.
- **Correctif issu du test live Docker :** lors de l'arrêt de `cdi-db`, `migrated` restait `true` en mémoire et Better Auth `getSession()` retournait `null` sans cookie sans interroger PostgreSQL (`401`/`200` au lieu de `503 DB_UNAVAILABLE`). Correction appliquée dans `apps/server/src/modules/auth-profiles/index.ts` : `controller.ensureReady` vérifie désormais `database.isReachable()` (`SELECT 1`) ; revérifié en live (`stop cdi-db` → `503 DB_UNAVAILABLE`, `start cdi-db` → `401 UNAUTHENTICATED`).
- Test smoke réel sur PostgreSQL 18 : CRUD + suppression cascade transactionnelle (0 ligne restante sur 6 tables) et initiation Google OAuth Better Auth (`200`, URL `https://accounts.google.com/...`, `Set-Cookie`, ligne `verifications` purgée).
- Vérifications initiales : `pnpm build` (0 erreur, 0 `zod`/`node:fs`/CDN dans `apps/web/dist`), `pnpm test` (`33 + 23 + 37 = 93` tests verts), `docker compose config --quiet` (0).

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (Step 4 Quick)
- verdicts: 12 findings — high 2, medium 5, low 5, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `routes.ts:97-111` contournement `${origin}//evil.test` dans `sanitizeRedirectLocation` — corrigé en normalisant l'origine via `new URL(origin).origin` et en passant `${parsed.pathname}${parsed.search}${parsed.hash}` dans `sanitizeReturnTo(...)` ; test unitaire ajouté (`https://cdi.bouletech.com//evil.test` → `/`).
  - `[medium]` `[patch]` `routes.ts:307-319` et `index.ts:99-114` ordre `getSignOutSetCookies` avant `deleteAccountAndData` + transfert `content-type`/`content-length` sur POST vide — corrigé en exécutant `deleteAccountAndData` avant `getSignOutSetCookies` et en supprimant `content-type`/`content-length`/`transfer-encoding` des en-têtes ; ordre vérifié par test unitaire.
  - `[high]` `[patch]` `useProfileAuth.ts:70-85, 105` `history.replaceState` appelé dans l'initialiseur `useState` (risque `React.StrictMode`) — corrigé en rendant `hasInitialOAuthError()` pur et en déplaçant `stripOAuthErrorParamsFromUrl()` dans un `useEffect`.
  - `[medium]` `[patch]` `routes.ts:127-138` `GET /api/auth/providers` sans `controller.ensureReady()` — corrigé en vérifiant `controller.ensureReady()` et en retournant `503 DB_UNAVAILABLE` si `cdi-db` est indisponible ; vérifié en test unitaire et en live Docker.
  - `[medium]` `[patch]` `routes.ts:140-216` erreurs `4xx`/`5xx` Better Auth renvoyées hors enveloppe `{ error: { code, message } }` — corrigé via `normalizeAuthErrorBody(status, rawText)` ; vérifié par test unitaire.
  - `[medium]` `[patch]` `ProfileDrawer.tsx:333` contraste insuffisant `text-diff-nico` sur `bg-surface-night` (~3,26:1) — corrigé en passant le bouton à `border-diff-nico bg-surface-night text-ink-light` (`16,93:1`, la confirmation destructive reste `bg-diff-nico text-white` `5,55:1`).
  - `[low]` `[patch]` `ProfileDrawer.tsx` et `AppShell.tsx` tailles `text-[13px]` sous le minimum `14px` de `DESIGN.md` — corrigé en passant tous les textes/boutons `DM Sans`/`Nunito` à `text-[14px]` (le seul `text-[13px]` restant est un domaine en `font-mono` dans `LegalPrivacyView.tsx`, autorisé ≥ `12px`).
  - `[low]` `[patch]` `LegalPrivacyView.tsx` sans section contact — corrigé par l'ajout d'une section « Contact » renvoyant au responsable du service via `cdi.bouletech.com`.
  - `[medium]` `[patch]` `AppShell.tsx:100-113` `auth_drawer_dismissed` émis à tort après déconnexion ou suppression volontaire — corrigé via `authEndedInDrawerRef` (remis lors de `onSignOut` / `onDeleteAccount` réussi).
  - `[low]` `[patch]` `AppShell.tsx` `oauthError` persistant après fermeture via `×`, backdrop ou `Escape` — corrigé en appelant `clearOAuthError()` dans `closeDrawer()` quand `activeDrawer === 'profile'`.
  - `[low]` `[patch]` `ProfileDrawer.tsx:106-118` `confirmingDelete` non réinitialisé après suppression réussie — corrigé en plaçant `setConfirmingDelete(false)` pour succès comme pour échec.
  - `[low]` `[patch]` `useProfileAuth.ts:153-159` branche `if/else` redondante sur HTTP `503` — corrigé en appelant directement `setDbUnavailable(true)` et en supprimant `readErrorCode`.

### 2026-12-22 — Follow-up review pass (Step 4 Quick)
- verdicts: 8 findings — high 1, medium 3, low 4, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `useProfileAuth.ts:326-337` & `AppShell.tsx:582-588` (`E02-REQ-06`, RGPD) `DELETE /api/profile` retournant HTTP `401` était traité comme `{ ok: true }` (purge locale silencieuse et retour en vue Invité alors que le compte reste intact en `cdi-db`) — corrigé en gérant explicitement `401` comme `saveProfile` (`purgeAccountLocalCache()`, `setProfile(null)`, retour `{ ok: false, message: 'Ta session a expiré. Reconnecte-toi pour supprimer ton compte.' }`).
  - `[medium]` `[patch]` `useProfileAuth.ts:267-274` & `ProfileDrawer.tsx:125-208` (`E02-REQ-05`, `E02-REQ-06`) lors d'un `401`, `setProfile(null)` basculait vers la branche invité qui n'affichait pas `feedback` — corrigé en rendant le bandeau `feedback` dans la branche `!profile` et en le réinitialisant au clic sur le bouton Google OAuth.
  - `[medium]` `[patch]` `ProfileDrawer.tsx:174-182` (`EXPERIENCE.md:79, 152`, `E02-REQ-04`) libellé canonique `« Réessayer maintenant »` absent dans l'état d'erreur OAuth — corrigé en affichant `Réessayer maintenant` lorsque `authErrorToShow` est actif (`Se connecter avec Google` sinon).
  - `[low]` `[patch]` `AppShell.tsx:574-588` (`E02-REQ-11`, `OKR-4`) `authEndedInDrawerRef.current` restait `true` après déconnexion/suppression suivie d'une tentative OAuth dans le même tiroir ouvert, supprimant `auth_drawer_dismissed` — corrigé en réinitialisant `authEndedInDrawerRef.current = false` dans `onStartGoogleAuth`.
  - `[low]` `[patch]` `ProfileDrawer.tsx:184-188` (`E02-REQ-03`) bouton Google désactivé sans message explicatif lorsque `!authLoading && isOnline && !dbUnavailable && !googleEnabled` — corrigé en affichant « Connexion Google indisponible pour le moment. ».
  - `[medium]` `[patch]` `routes.ts:204-211` proxy `/api/auth/*` supprimant `content-length` mais pas `transfer-encoding` lors de la reconstruction du `Request` avec body sérialisé — corrigé en ajoutant `headers.delete('transfer-encoding')` ; assertion de non-régression ajoutée dans `auth-profiles.test.ts`.
  - `[low]` `[reject]` `routes.ts` (`E02-REQ-02`) sous-chemins inexistants `/api/profile/*` renvoyant `404` plutôt que `503` lorsque `cdi-db` est arrêté — rejeté : aucune sous-route `/api/profile/*` n'existe encore dans le ticket `2.1` (favoris/historique arrivent en `2.2`) ; ajouter un wildcard dédié alourdirait le routeur et dupliquerait `setNotFoundHandler` (les futures sous-routes `2.2` devront appeler `controller.ensureReady()`).
  - `[low]` `[patch]` `.env.example:24-29` variable optionnelle `MIGRATIONS_DIR` ajoutée dans `env.ts:67` mais non documentée — corrigé en ajoutant `# MIGRATIONS_DIR=`.

## Design Notes

- **Migrations pré-bind sans `drizzle-kit` en prod :** exécution de `migrate(db, { migrationsFolder })` (`drizzle-orm/node-postgres/migrator`) avant `app.listen()`. Si PostgreSQL est injoignable au démarrage, l'erreur est journalisée et `ensureMigrated()` retente paresseusement sur les requêtes DB quand `cdi-db` redevient joignable — `E01` démarre toujours même DB coupée.
- **Sécurité `returnTo` :** uniquement chemin relatif interne (`/^\/(?!\/)/`), sans backslash ni caractère de contrôle ; toute URL absolue ou protocol-relative retombe sur `/`.
- **Schéma SQL `snake_case` + Better Auth :** Better Auth reçoit `drizzleAdapter(db, { provider: 'pg', usePlural: true, schema: { users, sessions, accounts, verifications } })` (colonnes SQL en `snake_case`, propriétés TS en `camelCase`), ce qui maintient 100 % la convention `AGENTS.md`.
- **Séparation `profile-client` / `profile` :** `apps/web` n'importe jamais `@cdi/shared/profile` (qui contient `zod`), uniquement `@cdi/shared/profile-client`.

## Verification

**Commands:**
- `pnpm build` -- expected: code 0, zéro `zod`, `node:fs` ou URL CDN dans `apps/web/dist`.
- `pnpm test` -- expected: 100 % des suites `Vitest` vertes (`shared`, `server`, `web`).
- `docker compose config --quiet` -- expected: code 0 (ne jamais afficher `.env`).
- `docker compose up -d --build` -- expected: `cdi-db` et `cdi-app` passent `healthy`, migrations appliquées, `E01` `200`, `/api/profile` `401` JSON sans session ; après `docker compose stop cdi-db`, `/` reste `200` et `/api/profile` renvoie `503` JSON (`DB_UNAVAILABLE`) ; après `docker compose start cdi-db`, `cdi-db` revient `healthy`.

## Auto Run Result

Status: built

- **Summary:** Base `cdi-db` (`postgres:18-alpine`) dédiée sur `cdi_internal` (`internal: true`, `192m`, `cpus: "0.50"`, 0 `ports:`), schéma Drizzle `snake_case` + migrations pré-bind résilientes, Google OAuth Better Auth + Invité uniquement, contrat/avatars client-safe séparés de Zod, audit `INV-7` étendu aux avatars, tiroir Profil complet avec RGPD, déconnexion/purge cache, suppression compte cascade transactionnelle, et télémétrie `OKR-4` (`auth_state`, `auth_drawer_dismissed`).
- **Files changed:**
  - `docker-compose.yml`, `docker/Dockerfile` — ajout `cdi-db`, réseau `cdi_internal`, `depends_on: service_healthy`, copie `drizzle/`.
  - `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `apps/server/package.json` — dépendances `pg`, `@types/pg`, `drizzle-kit` et `allowBuilds.esbuild: true`.
  - `packages/shared/src/profile/avatars.ts`, `packages/shared/src/contracts/profile.ts`, `packages/shared/src/contracts/profile.test.ts`, `packages/shared/package.json`, `packages/shared/src/index.ts`, `packages/shared/src/env.ts` — avatars statiques SVG (`publicSafe: true`), validation pseudo/`returnTo`, schémas Zod et exports séparés client/serveur.
  - `packages/shared/src/catalog/inv7-audit.ts`, `packages/shared/src/catalog/inv7.test.ts` — audit `INV-7` étendu aux avatars + cas négatifs.
  - `apps/server/drizzle.config.ts`, `apps/server/drizzle/0000_init_auth_profiles.sql`, `apps/server/drizzle/meta/*` — configuration et migration SQL initiale (7 tables).
  - `apps/server/src/modules/auth-profiles/{schema,db,auth,profileService,routes,index,auth-profiles.test}.ts`, `apps/server/src/app.ts`, `apps/server/src/index.ts` — module auth/profils complet, Better Auth Google OAuth, rate-limit, normalisation d'erreurs `{ error: { code, message } }`, dégradation `503 DB_UNAVAILABLE`.
  - `apps/web/src/lib/telemetry.ts`, `apps/web/src/components/{Icons,AppShell}.tsx`, `apps/web/src/App.tsx`, `apps/web/src/features/profile/{AvatarArtwork,LegalPrivacyView,ProfileDrawer,profileCache,useProfileAuth,profile.test}.ts*` — UI tiroir Profil, avatars SVG, RGPD, cache local purgé et télémétrie `OKR-4`.
- **Review findings breakdown:**
  - Passe initiale (`quick`): 12 findings (`2 high`, `5 medium`, `5 low`, `0 false`, `0 maybe-false`) — **12 patchs appliqués**.
  - Passe de suivi (`followup_pass: true`, `quick`): 8 findings (`1 high`, `3 medium`, `4 low`, `0 false`, `0 maybe-false`) — **7 patchs appliqués** (`1 high`, `3 medium`, `3 low`), `0` différés, `1` rejeté (`low` — wildcard `/api/profile/*` inutile tant que les sous-routes `2.2` n'existent pas ; à protéger par `controller.ensureReady()` dans `2.2`).
- **Follow-up review recommendation:** `true` (`1 high`, `3 medium`, `3 low` patchés sur cette passe de suivi — risque non vérifié restant : flux complet Google OAuth et expiration de session `401` avec `cdi-db` derrière Caddy/TLS `https://cdi.bouletech.com`, ainsi que le rendu visuel mobile `375px–430px` du tiroir Profil et des bandeaux d'erreur).
- **Verification performed:**
  - `pnpm build` : code 0 (`@cdi/shared`, `@cdi/server`, `@cdi/web` + PWA `generateSW`).
  - `pnpm test` : `93/93` tests verts (`@cdi/shared` `5 files / 33 tests`, `@cdi/server` `3 files / 23 tests`, `@cdi/web` `8 files / 37 tests`), incluant la non-régression `transfer-encoding` dans `auth-profiles.test.ts`.
  - Audit bundle client (`apps/web/dist`) : zéro `ZodError`, `zod/v`, `node:fs` ni URL Google Fonts externe.
  - `docker compose config --quiet` : code 0.
  - Test live Docker réel (passe initiale, non relancé sur cette passe sans changement Docker/schema) : migrations appliquées, 7 tables créées, CRUD + suppression cascade transactionnelle `0` ligne résiduelle, initiation Google OAuth (`200`, URL Google + `Set-Cookie`, table `verifications` nettoyée), `stop cdi-db` → `/` `200`, `/api/health` `200`, `/api/auth/providers` `503 DB_UNAVAILABLE`, `/api/auth/get-session` `503 DB_UNAVAILABLE`, `/api/profile` `503 DB_UNAVAILABLE` ; `start cdi-db` → `healthy` en ~6s.
- **Residual risks:**
  - Callback OAuth Google complet (échange code → session cookie `__Secure-` derrière Caddy) et parcours `401` réel à valider manuellement sur `https://cdi.bouletech.com` une fois déployé.
  - Rendu visuel mobile réel (`375px–430px`) des 8 avatars SVG, des bandeaux d'erreur/session expirée et du tiroir Profil à confirmer hors headless.
  - Ticket `2.2` devra appliquer `controller.ensureReady()` sur toute nouvelle sous-route `/api/profile/*` (favoris, historique).
