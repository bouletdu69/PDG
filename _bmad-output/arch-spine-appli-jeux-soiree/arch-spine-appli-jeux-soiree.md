---
title: "Architecture globale — La Taverne (PWA jeux de soirée)"
template: arch-spine
label: "Architecture Spine"
version: 1.1.0
category: delivery
status: final
created: "2026-12-21"
updated: "2026-12-21"
sources:
  - "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "../ux-system-appli-jeux-soiree/ux-system-appli-jeux-soiree.md"
  - "../ux-system-appli-jeux-soiree/DESIGN.md"
  - "../ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "../backup-discord-jeux.md"
---

# Architecture globale — La Taverne (PWA jeux de soirée)

> **Décision centrale :** **monolithe modulaire TypeScript** (PWA offline-first React/Vite + serveur autoritatif Fastify / Better Auth / Socket.IO + paquet partagé `packages/shared`) déployé en **2 conteneurs Docker** (`cdi-app` + `cdi-db` PostgreSQL 18 Alpine) sur l'hôte Netcup existant derrière Caddy (`https://cdi.bouletech.com`), sans port hôte publié et à **`0 €/mois`** de coût marginal en V1.

## Table des matières

- [Contexte et invariants hérités](#contexte-et-invariants-hérités) — terrain Netcup/Docker/UFW et renvois vers le PRD
- [Radar de couplage](#radar-de-couplage) — signaux transverses extraits des épiques `E01` à `E04`
- [Paradigme et frontières](#paradigme-et-frontières) — monolithe modulaire PWA + serveur autoritatif et diagramme de dépendances
- [Invariants et décisions](#invariants-et-décisions) — décisions architecturales `AD-1` à `AD-9` vérifiées contre les OKRs et invariants
- [Conventions de cohérence](#conventions-de-cohérence) — routage, Service Worker, cache HTTP, nommage, erreurs et tests
- [Stack](#stack) — versions vérifiées en décembre 2026 et porte de compatibilité
- [Structure initiale et exploitation](#structure-initiale-et-exploitation) — déploiement Netcup/Caddy, `healthcheck`, migrations, sauvegardes et arborescence
- [Index des contrats](#index-des-contrats) — pointeurs vers les contrats partagés par épique
- [Carte des capacités](#carte-des-capacités) — pont entre `E01`–`E04`, modules et décisions `AD-n`
- [Décisions explicitement différées](#décisions-explicitement-différées) — périmètre renvoyé aux conceptions d'épique
- [Questions ouvertes](#questions-ouvertes) — prérequis techniques et renvoi vers le registre produit

## Contexte et invariants hérités

Cette colonne vertébrale fixe les décisions techniques communes aux épiques `E01` à `E04` du [PRD de l'initiative](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md) et du [Système UX](../ux-system-appli-jeux-soiree/ux-system-appli-jeux-soiree.md) ([DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md), [EXPERIENCE.md](../ux-system-appli-jeux-soiree/EXPERIENCE.md)).

- **Terrain & exploitation (vérifiés sur l'hôte Netcup) :**
  - Serveur bare-metal Netcup : **8 vCPU**, **15 Go RAM** (`5,4 Go` disponibles, `0 Go` swap), **377 Go disque libres**.
  - Déploiement **100 % Docker** (`Docker Compose v5.5.0`) avec pare-feu **UFW** actif ; build et déploiement directs sur l'hôte (`git` sert de sauvegarde du code).
  - **Réutilisation confirmée :** conteneur `caddy` (`caddy:latest`) actif sur `80`/`443` TCP+UDP via le réseau Docker `caddy_net` et `/home/boule/docker/caddy/Caddyfile` ; domaine cible **`https://cdi.bouletech.com`** (wildcard `*.bouletech.com`).
  - **Isolation confirmée :** aucune réutilisation des bases existantes (`supabase_db_GoonMap`, `rs-skinbot-db-1`, `pelican-db`) ni de Supabase `GoonMap` ; backend dédié et base PostgreSQL dédiée.
  - Dépôt configuré en `monorepo`, sans code applicatif existant (projet neuf).
- **Objectifs chiffrés hérités (`OKR-1` à `OKR-4`) :** voir [PRD — OKRs](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#okrs).
- **Invariants hérités (`INV-1` à `INV-7`) :** voir [PRD — Invariants](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants).
- **Noms partagés et modèle conceptuel :** voir [PRD — Noms partagés et coutures](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#noms-partagés-et-coutures).

## Radar de couplage

Signaux transverses extraits des épiques du [PRD](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#carte-des-épiques) et des états limites (`ST-1` à `ST-5`) de [EXPERIENCE.md](../ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats) :

- **Catalogue statique & anonymisation (`E01` → `E02`, `E03`, `E04`) :** les 30 jeux et recettes du Bar alimentent chaque épique ; un paquet partagé typé gère 1 à 3 variantes (défaut `india` sinon 1re variante), impose une zone unique par jeu et porte un contrôle automatisé d'anonymisation (`INV-7`).
- **Identité unifiée *Invité* / *Connecté* (`E02` ↔ `E03`, `E04`) :** un joueur joue en local (`E03`) ou en `Salon QR` (`E04`) sans compte (`INV-2`) ; favoris et historique ne s'enregistrent que si une session authentifiée existe (`E02`), avec mise en file hors-ligne pour les écritures locales `E03`.
- **Frontière hors-ligne / en ligne (`E01`, `E03` ↔ `E02`, `E04`) :** le Service Worker sert `E01` et `E03` sans réseau (`ST-3`), tandis que `E02` et `E04` (y compris `/room/:code` ouvert hors-ligne) dégradent leurs actions réseau sans bloquer la navigation locale.
- **Portail `18+` & lien profond QR (`E01` ↔ `E04`) :** le portail `18+` (`INV-6`, `ST-1`) doit conserver la route `/room/:code` scannée pour ouvrir le `Salon QR` directement après validation.
- **Autorité serveur, mains privées & reconnexion (`E04` + `ST-4`, `ST-5`) :** état des salons en mémoire dans `cdi-app` (borné en nombre de salons et de joueurs), projection filtrée par joueur (`INV-4`), jeton client indexé par salon (`< 5 s`, `INV-5`), secours hôte à `25 s`, transfert d'hôte automatique et clôture à `120 s`.

## Paradigme et frontières

**Paradigme retenu : Monolithe modulaire TypeScript (PWA offline-first + serveur autoritatif) en 2 conteneurs Docker.**

- **`apps/web` (Client PWA statique) :** SPA React/Vite pré-cachée par Service Worker. Porte `E01` (Taverne 2.5D, catalogue 30 jeux, Bar, portail `18+`), `E03` (6 moteurs locaux), l'UI optionnelle `E02` et le client *Le 99* `E04`.
- **`apps/server` (Conteneur `cdi-app` — Fastify + Better Auth + Socket.IO) :**
  - Sert les fichiers statiques de `apps/web` sur `caddy_net` (sans conteneur Nginx dédié) avec `trustProxy: true`.
  - Module `auth-profiles` (`E02`) : possède les entités persistantes `Profil`, favoris et `Session de partie` archivée.
  - Module `rooms` (`E04`) : possède l'état autoritatif en mémoire des `Salon QR` et du moteur serveur *Le 99*.
  - Module `telemetry` : expose `POST /api/telemetry` et journalise les événements OKR (`session_start`, `game_launch`, `local_game_finish`, `room_reconnect`, `room_finish`, `auth_state`, `auth_drawer_dismissed`) en JSON anonymisé avec rétention ≥ 30 jours.
- **`packages/shared` (Paquet TypeScript partagé) :** possède le catalogue statique (`Jeu`, `Difficulté`, `Zone`, `Recette`), les schémas Zod partagés (HTTP et Socket.IO) et les règles pures déterministes (dont le moteur *Le 99*).
- **`cdi-db` (Conteneur PostgreSQL 18 Alpine dédié) :** confiné sur `cdi_internal`, persiste uniquement `E02` (comptes Better Auth, profils, favoris, historique de parties et, si retenu, table légère `telemetry_events`).

```mermaid
flowchart LR
  User["Mobile 4G / PWA (Browser + SW)"] -->|HTTPS / WSS 443| Caddy["Caddy existant (caddy_net)"]
  Caddy -->|HTTP / WS interne| App["cdi-app (Fastify + Static PWA + Better Auth + Socket.IO)"]
  App -->|SQL réseau cdi_internal| DB["cdi-db (PostgreSQL 18 Alpine)"]
  App -. OAuth optionnel E02 .-> Google["Google OAuth"]
  Shared["packages/shared (Catalogue + Zod + Règles pures)"] -. compilé dans .-> User
  Shared -. compilé dans .-> App
```

**Direction des dépendances :** `apps/web` et `apps/server` dépendent de `packages/shared`, jamais l'inverse. `apps/web` n'accède jamais directement à `cdi-db`. Les modules `auth-profiles` et `rooms` communiquent par interface interne typée sans requêter les tables d'un autre module.

## Invariants et décisions

### AD-1 — Monolithe modulaire TypeScript sur origine unique
- **Portée :** tous les épiques
- **Évite :** erreurs CORS, duplication des règles de jeu entre client et serveur, problèmes de redirection TLS derrière Caddy et multiplication de conteneurs Docker.
- **Règle :** `cdi-app` sert les fichiers statiques de `apps/web`, l'API `/api/*` et Socket.IO `/socket.io/` sous l'origine unique `https://cdi.bouletech.com`, avec `trustProxy: true` activé dans Fastify afin que Better Auth génère des cookies `Secure` et des callbacks OAuth conformes derrière Caddy.
- **Justification :** Supprime le CORS, fiabilise les cookies `HttpOnly` de Better Auth derrière le reverse proxy et tient `OKR-1 ≤ 15 s` sur une seule connexion TLS.

### AD-2 — Réutilisation de Caddy sur `caddy_net` sans port hôte [ADOPTÉ — contrainte hôte existante]
- **Portée :** tous les épiques
- **Évite :** contournement de `UFW` par les règles `iptables` de Docker et conflits sur les ports `80`/`443`.
- **Règle :** Aucun conteneur `cdi` ne déclare de directive `ports:` sur l'hôte. Seul `cdi-app` rejoint `caddy_net`, tandis que `cdi-db` reste confiné sur `cdi_internal` (`internal: true`).
- **Justification :** Maintient `UFW` intact et fournit HTTPS automatique (requis pour Service Worker et caméra QR) ainsi que `wss://` via Caddy.

### AD-3 — Catalogue statique embarqué, polices locales et cache PWA offline-first
- **Portée :** `E01`, `E02`, `E03`, `E04`
- **Évite :** écrans blancs en 4G instable (`ST-3`), interception du callback Google OAuth par le Service Worker, rechargements brutaux en pleine manche et dépendance à Google Fonts CDN.
- **Règle :** `apps/web` embarque dans son bundle pré-caché (`vite-plugin-pwa`) les 30 jeux, les recettes du Bar, la Taverne WebP locale, les 3 polices auto-hébergées en `.woff2` (`@fontsource/nunito`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono`, zéro requête CDN externe) et les 6 moteurs locaux (`E03`). Le Service Worker configure `navigateFallback: '/index.html'` avec `navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//]` et **diffère l'activation des mises à jour** (jamais de `skipWaiting` / `reload` forcé pendant une partie `E03` ou `E04` ; bandeau discret hors partie). Les écritures `E02` effectuées hors-ligne par un joueur connecté (favoris, fin de partie `E03`) sont mises en file locale (`IndexedDB`/`localStorage`) et rejouées au retour réseau.
- **Justification :** Assure `OKR-1 ≤ 15 s` (`≤ 8 s` en cache), protège le flux OAuth et garantit zéro perte de manche ni d'historique en sous-sol.

### AD-4 — Identité optionnelle additive sans mur de connexion
- **Portée :** `E01`, `E02`, `E03`, `E04`
- **Évite :** abandon sur écran de connexion (contre-métrique `OKR-1`/`OKR-4`), blocage des joueurs invités (`INV-2`), comptes dupliqués entre e-mail et Google, et comptes irrécupérables.
- **Règle :** `apps/web` et `cdi-app` acceptent un `Joueur` `guest` identifié par un jeton client éphémère sur tous les jeux locaux et `Salon QR`. `Better Auth` (e-mail / mot de passe et Google OAuth) reste déclenché uniquement depuis le tiroir Profil, avec : déconnexion (purge du cache profil/favoris local), liaison automatique de compte (*account linking*) sur e-mail vérifié, suppression de compte et données associées, accès aux mentions légales RGPD, et réinitialisation de mot de passe opérationnelle via le service `postfix` de l'hôte (ou, à défaut de branchement `postfix`, restriction de `E02` à Google OAuth + invité).
- **Justification :** Respecte `INV-1`, `INV-2` et le RGPD tout en soutenant la rétention de la 2e soirée (`OKR-4`).

### AD-5 — État de salon autoritatif en mémoire, borné et atomique
- **Portée :** `E04`
- **Évite :** fuite réseau des cartes privées (`INV-4`), triche client, double pose / course critique hôte-joueur, saturation mémoire OOM et épuisement de paquet.
- **Règle :** Le module `rooms` maintient l'état des `Salon QR` en mémoire dans `cdi-app` avec des plafonds stricts dès la V1 : maximum `50` salons actifs simultanés (rejet `ROOM_CAPACITY_REACHED`), `minPlayers = 2` et `maxPlayers = 10` par salon (`ROOM_FULL`, clôture automatique si `< 2` joueurs actifs restent), expiration après `30 min` d'inactivité ou `2 h` max (avertissement table 5 min avant échéance et émission `ROOM_EXPIRED`), rejet `ROOM_ALREADY_STARTED` sur salon `en_cours` et `ROOM_NOT_FOUND` terminal après redémarrage serveur. Chaque coup (`play_card`) et action hôte (`host_skip`) exige un `turnId` et un `actionId` uniques validés atomiquement côté serveur ; le protocole Socket.IO est versionné. Les pseudos invités sont validés (`2–16` caractères trimés) et suffixés en cas d'homonyme (`Sam 2`). Le serveur n'émet à chaque socket que sa propre main privée et l'état public.
- **Justification :** Garantit structurellement `INV-4`, empêche tout deadlock ou OOM sur `cdi-app` (`256 Mo`, `0` swap) et couvre tous les états limites `ST-4`.

### AD-6 — Reconnexion salon QR par jeton isolé, transfert d'hôte et résolution à `120 s`
- **Portée :** `E04`
- **Évite :** perte de main ou de tour sur coupure 4G (`INV-5`), blocage définitif si l'hôte coupe, conflit multi-onglets et retrait prématuré hors tour.
- **Règle :** Le module `rooms` délivre un `reconnectToken` stocké côté client via un wrapper tolérant aux pannes (`localStorage` → `sessionStorage` → mémoire) et indexé par salon (`room_token:{roomCode}`, avec expiration locale et purge en fin de partie) ; une reconnexion sur un nouvel onglet expulse proprement l'ancien socket. Le serveur conserve main et tour pendant `120 s` de grâce ; le client se réattache en `< 5 s` sans nouveau scan QR. Le compteur de `25 s` ouvrant « Passer son tour » et « Retirer du salon » chez l'hôte démarre **uniquement à l'arrivée du tour du joueur absent**. Si l'hôte coupe ou quitte (en salle d'attente ou en partie), son rôle est transféré automatiquement au plus ancien joueur connecté (immédiatement sur départ volontaire, ou après `25 s` d'absence). À `t = 120 s` sans action hôte, le joueur déconnecté est retiré automatiquement, ses 4 cartes sont remises sous la pioche et toute reconnexion ultérieure reçoit `SESSION_EXPIRED`.
- **Justification :** Satisfait `INV-5`, `OKR-3 ≥ 95 %` et supprime tout scénario de deadlock en salon QR.

### AD-7 — Base PostgreSQL 18 Alpine dédiée, résiliente et sauvegardée
- **Portée :** `E02`, `E03`, `E04`
- **Évite :** couplage avec les autres projets du Netcup, plantage au démarrage si PostgreSQL n'est pas prêt, panne de toute la PWA si la base tombe et sauvegardes non vérifiées.
- **Règle :** `cdi-db` exécute `postgres:18-alpine` sur le volume `/var/lib/postgresql` avec `healthcheck` `pg_isready` (`depends_on: condition: service_healthy` pour `cdi-app`), accédé exclusivement via Drizzle ORM sur `cdi_internal`. Les migrations Drizzle (`drizzle-kit migrate`) s'exécutent dans une étape dédiée avant le bind HTTP ; en cas d'indisponibilité ultérieure de `cdi-db`, `E01`, `E03` et `E04` restent pleinement opérationnels (seul `E02` se dégrade proprement). Un timer `systemd` (ou cron hôte) exécute un `pg_dump` quotidien compressé (`gzip`) vers un répertoire hors volume Docker (rétention `14 jours`) avec test de restauration trimestriel.
- **Justification :** Isole *La Taverne*, garantit des démarrages reproductibles et assure la survie des jeux locaux et multi même en cas d'incident DB.

### AD-8 — Garde-fou automatisé d'anonymisation avant ouverture publique (`INV-7`)
- **Portée :** `E01`, `E02`, `E03`
- **Évite :** exposition accidentelle de noms ou prénoms civils du Discord lors d'un passage public.
- **Règle :** Chaque fiche de `packages/shared/src/catalog/` porte un booléen `publicSafe`. Un test `Vitest` bloque le build lorsque `PUBLIC_RELEASE=true` si un élément non anonymisé subsiste **ou** si un nom civil issu d'une liste noire locale (hors git) apparaît dans les fiches de jeux, variantes, recettes du Bar, slugs, textes des moteurs locaux `E03` ou registre d'avatars caricaturés.
- **Justification :** Rend `INV-7` vérifiable mécaniquement sur 100 % des surfaces visibles et ne repose plus sur une case à cocher manuelle seule.

### AD-9 — Quotas conteneurs, limitation de débit V1 et télémétrie OKR complète
- **Portée :** tous les épiques
- **Évite :** saturation CPU/RAM sur l'hôte Netcup (`0` swap), abus par rafale sur les endpoints publics non authentifiés et mesure incomplète des `OKR-1` à `OKR-4`.
- **Règle :** `docker-compose.yml` borne chaque conteneur en mémoire (`cdi-app` : `256 Mo`, `cdi-db` : `192 Mo`) **et** en CPU (`cpus:`), avec rotation des logs `json-file`. Dès `E01`/`E04`, `@fastify/rate-limit` et une limitation Socket.IO protègent `POST /api/telemetry`, `/api/auth/*`, la création/jonction de salons et les tentatives sur codes courts `4–6` caractères. `apps/web` tamponne les événements OKR hors-ligne et les envoie via `navigator.sendBeacon` avec un `Blob` `application/json` (et le serveur accepte également `text/plain` JSON sur `POST /api/telemetry` pour éviter tout rejet HTTP `415`). Les événements (`session_start`, `game_launch`, `local_game_finish`, `room_reconnect`, `room_finish`, `auth_state`, `auth_drawer_dismissed`) sont conservés au moins `30 jours` (export journalier ou table légère `telemetry_events` dans `cdi-db`).
- **Justification :** Protège les autres services hébergés sur le Netcup (`GoonMap`, `rs-skinbot`, `pelican`) et rend vérifiables tous les OKRs et contre-métriques sur 2 à 3 soirées consécutives sans outil de supervision lourd.

## Conventions de cohérence

| Sujet | Convention |
|---|---|
| **Langue** | Interface, messages et docs en français ; identifiants code, routes, fichiers et tables en anglais (`snake_case` SQL, `camelCase` TS, `PascalCase` composants). |
| **Routage & Portail `18+`** | Routes SPA `/` et `/room/:code` avec fallback Fastify et Service Worker vers `index.html` excluant strictement `/api/*` et `/socket.io/*`. Le portail `18+` (`INV-6`, `ST-1`) mémorise l'accord localement (jamais le refus) et redirige vers la route initiale `/room/:code` sans nouveau scan. |
| **Cache HTTP** | `cdi-app` sert `/assets/*` avec `Cache-Control: public, max-age=31536000, immutable`, et `index.html`, `manifest.webmanifest` et `sw.js` avec `Cache-Control: no-cache`. |
| **Identifiants** | `crypto.randomUUID()` (ou UUIDv7) pour les entités persistées ; codes `Salon QR` sur `4–6` caractères majuscules sans ambiguïté (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). |
| **Dates & durées** | ISO-8601 UTC (`timestamptz` en SQL, chaînes ISO en JSON) ; champs de durée suffixés `*_ms` ou `*_s`. |
| **Enveloppe d'erreur HTTP / WS** | `{ "error": { "code": "UPPER_SNAKE_CODE", "message": "Message court en français" } }` ; zéro stack trace ou code technique brut dans l'UI. |
| **Validation aux frontières** | Toutes les charges utiles (payloads) HTTP (`E02`, télémétrie) et événements Socket.IO (`E04`) sont validés par des schémas `Zod` de `packages/shared`. |
| **Configuration & secrets** | Variables d'environnement validées au démarrage par `Zod` (arrêt immédiat en cas d'erreur de validation) ; secrets dans `.env` hors git, `.env.example` versionné. |
| **Assets & style UI** | 100 % tokens [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md) dans Tailwind `@theme`, polices `.woff2` locales, icônes SVG `2.4px` sans emoji système, décor WebP local pré-caché. |
| **Tests minimums** | Suite `Vitest` obligatoire sur les règles pures (`packages/shared`), la recherche normalisée (`ST-2`), le contrôle `INV-7` étendu (`AD-8`) et la machine à états *Le 99* (`INV-4`, `INV-5`, `AD-5`, `AD-6`). |

## Stack

Toutes les versions ci-dessous ont été vérifiées sur le web en décembre 2026 :

| Brique | Technologie | Version visée | Rôle |
|---|---|---|---|
| **Langage** | TypeScript | `7.1.x` | Langage unique client / serveur / partagé |
| **Runtime serveur** | Node.js (Active LTS) | `26.x` (`node:26-alpine`) | Exécution `cdi-app` (EOL avril 2029) |
| **Gestionnaire monorepo** | pnpm (via Corepack) | `12.x` (`12.30.x`) | Workspaces + `pnpm deploy` pour images Docker légères |
| **Build & Front PWA** | Vite + React + Tailwind CSS | Vite `8.x` / React `19.3.x` / Tailwind `4.x` | SPA mobile portrait + tokens `@theme` |
| **PWA / Offline** | `vite-plugin-pwa` (Workbox) | `2.x` | Manifeste, Service Worker, pré-cache `E01`/`E03` |
| **Serveur HTTP** | Fastify + `@fastify/rate-limit` | `5.x` (`5.12.x`) | API REST, assets statiques PWA, limitation de débit, logs Pino JSON |
| **Temps réel** | Socket.IO | `4.8.x` | Salons QR *Le 99*, reconnexion auto `< 5 s` |
| **Auth optionnelle** | Better Auth | `1.7.x` | Compte e-mail / mot de passe + Google OAuth (`E02`) |
| **ORM & Validation** | Drizzle ORM + Zod | Drizzle `0.45.x` / Zod `4.6.x` | Schémas SQL typés, migrations, validation frontières |
| **Base de données** | PostgreSQL | `18-alpine` | Stockage dédié `E02` (volume `/var/lib/postgresql`) |
| **Tests** | Vitest | `5.1.x` | Tests unitaires moteurs, catalogue et `rooms` |
| **Reverse Proxy & TLS** | Caddy (existant sur l'hôte) | `2.11.x` (`caddy:latest`) | Terminaison TLS `cdi.bouletech.com` + proxy WS via `caddy_net` |

> **Porte de validation technique (tâche 0 de `E01`) :** avant de coder la moindre fonctionnalité, valider la compilation croisée d'un squelette minimal réunissant `apps/web`, `apps/server`, `packages/shared`, `vite-plugin-pwa`, Drizzle + Zod et Better Auth sur Fastify 5. En cas d'incompatibilité de `peerDependencies` ou de types bloquante (ex. `Zod 4` avec Drizzle/Better Auth ou `vite-plugin-pwa` avec `Vite 8`), un repli explicite sur la dernière lignée LTS stable compatible (ex. TypeScript `5.x`, Vite `6–7`, Zod `3.x`) est autorisé et consigné dans ce tableau.

## Structure initiale et exploitation

### Déploiement & exploitation Netcup
- **Routage Caddy :** ajout dans `/home/boule/docker/caddy/Caddyfile` puis rechargement (`docker exec caddy caddy reload --config /etc/caddy/Caddyfile`) :
  ```caddy
  cdi.bouletech.com {
      reverse_proxy cdi-app:3000
  }
  ```
- **Procédure de mise en ligne :** build multi-stage et redémarrage direct sur l'hôte (`docker compose up -d --build`) uniquement en dehors des parties en cours (un redémarrage de `cdi-app` réinitialise les salons en mémoire et renvoie `ROOM_NOT_FOUND` aux clients). Le démarrage enchaîne : `cdi-db` sain (`pg_isready`) → exécution `drizzle-kit migrate` → bind HTTP `cdi-app`.
- **Sauvegarde et test de restauration :** unité `systemd` timer (ou cron hôte) lançant le `pg_dump` compressé vers `/home/boule/backups/cdi/` (hors volume Docker, rétention `14 jours`) + vérification trimestrielle par restauration dans une base éphémère.
- **Coût et capacité (`OQ-5`) :** coût marginal `0 €/mois` en V1 sur le bare-metal Netcup (totaux bornés par `AD-9` : `≤ 448 Mo` RAM sur `5,4 Go` disponibles + quotas `cpus:`). Avant toute ouverture publique V2, définir les seuils quantifiés de bascule (connexions WebSocket simultanées max, saturation CPU/RAM) vers un hôte dédié ou un adaptateur Redis Socket.IO.
- **Porte de vérification avant soirée test :** build Docker réussi, suite `Vitest` passée sans erreur (dont `INV-4`, `INV-5`, `INV-7`), audit PWA hors-ligne (y compris polices `.woff2` et `/room/:code` hors-ligne) et partie test réelle sur au moins 2 mobiles en 4G sur `https://cdi.bouletech.com`.

### Arborescence monorepo cible
```text
cdi/
├── apps/
│   ├── web/              # PWA Vite + React + Tailwind v4 + Workbox (E01, E03, UI E02/E04)
│   └── server/           # Fastify + Better Auth + Socket.IO + static serve (E02, E04)
├── packages/
│   └── shared/           # Catalogue 30 jeux + Bar, types, schémas Zod, règles pures
├── docker/
│   └── Dockerfile        # Build multi-stage Node 26 Alpine (pnpm deploy + assets web)
├── docker-compose.yml    # Services cdi-app + cdi-db, healthcheck, réseaux, mem_limit, cpus
└── .env.example          # Variables requises (DB, Better Auth secret, Google OAuth E02)
```

*(Pour le modèle conceptuel des entités clés avant la création du schéma SQL physique dans `E02`, voir [PRD — Noms partagés et coutures](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#noms-partagés-et-coutures).)*

## Index des contrats

| Contrat | Statut | Épique propriétaire | Chemin canonique prévu |
|---|---|---|---|
| Catalogue statique (`Jeu`, `Difficulté`, `Zone`, `Recette`) | À créer | `E01` | `packages/shared/src/catalog/` |
| Télémétrie OKR (`POST /api/telemetry`) | À créer | `E01` | `packages/shared/src/contracts/telemetry.ts` |
| API Auth & Profils (`/api/auth/*`, `/api/profile/*`) | À créer | `E02` | `packages/shared/src/contracts/profile.ts` |
| Enregistrement de session de partie locale/multi | À créer | `E02` / `E03` | `packages/shared/src/contracts/session.ts` |
| Protocole Socket.IO `Salon QR` & *Le 99* | À créer | `E04` | `packages/shared/src/contracts/le99.ts` |

## Carte des capacités

| Épique / Capacité | Emplacement dans le monorepo | Décisions & conventions directrices |
|---|---|---|
| **E01 — Taverne 2.5D, 30 règles & Le Bar (`CAP-1`, `CAP-2`)** | `apps/web/src/features/tavern`, `catalog`, `bar` + `packages/shared/src/catalog` | `AD-1`, `AD-2`, `AD-3`, `AD-8`, `AD-9` |
| **E02 — Comptes optionnels, Personnage & Historique (`CAP-3`)** | `apps/server/src/modules/auth-profiles` + `apps/web/src/features/profile` + `cdi-db` | `AD-1`, `AD-3`, `AD-4`, `AD-7`, `AD-9` |
| **E03 — 6 jeux arbitrés sur 1 téléphone (`CAP-4`)** | `apps/web/src/features/local-games` + `packages/shared/src/games/` | `AD-3`, `AD-4`, `AD-7`, `AD-8`, `AD-9` |
| **E04 — Salon multijoueur QR & *Le 99* (`CAP-5`)** | `apps/server/src/modules/rooms` + `apps/web/src/features/le99` + `packages/shared/src/games/le99` | `AD-1`, `AD-2`, `AD-3`, `AD-5`, `AD-6`, `AD-7`, `AD-9` |

## Décisions explicitement différées

| Sujet différé | Épique propriétaire | Déclencheur de révision |
|---|---|---|
| Schéma exact des tables SQL (`users`, `profiles`, `favorites`, `game_sessions`, éventuel `telemetry_events`) et migrations Drizzle | `E02` | Conception technique de `E02` |
| Stockage des avatars caricaturés (assets statiques sélectionnables vs téléversement) | `E02` | Assets caricatures confirmés (`OQ-4`) |
| Machines à états UI et simulateurs des 6 jeux locaux (*Kinito*, *Précho*, *Finito*, *Jeu des duels*, *Chiffou-doigts*, *Wizz Wazz Wouzz*) | `E03` | Conception technique / UX de `E03` |
| Charges utiles (payloads) exactes des événements Socket.IO *Le 99* et affichage/masquage du total cumulé (`OQ-3`) | `E04` | Au cadrage de `E04` |
| Bascule `PUBLIC_RELEASE=true` (`INV-7`) et montée en charge publique (`OQ-5`, Redis Socket.IO ou hôte dédié) | V2 publique | Après validation des soirées test entre amis |

## Questions ouvertes

- **Identifiants Google OAuth (`E02`) :** créer le client OAuth Google pour `https://cdi.bouletech.com` et remplir `.env` au démarrage de `E02` — propriétaire : créateur (`E02`).
- **Suivi des questions produit (`OQ-1` à `OQ-5`) :** centralisé dans [prd-appli-jeux-soiree.md — Décisions différées et risques](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#décisions-différées-et-risques).
