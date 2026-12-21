---
type: epic
title: "E01 — Taverne 2.5D, Catalogue des 30 règles et Le Bar"
parent: "initiative-appli-jeux-soiree"
covers: ["CAP-1", "CAP-2"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-6", "INV-7"]
sources:
  - "_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "_bmad-output/design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md"
companions:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: true
risk: high
---

# E01 — Taverne 2.5D, Catalogue des 30 règles et Le Bar

## Description

Livrer le socle autonome de la PWA **La Taverne** : la Taverne clandestine 2.5D illustrée (3 zones, caricatures, accès rapide 1 tap, portail majeur `18+`), le catalogue complet des 30 jeux maison en mode « règles + variantes » (`Souka / India / Nico`), Le Bar, la télémétrie OKR en export JSON rotatif, le déploiement `cdi-app` seul derrière Caddy (`https://cdi.bouletech.com`) et le socle partagé anti-collision réutilisé par `E03` et `E04`.

## Outcome

Un joueur invité ouvre `https://cdi.bouletech.com` sur mobile (en 4G ou hors-ligne après premier chargement) et consulte n'importe laquelle des 30 fiches de règles ou une recette du Bar en ≤ 15 s (`OKR-1`, `OKR-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Vitesse d'accès au jeu (ouverture lien/QR → lancement règle ou partie locale) | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne), lus après soirée test | `S2`, `S3` |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` après soirée test | `S3` |

- **Contre-métrique — Légèreté de la Taverne 2.5D :** protège `OKR-1` ; le décor illustré ne ralentit ni le chargement sur mobile 4G ni l'accès rapide en 1 tap.

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable d'`OKR-1`.
- **INV-6 — Avertissement majeur :** La PWA doit afficher le portail 18+ et la mention « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » avant accès.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Requirements

- **E01-REQ-01 — Porte technique monorepo :** LORSQUE la tâche 0 démarre, le monorepo doit compiler ensemble `apps/web`, `apps/server`, `packages/shared`, Workbox, Drizzle, Zod et Better Auth.
- **E01-REQ-02 — Portail majeur 18+ :** LORSQUE le visiteur ouvre la PWA sans accord `18+`, le client doit afficher le portail bloquant avec mention sanitaire légale et wrapper `storage`.
- **E01-REQ-03 — Lien profond QR après 18+ :** LORSQUE le visiteur valide « J'ai 18 ans — Entrer », la PWA doit ouvrir directement sa destination initiale (`/room/:code` ou QG) sans nouveau scan.
- **E01-REQ-04 — Refus moins de 18 ans :** SI le visiteur sélectionne « Moins de 18 ans », ALORS la PWA doit afficher un écran neutre avec retour discret sans persister le refus.
- **E01-REQ-05 — Taverne 2.5D et accès 1 tap :** LORSQUE le QG s'ouvre, la PWA doit afficher la scène 3 zones, le HUD invité et le dock bas 1 tap avec polices locales.
- **E01-REQ-06 — Routage SPA Fastify :** LORSQUE le serveur démarre, Fastify doit valider `.env` par Zod, activer `trustProxy` et servir le fallback SPA hors `/api/*` et `/socket.io/*`.
- **E01-REQ-07 — Catalogue statique 30 jeux :** Le paquet partagé doit exposer les 30 jeux Discord typés (zone unique stricte, variantes `Souka / India / Nico` ou `unique`) et compteurs dynamiques.
- **E01-REQ-08 — Tiroir Catalogue et recherche normalisée :** LORSQUE le joueur tape dans le tiroir Catalogue, le client doit filtrer instantanément sans accents ni tirets avec filtres et bouton `×`.
- **E01-REQ-09 — Recherche vide avec rebond :** SI la recherche renvoie zéro jeu, ALORS le tiroir doit proposer « Effacer la recherche » et le rebond global si un filtre masque des résultats.
- **E01-REQ-10 — Fiche Jeu, difficultés et slot CTA :** LORSQUE le joueur ouvre une Fiche Jeu, le client doit afficher ses variantes existantes (défaut `india` sinon 1re), le retour et le slot CTA.
- **E01-REQ-11 — Ardoise Le Bar et état vide :** SI aucune recette n'est configurée au Bar, ALORS le tiroir Le Bar doit afficher « L'ardoise du Bar arrive bientôt. » sans recette fictive.
- **E01-REQ-12 — Garde-fou anonymisation publique :** SI `PUBLIC_RELEASE=true` et qu'un nom civil ou élément `publicSafe: false` existe dans catalogue, variantes, recettes ou slugs, ALORS `Vitest` doit bloquer le build.
- **E01-REQ-13 (OKR-1) — Mesure vitesse d'accès :** LORSQUE une session démarre ou qu'un jeu s'ouvre, le client doit tamponner `session_start` et `game_launch` pour mesurer `OKR-1`.
- **E01-REQ-14 — Pré-cache PWA et mise à jour différée :** Le Service Worker doit pré-cacher polices `.woff2`, WebP, 30 règles et Bar hors `/api/*` et `/socket.io/*` et différer les mises à jour.
- **E01-REQ-15 — Dégradation hors-ligne et `/room/:code` :** SI hors-ligne, ALORS la PWA doit garder le local actif et afficher l'écran hors-ligne dédié sur `/room/:code` ou action réseau.
- **E01-REQ-16 — Socle partagé E03/E04 :** La PWA doit fournir la coquille partie plein écran (gel reload SW, sortie confirmée) et la primitive *hold-to-reveal* (`ST-5`, re-masquage `< 100 ms`).
- **E01-REQ-17 (OKR-1) — Collecte télémétrie OKR :** LORSQUE le client envoie des événements via `sendBeacon`, `POST /api/telemetry` doit valider par Zod sous rate-limit et archiver en JSON rotatif `>= 30` jours.
- **E01-REQ-18 (OKR-2) — Mesure adoption soirée :** LORSQUE `POST /api/telemetry` reçoit `game_launch`, le serveur doit journaliser jeu, zone et mode anonymisés pour mesurer l'adoption soirée (`OKR-2`).
- **E01-REQ-19 — Déploiement cdi-app derrière Caddy :** `docker-compose.yml` doit exécuter `cdi-app` seul sur `caddy_net` sans port hôte (`256m`, `cpus:`, logs rotatifs) derrière `https://cdi.bouletech.com`.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Portail `18+`, Taverne 2.5D et socle PWA Fastify (inclut porte technique tâche 0) | `E01-REQ-01`, `E01-REQ-02`, `E01-REQ-03`, `E01-REQ-04`, `E01-REQ-05`, `E01-REQ-06` | `INV-1`, `INV-2`, `INV-3`, `INV-6` | `OKR-1` |
| **S2** | Catalogue des 30 jeux, Fiche Jeu, Le Bar (état vide) et garde-fou `INV-7` | `E01-REQ-07`, `E01-REQ-08`, `E01-REQ-09`, `E01-REQ-10`, `E01-REQ-11`, `E01-REQ-12`, `E01-REQ-13` | `INV-1`, `INV-2`, `INV-3`, `INV-7` | `OKR-1`, `OKR-2` |
| **S3** | PWA hors-ligne, socle partagé `E03`/`E04`, télémétrie OKR et déploiement Caddy (`hitl`) | `E01-REQ-14`, `E01-REQ-15`, `E01-REQ-16`, `E01-REQ-17`, `E01-REQ-18`, `E01-REQ-19` | `INV-1`, `INV-2`, `INV-3`, `INV-6`, `INV-7` | `OKR-1`, `OKR-2` |

## Done when

- La porte de validation technique (tâche 0 de l'`arch-spine` : compilation croisée `apps/web`, `apps/server`, `packages/shared`, `vite-plugin-pwa`, Drizzle/Zod et Better Auth sur Fastify 5) est franchie et consignée.
- Un invité ouvre `https://cdi.bouletech.com` sur mobile 4G (et hors-ligne après premier chargement, `ST-3`), valide le portail `18+` (`INV-6`, avec préservation de la route `/room/:code`), accède en 1 tap (`INV-3`) aux 30 fiches de règles (`Souka / India / Nico`, zone unique stricte, compteurs dynamiques `{totalCount}` / `{playableCount}`) et au Bar en ≤ 15 s (`OKR-1` Bon).
- La suite `Vitest` passe sur la recherche normalisée (`ST-2`) et sur le garde-fou automatisé `INV-7` (`AD-8`) couvrant le catalogue, les variantes, les recettes et les slugs.
- L'audit PWA hors-ligne confirme le pré-cache des polices locales `.woff2`, de la Taverne WebP, des 30 règles et du Bar.
- Le conteneur `cdi-app` seul tourne derrière Caddy (`caddy_net`, sans port hôte, `trustProxy: true`, `@fastify/rate-limit`) et `POST /api/telemetry` écrit un export JSON rotatif conservé ≥ 30 jours.

## Boundaries

- Fournit à `E02`, `E03` et `E04` : socle monorepo PWA/Fastify `cdi-app`, catalogue statique typé (`packages/shared/src/catalog/`), bouton Profil HUD, portail `18+` conservant `/room/:code`, endpoint `POST /api/telemetry` (export JSON rotatif ≥ 30 jours), wrapper `storage` tolérant aux pannes (`localStorage` → `sessionStorage` → mémoire), slot CTA sur *Fiche Jeu*, coquille « partie plein écran » (masquage dock bas, verrouillage bouton Profil, gel du reload SW et confirmation de sortie en 1 tap), et primitive *hold-to-reveal* (`ST-5`).
- Non-goal: Déploiement de `cdi-db` PostgreSQL 18, Drizzle ORM, authentification `Better Auth`, profils ou sauvegardes `pg_dump` (propriété d'`E02`).
- Non-goal: Moteurs des 6 jeux locaux (`E03`) et serveur temps réel QR / **Le 99** (`E04`).
- Touch point: Caddy reverse proxy (`/home/boule/docker/caddy/Caddyfile` sur `caddy_net`) — terminaison TLS `https://cdi.bouletech.com` et proxy WebSocket sans port hôte ; owner: `E01`.
- Touch point: Archive Discord locale (`_bmad-output/backup-discord-jeux.md`, lecture seule hors Git) — export manuel des 30 règles ; owner: `E01`.
- Touch point: Liste noire locale de noms civils (hors Git, `AD-8` / `INV-7`) — source du test `Vitest` `PUBLIC_RELEASE=true` ; owner: `E01` (étendue à `E02` / `E03`).

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E01)
- design-direction — `_bmad-output/design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md`
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Architecture de l'information, Patrons d'états (`ST-1`–`ST-3`, `ST-5`) et Primitives d'interaction
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-1`, `AD-2`, `AD-3`, `AD-8`, `AD-9` et Stack

## Notes

- Decision: [2026-12-21] Choix 2-A — `E01` déploie `cdi-app` seul avec télémétrie en export JSON rotatif (`>= 30` jours) ; `E02` ajoute `cdi-db`, Drizzle ORM et le timer `pg_dump`.
- Decision: [2026-12-21] Choix 3-Oui — `E01` embarque le socle partagé anti-collision `E03`/`E04` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran avec gel du reload SW et confirmation de sortie 1 tap, primitive *hold-to-reveal* `ST-5`).
- Decision: [2026-12-21] Aucun `prd-epic`, `ux-epic` ni `arch-epic` requis pour `E01` : les contrats PRD, `DESIGN.md`, `EXPERIENCE.md` et `arch-spine` couvrent l'ensemble des surfaces et décisions.
- Decision: [2026-12-21] **OQ-1 (Bar)** — `E01` démarre sans recettes de cocktails avec l'état vide prévu « L'ardoise du Bar arrive bientôt. » ; ajout ultérieur dès réception des recettes.
- Decision: [2026-12-21] **Nom de la PWA** — « La Taverne » confirmé pour la V1.
- Decision: [2026-12-21] **Séquencement `S1 → S2 → S3`** — voie unique linéaire partageant `apps/web`, `apps/server` et `packages/shared` (tâche 0 et WebP provisoire intégrés à `S1`, catalogue/Bar/tampon `OKR-1` en `S2`, pré-cache SW + socle partagé `E01-REQ-16` + déploiement `cdi-app`/Caddy en `S3`).
- Decision: [2026-12-21] **Exécution autonome** — `plan_checkpoint` retiré sur `S1` (`1.1`) pour permettre l'exécution autonome d'`E01` sans pause ; les étapes hôte `hitl` (`Caddyfile`, test mobile 4G) sont regroupées en checklist finale.
- Open question: **OQ-2 — Fiches Discord incomplètes** : corriger le doublon d'étiquette *India* sur *Dutch* et confirmer la rédaction de *Le dealeur (Nico)* et *Pyramide de l'ivresse (bluff)* (non bloquant pour le raffinage, traité pendant `S2`, propriétaire : créateur).
- Open question: **OQ-4 — Charte IA des caricatures** : confirmer la charte IA unique (Taverne + avatars) avant les assets finaux d'`E01` (non bloquant pour `S1`/`S2` avec l'illustration `taverne-cel-shading-scene.jpg` convertie en WebP provisoire, propriétaire : créateur).
