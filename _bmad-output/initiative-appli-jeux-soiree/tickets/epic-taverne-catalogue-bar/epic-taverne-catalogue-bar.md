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
refined: false
risk: medium
---

# E01 — Taverne 2.5D, Catalogue des 30 règles et Le Bar

## Description

Livrer le socle autonome de la PWA **La Taverne** : la Taverne clandestine 2.5D illustrée (3 zones, caricatures, accès rapide 1 tap, portail majeur `18+`), le catalogue complet des 30 jeux maison en mode « règles + variantes » (`Souka / India / Nico`), Le Bar, la télémétrie OKR en export JSON rotatif, le déploiement `cdi-app` seul derrière Caddy (`https://cdi.bouletech.com`) et le socle partagé anti-collision réutilisé par `E03` et `E04`.

## Outcome

Un joueur invité ouvre `https://cdi.bouletech.com` sur mobile (en 4G ou hors-ligne après premier chargement) et consulte n'importe laquelle des 30 fiches de règles ou une recette du Bar en ≤ 15 s (`OKR-1`, `OKR-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Vitesse d'accès au jeu (ouverture lien/QR → lancement règle ou partie locale) | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne), lus après soirée test | À définir au raffinage |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` après soirée test | À définir au raffinage |

- **Contre-métrique — Légèreté de la Taverne 2.5D :** protège `OKR-1` ; le décor illustré ne ralentit ni le chargement sur mobile 4G ni l'accès rapide en 1 tap.

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable d'`OKR-1`.
- **INV-6 — Avertissement majeur :** La PWA doit afficher le portail 18+ et la mention « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » avant accès.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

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

- Open question: **OQ-1 — Recettes de cocktails du Bar** : fournir la liste des recettes maison à intégrer au Comptoir à tireuse (propriétaire : créateur, avant démarrage de `E01`).
- Open question: **OQ-2 — Fiches Discord incomplètes** : corriger le doublon d'étiquette *India* sur *Dutch* et confirmer la rédaction de *Le dealeur (Nico)* et *Pyramide de l'ivresse (bluff)* (propriétaire : créateur, pendant `E01`).
- Open question: **OQ-4 — Charte IA des caricatures** : confirmer la charte IA unique (Taverne + avatars) avant les assets finaux d'`E01` (propriétaire : créateur).
- Open question: **Nom définitif de la PWA** : confirmer ou remplacer le nom provisoire « La Taverne » (propriétaire : créateur, avant `E01` / identité de marque).
- Decision: [2026-12-21] Choix 2-A — `E01` déploie `cdi-app` seul avec télémétrie en export JSON rotatif (`>= 30` jours) ; `E02` ajoute `cdi-db`, Drizzle ORM et le timer `pg_dump`.
- Decision: [2026-12-21] Choix 3-Oui — `E01` embarque le socle partagé anti-collision `E03`/`E04` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran avec gel du reload SW et confirmation de sortie 1 tap, primitive *hold-to-reveal* `ST-5`).
