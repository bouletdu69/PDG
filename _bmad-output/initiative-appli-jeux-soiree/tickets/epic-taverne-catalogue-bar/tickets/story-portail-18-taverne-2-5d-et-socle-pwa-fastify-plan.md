---
title: "Portail 18+, Taverne 2.5D et socle PWA Fastify"
type: feature
ticket: '1'
created: '2026-12-21'
status: built
baseline_revision: 'ce17975b9f9ab7758bb8b244c371a6792096ba8c1585bb6f8a27332677598ef2'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: ["quick"]
review_loop_iteration: 0
followup_review_recommended: false
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-cel-shading-scene.jpg"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Traces:** `E01-REQ-01`, `E01-REQ-02`, `E01-REQ-03`, `E01-REQ-04`, `E01-REQ-05`, `E01-REQ-05.1`, `E01-REQ-06`, `E01-REQ-06.1`, `E01-REQ-06.2`, `INV-1`, `INV-2`, `INV-3`, `INV-6`, `OKR-1`

**Problem:** Le dépôt est entièrement greenfield (aucun code applicatif, aucun monorepo pnpm, aucun serveur Fastify ni client PWA). Tant que la compilation croisée de la stack (tâche 0), le portail `18+`, le shell Taverne 2.5D et le serveur Fastify SPA ne sont pas posés, `S2` et `S3` ne peuvent pas démarrer.

**Approach:** Initialiser le monorepo `pnpm` (`packages/shared`, `apps/server`, `apps/web`) en validant la compilation croisée complète (React 19, Vite, Tailwind v4, `vite-plugin-pwa`/Workbox, Fastify 5, `@fastify/static`, `@fastify/rate-limit`, Socket.IO, Better Auth, Drizzle, Zod, Vitest), convertir localement la scène cel-shading en WebP, implémenter le wrapper `storage` tolérant aux pannes, le portail `18+` préservant `/room/:code`, le QG Taverne 2.5D (3 zones verrouillées, polices `.woff2` locales, HUD invité, dock 1 tap à compteur dynamique) et le serveur Fastify validant `.env` par Zod avec fallback SPA excluant `/api/*` et `/socket.io/*` et en-têtes `Cache-Control` normatifs.

## Boundaries & Constraints

