---
id: 3
type: story
title: "PWA hors-ligne, socle partagé E03/E04, télémétrie OKR et déploiement Caddy"
parent: "epic-taverne-catalogue-bar"
covers: ["E01-REQ-14", "E01-REQ-15", "E01-REQ-16", "E01-REQ-17", "E01-REQ-18", "E01-REQ-19"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-6", "INV-7"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: [2]
refined: true
hitl: true
risk: medium
---

# PWA hors-ligne, socle partagé E03/E04, télémétrie OKR et déploiement Caddy

## Description

Pré-cache le catalogue/Bar de `S2` et le WebP de `S1` pour un fonctionnement hors-ligne complet (avec écran dédié sur `/room/:code` et MAJ différée), embarque la coquille partie plein écran et la primitive *hold-to-reveal* (`ST-5`), collecte via `sendBeacon` le tampon `OKR-1` de `S2` en JSON rotatif (`>= 30` j) et se déploie en conteneur `cdi-app` seul derrière Caddy. Une personne recharge Caddy sur l'hôte et valide l'ouverture mobile 4G sur `https://cdi.bouletech.com`.

## Requirements

- **E01-REQ-14 — Pré-cache PWA et mise à jour différée :** Le Service Worker doit pré-cacher polices `.woff2`, WebP, 30 règles et Bar hors `/api/*` et `/socket.io/*` et différer les mises à jour.
- **E01-REQ-14.1 — Bandeau MAJ discret :** LORSQUE une nouvelle version PWA est prête hors partie, le client doit afficher « Nouvelle version prête » sans `skipWaiting` forcé.
- **E01-REQ-15 — Dégradation hors-ligne et `/room/:code` :** SI hors-ligne, ALORS la PWA doit garder le local actif et afficher l'écran hors-ligne dédié sur `/room/:code` ou action réseau.
- **E01-REQ-16 — Socle partagé E03/E04 :** La PWA doit fournir la coquille partie plein écran (gel reload SW, sortie confirmée) et la primitive *hold-to-reveal* (`ST-5`, re-masquage `< 100 ms`).
- **E01-REQ-16.1 — Événements *hold-to-reveal* :** LORSQUE `pointerup`, `pointercancel`, `keyup`, `blur` ou `visibilitychange` survient, la primitive doit re-masquer le contenu en moins de `100 ms`.
- **E01-REQ-17 (OKR-1) — Collecte télémétrie OKR :** LORSQUE le client envoie des événements via `sendBeacon`, `POST /api/telemetry` doit valider par Zod sous rate-limit et archiver en JSON rotatif `>= 30` jours.
- **E01-REQ-17.1 — Enveloppe et refus HTTP télémétrie :** `POST /api/telemetry` doit accepter `application/json` et `text/plain` JSON sans `415`, renvoyer `400` sur payload invalide et `429` sous rate-limit.
- **E01-REQ-18 (OKR-2) — Mesure adoption soirée :** LORSQUE `POST /api/telemetry` reçoit `game_launch`, le serveur doit journaliser jeu, zone et mode anonymisés pour mesurer l'adoption soirée (`OKR-2`).
- **E01-REQ-19 — Déploiement cdi-app derrière Caddy :** `docker-compose.yml` doit exécuter `cdi-app` seul sur `caddy_net` sans port hôte (`256m`, `cpus:`, volume JSON, logs rotatifs) derrière `https://cdi.bouletech.com`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-3` (Accès rapide 1 tap), `INV-6` (Avertissement majeur), `INV-7` (Anonymisation avant ouverture publique).
- Must not change: aucun `ports:` hôte dans Docker Compose (protection UFW), aucun `cdi-db` déployé dans `E01` (réservé à `E02`), aucune réutilisation de bases d'autres projets Netcup.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-14 / 14.1 | Coupure réseau après 1er chargement + MAJ simulée | Polices `.woff2`, WebP, 30 règles, Bar servis ; `/api/*` et `/socket.io/*` exclus ; bandeau MAJ hors partie | Audit PWA + test |
| E01-REQ-15 / INV-6 | Ouverture `/room/ABCD` et `/` hors-ligne | Portail `18+` actif hors-ligne (`INV-6`) ; écran hors-ligne dédié avec « Réessayer maintenant » et « Retour à la Taverne » | Test navigateur hors-ligne |
| E01-REQ-16 / 16.1 | Harnais coquille + *hold-to-reveal* (`pointerup`/`pointercancel`/`keyup`/`blur`/`visibilitychange`/`Space`/`Enter`) | Dock/Profil masqués, confirmation sortie 1 tap, gel reload SW, contenu re-masqué `< 100 ms` | Test composant `Vitest` |
| E01-REQ-17 / 17.1 / 18 | Flush `sendBeacon` + `POST /api/telemetry` valide (`application/json` & `text/plain`), invalide, rafale | `2xx` + JSON rotatif anonymisé (`game_launch`) sur volume persistant ; `400` Zod ; `429` rate-limit | Tests API `Vitest` |
| E01-REQ-19 / INV-7 | Inspection `docker-compose.yml` + `Vitest` + `docker compose up -d --build` | `cdi-app` seul, `caddy_net`, 0 `ports:`, `256m`, `cpus:`, volume JSON, logs rotatifs, suite `Vitest` verte | Revue config + CLI |
| Parcours terrain (`hitl`) | Mobile 4G sur `https://cdi.bouletech.com` | Accès à une fiche de règle en `<= 15 s` (`OKR-1` Bon) | Vérification manuelle `hitl` |

Verify: Hors-ligne après 1er chargement, Taverne, 30 règles et Bar s'ouvrent (`/room/ABCD` affiche l'écran hors-ligne dédié) ; les tests couvrent le bandeau MAJ différée, la coquille partie plein écran et *hold-to-reveal* (`< 100 ms`) ; `POST /api/telemetry` valide par Zod et écrit un JSON ; `docker-compose` n'expose aucun port hôte ; sur `https://cdi.bouletech.com` en 4G mobile, l'accès à une règle prend `<= 15 s`.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-taverne-catalogue-bar/epic-taverne-catalogue-bar.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, sections Élévation et profondeur et Composants
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#primitives-dinteraction`
- design — `_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-2, AD-3, AD-9 et Structure initiale et exploitation
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section OKRs

## Notes

- Étapes humaines (`hitl = true`) : (1) ajouter le bloc `cdi.bouletech.com { reverse_proxy cdi-app:3000 }` dans `/home/boule/docker/caddy/Caddyfile` et recharger Caddy sur l'hôte Netcup ; (2) tester l'ouverture en 4G réelle sur mobile (`https://cdi.bouletech.com`) et vérifier le délai `<= 15 s`.
- Decision: [2026-12-21] Choix 2-A appliqué — `cdi-app` tourne seul avec télémétrie en export JSON rotatif (`>= 30` jours) sur volume persistant sans PostgreSQL (`cdi-db` arrive en `E02`).
