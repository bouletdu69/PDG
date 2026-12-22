---
type: epic
title: "E02 — Comptes optionnels, Personnage et Historique"
parent: "initiative-appli-jeux-soiree"
covers: ["CAP-3"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-7"]
sources:
  - "_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
companions:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: true
risk: medium
---

# E02 — Comptes optionnels, Personnage et Historique

## Description

Ajouter l'infrastructure persistante dédiée (`cdi-db` PostgreSQL 18 Alpine, Drizzle ORM et sauvegarde quotidienne `pg_dump`) et l'authentification optionnelle **Google OAuth + Invité** via le tiroir Profil (`Better Auth`), avec personnage caricaturé (avatars statiques), jeux favoris épinglés, historique de parties, contrat unique `packages/shared/src/contracts/session.ts`, file de synchronisation hors-ligne et mentions légales RGPD, sans jamais bloquer les joueurs invités.

## Outcome

Un joueur se connecte via Google depuis le tiroir Profil pour retrouver son personnage, ses favoris et son historique d'une soirée à l'autre (`OKR-4`), tandis qu'un invité accède à toute la PWA sans compte (`INV-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Utilité du compte optionnel (part des joueurs de la bande connectés à la 2e soirée) | 0 % | ≥ 30 % sans bloquer aucun invité | ≥ 60 % | ≥ 80 % | Comptage `auth_state` (`connecte` vs `guest`) sur ≥ 30 jours pour comparer 2 à 3 soirées consécutives | `2.1`, `2.2` |

- **Contre-métrique — Zéro abandon sur l'écran de connexion :** protège l'accès rapide invité et `OKR-4` ; aucun joueur invité ne quitte la PWA à cause d'une demande de connexion bloquante (suivi via `auth_drawer_dismissed` vs abandons de session).

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Requirements

- **E02-REQ-01 — Base `cdi-db` dédiée et migrations :** `docker-compose.yml` doit lancer `cdi-db` (`postgres:18-alpine`) confiné sur `cdi_internal` (`192m`, `cpus:`, `pg_isready`) avec migrations Drizzle avant bind HTTP.
- **E02-REQ-02 — Résilience si `cdi-db` tombe :** SI `cdi-db` est indisponible, ALORS le serveur doit maintenir `E01` actif et dégrader proprement les routes Profil.
- **E02-REQ-03 — Tiroir Profil Google OAuth + Invité :** LORSQUE le joueur ouvre le tiroir Profil, le client doit proposer Google OAuth et « Continuer en Invité » sans mur de connexion.
- **E02-REQ-04 — Échec OAuth et retour d'origine :** SI Google OAuth échoue, ALORS le tiroir doit afficher « Connexion impossible pour le moment. » et restaurer la route `returnTo` après succès.
- **E02-REQ-05 — Profil, avatar statique et déconnexion :** LORSQUE le joueur modifie son pseudo ou avatar, l'API doit persister le profil ; la déconnexion purge le cache local.
- **E02-REQ-06 — Suppression de compte et RGPD :** LORSQUE le joueur supprime son compte, l'API doit effacer ses données ; le tiroir expose « Mentions légales & Confidentialité » hors partie.
- **E02-REQ-07 — Favoris épinglés sans duplication :** LORSQUE un joueur connecté marque un favori, le catalogue doit l'épingler en tête de liste sans doublon et le synchroniser.
- **E02-REQ-08 — Contrat `session.ts` et historique :** Le paquet partagé doit exposer `session.ts` et archiver uniquement les parties `terminee` (les parties `abandonnee` sont ignorées).
- **E02-REQ-09 — File hors-ligne différée :** SI un joueur connecté agit hors-ligne, ALORS le client doit mettre favoris et fins de partie en file puis les rejouer au retour réseau.
- **E02-REQ-10 — Interface interne `auth-profiles` :** Le module `auth-profiles` doit exposer une interface interne typée pour lire les profils connectés et archiver les parties `terminee`.
- **E02-REQ-11 (OKR-4) — Mesure compte et contre-métrique :** LORSQUE le tiroir Profil se ferme ou qu'une session démarre, la télémétrie doit enregistrer `auth_state` et `auth_drawer_dismissed` (`OKR-4`).
- **E02-REQ-12 — Sauvegarde quotidienne `pg_dump` :** Le dépôt doit fournir le script et modèle de timer `systemd` `pg_dump` compressé vers `/home/boule/backups/cdi/` (rétention `14` jours).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **2.1** | Base `cdi-db`, Google OAuth `Better Auth`, profil, avatars statiques et RGPD | `E02-REQ-01`, `E02-REQ-02`, `E02-REQ-03`, `E02-REQ-04`, `E02-REQ-05`, `E02-REQ-06`, `E02-REQ-11` | `INV-1`, `INV-2`, `INV-7` | `OKR-4` |
| **2.2** | Favoris épinglés, contrat `session.ts`, file hors-ligne, `auth-profiles` et script `pg_dump` | `E02-REQ-07`, `E02-REQ-08`, `E02-REQ-09`, `E02-REQ-10`, `E02-REQ-12` | `INV-1`, `INV-2`, `INV-7` | `OKR-4` |

## Done when

- Un joueur se connecte via Google OAuth depuis le tiroir Profil (avec « Continuer en Invité » toujours disponible et zéro mur de connexion, `INV-2`), personnalise son avatar statique et retrouve ses favoris épinglés sans duplication.
- Déconnexion (purge cache local), suppression de compte et ses données, et « Mentions légales & Confidentialité » (RGPD) fonctionnent hors partie.
- Le contrat `packages/shared/src/contracts/session.ts` et la file hors-ligne sont vérifiés par tests API/unitaires (sans dépendre d'`E03` ou d'`E04`).
- `cdi-db` (`postgres:18-alpine`, confiné sur `cdi_internal`, `healthcheck` `pg_isready`, migrations `drizzle-kit migrate`) tourne et `E01` reste pleinement utilisable si `cdi-db` tombe.
- `auth_state` et `auth_drawer_dismissed` sont émis pour mesurer `OKR-4` (Passable `≥ 30 %`) et sa contre-métrique sur ≥ 30 jours.

## Boundaries

- Consomme `E01` : socle PWA/Fastify `cdi-app`, catalogue statique typé (`Jeu`), bouton Profil HUD, wrapper `storage` et endpoint `POST /api/telemetry`.
- Fournit à `E03` et `E04` : unique propriétaire de `packages/shared/src/contracts/session.ts`, file de synchronisation hors-ligne, interface interne `auth-profiles` et base `cdi-db`.
- Non-goal: Authentification e-mail/mot de passe et réinitialisation `postfix` en V1 (`postfix` absent sur l'hôte).
- Non-goal: Téléversement libre d'avatars (avatars statiques sélectionnables en V1).
- Non-goal: Moteurs des 6 jeux locaux (`E03`) et serveur temps réel QR / **Le 99** (`E04`).
- Touch point: Google OAuth (`pdg-cdi`, clés dans `.env` local hors Git) — owner: `E02`.
- Touch point: Sauvegarde hôte PostgreSQL (timer `systemd` `pg_dump` activé en checklist finale hôte) — owner: `E02`.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E02)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Architecture de l'information et Parcours 4 (`UJ-4`)
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-3`, `AD-4`, `AD-7`, `AD-9` et Index des contrats

## Notes

- Decision: [2026-12-21] Choix 1-A — `E02` est l'unique propriétaire de `packages/shared/src/contracts/session.ts` et de la file hors-ligne consommés par `E03` et `E04`.
- Decision: [2026-12-21] Choix 2-A — `E02` initialise `cdi-db` (`postgres:18-alpine`), Drizzle ORM et le script/modèle de timer `pg_dump` quotidien (`14` jours).
- Decision: [2026-12-21] **V1 Google OAuth + Invité uniquement** — `postfix` absent sur l'hôte ; pas de comptes e-mail/mot de passe en V1 (zéro compte bloqué sans reset).
- Decision: [2026-12-21] **Avatars statiques V1** — sélection d'un avatar caricaturé statique dans le catalogue local (aucun téléversement libre).
- Decision: [2026-12-21] **Séquencement `2.1 → 2.2`** — voie unique partageant `cdi-db`, `auth-profiles` et `apps/web/src/features/profile`.
- Open question: **OQ-4 — Droit à l'image public des avatars** : recueillir les accords écrits avant ouverture publique V2 (non bloquant en V1 entre amis, propriétaire : créateur).
