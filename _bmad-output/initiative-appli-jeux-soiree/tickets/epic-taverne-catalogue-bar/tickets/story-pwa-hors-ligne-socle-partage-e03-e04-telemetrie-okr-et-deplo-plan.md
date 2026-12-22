---
title: "PWA hors-ligne, socle partagé E03/E04, télémétrie OKR et déploiement Caddy"
type: feature
ticket: '3'
created: '2026-12-22'
status: built
baseline_revision: 'c7d0c1417e1ad6eb3de83b6d05d225fab952951a1f6588850d82ae3bc0838882'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: ["quick"]
review_loop_iteration: 0
followup_review_recommended: true
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
warnings: []
deferred:
  - summary: >-
      Aligner la mention « pnpm via Corepack » dans AGENTS.md et arch-spine.md avec Node 26 Alpine (Corepack retiré de l'image officielle).
    evidence: |-
      docker/Dockerfile installe pnpm@12.30.1 via npm install -g car node:26-alpine ne fournit plus Corepack ; la correction porte sur des fichiers de contexte/gouvernance (AGENTS.md, arch-spine), donc différée hors patch code.
    location: >-
      docker/Dockerfile:2
    severity: low
---

<intent-contract>

## Intent

**Traces:** `E01-REQ-14`, `E01-REQ-14.1`, `E01-REQ-15`, `E01-REQ-16`, `E01-REQ-16.1`, `E01-REQ-17`, `E01-REQ-17.1`, `E01-REQ-18`, `E01-REQ-19`, `INV-1`, `INV-2`, `INV-3`, `INV-6`, `INV-7`, `OKR-1`, `OKR-2`

**Problem:** Le socle `1.1`/`1.2` embarque déjà le portail `18+`, les 30 jeux et le tampon client `OKR-1`, mais n'a ni contrôle d'activation différée des mises à jour PWA hors partie, ni dégradation hors-ligne complète avec écran `/room/:code` dédié, ni socle partagé `E03`/`E04` (`GameShell` plein écran et `HoldToReveal` `ST-5`), ni collecte serveur `POST /api/telemetry`, ni configuration Docker `cdi-app` sans port hôte derrière Caddy.

**Approach:** Configurer `vite-plugin-pwa` en `registerType: 'prompt'` avec registre de partie active gelant tout rechargement SW et bandeau discret hors partie, brancher la détection réseau et l'écran hors-ligne dédié sur `/room/:code`, créer `GameShell` et `HoldToReveal` (contrôleurs purs testables + composants React), exposer le contrat Zod partagé et `POST /api/telemetry` (`application/json` + `text/plain` JSON, rate-limit, journalisation JSONL rotative `>= 30` j) avec flush `sendBeacon` client, et livrer `.dockerignore`, `docker/Dockerfile` multi-stage `node:26-alpine` et `docker-compose.yml` (`cdi-app` seul, `caddy_net`, 0 `ports:`).

## Boundaries & Constraints

**Always:**
- `INV-1` (Gratuité totale) : aucun mur payant ni restriction commerciale ajoutée.
- `INV-2` (Accès invité sans friction) : aucune connexion exigée pour les jeux locaux, règles, Bar ou télémétrie.
- `INV-3` (Accès rapide 1 tap) : compteurs `{totalCount}` interpolés dynamiquement dans la pastille hors-ligne.
- `INV-6` (Avertissement majeur) : le portail `18+` reste entièrement opérationnel hors-ligne (zéro requête réseau bloquante).
- `INV-7` (Anonymisation) : la télémétrie (`game_launch` inclus) ne journalise aucune donnée personnelle (IP, pseudo, e-mail, cookie, code salon) et utilise un schéma Zod `.strict()`.
- Zéro `ports:` sur l'hôte dans `docker-compose.yml` (protection UFW) ; `cdi-app` uniquement sur `caddy_net`, `mem_limit: 256m`, `cpus:`, volume persistant télémétrie, logs `json-file` rotatifs.
- Zéro `zod`, zéro `node:fs` et zéro CDN externe dans le bundle client `apps/web` ; icônes SVG `24×24`, `strokeWidth="2.4"`, tokens `@theme` de `DESIGN.md`.
- Ne jamais lire ni modifier `.env`, `_bmad-output/backup-discord-jeux.md` ni aucune liste noire `INV-7`.
- Étapes `hitl` hors dépôt différées : ne pas modifier `/home/boule/docker/caddy/Caddyfile`, ne pas recharger Caddy, ne pas pousser sur `main` ni vers le remote.

**Never:**
- Ne pas déployer `cdi-db` ni connecter PostgreSQL en `E01` (réservé à `E02`).
- Ne pas forcer `skipWaiting` ni recharger la page pendant une partie active.
- Ne pas afficher « Ce salon n'est plus actif. » lorsque `/room/:code` est ouvert hors-ligne.
- Ne pas implémenter les moteurs `E03` ni le serveur temps réel Socket.IO `E04`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- | --- |
| E01-REQ-14 / 14.1 | Pré-cache et MAJ différée | `vite build` + `needRefresh=true` hors partie puis en partie active | `sw.js` pré-cache `.woff2`, `taverne-scene.webp`, bundle 30 règles & Bar, exclut `/api/*` et `/socket.io/*` ; bandeau « Nouvelle version prête » + « Actualiser » masqué en partie active et affiché hors partie | Aucun `skipWaiting`/reload automatique |
| E01-REQ-15 / INV-6 | Dégradation hors-ligne | `!navigator.onLine` sur `/`, Catalogue/Bar et `/room/ABCD` | Portail `18+` actif hors-ligne ; pastille `diff-india` « Hors-ligne · Les `{totalCount}` règles et le Bar restent prêts. » ; écran dédié sur `/room/ABCD` (« 4G requise pour le salon QR. Les jeux locaux restent ouverts. » + « Réessayer maintenant » + « Retour à la Taverne ») | Jamais « Ce salon n'est plus actif. » |
| E01-REQ-16 | Coquille partie plein écran | Montage `<GameShell>` + clic Quitter ou `popstate` | Dock bas et bouton Profil masqués, reload SW gelé, confirmation 1 tap « Quitter la partie en cours ? », `popstate` intercepté jusqu'à confirmation | Libère le verrou active-game au démontage |
| E01-REQ-16.1 | Primitive `HoldToReveal` (`ST-5`) | `pointerdown`, `Space`/`Enter`, puis `pointerup`/`pointercancel`/`keyup`/`blur`/`visibilitychange` (ou `forceHidden`) | Révèle uniquement pendant maintien ; bloque `contextmenu`, `touch-action: none`, `user-select: none`, `setPointerCapture` ; re-masque en `< 100 ms` (synchrone `0 ms`) | Fallback propre si `setPointerCapture` absent |
| E01-REQ-17 / 17.1 | `POST /api/telemetry` | Payload valide en `application/json`, valide en `text/plain` JSON, invalide/JSON cassé/champ PII inconnu, rafale `> max` | `202` + ligne JSON écrite dans `telemetry-YYYY-MM-DD.jsonl` ; `400` enveloppe JSON sur payload invalide ou JSON cassé ; `429` enveloppe JSON `RATE_LIMIT_EXCEEDED` en rafale | Rotation et purge fichiers `> 30` jours ; erreur d'écriture retournée en `500` sans crash |
| E01-REQ-18 | Anonymisation `game_launch` (`OKR-2`) | `game_launch` + flush `sendBeacon` hors-ligne puis en ligne | Tampon conservé si hors-ligne/échec ; flush `Blob` `application/json` (repli `fetch` keepalive) ; fichier JSONL contient `event`, `timestamp`, `gameSlug`, `zone`, `mode` sans IP/PII | Rejet `400` sur clés inconnues (`.strict()`) |
| E01-REQ-19 | Déploiement `cdi-app` | `docker compose config` & `docker compose build` | `cdi-app` seul, réseau externe `caddy_net`, 0 `ports:`, `mem_limit: 256m`, `cpus:`, volume persistant télémétrie, logs `json-file` rotatifs, `.env` et `_bmad-output/` exclus par `.dockerignore` | Échec build si stage multi-stage cassé |

</intent-contract>

## Code Map

- `packages/shared/src/contracts/telemetry.ts` & `packages/shared/src/contracts/telemetry.test.ts` -- Schémas Zod `.strict()` des 7 événements OKR (`session_start`, `game_launch`, `local_game_finish`, `room_reconnect`, `room_finish`, `auth_state`, `auth_drawer_dismissed`), batch (`1..200`), types TS ; exportés via `packages/shared/package.json` (`./telemetry`) et `packages/shared/src/index.ts`.
- `apps/server/src/modules/telemetry/telemetryStore.ts` -- Persistence JSONL journalière (`telemetry-YYYY-MM-DD.jsonl`) dans `TELEMETRY_DIR` avec purge rétention `>= 30` jours (sans IP/PII).
- `apps/server/src/modules/telemetry/telemetryRoute.ts` -- Route `POST /api/telemetry` acceptant `application/json` et `text/plain` JSON sans `415`, `bodyLimit: 64 KiB`, validation Zod (`400`), rate-limit par route (`429`).
- `apps/server/src/modules/telemetry/telemetry.test.ts` -- Tests `Vitest` API (JSON, `text/plain`, JSON cassé, champ PII rejeté, `429`, écriture JSONL + rétention `30` j, `game_launch` anonymisé).
- `apps/server/src/app.ts` & `apps/server/src/index.ts` -- Enregistrer `registerTelemetryRoute` en lisant `TELEMETRY_DIR` (défaut `data/telemetry`).
- `apps/web/vite.config.ts` & `apps/web/src/vite-env.d.ts` -- `injectRegister: null` pour piloter proprement `registerType: 'prompt'` via `virtual:pwa-register/react` sans double enregistrement.
- `apps/web/src/components/Icons.tsx` -- Ajouter `WifiOffIcon`, `RefreshIcon`, `EyeIcon`, `EyeOffIcon` (SVG `24×24`, `strokeWidth="2.4"`).
- `apps/web/src/features/pwa/activeGameRegistry.ts` -- Registre global léger (compteur + listeners) gelant reload SW et masquant dock/Profil lorsqu'un `GameShell` est monté.
- `apps/web/src/features/pwa/pwaUpdateState.ts` & `apps/web/src/features/pwa/UpdateBanner.tsx` & `apps/web/src/features/pwa/usePwaUpdate.ts` -- Logique pure et bandeau discret « Nouvelle version prête » + « Actualiser » (jamais affiché ni déclenché en partie active).
- `apps/web/src/features/pwa/networkState.ts` & `apps/web/src/features/pwa/useOnlineStatus.ts` & `apps/web/src/features/pwa/OfflineNotice.tsx` -- Pastille hors-ligne locale (`diff-india`, `{totalCount}` dynamique) et écran hors-ligne dédié pour `/room/:code` (« Réessayer maintenant » + « Retour à la Taverne »).
- `apps/web/src/components/gameShellState.ts` & `apps/web/src/components/GameShell.tsx` -- Coquille partie plein écran réutilisable `E03`/`E04` (verrou active-game, interception `popstate`, confirmation de sortie 1 tap « Quitter la partie en cours ? »).
- `apps/web/src/components/holdToRevealController.ts` & `apps/web/src/components/HoldToReveal.tsx` -- Primitive `ST-5` (`setPointerCapture`, `touch-action: none`, `user-select: none`, blocage `contextmenu`, `Space`/`Enter`, re-masquage `< 100 ms` sur `pointerup`/`pointercancel`/`keyup`/`blur`/`visibilitychange` sur `window`/`document`).
- `apps/web/src/features/pwa/pwaAndPrimitives.test.ts` -- Tests `Vitest` couvrant `activeGameRegistry`, `pwaUpdateState`, `networkState`, `gameShellState` et `holdToRevealController` (latence `< 100 ms` sur tous les événements + `forceHidden`).
- `apps/web/src/lib/telemetry.ts` & `apps/web/src/lib/telemetry.test.ts` -- Ajout `flushTelemetryBuffer` (`sendBeacon` `Blob` `application/json`, repli `fetch` keepalive, conservation tampon si hors-ligne/échec) et déclenchement auto en ligne / `visibilitychange` / `pagehide`.
- `apps/web/src/components/AppShell.tsx` & `apps/web/src/App.tsx` -- Intégration `UpdateBanner`, pastille hors-ligne locale, écran hors-ligne `/room/:code`, masquage dock/Profil si `useIsGameActive()`, dégradation hors-ligne sur action salon QR.
- `.dockerignore`, `docker/Dockerfile`, `docker-compose.yml` -- Image multi-stage `node:26-alpine` (`pnpm deploy --prod --legacy`), service unique `cdi-app`, `caddy_net`, 0 `ports:`, `mem_limit: 256m`, `cpus: '0.50'`, volume télémétrie, logs `json-file` rotatifs.

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/contracts/telemetry.ts`, `telemetry.test.ts`, `packages/shared/package.json`, `packages/shared/src/index.ts` -- Définir le contrat Zod `.strict()` des 7 événements OKR et ses tests `Vitest` -- Livre le contrat partagé `E01-REQ-17`/`18`.
- [x] `apps/server/src/modules/telemetry/telemetryStore.ts`, `telemetryRoute.ts`, `telemetry.test.ts`, `apps/server/src/app.ts`, `apps/server/src/index.ts` -- Implémenter `POST /api/telemetry` (`application/json` & `text/plain`, `400`, `429`, JSONL rotatif `>= 30` j, anonymisé) et ses tests API `Vitest` -- Livre `E01-REQ-17`/`17.1`/`18`.
- [x] `apps/web/vite.config.ts`, `apps/web/src/vite-env.d.ts`, `apps/web/src/components/Icons.tsx`, `apps/web/src/features/pwa/*` -- Configurer `registerType: 'prompt'` (`injectRegister: null`), créer `activeGameRegistry`, `UpdateBanner` (gelé en partie active), `networkState`, `OfflineNotice` et icônes SVG `2.4px` -- Livre `E01-REQ-14`/`14.1`/`15`.
- [x] `apps/web/src/components/gameShellState.ts`, `GameShell.tsx`, `holdToRevealController.ts`, `HoldToReveal.tsx`, `apps/web/src/features/pwa/pwaAndPrimitives.test.ts` -- Construire la coquille partie plein écran et la primitive `HoldToReveal` (`ST-5`, re-masquage `< 100 ms`) avec leurs tests `Vitest` -- Livre `E01-REQ-16`/`16.1`.
- [x] `apps/web/src/lib/telemetry.ts`, `telemetry.test.ts`, `apps/web/src/components/AppShell.tsx`, `apps/web/src/App.tsx`, `apps/web/src/features/catalog/GameDetailView.tsx` -- Ajouter le flush `sendBeacon` / `fetch` keepalive, câbler `UpdateBanner`, pastille hors-ligne, écran hors-ligne `/room/:code` et masquage dock/Profil sur partie active -- Finalise l'intégration client bout-en-bout.
- [x] `.dockerignore`, `docker/Dockerfile`, `docker-compose.yml` -- Créer l'image multi-stage `node:26-alpine` et la stack `cdi-app` seule sans port hôte derrière `caddy_net` -- Livre `E01-REQ-19`.
- [x] Vérification complète (`pnpm build`, audit bundle client/`sw.js`, `pnpm test`, `docker compose config`, `docker compose build`, test live local `POST /api/telemetry` + `/room/ABCD` + nettoyage `/tmp/cdi-tel-test`) -- Prouve tous les critères automatisables avant revue indépendante.

**Acceptance Criteria:**
- `E01-REQ-14 / 14.1`: LORSQUE l'application est compilée et qu'une mise à jour SW est disponible, `sw.js` doit pré-cacher `.woff2`, `taverne-scene.webp`, règles et Bar en excluant `/api/*` et `/socket.io/*` ; hors partie, le bandeau « Nouvelle version prête » avec « Actualiser » s'affiche sans `skipWaiting` forcé, et en partie active il reste masqué.
- `E01-REQ-15 / INV-6`: SI `!navigator.onLine`, ALORS le portail `18+` reste fonctionnel hors-ligne, l'usage local affiche la pastille `diff-india` « Hors-ligne · Les `{totalCount}` règles et le Bar restent prêts. » et `/room/:code` affiche l'écran hors-ligne dédié avec « Réessayer maintenant » et « Retour à la Taverne » (jamais « Ce salon n'est plus actif. »).
- `E01-REQ-16 / 16.1`: LORSQUE `GameShell` est actif, le dock bas et le bouton Profil sont masqués, le reload SW est gelé et toute sortie ou `popstate` demande « Quitter la partie en cours ? » ; `HoldToReveal` bloque `contextmenu`, impose `touch-action: none` et `user-select: none`, utilise `setPointerCapture` et re-masque le contenu en `< 100 ms` sur `pointerup`, `pointercancel`, `keyup`, `blur` ou `visibilitychange`.
- `E01-REQ-17 / 17.1 / 18`: LORSQUE `POST /api/telemetry` reçoit un lot `application/json` ou `text/plain` JSON valide, il répond `2xx` et écrit les événements anonymisés (dont `game_launch` avec `gameSlug`, `zone`, `mode`) en JSONL rotatif conservé `>= 30` jours ; un payload invalide ou PII retourne `400` et une rafale retourne `429`.
- `E01-REQ-19`: `docker compose config` et `docker compose build` réussissent avec `cdi-app` seul, réseau externe `caddy_net`, 0 `ports:`, `mem_limit: 256m`, `cpus:`, volume persistant télémétrie et logs `json-file` rotatifs.

## Implementation Notes

- **Node 26 Alpine & pnpm** : `node:26-alpine` est disponible et utilisé dans `docker/Dockerfile`, mais n'embarque plus `corepack` ; installation via `RUN npm install -g pnpm@12.30.1` en stage `base` uniquement. Déploiement léger via `pnpm --filter @cdi/server deploy --prod --legacy /prod/server`.
- **Vite 8 & `virtual:pwa-register/react`** : ajout de `workbox-window@7.4.1` en `devDependencies` de `@cdi/web` (requis par Rolldown sous pnpm strict). `injectRegister: null` supprime `registerSW.js` de `dist/`.
- **Fastify error handler** : `app.setErrorHandler` placé avant `registerTelemetryRoute` dans `apps/server/src/app.ts` afin que le scope encapsulé (parser `text/plain` JSON) hérite de l'enveloppe JSON `{ error: { code, message } }` sur `400` et `429`.
- **Zéro Zod côté client** : `apps/web/src/lib/telemetry.ts` n'utilise que `import type` depuis `@cdi/shared/telemetry` et duplique intentionnellement une validation stricte d'allowlist sans dépendance runtime `zod`.
- **Note pour `E02`** : `docker-compose.yml` déploie `cdi-app` seul sans `cdi-db` (conformément à la décision `2-A`). `E02` ajoutera `cdi-db` sur `cdi_internal` (`internal: true`) et les migrations Drizzle.

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass
- verdicts: 8 findings — high 1, medium 4, low 3, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:259-297, 393-409` (`E01-REQ-14.1`, `E01-REQ-15`, `ST-3`) — pastille hors-ligne masquée derrière les tiroirs et `UpdateBanner` pouvant être recouvert sur `/room/:code` — corrigé : conteneur de pastilles passé en `z-[25]` et `<OfflineStatusPill totalCount={totalCount} />` affiché en haut du contenu du tiroir lorsque `!isOnline && !isGameActive`.
  - `[high]` `[patch]` `apps/web/src/lib/telemetry.ts:23-68, 221-261` (`E01-REQ-17`, `E01-REQ-18`, `INV-7`, `OKR-1`, `OKR-2`) — validation cliente `isValidEvent` trop permissive (pas de rejet de clés PII inconnues, ISO-8601, regex `gameSlug`, bornes entières) exposant à un lot empoisonné bloqué en `400` — corrigé : allowlist stricte `ALLOWED_KEYS_BY_EVENT`, validation ISO-8601 avec offset obligatoire, regex `gameSlug`, bornes entières et test filtrage PII ajouté dans `telemetry.test.ts`.
  - `[medium]` `[patch]` `apps/web/src/components/HoldToReveal.tsx:84-96` & `apps/web/src/components/holdToRevealController.ts:119` (`E01-REQ-16.1`, `ST-5`, `INV-4`) — main privée non re-masquée lors d'un changement de focus intra-fenêtre pendant un maintien clavier — corrigé : `handleBlur()` ajouté au contrôleur, branché sur `onBlur` du bouton et couvert dans `pwaAndPrimitives.test.ts`.
  - `[medium]` `[patch]` `apps/web/src/components/GameShell.tsx:49-67, 99-112` (`E01-REQ-16`) — fuite de timer/écouteur `popstate` au démontage après `history.back()` et entrée `cdiGameShellGuard` laissée orpheline si démonté sans sortie confirmée — corrigé : refs de nettoyage `exitFallbackTimerRef` / `exitPopStateHandlerRef` et `window.history.replaceState(null, ...)` au démontage sans sortie confirmée.
  - `[medium]` `[patch]` `apps/web/src/components/GameShell.tsx:121-204` & `apps/web/src/components/AppShell.tsx:225-245, 290-292` (`E01-REQ-16`, `EXPERIENCE.md`) — piège `Tab`/`Shift+Tab`, `inert`/`aria-hidden` et restauration de focus manquants pour la modale de sortie et l'arrière-plan sous `GameShell` — corrigé : `inert`/`aria-hidden` ajoutés sur `<header>`/`<main>` de `GameShell` et sur `TavernScene`/header/`/room/:code` dans `AppShell`, piège focus et restauration au cancel ajoutés dans `GameShell`.
  - `[low]` `[patch]` `apps/web/src/features/pwa/usePwaUpdate.ts:22-32` (`E01-REQ-14.1`) — `isUpdating` pouvait rester bloqué à `true` si `updateServiceWorker(true)` se résolvait sans rechargement — corrigé : minuteur de sécurité de `4000 ms` nettoyé au démontage et sur erreur.
  - `[low]` `[patch]` `apps/web/src/components/HoldToReveal.tsx:46-54` — lecture/écriture de `controllerRef.current` pendant le rendu — corrigé : cycle de vie déplacé intégralement dans `useEffect` avec cleanup propre.
  - `[low]` `[defer]` `docker/Dockerfile:4` (`AGENTS.md`, `arch-spine.md`) — écart documentaire « pnpm via Corepack » vs `npm install -g pnpm@12.30.1` — différé : `node:26-alpine` ne fournit plus Corepack et les fichiers de gouvernance (`AGENTS.md`, `arch-spine`) ne doivent pas être modifiés dans un patch code.

### 2026-12-22 — Follow-up review pass
- verdicts: 8 findings — high 2, medium 3, low 3, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `apps/web/src/components/GameShell.tsx:55-84` & `apps/web/src/main.tsx:12` (`E01-REQ-16`) — `replaceState(null, ...)` au démontage sans sortie confirmée écrasait `history.state` et provoquait un doublon d'entrée sous `React.StrictMode` — corrigé : `mergeGuardState`/`stripGuardState` préservent les clés existantes et un cleanup différé (`setTimeout(0)` annulé au remount) dépile proprement l'entrée uniquement lors d'un vrai démontage.
  - `[high]` `[patch]` `apps/web/src/components/AppShell.tsx:396-501`, `apps/web/src/components/GameShell.tsx:103-134, 178` & `apps/web/src/styles/index.css:117-130` (`E01-REQ-16`) — tiroir `AppShell` non `inert`/exposé avec écouteurs `Escape`/`Tab` actifs pendant une partie active, et `transform: translateY(0)` de `.cel-drawer-enter` confinant un `<GameShell>` rendu dans le tiroir — corrigé : wrapper `inert={isGameActive}`/`aria-hidden` autour du tiroir, garde `!isGameActive` dans le `keydown` d'`AppShell`, rendu `createPortal(..., document.body)` et `z-50` dans `GameShell`.
  - `[high]` `[patch]` `apps/web/src/App.tsx:73-91`, `apps/web/src/components/AppShell.tsx:71`, `apps/web/src/features/pwa/usePwaUpdate.ts:17-22` & `apps/web/vite.config.ts:12` (`E01-REQ-14`, `E01-REQ-15`, `INV-6`) — enregistrement SW retardé jusqu'après validation `18+` depuis le passage à `injectRegister: null` — corrigé : `useIsGameActive()` et `usePwaUpdate(isGameActive)` déplacés dans `App.tsx` (passé en prop à `AppShell`) afin d'enregistrer immédiatement le SW dès l'affichage d'`<AgeGate>`.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:266-287, 296-304` & `apps/web/src/features/pwa/OfflineNotice.tsx:68-123` (`E01-REQ-14.1`, `E01-REQ-15`, `ST-3`) — bandeau flottant `z-[25]` pouvant recouvrir le haut de la carte `/room/:code` sur petit écran ou avec `stillOfflineHint` — corrigé : sur `/room/:code`, les bandeaux sont rendus en flux (`shrink-0`) en haut du `<main>` flex-col (`gap-2`), éliminant tout chevauchement.
  - `[low]` `[patch]` `apps/web/src/components/holdToRevealController.ts:153-174` (`E01-REQ-16.1`, `ST-5`) — second `pointerdown` concurrent écrasait `capturedTarget`/`capturedPointerId` sans relâcher la première capture — corrigé : `releaseCapture()` appelé avant une nouvelle capture si un autre pointeur/cible est déjà capturé, couvert par un nouveau test dans `pwaAndPrimitives.test.ts`.
  - `[medium]` `[patch]` `apps/web/src/lib/telemetry.ts:152-168, 303-325` (`E01-REQ-17`, `E01-REQ-18`) — `sendBeacon` priorisé même en session active (perte silencieuse sur `400`/`429`/`500`) et données corrompues non purgées dans `localStorage` par `readTelemetryBuffer` — corrigé : ajout de `preferBeacon?: boolean` (actif uniquement sur `pagehide`/`visibilitychange` masqué, `fetch` keepalive prioritaire en session active avec conservation du tampon sur erreur HTTP) et purge immédiate des entrées JSON invalides/rejetées dans `readTelemetryBuffer` ; tests mis à jour dans `telemetry.test.ts`.
  - `[low]` `[patch]` `apps/web/src/components/AppShell.tsx:266-287, 440-445` (`E01-REQ-14.1`) — `UpdateBanner` et `ReconnectedStatusPill` masqués et `inert` derrière un tiroir ouvert — corrigé : les trois notifications (`OfflineStatusPill`, `ReconnectedStatusPill`, `UpdateBanner`) sont désormais rendues en haut du tiroir ouvert via `drawerStatusBanners` (hors partie active).
  - `[low]` `[defer]` `docker/Dockerfile:2` (`AGENTS.md:27`, `arch-spine.md:164`) — écart documentaire « pnpm via Corepack » vs `npm install -g pnpm@12.30.1` — carried : déjà différé lors de la passe initiale et consigné dans `deferred:` (`node:26-alpine` n'embarque plus Corepack ; ne pas modifier les fichiers de gouvernance dans un patch code).

### 2026-12-22 — Follow-up convergence review pass
- verdicts: 6 findings — high 1, medium 2, low 3, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `apps/web/src/features/pwa/usePwaUpdate.ts:17-22` (`E01-REQ-14.1`, `AD-3`, contrainte *Never*) — `useRegisterSW({ immediate: true })` sans `onNeedReload` déclenchait `window.location.reload()` dans `registerSW` dès `controlling` (`event.isUpdate`), permettant un rechargement forcé en pleine partie depuis un autre onglet — corrigé : ajout de `shouldReloadOnNeedReload` dans `pwaUpdateState.ts` et callback `onNeedReload` dans `usePwaUpdate.ts` bloquant tout rechargement sans action explicite hors partie active (testé dans `pwaAndPrimitives.test.ts`), avec `pendingReloadRef` déclenché au clic « Actualiser ».
  - `[medium]` `[patch]` `apps/web/src/components/GameShell.tsx:59, 73-112` (`E01-REQ-16`) — `pendingCleanupTimerRef` local à chaque instance laissait le timer `history.back()` d'un `GameShell` A démonté déclencher `popstate` et la modale de sortie sur un `GameShell` B monté immédiatement — corrigé : timer `pendingGuardCleanupTimer` et compteur `activeGuardOwnerCount` passés au scope module avec transfert propre de propriété du garde d'historique.
  - `[medium]` `[patch]` `apps/web/src/lib/telemetry.ts:293-299, 327-329, 376-383` (`E01-REQ-17`, `E01-REQ-18`, `OKR-1`, `OKR-2`) — `flushTelemetryBuffer({ preferBeacon: true })` par défaut était court-circuité par `if (isDefaultCall && flushInFlight) return false;` avant `trySendBeacon()`, retardant les événements ajoutés avant `pagehide`/`visibilitychange` — corrigé : `trySendBeacon()` exécuté avant le garde `flushInFlight` lorsque `preferBeacon` est vrai ; test ajouté dans `telemetry.test.ts` avec `vi.stubGlobal`.
  - `[low]` `[patch]` `apps/web/src/components/holdToRevealController.ts:42-43, 161-189` & `apps/web/src/components/HoldToReveal.tsx:83, 96` (`E01-REQ-16.1`) — `handleLostPointerCapture`/`handlePointerUp`/`handlePointerCancel` ignoraient `event?.pointerId` et `HoldToReveal.tsx` ne transmettait pas `event`, cassant la passation multi-pointeurs (re-masquage/scintillement sur `lostpointercapture`) — corrigé : ajout de `isStalePointerEvent` (fail-safe si `pointerId` absent ou actif) et `isHandingOffCapture` pendant `releaseCapture()`, transmission de `event` dans `HoldToReveal.tsx`, et assertions ajoutées dans `pwaAndPrimitives.test.ts`.
  - `[low]` `[patch]` `apps/web/src/components/AppShell.tsx:322-337` (`E01-REQ-15`, `ST-3`) — `<main>` sur `/room/:code` combinait `pointer-events-none` et `overflow-y-auto`, empêchant de faire défiler depuis le padding/les écarts `gap-2` sur petits écrans — corrigé : remplacé par `pointer-events-auto` (le fond est déjà couvert par un calque bloquant).
  - `[low]` `[defer]` `docker/Dockerfile:4` (`AGENTS.md`, `arch-spine-appli-jeux-soiree.md:164`) — écart documentaire « pnpm via Corepack » vs `npm install -g pnpm@12.30.1` — carried : déjà différé lors des passes précédentes et consigné dans `deferred:` (`node:26-alpine` n'embarque plus Corepack ; ne pas modifier les fichiers de gouvernance dans un patch code).

## Design Notes

- **Contrat télémétrie sans Zod côté client** : `packages/shared/src/contracts/telemetry.ts` utilise Zod pour le serveur ; `apps/web/src/lib/telemetry.ts` ne l'importe qu'en `import type` (depuis `@cdi/shared/telemetry` ou interfaces locales alignées) afin de garder le bundle web `0` octet de Zod.
- **Format JSONL journalier** : un fichier `telemetry-YYYY-MM-DD.jsonl` par jour UTC, lignes JSON autonomes, ajout atomique (`appendFile`), aucune réécriture de gros fichier en mémoire (adapté au plafond `256m`), purge des fichiers `> 30` jours déclenchée à la première écriture de chaque jour UTC.
- **Garde `popstate` dans `GameShell`** : même patron sûr que `AgeGate.tsx` (marqueur `cdiGameShellGuard` dans `history.state`, retrait propre à la confirmation de sortie).
- **Étapes `hitl` hors dépôt différées** : configuration de `/home/boule/docker/caddy/Caddyfile` + rechargement Caddy et validation mobile 4G réelle sur `https://cdi.bouletech.com` seront consignées en checklist finale dans `## Auto Run Result`.

## Verification

**Commands:**
- `pnpm build` -- expected: code 0, bundle client propre sans `zod`/`node:fs`/CDN, `dist/sw.js` sans `skipWaiting` forcé et pré-cachant `.woff2`, `taverne-scene.webp`, JS/CSS.
- `pnpm test` -- expected: code 0, toutes les suites `Vitest` vertes (dont `telemetry` shared + server + web, `activeGameRegistry`, `UpdateBanner`, `networkState`, `GameShell`, `HoldToReveal` `< 100 ms`, `INV-7`).
- `docker compose config` && `docker compose build` -- expected: code 0, 0 `ports:`, `caddy_net`, `256m`, `cpus:`, logs rotatifs.
- Test live local `node apps/server/dist/index.js` sur `127.0.0.1` (port éphémère) avec `TELEMETRY_DIR=/tmp/cdi-tel-test` -- expected: `POST /api/telemetry` `application/json` (`202`), `text/plain` (`202`), invalide (`400`), rafale (`429`), fichier JSONL créé avec `game_launch` anonymisé, `GET /` et `GET /room/ABCD` (`200 text/html`), puis arrêt propre et suppression de `/tmp/cdi-tel-test`.

## Auto Run Result

- Status: built
- **Résumé** : Livraison complète du ticket `1.3` — pré-cache PWA en mode `registerType: 'prompt'` (`injectRegister: null`, bandeau MAJ « Nouvelle version prête » différé hors partie active), dégradation hors-ligne locale (`diff-india`, `{totalCount}` dynamique) et écran dédié `/room/:code`, socle partagé `E03`/`E04` (`GameShell` plein écran avec gel reload SW, garde `popstate`, confirmation 1 tap et accessibilité modale + `HoldToReveal` `ST-5` `< 100 ms`), contrat Zod `.strict()` des 7 événements OKR + `POST /api/telemetry` (`application/json` et `text/plain`, `400`, `429`, JSONL rotatif `>= 30` j, anonymisé) + flush client `sendBeacon` / `fetch` keepalive, et stack Docker `cdi-app` seule (`node:26-alpine`, `caddy_net`, 0 `ports:`, `256m`, `cpus: "0.50"`, volume persistant télémétrie, logs `json-file` rotatifs).
- **Fichiers créés / modifiés** :
  - `packages/shared/src/contracts/telemetry.ts`, `telemetry.test.ts`, `packages/shared/package.json`, `packages/shared/src/index.ts` — Contrat Zod `.strict()` des 7 événements OKR et tests `Vitest`.
  - `apps/server/src/modules/telemetry/telemetryStore.ts`, `telemetryRoute.ts`, `telemetry.test.ts`, `apps/server/src/app.ts`, `apps/server/src/index.ts` — Route `POST /api/telemetry` (`application/json` & `text/plain`, `400`, `429`, JSONL rotatif `>= 30` j, `500` sans crash) et tests API.
  - `apps/web/vite.config.ts`, `apps/web/src/vite-env.d.ts`, `apps/web/package.json`, `pnpm-lock.yaml` — `injectRegister: null`, types PWA React, `workbox-window@7.4.1`.
  - `apps/web/src/components/Icons.tsx` — Ajout `WifiOffIcon`, `RefreshIcon`, `EyeIcon`, `EyeOffIcon` (SVG `24×24`, `strokeWidth="2.4"`).
  - `apps/web/src/features/pwa/activeGameRegistry.ts`, `pwaUpdateState.ts`, `usePwaUpdate.ts`, `UpdateBanner.tsx`, `networkState.ts`, `useOnlineStatus.ts`, `OfflineNotice.tsx`, `pwaAndPrimitives.test.ts` — Registre de partie active, bandeau MAJ différée, détection réseau, pastille hors-ligne locale et écran `/room/:code`.
  - `apps/web/src/components/gameShellState.ts`, `GameShell.tsx`, `holdToRevealController.ts`, `HoldToReveal.tsx` — Coquille partie plein écran et primitive `ST-5` (`< 100 ms`).
  - `apps/web/src/lib/telemetry.ts`, `telemetry.test.ts`, `apps/web/src/App.tsx`, `apps/web/src/components/AppShell.tsx`, `apps/web/src/features/catalog/GameDetailView.tsx` — Validation stricte cliente sans Zod, flush `sendBeacon` / `fetch` keepalive, intégration UI hors-ligne et verrous `inert`.
  - `.dockerignore`, `docker/Dockerfile`, `docker-compose.yml` — Image multi-stage `node:26-alpine` non-root et service `cdi-app` seul sans port hôte.
- **Bilan revue (`quick`, passe initiale, 8 constats)** : `patched`: 7 (`high`: 1, `medium`: 4, `low`: 2) | `deferred`: 1 (`low` — écart documentaire Corepack dans `AGENTS.md`/`arch-spine` car `node:26-alpine` n'embarque plus Corepack) | `rejected`: 0.
- **Bilan revue (`quick`, passe de suivi `followup_pass`, 8 constats)** : `patched`: 7 (`high`: 2, `medium`: 3, `low`: 2) | `deferred`: 1 (`low`, carried — écart documentaire Corepack) | `rejected`: 0.
- **Bilan revue (`quick`, passe de convergence `followup_pass`, 6 constats)** : `patched`: 5 (`high`: 1, `medium`: 2, `low`: 2) | `deferred`: 1 (`low`, carried — écart documentaire Corepack) | `rejected`: 0.
- **Follow-up review recommendation** : `true` — Passe de convergence ayant patché `high`: 1 (`usePwaUpdate.ts` : callback `onNeedReload` empêchant un rechargement forcé en partie active depuis un autre onglet), `medium`: 2 (`GameShell.tsx` : timer de nettoyage de garde d'historique partagé au scope module ; `telemetry.ts` : `preferBeacon` prioritaire même si un `fetch` est en vol) et `low`: 2 (`holdToRevealController.ts`/`HoldToReveal.tsx` : filtrage `pointerId` lors de la passation multi-pointeurs ; `AppShell.tsx` : `pointer-events-auto` sur `<main>` de `/room/:code`). Risque non vérifié automatiquement : comportement réel multi-onglets du listener Workbox `controlling` / `onNeedReload` et re-masquage multi-pointeurs sur navigateur tactile iOS/Android.
- **Vérifications exécutées (après correctifs de convergence)** :
  - `pnpm build` → code `0` (`dist/assets/index-CscaqHCJ.js` `314.35 kB` / `93.81 kB` gzip, `dist/sw.js` `25 entries / 697.83 KiB`).
  - `pnpm test` → code `0` (`79/79` tests : `@cdi/shared` 28, `@cdi/server` 17, `@cdi/web` 34).
  - Audit bundle client & `sw.js` → `AUDIT_CLEAN` (zéro `zod`, `node:fs`, `https://fonts.`, `registerSW.js` ; `25 entries / 697.83 KiB` pré-cachées ; `SKIP_WAITING` uniquement sur message explicite ; `denylist: [/^\/api(?:\/|$)/, /^\/socket\.io(?:\/|$)/]`).
  - `docker compose config --quiet` → code `0` (fichiers Docker inchangés depuis la passe initiale où `docker compose build` a réussi en `18.5s`).
  - Test live local (`127.0.0.1:34567`, `TELEMETRY_DIR=/tmp/cdi-tel-test`, exécuté en passe initiale puis arrêté et nettoyé ; code serveur inchangé depuis) → `/` `200 no-cache`, `/room/ABCD` `200 no-cache`, `POST /api/telemetry` JSON `202`, `text/plain` `202`, PII `400`, rafale `429`, JSONL anonymisé (`hasIp: false`).
- **Checklist `hitl` hors dépôt différée (à exécuter manuellement lors de la mise en ligne finale)** :
  1. Ajouter le bloc `cdi.bouletech.com { reverse_proxy cdi-app:3000 }` dans `/home/boule/docker/caddy/Caddyfile` et recharger Caddy (`docker exec caddy caddy reload --config /etc/caddy/Caddyfile`), puis démarrer `cdi-app` (`docker compose up -d`).
  2. Valider l'ouverture en 4G réelle sur mobile (`https://cdi.bouletech.com`) : délai `<= 15 s` jusqu'à une fiche de règle (`OKR-1` Bon), fonctionnement hors-ligne après 1er chargement (`/` et `/room/ABCD`) et bandeau MAJ différée.
- **Risques résiduels** :
  - Vérification DOM/navigateur réel (clavier virtuel, rotation, focus `GameShell`, `HoldToReveal` tactile iOS/Android, installation SW et `sendBeacon` réel) non exécutée en automatisé (suite `Vitest` Node uniquement).
  - Aucun déploiement `cdi-db` dans `E01` (réservé à `E02`).