**Always:**
- `INV-1` (Gratuité totale) : aucun mur payant ni restriction commerciale.
- `INV-2` (Accès invité sans friction) : le QG et les zones restent accessibles sans compte (bouton HUD `INVITÉ` non bloquant).
- `INV-3` (Accès rapide 1 tap) : dock bas fixe (`QG`, `{totalCount} Jeux`, `Bar`) visible dès l'entrée dans le QG, compteurs interpolés dynamiquement depuis `packages/shared/src/catalog/`.
- `INV-6` (Avertissement majeur) : portail `18+` bloquant avant tout accès, affichant exactement « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » et conservant `/room/:code`.
- Polices `.woff2` locales exclusives (`@fontsource/nunito`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono`), zéro requête CDN externe, zéro emoji système dans l'UI (icônes SVG `24×24`, `strokeWidth="2.4"`).
- Tous les tokens `@theme` de `DESIGN.md`, colonne max `480px` sur grand écran, `prefers-reduced-motion`, cibles `48px` (principales) / `44px` (HUD secondaire), `touch-action: manipulation`, `overscroll-behavior: contain`.
- `trustProxy: true` dans Fastify, exclusion stricte de `/api/*` et `/socket.io/*` du fallback SPA et `navigateFallbackDenylist` Workbox, enveloppe d'erreur JSON `{ error: { code, message } }`.
- `.env` jamais lu/affiché/commité ; seul `.env.example` est versionné. Langue française pour l'UI, erreurs utilisateur et doc ; anglais pour le code, fichiers et routes.
- Dépendance unidirectionnelle stricte : `apps/web` et `apps/server` dépendent de `packages/shared`, jamais l'inverse.

**Never:**
- Ne pas implémenter le catalogue complet des 30 jeux, la recherche normalisée, les Fiches Jeu, l'ardoise Le Bar détaillée, le garde-fou `INV-7` ni le tampon `OKR-1` (réservé au ticket `1.2`).
- Ne pas implémenter le pré-cache offline complet de production, la coquille partie plein écran `E03`/`E04`, la primitive *hold-to-reveal*, l'endpoint `POST /api/telemetry` ni `docker-compose.yml`/Caddy (réservé au ticket `1.3`).
- Ne pas connecter `cdi-db` ni exposer de routes `/api/auth/*` fonctionnelles (réservé à `E02`) ; ne pas modifier les bases ni services tiers du Netcup ; ne pas utiliser `ports:` dans Docker.
- Ne pas persister le refus « Moins de 18 ans » dans `localStorage`/`sessionStorage`.
- Ne pas pousser sur `main` ni pousser vers le remote.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
| --- | --- | --- | --- | --- |
| E01-REQ-01 | Porte technique monorepo | `pnpm build` sur le workspace `shared` + `server` + `web` | Compilation croisée et génération bundle PWA réussies ; versions exactes ou repli LTS consigné dans `arch-spine` | Échec bloquant si `peerDependencies` ou `tsc` incompatibles sans repli LTS validé |
| E01-REQ-02 | Première visite sans accord `18+` | `GET /` avec stockage vide | Portail `18+` (`role="dialog"`, `aria-modal="true"`) bloquant, mention légale, ignore tap extérieur et Retour | Aucun crash |
| E01-REQ-02 | Stockage navigateur bloqué | `localStorage` lève `SecurityError`/`QuotaExceededError` | Wrapper `storage` bascule silencieusement sur `sessionStorage` puis mémoire ; validation `18+` fonctionne sur la session | Jamais d'exception non attrapée |
| E01-REQ-03 | Lien profond QR avant `18+` | Ouverture de `/room/ABCD` sans accord `18+`, clic « J'ai 18 ans — Entrer » | Accord mémorisé via `storage` ; affichage direct de la destination `/room/ABCD` sans retour forcé vers `/` | Conserve l'URL et le code salon normalisé |
| E01-REQ-04 | Refus mineur réversible | Clic « Moins de 18 ans », puis retour discret ou rechargement | Écran neutre sans lien jeu/Bar ; aucune clé de refus persistée ; rechargement ou retour réaffiche le portail `18+` | Aucune persistance du refus |
| E01-REQ-05 | Affichage Taverne 2.5D | QG ouvert sur `375×667`, `430×932` et `1024px` | Scène WebP locale `756×1344`, 3 repères (`Le Bar`, `Table`, `Canapé`) et hitboxes verrouillés sans collision HUD/dock, colonne `480px` sur large écran, 0 requête CDN | Dégradation douce si image lente (fond `#181423`) |
| E01-REQ-05.1 | Accessibilité et mouvement réduit | `prefers-reduced-motion: reduce`, navigation clavier | Animations d'ambiance coupées ; `:focus-visible` ambre `3px` ; cibles `>= 48px` (`>= 44px` HUD) | Aucune trap de focus bloquante hors portail `18+` |
| E01-REQ-06 | Fallback SPA et exclusions | `GET /`, `GET /room/ABCD`, `GET /api/unknown`, `GET /socket.io/test` | `/` et `/room/ABCD` renvoient `200 text/html` (`index.html`) ; `/api/unknown` renvoie `404` JSON `{ error: { code, message } }` ; `/socket.io/*` exclu du fallback SPA (`404` JSON ou réponse non-HTML) | `trustProxy: true` actif |
| E01-REQ-06.1 | En-têtes de cache HTTP | `GET /assets/<bundle>`, `/index.html`, `/manifest.webmanifest`, `/sw.js` | `/assets/*` → `Cache-Control: public, max-age=31536000, immutable` ; `index.html`, `manifest.webmanifest`, `sw.js` → `Cache-Control: no-cache` | Jamais de cache `immutable` sur `sw.js`/`index.html` |
| E01-REQ-06.2 | `.env` manquant ou invalide | Lancement serveur avec `PORT=abc` ou `DATABASE_URL` invalide ou `NODE_ENV` manquant | Arrêt immédiat avec code de sortie non nul et message Zod explicite listant les clés invalides (sans fuiter les secrets) | `process.exit(1)` |

</intent-contract>

## Code Map

- `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example` -- Racine du monorepo pnpm, scripts `build`/`test`/`dev`, configuration TypeScript partagée et modèle des variables d'environnement (11 clés obligatoires/standard + 3 optionnelles).
- `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts` -- Paquet partagé (exports types, schémas Zod env, enveloppe d'erreur, types & compteurs dynamiques du catalogue).
- `packages/shared/src/env.ts` -- Schéma Zod de validation de l'environnement serveur (`serverEnvSchema`, `parseServerEnv`) masquant les valeurs secrètes dans les messages d'erreur.
- `packages/shared/src/errors.ts` -- Enveloppe canonique `ApiErrorPayload` (`{ error: { code, message } }`).
- `packages/shared/src/catalog/types.ts`, `packages/shared/src/catalog/index.ts` -- Types `GameZone`, `DifficultyLevel`, `GameMode`, `GameEntry`, `RecipeEntry`, liste typée initiale `CATALOG_GAMES` et fonction `getCatalogCounts()` (prêts à être remplis en `S2` sans changer le dock ni la UI).
- `apps/server/package.json`, `apps/server/tsconfig.json`, `apps/server/src/index.ts`, `apps/server/src/app.ts` -- Serveur Fastify 5 (`trustProxy: true`, `@fastify/rate-limit`, `@fastify/static`, en-têtes `Cache-Control`, fallback SPA strictement hors `/api/*` et `/socket.io/*`, route `GET /api/health` minimale pour diagnostic local).
- `apps/server/src/stack-check.ts` -- Vérification de compilation croisée (tâche 0) typant `drizzle-orm`, `better-auth`, `socket.io` et `zod` sans ouverture réseau ni connexion DB.
- `apps/server/src/app.test.ts` -- Tests `Vitest` HTTP/Fastify (fallback `/`, `/room/ABCD`, `404` JSON `/api/unknown`, exclusion `/socket.io/*`, en-têtes `Cache-Control`, `trustProxy`, validation Zod négative).
- `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html` -- Config Vite + React 19 + Tailwind v4 + `vite-plugin-pwa` (`navigateFallback: '/index.html'`, `navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//]`, `registerType: 'prompt'`, aucun `skipWaiting`).
- `apps/web/public/images/taverne-scene.webp` -- Asset local converti depuis `_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-cel-shading-scene.jpg` (~80–180 Ko).
- `apps/web/src/styles/index.css` -- Tokens `@theme` complets de `DESIGN.md`, imports `@fontsource/*` locaux (`.woff2`), ombres dures, enfoncement mécanique, `prefers-reduced-motion`, `safe-area-inset-*`.
- `apps/web/src/lib/storage.ts`, `apps/web/src/lib/storage.test.ts` -- Wrapper tolérant aux pannes (`localStorage` → `sessionStorage` → mémoire) réutilisé par `S2`, `S3`, `E02`–`E04`.
- `apps/web/src/components/Icons.tsx` -- Icônes SVG sur mesure (`viewBox="0 0 24 24"`, `strokeWidth="2.4"`, `strokeLinecap="round"`, `strokeLinejoin="round"`), zéro emoji.
- `apps/web/src/features/gate/AgeGate.tsx` -- Portail `18+` (`ST-1`, `INV-6`, `role="dialog"`, `aria-modal="true"`, ignore tap extérieur et `popstate`/Escape, état refus neutre réversible non persisté).
- `apps/web/src/features/tavern/TavernScene.tsx` -- Scène Taverne 2.5D à repère verrouillé (`756×1344`), 3 zones tactiles (`Le Bar`, `Table`, `Canapé`) et mini-animations cel-shading sobres coupées sous `prefers-reduced-motion`.
- `apps/web/src/components/AppShell.tsx` -- Colonne `480px`, HUD (`18+ · La Taverne` + bouton `INVITÉ`), dock bas 1 tap (`QG`, `{totalCount} Jeux`, `Bar`) avec tiroirs provisoires sobres/honnêtes prêts pour `S2`.
- `apps/web/src/App.tsx`, `apps/web/src/main.tsx` -- Routage SPA minimal (`/` et `/room/:code` préservé après portail `18+`).
- `apps/web/src/features/gate/AgeGate.test.tsx` (ou test logique pur + DOM) -- Tests `Vitest` de la logique `storage`, routage `/room/:code` et portail `18+`.
- `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md` -- Mise à jour du tableau `Stack` uniquement si un repli LTS est nécessaire.

## Tasks & Acceptance

**Execution:**
- [x] `apps/web/public/images/taverne-scene.webp` -- Convertir localement `taverne-cel-shading-scene.jpg` en WebP optimisé (`~80–180 Ko`, `756×1344`) via `uv run --with pillow` -- Évite de charger un JPEG de 846 Ko et prépare le pré-cache `S3`.
- [x] `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, `.gitignore` -- Créer la configuration racine du monorepo pnpm, le fichier `.env.example` (11 clés de base + `PUBLIC_RELEASE`, `INV7_BLACKLIST_PATH`, `TELEMETRY_DIR`) et s'assurer que `.gitignore` ignore `node_modules`, `dist`, `.env` -- Pose la porte technique `E01-REQ-01`.
- [x] `packages/shared/*` -- Implémenter `env.ts` (validation Zod sans fuite de secret), `errors.ts`, `catalog/types.ts` et `catalog/index.ts` (types + `CATALOG_GAMES` minimal typé vide + `getCatalogCounts()`, prêt pour `S2` sans jeux fictifs) -- Respecte la dépendance unidirectionnelle et les compteurs dynamiques.
- [x] `apps/server/*` -- Implémenter `app.ts` (`trustProxy: true`, `@fastify/rate-limit`, `@fastify/static`, `Cache-Control` différencié, `GET /api/health`, fallback SPA excluant `/api/*` et `/socket.io/*` avec `404` JSON), `index.ts` (chargement `.env` facultatif local via Node/dotenv natif ou `process.env`, validation Zod + `process.exit(1)` explicite) et `stack-check.ts` (compilation croisée Drizzle/Better Auth/Socket.IO/Zod) -- Valide `E01-REQ-01` et `E01-REQ-06*`.
- [x] `apps/web/*` -- Configurer Vite 8 + React 19 + Tailwind v4 + `vite-plugin-pwa` (Workbox sans `skipWaiting`, denylist `/api/` et `/socket.io/`), embarquer `@fontsource/nunito`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono`, poser `DESIGN.md` dans `@theme`, implémenter `storage.ts`, `Icons.tsx`, `AgeGate.tsx`, `TavernScene.tsx`, `AppShell.tsx` et `App.tsx` (`/`, `/room/:code`, états tiroirs de transition propres prêts pour `S2`) -- Livre `E01-REQ-02` à `E01-REQ-05.1`.
- [x] `packages/shared/src/*.test.ts`, `apps/server/src/app.test.ts`, `apps/web/src/lib/storage.test.ts`, `apps/web/src/features/gate/ageGateState.test.ts` -- Couvrir par `Vitest` la validation Zod env, l'enveloppe erreur, le fallback SPA & exclusions `/api/*` et `/socket.io/*`, les en-têtes `Cache-Control`, le wrapper `storage` (avec `localStorage` bloqué) et la logique du portail `18+` + `/room/:code` -- Prouve la matrice I/O.
- [x] Vérification complète tâche 0 & live -- Exécuter `pnpm install`, `pnpm build`, `pnpm test`, démarrer le serveur compilé sur `127.0.0.1` (port éphémère de test avec env synthétique sans toucher `.env`), vérifier HTTP `200`/`404`/en-têtes/démarrage négatif Zod puis arrêter le serveur ; si un repli LTS a été requis, consigner la modification dans le tableau `Stack` de `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`.

**Acceptance Criteria:**
- `E01-REQ-01`: LORSQUE `pnpm build` est exécuté à la racine, le monorepo doit compiler ensemble `packages/shared`, `apps/server` (incluant les types Drizzle, Better Auth, Socket.IO, Zod) et `apps/web` (incluant `vite-plugin-pwa`/Workbox) sans erreur.
- `E01-REQ-02`: LORSQUE le visiteur ouvre `/` sans accord `18+` mémorisé (y compris si `localStorage` lève une erreur), le client doit afficher le portail bloquant `role="dialog"` `aria-modal="true"` avec la mention sanitaire légale exacte et utiliser le repli `storage`.
- `E01-REQ-03`: LORSQUE le visiteur ouvre `/room/ABCD` puis valide « J'ai 18 ans — Entrer », le client doit mémoriser l'accord et afficher directement la destination `/room/ABCD` sans nouveau scan.
- `E01-REQ-04`: SI le visiteur clique « Moins de 18 ans », ALORS le client doit afficher un écran neutre sans lien jeu/Bar avec retour discret et sans persister le refus entre rechargements.
- `E01-REQ-05`: LORSQUE le QG s'ouvre après validation `18+`, le client doit afficher la scène WebP locale à 3 zones (`Le Bar`, `Table`, `Canapé`), le HUD (`18+ · La Taverne`, bouton `INVITÉ`), le dock bas 1 tap (`QG`, `{totalCount} Jeux`, `Bar`) interpolé depuis `packages/shared/src/catalog/`, et 0 requête CDN externe ni emoji système.
- `E01-REQ-05.1`: Le client doit limiter la largeur à `480px` sur grand écran, maintenir les 3 zones tactiles sans collision HUD/dock de `375×667` à `430×932`, respecter `prefers-reduced-motion: reduce`, les cibles `48px`/`44px` et `role="dialog"` / `aria-modal="true"` sur le portail.
- `E01-REQ-06`: LORSQUE Fastify démarre avec un environnement valide, il doit activer `trustProxy: true` et servir `index.html` sur `/` et `/room/:code` tout en excluant strictement `/api/*` et `/socket.io/*` (`404` JSON `{ error: { code, message } }` sur `/api/unknown`).
- `E01-REQ-06.1`: Fastify doit servir `/assets/*` avec `Cache-Control: public, max-age=31536000, immutable` et `index.html`, `manifest.webmanifest`, `sw.js` avec `Cache-Control: no-cache`.
- `E01-REQ-06.2`: SI une variable d'environnement échoue au schéma Zod, ALORS le processus serveur doit s'arrêter immédiatement avec un code de sortie non nul et un message d'erreur explicite sans exposer de valeur secrète.

## Implementation Notes

- **Porte technique tâche 0 (versions retenues, aucun repli LTS nécessaire)** : `typescript@7.1.2`, `vite@8.4.4`, `@vitejs/plugin-react@6.3.1` (aligné sur Vite 8), `react@19.3.1`, `tailwindcss@4.3.5`, `@tailwindcss/vite@4.3.5`, `vite-plugin-pwa@2.0.0`, `fastify@5.12.10`, `@fastify/static@11.0.0`, `@fastify/rate-limit@11.3.1`, `socket.io@4.8.4`, `better-auth@1.7.31`, `drizzle-orm@0.45.4`, `zod@4.6.7`, `vitest@5.1.2`, `@fontsource/nunito@5.3.1`, `@fontsource/dm-sans@5.3.1`, `@fontsource/jetbrains-mono@5.3.1`. `pnpm 12.30.1` / Node hôte `v22.24.0`. Aucune modification de `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md` requise.
- **Asset WebP local** : `apps/web/public/images/taverne-scene.webp` converti depuis `taverne-cel-shading-scene.jpg` (`756×1344`, WebP qualité 82, `150 Ko`).
- **Note pour `S2` (`1.2`) et `S3` (`1.3`)** : `@fastify/rate-limit` est enregistré en `global: false` (avec `statusCode: 429` dans `errorResponseBuilder`) afin de ne jamais throttler les assets statiques ni `/api/health` ; activer `config: { rateLimit: ... }` explicitement sur `POST /api/telemetry` (`1.3`), `/api/auth/*` (`E02`) et les endpoints de salons (`E04`). Importer côté client exclusivement depuis `@cdi/shared/catalog` pour garder le bundle PWA dépourvu de `zod` et des métadonnées serveur.

## Plan Change Log

## Review Triage Log

### 2026-12-21 — Review pass
- verdicts: 14 findings — high 2, medium 9, low 3, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `AppShell.tsx:3` & `packages/shared/package.json` — bundle client embarque `zod` et des libellés serveur (`POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `INV7_BLACKLIST_PATH`, `URL PostgreSQL requise`) via import du barrel racine `@cdi/shared` sans `"sideEffects": false` — corrigé : import depuis `@cdi/shared/catalog` + `"sideEffects": false` dans `packages/shared/package.json` ; bundle ramené de `319.09 kB` (`96.64 kB` gzip) à `241.90 kB` (`74.87 kB` gzip) et `CLIENT_BUNDLE_CLEAN`.
  - `[high]` `[patch]` `apps/server/src/app.ts:57-61` — `@fastify/rate-limit` global (`120 req/min/IP`) bloque les assets statiques PWA et `/api/health` derrière Wi-Fi partagé + `trustProxy: true` — corrigé : `global: false` + `statusCode: 429` dans `errorResponseBuilder` + test couvrant les assets/health non throttlés et une route opt-in limitée à `429`.
  - `[medium]` `[patch]` `apps/server/src/index.ts:23-24` — `HOST` et `WEB_DIST_DIR` lus hors validation Zod — corrigé : ajoutés optionnels dans `serverEnvSchema`, consommés via `env.HOST` / `env.WEB_DIST_DIR` et documentés commentés dans `.env.example`.
  - `[medium]` `[patch]` `packages/shared/src/env.ts:53-56` — secrets/identifiants DB composés uniquement d'espaces acceptés — corrigé : `.trim()` chaîné avant `.min(1)` sur `BETTER_AUTH_SECRET`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` + tests unitaires et CLI négatif.
  - `[medium]` `[patch]` `apps/web/src/lib/storage.ts:54-110` — valeur obsolète conservée sur palier supérieur lors d'un `QuotaExceededError` en `setItem` et `getActiveTier()` faux (`'memory'`) sur stockage vide sain — corrigé : `removeItem(key)` best-effort en repli dans `setItem`, conservation du plus haut palier lisible dans `getItem` + 2 tests unitaires.
  - `[medium]` `[patch]` `apps/web/src/features/gate/AgeGate.tsx:25-62` — entrées `/room/:code` dupliquées dans `window.history` (StrictMode / après validation) — corrigé : garde `!window.history.state?.cdiAgeGateGuard` avant `pushState` et nettoyage via `replaceState` à la confirmation.
  - `[low]` `[patch]` `apps/web/src/features/gate/AgeGate.tsx:32-47` — trap de focus `Tab` ne ramène pas le focus revenu depuis l'extérieur de `cardRef` — corrigé : redirection vers `first` / `last` quand `!cardRef.current.contains(document.activeElement)`.
  - `[medium]` `[patch]` `apps/web/src/features/tavern/TavernScene.tsx:175-216` — doubles boutons focusables avec `aria-label` identiques par zone (6 arrêts clavier au lieu de 3) — corrigé : `tabIndex={-1}` et `aria-hidden="true"` sur les hitboxes pointeur uniquement.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:86,114-152` — scène encore cliquable/focusable sous tiroir et `/room/:code`, absence de voile sur `/room/:code`, `.tavern-fx-layer` non assombri — corrigé : `inert` + `aria-hidden` sur `<TavernScene>` lorsque `dimmed`, voile `bg-ink-outline/45` sous la carte `/room/:code`, `opacity-35 brightness-50` sur `.tavern-fx-layer`.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:84,114-152` — carte `/room/:code` rognée en paysage mobile faible hauteur (`667×375`) — corrigé : `<main>` en `overflow-y-auto py-2` et `<section>` centrée par `my-auto`.
  - `[medium]` `[patch]` `apps/web/src/features/tavern/TavernScene.tsx:55-63` & `apps/web/src/lib/sceneProjection.ts:112-125` — `safeBounds` figé ignorant `env(safe-area-inset-*)` et chevauchement vertical possible des repères sur faible hauteur (`480×360`) — corrigé : `readSafeAreaInsets()` via sonde CSS + `resolvePinPositions()` imposant un espacement minimal (`>= 52px`) + test unitaire `480×360` et `667×375`.
  - `[low]` `[patch]` `apps/web/src/styles/index.css:301-307` & `TavernScene.tsx:83-85` — `prefers-reduced-motion: reduce` ne coupait pas la transition/scale de l'image de scène — corrigé : classe `.tavern-scene-img` (sans `scale-[1.03]`) neutralisée dans `@media (prefers-reduced-motion: reduce)`.
  - `[medium]` `[patch]` `apps/web/vite.config.ts:38` — `navigateFallbackDenylist` manquait `/api` et `/socket.io` sans slash final — corrigé : `[/^\/api(?:\/|$)/, /^\/socket\.io(?:\/|$)/]`.
  - `[low]` `[patch]` `apps/web/vite.config.ts:39` — entrée `icons/icon.svg` dupliquée dans `precacheAndRoute` de `sw.js` — corrigé : `svg` retiré de `globPatterns` (`ICON_SVG_PRECACHE_COUNT=1`).

### 2026-12-21 — Follow-up review pass
- verdicts: 7 findings — high 0, medium 6, low 1, false 0, maybe-false 0
- findings:
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:89-266` — tiroir modal (`role="dialog"`, `aria-modal="true"`) n'appliquait `inert` qu'à `<TavernScene>` sans masquer `<header>`, `<main>` ni `<nav>`, et ne déplaçait/piégeait/restaurait pas le focus clavier — corrigé : `inert={Boolean(activeDrawer)}` + `aria-hidden` sur `<header>`, `<main>` et `<nav>`, focus initial sur `closeBtnRef`, trap `Tab`/`Shift+Tab` dans `drawerRef`, et restauration du focus à la fermeture.
  - `[medium]` `[patch]` `apps/web/src/features/gate/AgeGate.tsx:56-75` — correction incomplète du log précédent : `replaceState(null, ...)` à la confirmation laissait une entrée d'historique dupliquée (`/room/:code` ou `/`) empêchant le premier appui sur Retour de quitter l'app — corrigé : `pushedByMountRef` + `confirmingRef` + `window.history.back()` sur la garde poussée par ce montage (attente `popstate` avec timeout de secours `120 ms`), repli `replaceState` uniquement si la garde venait d'un rechargement.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:120` — `<main>` sur `/room/:code` utilisait `top-20 bottom-24` figés sans `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` — corrigé : `top: calc(max(12px, env(safe-area-inset-top)) + 56px)` et `bottom: calc(max(14px, env(safe-area-inset-bottom)) + 60px)`.
  - `[medium]` `[patch]` `apps/web/src/components/AppShell.tsx:255-261` — bouton `Retour à la Taverne` dans les tiroirs fermait seulement le tiroir sur `/room/:code` au lieu de naviguer vers `/` — corrigé : appelle `if (isRoomRoute) onNavigateHome()` après `setActiveDrawer(null)` (aligné sur le bouton `QG`).
  - `[medium]` `[patch]` `apps/web/src/features/tavern/TavernScene.tsx:78` & `apps/web/src/lib/sceneProjection.ts:132` — `minVerticalGap = 52` ne laissait que `4px` (`0px` visuel avec l'ombre dure `4px` de `cel-outline-sm`) sur paysage court (`480×360`, `667×375`) — corrigé : `minVerticalGap = 60` (`48 + 4 + 8 = 60px`, conforme à `{spacing.2}` de `DESIGN.md`) + test `sceneProjection.test.ts` mis à jour.
  - `[medium]` `[patch]` `apps/server/src/app.ts:14` — `/registerSW.js` (non hashé, injecté par `vite-plugin-pwa`) absent de `NO_CACHE_FILES`, servi en `max-age=86400` — corrigé : ajouté à `NO_CACHE_FILES` + test `app.test.ts` et vérification HTTP live.
  - `[low]` `[patch]` `packages/shared/src/env.ts:43-60` — `NODE_ENV`, `HOST`, `WEB_DIST_DIR` et `PUBLIC_RELEASE` émettaient des messages d'erreur Zod v4 par défaut en anglais — corrigé : messages en français ajoutés + test `env.test.ts` et vérification CLI négative.

## Design Notes

- **Repère de scène verrouillé (`756×1344`) :** `TavernScene` place un calque `div` / `svg` aux mêmes proportions `756/1344` que `taverne-scene.webp` avec projection mathématique `cover` (`xMidYMid slice`) pour calculer en CSS `%` la position visible exacte des 3 zones (`Le Bar`, `Table`, `Canapé`) et des mini-animations (flamme, braises, lanternes, mousse, éclat tchin, `z` du chat), avec bornage vertical entre HUD haut et dock bas afin d'éviter toute collision sur `375×667`, `430×932` et `480×*`.
- **Compteur dynamique prêt pour `S2` :** `packages/shared/src/catalog/index.ts` exporte `CATALOG_GAMES: readonly GameEntry[] = []` et `getCatalogCounts(games = CATALOG_GAMES)` renvoyant `{ totalCount, playableCount }`. Le dock affiche `${totalCount} Jeux` (`0 Jeux` tant que `S2` n'a pas importé les 30 jeux Discord — aucun jeu fictif inventé ni valeur figée `30`).
- **Tiroirs légers en attente de `S2` :** cliquer sur `Le Bar`, `Table`, `Canapé`, `{totalCount} Jeux` ou `INVITÉ` ouvre un unique tiroir `modal-drawer` cel-shading fidèle à `DESIGN.md` indiquant sobrement l'état transitoire (ex. « L'ardoise du Bar arrive bientôt. » pour Le Bar, « Catalogue en préparation. » pour Jeux, « Invité · Tout est ouvert » pour Profil). Aucun double empilement.
- **Validation `.env` sans secret dans les logs :** `parseServerEnv` formate uniquement `issue.path.join('.')` et `issue.message` (jamais `issue.received` ni la valeur brute). Les 11 clés standard sont validées : `NODE_ENV` (`development`/`production`/`test`), `PORT` (entier `1..65535`), `APP_URL` et `BETTER_AUTH_URL` (URL http/https), `DATABASE_URL` (URL `postgres://`/`postgresql://`), `BETTER_AUTH_SECRET`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` (chaînes non vides), `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` (chaînes optionnelles, vides admises avant `E02`). Clés optionnelles : `PUBLIC_RELEASE` (`'true'`/`'false'`), `INV7_BLACKLIST_PATH`, `TELEMETRY_DIR`.
- **Compatibilité Node 22 hôte / Node 26 Docker :** l'hôte dispose de `node v22.24.0` et `pnpm 12.30.1`. Utiliser uniquement des API standard Node 22+ compatibles Node 26 (pas d'API exclusive à Node 26). En cas d'échec de `peerDependencies` sur `typescript@7.1.x`, `vite@8.x`, `vite-plugin-pwa@2.x`, `vitest@5.x` ou `zod@4.x`, appliquer un repli LTS ciblé et documenter immédiatement dans `arch-spine-appli-jeux-soiree.md`.
- **Tests `apps/web` :** préférer une séparation pure des helpers (`storage.ts`, `ageGateState.ts`, `sceneProjection.ts`, `routeParser.ts`) testables directement sous `Vitest` sans alourdir la stack avec `jsdom`/`playwright` si non nécessaire ; utiliser `node` environment par défaut pour les tests rapides et fiables.

## Verification

**Commands:**
- `pnpm build` -- expected: code 0, artefacts générés dans `packages/shared/dist`, `apps/server/dist`, `apps/web/dist` (incluant `manifest.webmanifest`, `sw.js`, `images/taverne-scene.webp` et `.woff2` locaux).
- `pnpm test` -- expected: code 0, toutes les suites `Vitest` passent (`packages/shared`, `apps/server`, `apps/web`).
- Test HTTP live local sur `127.0.0.1:<port>` (serveur compilé démarré avec variables synthétiques, puis arrêté) -- expected: `GET /` `200 text/html` (`no-cache`), `GET /room/ABCD` `200 text/html` (`no-cache`), `GET /manifest.webmanifest` et `/sw.js` `no-cache`, `GET /assets/*` `public, max-age=31536000, immutable`, `GET /api/unknown` `404 application/json` (`{ error: { code, message } }`), `GET /socket.io/test` non-HTML (`404`).
- Test négatif Zod CLI : `node apps/server/dist/index.js` avec `PORT=invalid` -- expected: exit non nul et message Zod explicite sans secret.
- Audit assets/CDN : `grep -rnE "fonts\.googleapis|fonts\.gstatic|cdn\." apps/web/index.html apps/web/src apps/web/dist` -- expected: 0 résultat.

## Auto Run Result

- Status: built
- **Résumé** : Monorepo `pnpm` initialisé (`@cdi/shared`, `@cdi/server`, `@cdi/web`) avec compilation croisée validée sans repli LTS, scène cel-shading convertie en WebP local (`150 Ko`), wrapper `storage` résilient (`localStorage` → `sessionStorage` → mémoire), portail majeur `18+` (`ST-1`, `INV-6`) conservant `/room/:code` et ne persistant jamais le refus, QG Taverne 2.5D (3 zones verrouillées sur `756×1344`, polices `.woff2` locales, HUD invité, dock 1 tap à compteur dynamique) et serveur Fastify 5 (`trustProxy: true`, `@fastify/rate-limit` opt-in par route, validation Zod stricte en français sans fuite de secrets, fallback SPA excluant `/api/*` et `/socket.io/*`, en-têtes `Cache-Control` normatifs incluant `/registerSW.js`).
- **Fichiers créés / modifiés** :
  - Racine : `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `.env.example`
  - `packages/shared/` : `package.json`, `tsconfig.json`, `src/index.ts`, `src/env.ts` (messages FR ajoutés), `src/errors.ts`, `src/catalog/types.ts`, `src/catalog/index.ts`, `src/env.test.ts`, `src/catalog/index.test.ts`
  - `apps/server/` : `package.json`, `tsconfig.json`, `src/app.ts` (`/registerSW.js` en `no-cache`), `src/index.ts`, `src/stack-check.ts`, `src/app.test.ts`
  - `apps/web/` : `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `public/images/taverne-scene.webp`, `public/icons/icon.svg`, `src/main.tsx`, `src/App.tsx`, `src/styles/index.css`, `src/components/Icons.tsx`, `src/components/AppShell.tsx` (`inert` + focus trap/restore, safe-area `/room/:code`, `Retour à la Taverne`), `src/lib/storage.ts`, `src/lib/routeParser.ts`, `src/lib/sceneProjection.ts` (`minVerticalGap = 60`), `src/features/gate/ageGateState.ts`, `src/features/gate/AgeGate.tsx` (retrait garde `history.back()`), `src/features/tavern/TavernScene.tsx` (`minVerticalGap = 60`), `src/lib/storage.test.ts`, `src/lib/routeParser.test.ts`, `src/lib/sceneProjection.test.ts`, `src/features/gate/ageGateState.test.ts`
- **Bilan revue initiale (`quick`, 14 constats)** : `patched`: 14 (`high`: 2, `medium`: 9, `low`: 3) | `deferred`: 0 | `rejected`: 0.
- **Bilan passe de suivi (`quick`, `followup_pass: true`, 7 constats)** : `patched`: 7 (`high`: 0, `medium`: 6, `low`: 1) | `deferred`: 0 | `rejected`: 0.
- **Follow-up review recommendation** : `false` — aucun constat `high` patché sur cette passe de suivi (`high`: 0, `medium`: 6, `low`: 1) ; le code a convergé.
- **Vérifications exécutées** :
  - `pnpm build` → code `0` (`@cdi/shared`, `@cdi/server`, `@cdi/web`, `dist/sw.js` `25 entries / 618.64 KiB`, `index-YN_ByC1E.js` `243.30 kB / 75.12 kB gzip`, `dist/registerSW.js` `0.13 kB`).
  - `pnpm test` → code `0` (`37/37` tests : `@cdi/shared` 11, `@cdi/server` 11, `@cdi/web` 15).
  - Test négatif Zod CLI (`NODE_ENV=staging`) → code de sortie `1`, message français `- NODE_ENV: Doit valoir "development", "production" ou "test"` sans fuite de secret.
  - Smoke-test HTTP live sur `127.0.0.1:44125` (arrêté proprement) → `/` et `/room/ABCD` `200 text/html` (`no-cache`), `/manifest.webmanifest`, `/sw.js` et `/registerSW.js` `200` (`no-cache`), `/assets/index-YN_ByC1E.js` `200` (`public, max-age=31536000, immutable`), `/api/unknown` et `/socket.io/test` `404 application/json`.
  - Audit CDN → `CDN_CLEAN` (0 référence `fonts.googleapis`/`fonts.gstatic`/`cdn.`).
- **Risques résiduels** :
  - Rendu visuel et comportements tactiles (`375×667`, `430×932`, `667×375` paysage, `1024px`, clavier virtuel, `env(safe-area-inset-*)` réel et `popstate` mobile après `history.back()`) à valider sur navigateur réel / émulateur mobile avant merge.
  - Les routes `/api/auth/*`, `/api/telemetry`, le catalogue des 30 jeux et la base `cdi-db` restent hors périmètre de `1.1` (couverts par `1.2`, `1.3`, `E02`, `E04`).
